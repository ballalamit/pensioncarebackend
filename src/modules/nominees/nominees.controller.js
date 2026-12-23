const asyncHandler = require('../../core/errors/asyncHandler');
const { sendSuccess } = require('../../core/utils/response.util');
const nomineesService = require('./nominees.service');

const getMyNominee = asyncHandler(async (req, res) => {
  const data = await nomineesService.getMyNominee(req.user);
  return sendSuccess(res, { data });
});

const upsertMyNominee = asyncHandler(async (req, res) => {
  const data = await nomineesService.upsertMyNominee(req.user, req.body);
  return sendSuccess(res, {
    message: 'Nominee details saved and activated.',
    data,
  });
});

const deleteMyNominee = asyncHandler(async (req, res) => {
  const data = await nomineesService.deleteMyNominee(req.user);
  return sendSuccess(res, {
    message: 'Nominee removed successfully.',
    data,
  });
});

const getAdminEmployeeNominee = asyncHandler(async (req, res) => {
  const data = await nomineesService.getNomineeForAdmin(req.params.employeeId);
  return sendSuccess(res, { data });
});

const upsertAdminEmployeeNominee = asyncHandler(async (req, res) => {
  const data = await nomineesService.upsertNomineeForAdmin(
    req.user,
    req.params.employeeId,
    req.body
  );
  return sendSuccess(res, {
    message: 'Spouse nominee details saved and activated for employee.',
    data,
  });
});

const deleteAdminEmployeeNominee = asyncHandler(async (req, res) => {
  const data = await nomineesService.deleteNomineeForAdmin(req.params.employeeId);
  return sendSuccess(res, {
    message: 'Nominee removed successfully.',
    data,
  });
});

const transferToNominee = asyncHandler(async (req, res) => {
  const data = await nomineesService.transferPensionToNominee(
    req.user,
    req.params.employeeId,
    req.body
  );
  return sendSuccess(res, {
    message: 'Family pension transferred to nominee successfully.',
    data,
  });
});

module.exports = {
  getMyNominee,
  upsertMyNominee,
  deleteMyNominee,
  getAdminEmployeeNominee,
  upsertAdminEmployeeNominee,
  deleteAdminEmployeeNominee,
  transferToNominee,
};
