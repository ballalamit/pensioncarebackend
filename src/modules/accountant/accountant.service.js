const AppError = require('../../core/errors/AppError');
const { decryptText, maskAccountNumber } = require('../../core/utils/crypto.util');
const { formatDisplayDate } = require('../../core/utils/date.util');
const configService = require('../config/config.service');
const applicationsRepository = require('../applications/applications.repository');
const notificationsService = require('../notifications/notifications.service');
const accountantRepository = require('./accountant.repository');

function escapeCsvCell(value) {
  let str = value === null || value === undefined ? '' : String(value);
  if (/^[=+\-@]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

async function getDashboard(yearQuery) {
  const windowInfo = await configService.getVerificationWindow();
  const year = yearQuery ? Number.parseInt(yearQuery, 10) : windowInfo.year;
  const stats = await accountantRepository.getAccountantDashboard(year);
  return {
    year,
    stats,
  };
}

async function listRecords(queryParams, { unpaged = false } = {}) {
  const windowInfo = await configService.getVerificationWindow();
  const year = queryParams.year ? Number.parseInt(queryParams.year, 10) : windowInfo.year;
  const page = Math.max(1, Number.parseInt(queryParams.page || '1', 10));
  const limit = unpaged ? null : Math.min(200, Math.max(1, Number.parseInt(queryParams.limit || '50', 10)));
  const status = queryParams.status === 'ALL' ? null : queryParams.status || 'APPROVED';

  const rows = await accountantRepository.listPensionClearanceRecords({
    year,
    status,
    search: queryParams.search || null,
    page,
    limit,
  });

  const total = rows.length > 0 ? rows[0].TotalCount : 0;
  const items = rows.map((r) => {
    const rawAcc = decryptText(r.account_number_encrypted);
    return {
      applicationNumber: r.APPLICATION_ID,
      verificationYear: r.verification_year,
      status: r.application_status,
      accountantStatus: r.accountant_status || null,
      accountantReviewedOn: formatDisplayDate(r.accountant_reviewed_on),
      accountantRemarks: r.accountant_remarks || '',
      aadhaarStatus: r.aadhaar_verification_status,
      aadhaarVerifiedDate: formatDisplayDate(r.verification_date),
      approvedDate: formatDisplayDate(r.application_approved_date),
      employeeId: r.employee_Id,
      employeeName: r.employee_name,
      mobileNumber: r.mobile_number || '',
      department: r.department || '',
      designation: r.designation || '',
      pensionType: r.pension_type || '',
      reEmployed: Boolean(r.employment_status),
      organizationName: r.organization_name || '',
      salaryDetails: r.salary_details || '',
      remarried: Boolean(r.remarriage_status),
      remarriageDate: r.remarriage_date || null,
      bank: {
        accountHolderName: r.account_holder_name || '',
        bankName: r.bank_name || '',
        branchName: r.branch_name || '',
        accountNumberMasked: maskAccountNumber(rawAcc),
        ifscCode: r.ifsc_code || '',
        accountType: r.account_type || 'Savings',
      },
    };
  });

  return {
    items,
    pagination: { page, limit, total },
  };
}

async function exportRecordsCsv(queryParams) {
  const { items } = await listRecords(queryParams, { unpaged: true });
  const headers = [
    'Application No',
    'Year',
    'Employee ID',
    'Employee Name',
    'Department',
    'Pension Type',
    'Status',
    'Approved Date',
    'Re-Employed',
    'Remarried',
    'Bank Name',
    'Branch',
    'IFSC',
    'Account Holder',
    'Account Number (Masked)',
  ];

  const lines = [headers.map(escapeCsvCell).join(',')];
  for (const item of items) {
    lines.push(
      [
        item.applicationNumber,
        item.verificationYear,
        item.employeeId,
        item.employeeName,
        item.department,
        item.pensionType,
        item.status,
        item.approvedDate,
        item.reEmployed ? 'Yes' : 'No',
        item.remarried ? 'Yes' : 'No',
        item.bank.bankName,
        item.bank.branchName,
        item.bank.ifscCode,
        item.bank.accountHolderName,
        item.bank.accountNumberMasked,
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }
  return lines.join('\r\n');
}

async function recordClearance(accountantUser, applicationNumber, { decision, remarks }) {
  const updated = await accountantRepository.updateAccountantClearance({
    applicationNumber,
    decision,
    remarks,
    accountantUserId: accountantUser.userId,
  });
  if (!updated) {
    throw new AppError('Application not found.', 404, 'APPLICATION_NOT_FOUND');
  }
  if (updated.notApproved) {
    throw new AppError(
      `Accountant clearance requires an APPROVED application (current status: '${updated.currentStatus}').`,
      409,
      'APPLICATION_NOT_APPROVED'
    );
  }

  await applicationsRepository.recordStatusHistory({
    applicationId: applicationNumber,
    fromStatus: updated.applicationStatus,
    toStatus: updated.applicationStatus,
    stage: `ACCOUNTANT_${decision}`,
    remarks: remarks || `Accountant marked payroll clearance as ${decision}`,
    changedById: accountantUser.userId,
  });

  if (updated.empUserId && decision === 'ON_HOLD') {
    await notificationsService.notify({
      recipientId: updated.empUserId,
      title: 'Pension Clearance On Hold',
      message: `Your application (${applicationNumber}) was placed on hold by Accounts. Remarks: ${remarks || 'Contact support'}`,
      type: 'ACCOUNTANT',
      referenceId: applicationNumber,
    });
  }

  return { applicationNumber, accountantStatus: decision, remarks: remarks || '' };
}

module.exports = {
  getDashboard,
  listRecords,
  exportRecordsCsv,
  recordClearance,
};
