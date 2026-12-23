const asyncHandler = require('../../core/errors/asyncHandler');
const { sendSuccess } = require('../../core/utils/response.util');
const aadhaarService = require('./aadhaar.service');

const generateQr = asyncHandler(async (req, res) => {
  const data = await aadhaarService.generateQr(req.user, req.body);
  return sendSuccess(res, {
    statusCode: 201,
    message: 'Aadhaar QR session generated.',
    data,
  });
});

const regenerateQr = asyncHandler(async (req, res) => {
  const data = await aadhaarService.generateQr(req.user, req.body);
  return sendSuccess(res, {
    statusCode: 201,
    message: 'New Aadhaar QR session generated.',
    data,
  });
});

const checkStatus = asyncHandler(async (req, res) => {
  const data = await aadhaarService.checkStatus(req.user, req.params.transactionId, {
    simulate: req.query.simulate || null,
  });
  return sendSuccess(res, { data });
});

const handleCallback = asyncHandler(async (req, res) => {
  const data = await aadhaarService.handleProviderCallback(req.headers, req.rawBody, req.body);
  return sendSuccess(res, {
    message: 'Aadhaar verification status updated.',
    data,
  });
});

module.exports = {
  generateQr,
  regenerateQr,
  checkStatus,
  handleCallback,
};
