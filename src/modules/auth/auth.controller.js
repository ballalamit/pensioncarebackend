const asyncHandler = require('../../core/errors/asyncHandler');
const { sendSuccess } = require('../../core/utils/response.util');
const authService = require('./auth.service');

const sendOtp = asyncHandler(async (req, res) => {
  const result = await authService.issueOtp(req.body);
  return sendSuccess(res, {
    message: 'OTP sent successfully.',
    data: result,
  });
});

const resendOtp = asyncHandler(async (req, res) => {
  const result = await authService.issueOtp(req.body);
  return sendSuccess(res, {
    message: 'A new OTP has been sent.',
    data: result,
  });
});

const verifyOtp = asyncHandler(async (req, res) => {
  const result = await authService.verifyOtp({
    ...req.body,
    ipAddress: req.ip,
    userAgent: req.get('user-agent') || '',
  });
  return sendSuccess(res, {
    message: 'OTP verified successfully.',
    data: result,
  });
});

const validateSession = asyncHandler(async (req, res) => {
  return sendSuccess(res, {
    message: 'Session is valid.',
    data: {
      isValid: true,
      user: req.user,
    },
  });
});

const refresh = asyncHandler(async (req, res) => {
  const result = await authService.refreshSession(req.body);
  return sendSuccess(res, {
    message: 'Session refreshed successfully.',
    data: result,
  });
});

const logout = asyncHandler(async (req, res) => {
  await authService.logout(req.user.userId, req.sessionToken);
  return sendSuccess(res, {
    message: 'Logged out successfully.',
  });
});

module.exports = {
  sendOtp,
  resendOtp,
  verifyOtp,
  validateSession,
  refresh,
  logout,
};
