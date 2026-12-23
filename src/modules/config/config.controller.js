const asyncHandler = require('../../core/errors/asyncHandler');
const { sendSuccess } = require('../../core/utils/response.util');
const configService = require('./config.service');

const getVerificationWindow = asyncHandler(async (req, res) => {
  const windowInfo = await configService.getVerificationWindow();
  return sendSuccess(res, { data: windowInfo });
});

const getAnnouncements = asyncHandler(async (req, res) => {
  const announcements = await configService.getAnnouncements();
  return sendSuccess(res, { data: announcements });
});

const getSupportInfo = asyncHandler(async (req, res) => {
  const support = await configService.getSupportInfo();
  return sendSuccess(res, { data: support });
});

const getStates = asyncHandler(async (req, res) => {
  const states = await configService.getStates();
  return sendSuccess(res, { data: states });
});

const getCities = asyncHandler(async (req, res) => {
  const stateId = req.query.stateId ? Number.parseInt(req.query.stateId, 10) : null;
  const cities = await configService.getCities(Number.isNaN(stateId) ? null : stateId);
  return sendSuccess(res, { data: cities });
});

const getFaqs = asyncHandler(async (req, res) => {
  const faqs = await configService.getFaqs();
  return sendSuccess(res, { data: faqs });
});

module.exports = {
  getVerificationWindow,
  getAnnouncements,
  getSupportInfo,
  getStates,
  getCities,
  getFaqs,
};
