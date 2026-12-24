const env = require('../../config/env');
const AppError = require('../../core/errors/AppError');
const {
  decryptText,
  generateOtpCode,
  maskAadhaar,
  maskMobile,
} = require('../../core/utils/crypto.util');
const { calculateAge, formatDisplayDate } = require('../../core/utils/date.util');
const authRepository = require('../auth/auth.repository');
const authService = require('../auth/auth.service');
const { getSmsProvider, formatOtpMessage } = require('../auth/sms/smsProvider.factory');
const configService = require('../config/config.service');
const { checkNomineeEligibility } = require('../nominees/nominees.service');
const pensionerRepository = require('./pensioner.repository');

function formatProfileResponse(bundle, settings, user) {
  const emp = bundle.employee;
  const bank = bundle.bank;
  const addr = bundle.address;

  const rawAadhaar = decryptText(emp.aadhaar_encrypted);
  const rawPan = decryptText(emp.pan_encrypted);
  const rawAccount = bank ? decryptText(bank.account_number_encrypted) : null;
  const age = calculateAge(emp.dob);
  const isRemarriageExempt =
    age !== null && age >= (settings ? settings.remarriageExemptAge : 60);
  const eligibility = checkNomineeEligibility({
    dob: emp.dob,
    isMarriedAfter60: emp.is_married_after_60,
    marriageDate: emp.marriage_date,
    hasRemarriageDeclaration: emp.has_remarriage_declaration,
  });

  return {
    name: emp.employee_name,
    employeeId: emp.employee_Id,
    role: 'Pensioner (Retired)',
    mobileNumber: emp.mobile_number || user.mobileNo,
    email: emp.email || '',
    dateOfBirth: formatDisplayDate(emp.dob),
    dobIso: emp.dob || null,
    age,
    isRemarriageExempt,
    isMarriedAfter60: Boolean(emp.is_married_after_60),
    marriageDate: emp.marriage_date || null,
    nomineeEligible: eligibility.eligible,
    nomineeIneligibleReason: eligibility.reason,
    gender: emp.gender || '',
    maskedAadhaar: maskAadhaar(rawAadhaar),
    panNumber: rawPan || '',
    department: emp.department || 'MMRDA',
    designation: emp.designation || '',
    retirementDate: formatDisplayDate(emp.retirement_date),
    retirementDateIso: emp.retirement_date || null,
    pensionType: emp.pension_type || '',
    accountStatus: emp.status || 'Active',
    bank: bank
      ? {
          accountHolderName: bank.account_holder_name || emp.employee_name,
          accountNumberMasked: rawAccount || '',
          accountNumber: rawAccount || '',
          bankName: bank.bank_name || '',
          branchName: bank.branch_name || '',
          ifscCode: bank.ifsc_code || '',
          accountType: bank.account_type || 'Savings',
        }
      : null,
    address: addr
      ? {
          state: addr.state || '',
          city: addr.city || '',
          address: addr.address || '',
          pincode: addr.pincode || '',
        }
      : null,
  };
}

function mapCurrentApplicationSummary(app, year) {
  if (!app) {
    return {
      applicationReference: '',
      year,
      status: 'NOT_STARTED',
      hasApplication: false,
      submittedAt: null,
      updatedAt: null,
      approvedAt: null,
      remarks: '',
    };
  }

  return {
    id: app.Id,
    applicationReference: app.APPLICATION_ID,
    year: app.verification_year || year,
    status: app.application_status || 'DRAFT',
    currentStage: app.current_stage || app.application_status || 'DRAFT',
    hasApplication: true,
    submittedAt: app.submitted_at || app.application_date || null,
    updatedAt: app.updated_at || app.createdOn || null,
    approvedAt: app.application_approved_date || null,
    remarks: app.rejection_reason || '',
  };
}

async function getDashboard(user) {
  if (!user.employeeId) {
    throw new AppError('No employee profile linked to this user.', 404, 'EMPLOYEE_NOT_LINKED');
  }

  const [bundle, windowInfo, announcements, settings] = await Promise.all([
    pensionerRepository.getEmployeeBundleByEmployeeId(user.employeeId),
    configService.getVerificationWindow(),
    configService.getAnnouncements(),
    configService.getSystemSettings(),
  ]);

  if (!bundle) {
    throw new AppError('Employee record not found.', 404, 'EMPLOYEE_NOT_FOUND');
  }

  const currentApp = await pensionerRepository.getApplicationForYear(
    user.employeeId,
    windowInfo.year,
    user.userId
  );

  return {
    profile: {
      name: bundle.employee.employee_name,
      employeeId: bundle.employee.employee_Id,
      mobileNumber: bundle.employee.mobile_number || user.mobileNo,
      accountStatus: bundle.employee.status || 'Active',
    },
    currentApplication: mapCurrentApplicationSummary(currentApp, windowInfo.year),
    verificationWindow: windowInfo,
    announcements,
    support: {
      phone: settings.supportPhone,
      email: settings.supportEmail,
    },
  };
}

async function getProfile(user) {
  if (!user.employeeId) {
    throw new AppError('No employee profile linked to this user.', 404, 'EMPLOYEE_NOT_LINKED');
  }
  const [bundle, settings] = await Promise.all([
    pensionerRepository.getEmployeeBundleByEmployeeId(user.employeeId),
    configService.getSystemSettings(),
  ]);
  if (!bundle) {
    throw new AppError('Employee record not found.', 404, 'EMPLOYEE_NOT_FOUND');
  }
  return formatProfileResponse(bundle, settings, user);
}

async function updateProfile(user, payload) {
  if (!user.employeeId) {
    throw new AppError('No employee profile linked to this user.', 404, 'EMPLOYEE_NOT_LINKED');
  }
  const updatedId = await pensionerRepository.updateEmployeeProfile(
    user.employeeId,
    payload,
    user.sessionId
  );
  if (!updatedId) {
    throw new AppError('Employee record not found.', 404, 'EMPLOYEE_NOT_FOUND');
  }
  return getProfile(user);
}

async function sendChangeMobileOtp(user, newMobileNumber) {
  if (newMobileNumber === user.mobileNo) {
    throw new AppError(
      'New mobile number must be different from your current mobile number.',
      400,
      'SAME_MOBILE_NUMBER'
    );
  }
  const used = await authRepository.isMobileRegistered(newMobileNumber, {
    excludeUserId: user.userId,
  });
  if (used) {
    throw new AppError(
      'This mobile number is already registered with another user.',
      409,
      'MOBILE_ALREADY_IN_USE'
    );
  }
  const pendingDup = await pensionerRepository.hasConflictingPendingMobileRequest(newMobileNumber);
  if (pendingDup) {
    throw new AppError(
      'A pending mobile number change request already exists for this number.',
      409,
      'PENDING_CHANGE_REQUEST_EXISTS'
    );
  }

  const recentCount = await authRepository.countRecentOtps(newMobileNumber, 1);
  if (recentCount >= env.auth.otpHourlyLimit) {
    throw new AppError('Too many OTP requests. Please try again later.', 429, 'OTP_RATE_LIMIT');
  }

  const otp = generateOtpCode(6);
  const smsProvider = getSmsProvider();
  await smsProvider.sendOtpSms({
    mobileNumber: newMobileNumber,
    message: formatOtpMessage(otp, env.auth.otpExpirySeconds),
  });

  const otpId = await authRepository.createOtp({
    mobileNo: newMobileNumber,
    otp,
    expirySeconds: env.auth.otpExpirySeconds,
    createdBy: user.userId,
    purpose: 'CHANGE_MOBILE',
  });

  return {
    transactionId: String(otpId.OTPID || otpId),
    maskedMobile: maskMobile(newMobileNumber),
    expiresIn: env.auth.otpExpirySeconds,
    ...(env.auth.testMode ? { testOtpHint: env.auth.testOtp } : {}),
  };
}

async function verifyAndSubmitMobileChange(user, { newMobileNumber, otp }) {
  const used = await authRepository.isMobileRegistered(newMobileNumber, {
    excludeUserId: user.userId,
  });
  if (used) {
    throw new AppError(
      'This mobile number is already registered with another user.',
      409,
      'MOBILE_ALREADY_IN_USE'
    );
  }
  const pendingDup = await pensionerRepository.hasConflictingPendingMobileRequest(newMobileNumber);
  if (pendingDup) {
    throw new AppError(
      'A pending mobile number change request already exists for this number.',
      409,
      'PENDING_CHANGE_REQUEST_EXISTS'
    );
  }

  await authService.verifyActiveOtp({
    mobileNumber: newMobileNumber,
    otp,
    purpose: 'CHANGE_MOBILE',
  });

  const bundle = user.employeeId
    ? await pensionerRepository.getEmployeeBundleByEmployeeId(user.employeeId)
    : null;

  const requestId = await pensionerRepository.createMobileChangeRequest({
    oldNumber: user.mobileNo,
    newNumber: newMobileNumber,
    aadhaarEncrypted: bundle && bundle.employee ? bundle.employee.aadhaar_encrypted : '',
    empId: user.employeeId || String(user.userId),
    empName: (bundle && bundle.employee && bundle.employee.employee_name) || user.fullName,
    userSessionId: user.sessionId,
  });

  return {
    changeRequestId: requestId,
    status: 'PENDING_ADMIN_APPROVAL',
    oldNumber: user.mobileNo,
    newNumber: newMobileNumber,
  };
}

async function getMobileChangeRequests(user) {
  return pensionerRepository.listMobileChangeRequestsByEmpId(user.employeeId || String(user.userId));
}

module.exports = {
  getDashboard,
  getProfile,
  updateProfile,
  sendChangeMobileOtp,
  verifyAndSubmitMobileChange,
  getMobileChangeRequests,
  formatProfileResponse,
};
