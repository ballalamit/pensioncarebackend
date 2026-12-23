const asyncHandler = require('../../core/errors/asyncHandler');
const { sendSuccess } = require('../../core/utils/response.util');
const applicationsService = require('./applications.service');

const getCurrentApplication = asyncHandler(async (req, res) => {
  const data = await applicationsService.getCurrentApplication(req.user);
  return sendSuccess(res, { data });
});

const getVerificationHistory = asyncHandler(async (req, res) => {
  const data = await applicationsService.getVerificationHistory(req.user);
  return sendSuccess(res, { data });
});

const getApplicationDetails = asyncHandler(async (req, res) => {
  const data = await applicationsService.getApplicationDetails(
    req.user,
    req.params.applicationNumber
  );
  return sendSuccess(res, { data });
});

const saveDraft = asyncHandler(async (req, res) => {
  const data = await applicationsService.saveApplicationForm(req.user, req.body, {
    isProceed: false,
  });
  return sendSuccess(res, {
    message: 'Application draft saved.',
    data,
  });
});

const confirmForm = asyncHandler(async (req, res) => {
  const data = await applicationsService.saveApplicationForm(req.user, req.body, {
    isProceed: true,
  });
  return sendSuccess(res, {
    message: 'Form validated and saved. Proceed to Aadhaar verification.',
    data,
  });
});

const submitApplication = asyncHandler(async (req, res) => {
  const data = await applicationsService.submitApplication(
    req.user,
    req.params.applicationNumber,
    req.body
  );
  return sendSuccess(res, {
    message: 'Life verification application submitted successfully.',
    data,
  });
});

module.exports = {
  getCurrentApplication,
  getVerificationHistory,
  getApplicationDetails,
  saveDraft,
  confirmForm,
  submitApplication,
};
