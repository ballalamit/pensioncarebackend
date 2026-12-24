const asyncHandler = require('../../core/errors/asyncHandler');
const { sendSuccess } = require('../../core/utils/response.util');
const adminService = require('./admin.service');

const getDashboard = asyncHandler(async (req, res) => {
  const data = await adminService.getDashboard(req.query.year);
  return sendSuccess(res, { data });
});

const listApplications = asyncHandler(async (req, res) => {
  const data = await adminService.listApplications(req.query);
  return sendSuccess(res, { data: data.items, meta: data.pagination });
});

const getApplicationDetail = asyncHandler(async (req, res) => {
  const data = await adminService.getApplicationDetail(
    req.user,
    req.params.applicationNumber
  );
  return sendSuccess(res, { data });
});

const reviewApplication = asyncHandler(async (req, res) => {
  const data = await adminService.reviewApplication(
    req.user,
    req.params.applicationNumber,
    req.body
  );
  return sendSuccess(res, {
    message: `Application ${req.body.decision.toLowerCase()} successfully.`,
    data,
  });
});

const listChangeRequests = asyncHandler(async (req, res) => {
  const data = await adminService.listChangeRequests(req.query.status);
  return sendSuccess(res, { data });
});

const reviewChangeRequest = asyncHandler(async (req, res) => {
  const id = Number.parseInt(req.params.id, 10);
  const data = await adminService.reviewChangeRequest(req.user, id, req.body);
  return sendSuccess(res, {
    message: `Change request ${req.body.decision.toLowerCase()} successfully.`,
    data,
  });
});

const listEmployees = asyncHandler(async (req, res) => {
  const data = await adminService.listEmployees(req.query);
  return sendSuccess(res, { data: data.items, meta: data.pagination });
});

const getEmployeeDetail = asyncHandler(async (req, res) => {
  const data = await adminService.getEmployeeDetail(req.params.employeeId);
  return sendSuccess(res, { data });
});

const upsertEmployee = asyncHandler(async (req, res) => {
  const data = await adminService.upsertEmployee(req.user, req.body);
  return sendSuccess(res, {
    statusCode: req.body.id ? 200 : 201,
    message: 'Employee saved successfully.',
    data,
  });
});

const setEmployeeStatus = asyncHandler(async (req, res) => {
  const data = await adminService.setEmployeeStatus(
    req.user,
    req.params.employeeId,
    req.body
  );
  return sendSuccess(res, {
    message: req.body.isActive
      ? 'Pensioner account enabled.'
      : 'Pensioner account temporarily disabled.',
    data,
  });
});

const listUsers = asyncHandler(async (req, res) => {
  const data = await adminService.listUsers();
  return sendSuccess(res, { data });
});

const saveUser = asyncHandler(async (req, res) => {
  const data = await adminService.saveUser(req.user, req.body);
  return sendSuccess(res, {
    statusCode: req.body.targetUserId ? 200 : 201,
    message: 'User saved successfully.',
    data,
  });
});

const updateWindowConfig = asyncHandler(async (req, res) => {
  const data = await adminService.updateWindowConfig(req.user, req.body);
  return sendSuccess(res, {
    message: 'Verification window configuration updated.',
    data,
  });
});

const createAnnouncement = asyncHandler(async (req, res) => {
  const data = await adminService.createAnnouncement(req.user, req.body);
  return sendSuccess(res, {
    statusCode: 201,
    message: 'Announcement created.',
    data,
  });
});

const deactivateAnnouncement = asyncHandler(async (req, res) => {
  const id = Number.parseInt(req.params.id, 10);
  const data = await adminService.deactivateAnnouncement(id);
  return sendSuccess(res, {
    message: 'Announcement deactivated.',
    data,
  });
});

const createFaq = asyncHandler(async (req, res) => {
  const data = await adminService.createFaq(req.user, req.body);
  return sendSuccess(res, { statusCode: 201, message: 'FAQ created.', data });
});

const updateFaq = asyncHandler(async (req, res) => {
  const id = Number.parseInt(req.params.id, 10);
  const data = await adminService.updateFaq(id, req.body);
  return sendSuccess(res, { message: 'FAQ updated.', data });
});

const deleteFaq = asyncHandler(async (req, res) => {
  const id = Number.parseInt(req.params.id, 10);
  const data = await adminService.deleteFaq(id);
  return sendSuccess(res, { message: 'FAQ deactivated.', data });
});

module.exports = {
  getDashboard,
  listApplications,
  getApplicationDetail,
  reviewApplication,
  listChangeRequests,
  reviewChangeRequest,
  listEmployees,
  getEmployeeDetail,
  upsertEmployee,
  setEmployeeStatus,
  listUsers,
  saveUser,
  updateWindowConfig,
  createAnnouncement,
  deactivateAnnouncement,
  createFaq,
  updateFaq,
  deleteFaq,
};
