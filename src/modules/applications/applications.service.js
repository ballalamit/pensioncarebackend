const AppError = require('../../core/errors/AppError');
const { encryptText, decryptText, maskAadhaar } = require('../../core/utils/crypto.util');
const { calculateAge, formatDisplayDate } = require('../../core/utils/date.util');
const configService = require('../config/config.service');
const notificationsService = require('../notifications/notifications.service');
const pensionerRepository = require('../pensioner/pensioner.repository');
const applicationsRepository = require('./applications.repository');

const LOCKED_STATUSES = ['PENDING_APPROVAL', 'APPROVED'];

function mapApplicationDto(row, bankRow = null) {
  if (!row) return null;
  const rawAcc = bankRow ? decryptText(bankRow.account_number_encrypted) : null;
  return {
    id: row.Id,
    applicationNumber: row.APPLICATION_ID,
    verificationYear: row.verification_year,
    applicationType: row.application_type || 'Annual Life Verification',
    submittedDate: formatDisplayDate(row.submitted_at || row.application_date),
    aadhaarVerifiedDate: formatDisplayDate(row.aadhaar_verified_at || row.verification_date),
    aadhaarVerifiedAt: row.aadhaar_verified_at || null,
    approvedDate: formatDisplayDate(row.application_approved_date),
    status: row.application_status || 'DRAFT',
    currentStage: row.current_stage || row.application_status || 'DRAFT',
    aadhaarVerificationStatus: row.aadhaar_verification_status || 'PENDING',
    aadhaarTransactionId: row.aadhaar_transaction_id || '',
    aadhaarUnverifiedReason: row.aadhaar_unverified_reason || '',
    rejectionReason: row.rejection_reason || '',
    accountantStatus: row.accountant_status || null,
    accountantRemarks: row.accountant_remarks || '',
    employmentStatus: Boolean(row.employment_status),
    employmentDetails: row.employment_status
      ? {
          organizationName: row.organization_name || '',
          organizationAddress: row.organization_address || '',
          appointmentDate: row.new_Company_appointment_date || null,
          salaryDetails: row.salary_details || '',
        }
      : null,
    remarriageStatus: Boolean(row.remarriage_status),
    remarriageDate: row.remarriage_date || null,
    isRemarriageExempt: Boolean(row.is_remarriage_exempt),
    declarationAccepted: Boolean(row.certificate_declaration),
    place: row.place || '',
    declarationDate: row.declaration_date || null,
    bank: bankRow
      ? {
          accountHolderName: bankRow.account_holder_name || '',
          accountNumber: rawAcc || '',
          accountNumberMasked: rawAcc || '',
          bankName: bankRow.bank_name || '',
          branchName: bankRow.branch_name || '',
          ifscCode: bankRow.ifsc_code || '',
          accountType: bankRow.account_type || 'Savings',
        }
      : null,
  };
}

async function getCurrentApplication(user) {
  if (!user.employeeId) {
    throw new AppError('No employee profile linked to this user.', 404, 'EMPLOYEE_NOT_LINKED');
  }
  const windowInfo = await configService.getVerificationWindow();
  const [app, bundle] = await Promise.all([
    applicationsRepository.getCurrentYearApplication(user.employeeId, windowInfo.year, user.userId),
    pensionerRepository.getEmployeeBundleByEmployeeId(user.employeeId),
  ]);

  if (!app) return null;
  return mapApplicationDto(app, bundle ? bundle.bank : null);
}

async function getVerificationHistory(user) {
  if (!user.employeeId) {
    throw new AppError('No employee profile linked to this user.', 404, 'EMPLOYEE_NOT_LINKED');
  }
  const windowInfo = await configService.getVerificationWindow();
  const rows = await applicationsRepository.getVerificationHistory(
    user.employeeId,
    windowInfo.year,
    user.userId
  );

  return rows.map((r) => ({
    year: r.verification_year,
    applicationNumber: r.APPLICATION_ID,
    submittedDate: formatDisplayDate(r.submitted_at || r.application_date),
    approvedDate: formatDisplayDate(r.application_approved_date),
    status: r.application_status || 'DRAFT',
  }));
}

async function getApplicationDetails(user, applicationNumber) {
  const row = await applicationsRepository.getApplicationByNumber(applicationNumber);
  if (!row) {
    throw new AppError('Application not found.', 404, 'APPLICATION_NOT_FOUND');
  }
  if (
    user.roleCode === 'USER' &&
    (row.employee_id !== user.employeeId ||
      (row.applicant_user_id && row.applicant_user_id !== user.userId))
  ) {
    throw new AppError('Forbidden.', 403, 'FORBIDDEN');
  }
  const [bundle, history] = await Promise.all([
    pensionerRepository.getEmployeeBundleByEmployeeId(row.employee_id),
    applicationsRepository.getStatusHistory(applicationNumber),
  ]);
  return {
    ...mapApplicationDto(row, bundle ? bundle.bank : null),
    timelineHistory: history,
  };
}

async function saveApplicationForm(user, payload, { isProceed = false } = {}) {
  if (!user.employeeId) {
    throw new AppError('No employee profile linked to this user.', 404, 'EMPLOYEE_NOT_LINKED');
  }

  const [bundle, windowInfo, settings] = await Promise.all([
    pensionerRepository.getEmployeeBundleByEmployeeId(user.employeeId),
    configService.getVerificationWindow(),
    configService.getSystemSettings(),
  ]);

  if (!bundle) {
    throw new AppError('Employee record not found.', 404, 'EMPLOYEE_NOT_FOUND');
  }

  const existing = await applicationsRepository.getCurrentYearApplication(
    user.employeeId,
    windowInfo.year,
    user.userId
  );
  if (existing && LOCKED_STATUSES.includes(String(existing.application_status).toUpperCase())) {
    throw new AppError(
      `Application for ${windowInfo.year} is already ${existing.application_status} and cannot be edited.`,
      409,
      'APPLICATION_LOCKED'
    );
  }

  const age = calculateAge(bundle.employee.dob);
  const isRemarriageExempt = age !== null && age >= settings.remarriageExemptAge;

  if (isProceed && !isRemarriageExempt && !payload.remarriageOption) {
    throw new AppError('Remarriage declaration is required.', 400, 'VALIDATION_ERROR');
  }

  const bankAccEnc =
    payload.bank && payload.bank.accountNumber
      ? encryptText(payload.bank.accountNumber)
      : null;

  const employmentStatus =
    payload.employmentOption !== undefined && payload.employmentOption !== null
      ? payload.employmentOption === 'yes'
        ? 1
        : 0
      : null;

  const remarriageStatus = isRemarriageExempt
    ? 0
    : payload.remarriageOption !== undefined && payload.remarriageOption !== null
      ? payload.remarriageOption === 'yes'
        ? 1
        : 0
      : null;

  const applicationNumber = await applicationsRepository.upsertDraftApplication({
    employeeId: user.employeeId,
    empNumericId: bundle.employee.Id,
    applicantUserId: user.userId,
    year: windowInfo.year,
    bank: payload.bank,
    bankAccountEncrypted: bankAccEnc,
    employmentStatus,
    employmentDetails: payload.employmentDetails,
    remarriageStatus,
    remarriageDate: remarriageStatus === 1 ? payload.remarriageDate : null,
    isRemarriageExempt,
    certificateDeclaration: payload.declarationAccepted,
    place: payload.place,
    declarationDate: payload.declarationDate || new Date().toISOString().slice(0, 10),
    userSessionId: user.sessionId,
    createdBy: user.employeeId,
  });

  const saved = await applicationsRepository.getApplicationByNumber(applicationNumber);
  await applicationsRepository.recordStatusHistory({
    applicationId: applicationNumber,
    fromStatus: existing ? existing.application_status : null,
    toStatus: saved ? saved.application_status : 'DRAFT',
    stage: isProceed ? 'FORM_CONFIRMED' : 'DRAFT',
    remarks: isProceed ? 'Form confirmed for Aadhaar verification' : 'Draft saved',
    changedById: user.userId,
  });
  const updatedBundle = await pensionerRepository.getEmployeeBundleByEmployeeId(user.employeeId);
  return mapApplicationDto(saved, updatedBundle ? updatedBundle.bank : null);
}

async function submitApplication(user, applicationNumber, payload = {}) {
  const row = await applicationsRepository.getApplicationByNumber(applicationNumber);
  if (!row) {
    throw new AppError('Application not found.', 404, 'APPLICATION_NOT_FOUND');
  }
  if (
    row.employee_id !== user.employeeId ||
    (row.applicant_user_id && row.applicant_user_id !== user.userId)
  ) {
    throw new AppError('Forbidden.', 403, 'FORBIDDEN');
  }
  if (LOCKED_STATUSES.includes(String(row.application_status).toUpperCase())) {
    throw new AppError(
      `Application is already ${row.application_status}.`,
      409,
      'APPLICATION_ALREADY_SUBMITTED'
    );
  }
  if (!row.certificate_declaration) {
    throw new AppError(
      'Life certificate declaration must be accepted before submission.',
      400,
      'DECLARATION_REQUIRED'
    );
  }

  const isAadhaarVerified = String(row.aadhaar_verification_status).toUpperCase() === 'VERIFIED';
  const unverifiedReason =
    payload && payload.aadhaarUnverifiedReason
      ? String(payload.aadhaarUnverifiedReason).trim()
      : '';

  if (!isAadhaarVerified && unverifiedReason.length < 5) {
    throw new AppError(
      'Please complete Aadhaar verification or mention the Aadhaar issue (at least 5 characters) to submit for Admin approval.',
      400,
      'AADHAAR_ISSUE_REASON_REQUIRED'
    );
  }

  const settings = await configService.getSystemSettings();
  const autoApprove =
    isAadhaarVerified &&
    settings.autoApproveAfterAadhaar &&
    !row.employment_status &&
    !row.remarriage_status;
  const nextStatus = autoApprove ? 'APPROVED' : 'PENDING_APPROVAL';
  const nextStage = autoApprove ? 'COMPLETED' : 'ADMIN_REVIEW';

  await applicationsRepository.markApplicationSubmitted({
    applicationNumber,
    nextStatus,
    nextStage,
    aadhaarUnverifiedReason: isAadhaarVerified ? null : unverifiedReason,
  });

  await applicationsRepository.recordStatusHistory({
    applicationId: applicationNumber,
    fromStatus: row.application_status,
    toStatus: nextStatus,
    stage: nextStage,
    remarks: autoApprove
      ? 'Auto-approved after Aadhaar verification'
      : isAadhaarVerified
        ? 'Submitted for Admin review'
        : `Submitted without Aadhaar verification — Issue: ${unverifiedReason}`,
    changedById: user.userId,
  });

  await notificationsService.notify({
    recipientId: user.userId,
    title: autoApprove ? 'Life Verification Approved' : 'Application Submitted',
    message: autoApprove
      ? `Your annual life verification (${applicationNumber}) has been approved.`
      : `Your annual life verification (${applicationNumber}) has been submitted for Admin review.`,
    type: 'APPLICATION',
    referenceId: applicationNumber,
  });

  return getApplicationDetails(user, applicationNumber);
}

module.exports = {
  getCurrentApplication,
  getVerificationHistory,
  getApplicationDetails,
  saveApplicationForm,
  submitApplication,
  mapApplicationDto,
};
