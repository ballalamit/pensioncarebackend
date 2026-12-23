const env = require('../../config/env');
const AppError = require('../../core/errors/AppError');
const { normalizeRole } = require('../../core/middleware/role.middleware');
const {
  generateOtpCode,
  generateSessionToken,
  hashToken,
  maskMobile,
} = require('../../core/utils/crypto.util');
const { getSmsProvider, formatOtpMessage } = require('./sms/smsProvider.factory');
const authRepository = require('./auth.repository');

function validateRoleAccess(account, requestedLoginType) {
  if (!requestedLoginType) return;
  const userRole = normalizeRole(account.RoleCode);
  const requestedRole = normalizeRole(requestedLoginType);
  if (userRole !== requestedRole) {
    throw new AppError(
      `This mobile number is registered as ${account.UserGroupName}, not ${requestedLoginType}.`,
      403,
      'ROLE_MISMATCH'
    );
  }
}

function buildAuthPayload(account, sessionToken, refreshToken, sessionId) {
  const roleCode = normalizeRole(account.RoleCode);
  const apiRole = roleCode === 'USER' ? 'PENSIONER' : roleCode;
  return {
    accessToken: sessionToken,
    refreshToken,
    sessionId,
    userType: account.UserType,
    role: apiRole,
    roleCode,
    user: {
      userId: account.UserID,
      userType: account.UserType,
      fullName: account.FullName,
      employeeId: account.EmployeeId,
      mobileNumber: account.MobileNo,
      role: apiRole,
      roleName: account.UserGroupName,
      roleCode,
    },
  };
}

async function issueOtp({ mobileNumber, loginType }) {
  const account = await authRepository.findActiveAccountByMobile(mobileNumber);
  if (!account) {
    throw new AppError(
      'Mobile number is not registered or account is inactive.',
      404,
      'MOBILE_NOT_REGISTERED'
    );
  }

  validateRoleAccess(account, loginType);

  const recentCount = await authRepository.countRecentOtps(mobileNumber, 1);
  if (recentCount >= env.auth.otpHourlyLimit) {
    throw new AppError(
      'Too many OTP requests. Please try again after some time.',
      429,
      'OTP_RATE_LIMIT'
    );
  }

  const otp = generateOtpCode(6);
  const smsProvider = getSmsProvider();
  await smsProvider.sendOtpSms({
    mobileNumber,
    message: formatOtpMessage(otp, env.auth.otpExpirySeconds),
  });

  const created = await authRepository.createOtp({
    mobileNo: mobileNumber,
    otp,
    expirySeconds: env.auth.otpExpirySeconds,
    createdBy: account.UserID,
    purpose: 'LOGIN',
  });

  const serverTime = new Date();
  const expiresAt = created.ValidTo
    ? new Date(created.ValidTo)
    : new Date(serverTime.getTime() + env.auth.otpExpirySeconds * 1000);

  return {
    transactionId: String(created.OTPID),
    maskedMobile: maskMobile(mobileNumber),
    expiresIn: env.auth.otpExpirySeconds,
    resendAfter: env.auth.otpResendCooldownSeconds,
    expiresAt: expiresAt.toISOString(),
    serverTime: serverTime.toISOString(),
    ...(env.auth.testMode ? { testOtpHint: env.auth.testOtp } : {}),
  };
}

async function verifyActiveOtp({ mobileNumber, otp, purpose = 'LOGIN' }) {
  const latestOtp = await authRepository.getLatestActiveOtp(mobileNumber, purpose);
  const isTestOtpAccepted = env.auth.testMode && env.auth.testOtp && otp === env.auth.testOtp;

  if (!isTestOtpAccepted) {
    if (!latestOtp) {
      throw new AppError('Please request a new OTP.', 400, 'OTP_NOT_FOUND');
    }
    if (latestOtp.IsExpired) {
      await authRepository.deactivateOtp(latestOtp.OTPID);
      throw new AppError('The OTP has expired. Please request a new OTP.', 400, 'OTP_EXPIRED');
    }
    if (latestOtp.Attempts >= env.auth.otpMaxAttempts) {
      await authRepository.deactivateOtp(latestOtp.OTPID);
      throw new AppError(
        'Too many wrong attempts. Please request a new OTP.',
        429,
        'OTP_MAX_ATTEMPTS'
      );
    }
    if (latestOtp.OTP !== hashToken(otp)) {
      await authRepository.incrementOtpAttempts(latestOtp.OTPID);
      throw new AppError('Incorrect OTP. Please try again.', 400, 'OTP_INVALID');
    }
  }

  if (latestOtp) {
    await authRepository.markOtpUsed(latestOtp.OTPID);
  }
}

async function verifyOtp({ mobileNumber, otp, loginType, ipAddress, userAgent }) {
  const account = await authRepository.findActiveAccountByMobile(mobileNumber);
  if (!account) {
    throw new AppError('Please request a new OTP.', 401, 'OTP_USER_NOT_FOUND');
  }

  validateRoleAccess(account, loginType);

  await verifyActiveOtp({ mobileNumber, otp, purpose: 'LOGIN' });

  const sessionToken = generateSessionToken();
  const refreshToken = generateSessionToken();
  const sessionId = await authRepository.startUserSession({
    userId: account.UserID,
    sessionToken,
    refreshToken,
    ipAddress,
    userAgent,
    ttlHours: env.auth.sessionTokenTtlHours,
  });

  return buildAuthPayload(account, sessionToken, refreshToken, sessionId);
}

async function refreshSession({ refreshToken }) {
  const session = await authRepository.findActiveSessionByRefreshToken(refreshToken);
  if (!session) {
    throw new AppError('Refresh token is invalid or expired.', 401, 'REFRESH_TOKEN_INVALID');
  }

  const account = await authRepository.findAccountById(session.UserID);
  if (!account) {
    throw new AppError('Account is inactive or not found.', 401, 'ACCOUNT_INACTIVE');
  }

  const newSessionToken = generateSessionToken();
  const newRefreshToken = generateSessionToken();
  await authRepository.rotateSessionTokens({
    sessionId: session.SessionID,
    sessionToken: newSessionToken,
    refreshToken: newRefreshToken,
    ttlHours: env.auth.sessionTokenTtlHours,
  });

  return buildAuthPayload(account, newSessionToken, newRefreshToken, session.SessionID);
}

async function logout(userId, sessionToken) {
  await authRepository.endUserSession(userId, sessionToken);
}

module.exports = {
  issueOtp,
  verifyOtp,
  verifyActiveOtp,
  refreshSession,
  logout,
};
