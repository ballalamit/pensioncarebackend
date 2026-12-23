const AppError = require('../../core/errors/AppError');
const { encryptText } = require('../../core/utils/crypto.util');
const configRepository = require('../config/config.repository');
const configService = require('../config/config.service');
const notificationsService = require('../notifications/notifications.service');
const applicationsRepository = require('../applications/applications.repository');
const applicationsService = require('../applications/applications.service');
const adminRepository = require('./admin.repository');

async function getDashboard(yearQuery) {
  const windowInfo = await configService.getVerificationWindow();
  const year = yearQuery ? Number.parseInt(yearQuery, 10) : windowInfo.year;
  const stats = await adminRepository.getDashboardStats(year);
  return {
    year,
    verificationWindow: windowInfo,
    stats,
  };
}

async function listApplications(queryParams) {
  const page = Math.max(1, Number.parseInt(queryParams.page || '1', 10));
  const limit = Math.min(100, Math.max(1, Number.parseInt(queryParams.limit || '25', 10)));
  const year = queryParams.year ? Number.parseInt(queryParams.year, 10) : null;
  const rows = await adminRepository.listApplications({
    year: Number.isNaN(year) ? null : year,
    status: queryParams.status || null,
    search: queryParams.search || null,
    page,
    limit,
  });

  const total = rows.length > 0 ? rows[0].TotalCount : 0;
  return {
    items: rows.map(({ TotalCount, ...rest }) => rest),
    pagination: { page, limit, total },
  };
}

async function getApplicationDetail(user, applicationNumber) {
  return applicationsService.getApplicationDetails(user, applicationNumber);
}

async function reviewApplication(adminUser, applicationNumber, { decision, remarks }) {
  const updated = await adminRepository.reviewApplication({
    applicationNumber,
    decision,
    remarks,
    adminUserId: adminUser.userId,
  });
  if (!updated) {
    throw new AppError('Application not found.', 404, 'APPLICATION_NOT_FOUND');
  }
  if (updated.invalidState) {
    throw new AppError(
      `Application cannot be reviewed in state '${updated.currentStatus}' (Aadhaar: '${updated.aadhaarStatus}').`,
      409,
      'INVALID_APPLICATION_STATE'
    );
  }

  await applicationsRepository.recordStatusHistory({
    applicationId: applicationNumber,
    fromStatus: updated.previousStatus,
    toStatus: decision,
    stage: decision === 'APPROVED' ? 'COMPLETED' : 'REJECTED',
    remarks: remarks || `Application ${decision.toLowerCase()} by Admin`,
    changedById: adminUser.userId,
  });

  if (updated.empUserId) {
    await notificationsService.notify({
      recipientId: updated.empUserId,
      title: decision === 'APPROVED' ? 'Life Verification Approved' : 'Life Verification Rejected',
      message:
        decision === 'APPROVED'
          ? `Your annual life verification (${applicationNumber}) has been approved.`
          : `Your annual life verification (${applicationNumber}) was rejected. Reason: ${remarks}`,
      type: 'APPLICATION',
      referenceId: applicationNumber,
    });
  }

  return applicationsService.getApplicationDetails(adminUser, applicationNumber);
}

async function listChangeRequests(statusFilter) {
  return adminRepository.listChangeRequests(statusFilter || null);
}

async function reviewChangeRequest(adminUser, changeRequestId, { decision, rejectedReason }) {
  const result = await adminRepository.reviewChangeRequest({
    changeRequestId,
    decision,
    rejectedReason,
    adminUserId: adminUser.userId,
  });
  if (!result) {
    throw new AppError('Change request not found.', 404, 'CHANGE_REQUEST_NOT_FOUND');
  }

  if (result.empUserId) {
    await notificationsService.notify({
      recipientId: result.empUserId,
      title:
        decision === 'APPROVED'
          ? 'Mobile Number Change Approved'
          : 'Mobile Number Change Rejected',
      message:
        decision === 'APPROVED'
          ? `Your mobile number has been updated to ${result.newNumber}.`
          : `Your mobile number change request was rejected. Reason: ${rejectedReason}`,
      type: 'CHANGE_REQUEST',
      referenceId: String(changeRequestId),
    });
  }

  return { changeRequestId, status: decision };
}

async function listEmployees(queryParams) {
  const page = Math.max(1, Number.parseInt(queryParams.page || '1', 10));
  const limit = Math.min(100, Math.max(1, Number.parseInt(queryParams.limit || '25', 10)));
  const rows = await adminRepository.listEmployees({
    search: queryParams.search || null,
    page,
    limit,
  });
  const total = rows.length > 0 ? rows[0].TotalCount : 0;
  return {
    items: rows.map(({ TotalCount, ...rest }) => rest),
    pagination: { page, limit, total },
  };
}

async function upsertEmployee(adminUser, payload) {
  if (payload.dob && payload.retirementDate && new Date(payload.retirementDate) < new Date(payload.dob)) {
    throw new AppError(
      'Retirement date cannot be earlier than date of birth.',
      400,
      'INVALID_DATES'
    );
  }

  const res = await adminRepository.upsertEmployee({
    ...payload,
    aadhaarEncrypted: payload.aadhaar ? encryptText(payload.aadhaar) : null,
    panEncrypted: payload.pan ? encryptText(payload.pan) : null,
    userSessionId: adminUser.sessionId,
    adminUserId: adminUser.userId,
  });

  if (res.duplicate === 'mobileNumber') {
    throw new AppError('This mobile number is already registered.', 409, 'DUPLICATE_MOBILE');
  }
  if (res.lastAdmin) {
    throw new AppError(
      'At least one active Admin account is required.',
      409,
      'LAST_ADMIN_REQUIRED'
    );
  }
  if (res.duplicate) {
    throw new AppError('Employee ID already exists.', 409, 'DUPLICATE_EMPLOYEE_ID');
  }
  return res;
}

async function setEmployeeStatus(adminUser, employeeId, { isActive, inactiveReason }) {
  const res = await adminRepository.setEmployeeStatus({
    employeeId,
    isActive,
    inactiveReason: inactiveReason || null,
    adminUserId: adminUser.userId,
  });
  if (!res) {
    throw new AppError('Employee record not found.', 404, 'EMPLOYEE_NOT_FOUND');
  }
  return res;
}

async function listUsers() {
  const [users, groups] = await Promise.all([
    adminRepository.listUsers(),
    adminRepository.listUserGroups(),
  ]);
  return { users, groups };
}

async function saveUser(adminUser, payload) {
  const res = await adminRepository.saveUser({
    ...payload,
    adminUserId: adminUser.userId,
    sessionId: adminUser.sessionId,
  });
  if (res.lastAdmin) {
    throw new AppError(
      'At least one active Admin account is required.',
      409,
      'LAST_ADMIN_REQUIRED'
    );
  }
  if (res.duplicate) {
    throw new AppError('This mobile number is already used by another user.', 409, 'DUPLICATE_MOBILE');
  }
  return res;
}

async function updateWindowConfig(adminUser, payload) {
  if (payload.startMmDd !== undefined) {
    await configRepository.upsertConfig('VERIFICATION_WINDOW_START', payload.startMmDd, adminUser.userId);
  }
  if (payload.endMmDd !== undefined) {
    await configRepository.upsertConfig('VERIFICATION_WINDOW_END', payload.endMmDd, adminUser.userId);
  }
  if (payload.forceOpen !== undefined) {
    await configRepository.upsertConfig('FORCE_WINDOW_OPEN', String(payload.forceOpen), adminUser.userId);
  }
  if (payload.autoApproveAfterAadhaar !== undefined) {
    await configRepository.upsertConfig(
      'AUTO_APPROVE_AFTER_AADHAAR',
      String(payload.autoApproveAfterAadhaar),
      adminUser.userId
    );
  }
  if (payload.remarriageExemptAge !== undefined) {
    await configRepository.upsertConfig(
      'REMARRIAGE_EXEMPT_AGE',
      String(payload.remarriageExemptAge),
      adminUser.userId
    );
  }
  return configService.getVerificationWindow();
}

async function createAnnouncement(adminUser, payload) {
  const id = await adminRepository.createAnnouncement({
    ...payload,
    adminUserId: adminUser.userId,
  });
  return { announcementId: id };
}

async function deactivateAnnouncement(id) {
  await adminRepository.deactivateAnnouncement(id);
  return { deactivated: true };
}

async function createFaq(adminUser, payload) {
  const faqId = await adminRepository.createFaq({
    ...payload,
    adminUserId: adminUser.userId,
  });
  return { faqId };
}

async function updateFaq(faqId, payload) {
  await adminRepository.updateFaq(faqId, payload);
  return { faqId, updated: true };
}

async function deleteFaq(faqId) {
  await adminRepository.deleteFaq(faqId);
  return { faqId, deactivated: true };
}

module.exports = {
  getDashboard,
  listApplications,
  getApplicationDetail,
  reviewApplication,
  listChangeRequests,
  reviewChangeRequest,
  listEmployees,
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
