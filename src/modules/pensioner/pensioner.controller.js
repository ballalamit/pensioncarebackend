const asyncHandler = require('../../core/errors/asyncHandler');
const { sendSuccess } = require('../../core/utils/response.util');
const pensionerService = require('./pensioner.service');

const getDashboard = asyncHandler(async (req, res) => {
  const data = await pensionerService.getDashboard(req.user);
  return sendSuccess(res, { data });
});

const getProfile = asyncHandler(async (req, res) => {
  const data = await pensionerService.getProfile(req.user);
  return sendSuccess(res, { data });
});

const updateProfile = asyncHandler(async (req, res) => {
  const data = await pensionerService.updateProfile(req.user, req.body);
  return sendSuccess(res, {
    message: 'Profile updated successfully.',
    data,
  });
});

const sendChangeMobileOtp = asyncHandler(async (req, res) => {
  const data = await pensionerService.sendChangeMobileOtp(
    req.user,
    req.body.newMobileNumber
  );
  return sendSuccess(res, {
    message: 'OTP sent to new mobile number.',
    data,
  });
});

const verifyChangeMobile = asyncHandler(async (req, res) => {
  const data = await pensionerService.verifyAndSubmitMobileChange(req.user, req.body);
  return sendSuccess(res, {
    statusCode: 201,
    message: 'Mobile number change request submitted for approval.',
    data,
  });
});

const getChangeMobileRequests = asyncHandler(async (req, res) => {
  const data = await pensionerService.getMobileChangeRequests(req.user);
  return sendSuccess(res, { data });
});

module.exports = {
  getDashboard,
  getProfile,
  updateProfile,
  sendChangeMobileOtp,
  verifyChangeMobile,
  getChangeMobileRequests,
};
