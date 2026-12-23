const AppError = require('../../core/errors/AppError');
const {
  encryptText,
  decryptText,
  maskAadhaar,
  maskPan,
  maskAccountNumber,
} = require('../../core/utils/crypto.util');
const { calculateAge, formatDisplayDate } = require('../../core/utils/date.util');
const authRepository = require('../auth/auth.repository');
const notificationsService = require('../notifications/notifications.service');
const nomineesRepository = require('./nominees.repository');

function checkNomineeEligibility(emp) {
  const age = calculateAge(emp.dob);
  const marriedAfter60Flag = Boolean(emp.isMarriedAfter60);
  const marriedWithAge60 =
    age !== null && age >= 60 && (Boolean(emp.marriageDate) || Boolean(emp.hasRemarriageDeclaration));

  if (marriedAfter60Flag || marriedWithAge60) {
    return {
      eligible: false,
      reason:
        'Employees who married or remarried at or after age 60 are not eligible to add a nominee.',
    };
  }
  return { eligible: true, reason: null };
}

function mapNomineeDto(row) {
  if (!row) return null;
  const rawAadhaar = decryptText(row.aadhaar_encrypted);
  const rawPan = decryptText(row.pan_encrypted);
  const rawBankAcc = decryptText(row.bank_account_number_encrypted);

  return {
    nomineeId: Number(row.nominee_id),
    employeeId: row.employee_number,
    nomineeName: row.nominee_name,
    relationship: row.relationship,
    mobileNumber: row.mobile_number ? String(row.mobile_number).trim() : '',
    email: row.email || '',
    dateOfBirth: formatDisplayDate(row.dob),
    dobIso: row.dob ? new Date(row.dob).toISOString().slice(0, 10) : null,
    gender: row.gender || '',
    maskedAadhaar: maskAadhaar(rawAadhaar),
    hasAadhaar: Boolean(row.aadhaar_encrypted),
    panNumber: rawPan ? maskPan(rawPan) : '',
    status: row.nominee_status || 'ACTIVE',
    bank:
      row.bank_name || row.bank_account_number_encrypted
        ? {
            accountHolderName: row.bank_account_holder_name || '',
            bankName: row.bank_name || '',
            branchName: row.branch_name || '',
            accountNumberMasked: maskAccountNumber(rawBankAcc),
            ifscCode: row.ifsc_code || '',
            accountType: row.bank_account_type || 'Savings',
          }
        : null,
    address:
      row.address || row.city || row.state || row.pincode
        ? {
            state: row.state || '',
            city: row.city || '',
            address: row.address || '',
            pincode: row.pincode || '',
          }
        : null,
    transferredAt: row.transferred_at || null,
    previousPensionerName: row.previous_pensioner_name || null,
    deathDate: formatDisplayDate(row.death_date),
    createdAt: row.created_at,
    updatedAt: row.updated_at || null,
  };
}

async function getMyNominee(user) {
  if (!user.employeeId) {
    throw new AppError('No employee profile linked to this user.', 404, 'EMPLOYEE_NOT_LINKED');
  }
  const emp = await nomineesRepository.getEmployeeSummaryByCode(user.employeeId);
  if (!emp) {
    throw new AppError('Employee record not found.', 404, 'EMPLOYEE_NOT_FOUND');
  }

  const row = await nomineesRepository.getActiveNomineeByEmpId(emp.empId);
  return mapNomineeDto(row);
}

async function upsertNomineeForEmployeeRecord({ emp, actorUserId, payload }) {
  const eligibility = checkNomineeEligibility(emp);
  if (!eligibility.eligible) {
    throw new AppError(eligibility.reason, 403, 'NOMINEE_INELIGIBLE_MARRIAGE_AFTER_60');
  }

  const relationship = payload.relationship || 'Spouse';
  if (relationship !== 'Spouse') {
    throw new AppError(
      'Only Spouse can be registered as a nominee.',
      400,
      'ONLY_SPOUSE_NOMINEE_ALLOWED'
    );
  }

  const empMobile = emp.mobileNumber ? String(emp.mobileNumber).trim() : '';
  if (empMobile && payload.mobileNumber === empMobile) {
    throw new AppError(
      'Nominee mobile number cannot be the same as the pensioner mobile number.',
      400,
      'SAME_MOBILE_NUMBER'
    );
  }

  const usedInUsers = await authRepository.isMobileRegistered(payload.mobileNumber);
  if (usedInUsers) {
    throw new AppError(
      'This mobile number is already registered with an active user account.',
      409,
      'MOBILE_ALREADY_IN_USE'
    );
  }

  const existing = await nomineesRepository.getActiveNomineeByEmpId(emp.empId);
  if (!existing && !payload.aadhaar) {
    throw new AppError(
      'Nominee 12-digit Aadhaar number is required when registering a nominee.',
      400,
      'AADHAAR_REQUIRED'
    );
  }

  const aadhaarEncrypted = payload.aadhaar ? encryptText(payload.aadhaar) : null;
  const panEncrypted = payload.pan ? encryptText(payload.pan) : null;
  const bankAccountEncrypted =
    payload.bank && payload.bank.accountNumber
      ? encryptText(payload.bank.accountNumber)
      : null;

  await nomineesRepository.upsertActiveNominee({
    empId: emp.empId,
    employeeNumber: emp.employeeId,
    createdByUserId: actorUserId,
    nomineeName: payload.nomineeName,
    relationship: 'Spouse',
    mobileNumber: payload.mobileNumber,
    email: payload.email || null,
    dob: payload.dob || null,
    gender: payload.gender || null,
    aadhaarEncrypted,
    panEncrypted,
    bank: payload.bank || null,
    bankAccountEncrypted,
    address: payload.address || null,
  });

  const saved = await nomineesRepository.getActiveNomineeByEmpId(emp.empId);
  return mapNomineeDto(saved);
}

async function upsertMyNominee(user, payload) {
  if (!user.employeeId) {
    throw new AppError('No employee profile linked to this user.', 404, 'EMPLOYEE_NOT_LINKED');
  }
  const emp = await nomineesRepository.getEmployeeSummaryByCode(user.employeeId);
  if (!emp) {
    throw new AppError('Employee record not found.', 404, 'EMPLOYEE_NOT_FOUND');
  }
  return upsertNomineeForEmployeeRecord({ emp, actorUserId: user.userId, payload });
}

async function upsertNomineeForAdmin(adminUser, employeeId, payload) {
  const emp = await nomineesRepository.getEmployeeSummaryByCode(employeeId);
  if (!emp) {
    throw new AppError('Employee record not found.', 404, 'EMPLOYEE_NOT_FOUND');
  }
  return upsertNomineeForEmployeeRecord({ emp, actorUserId: adminUser.userId, payload });
}

async function deleteMyNominee(user) {
  if (!user.employeeId) {
    throw new AppError('No employee profile linked to this user.', 404, 'EMPLOYEE_NOT_LINKED');
  }
  const emp = await nomineesRepository.getEmployeeSummaryByCode(user.employeeId);
  if (!emp) {
    throw new AppError('Employee record not found.', 404, 'EMPLOYEE_NOT_FOUND');
  }
  const removed = await nomineesRepository.removeActiveNominee(emp.empId);
  if (!removed) {
    throw new AppError('No active nominee found to remove.', 404, 'NOMINEE_NOT_FOUND');
  }
  return { removed: true };
}

async function deleteNomineeForAdmin(employeeId) {
  const emp = await nomineesRepository.getEmployeeSummaryByCode(employeeId);
  if (!emp) {
    throw new AppError('Employee record not found.', 404, 'EMPLOYEE_NOT_FOUND');
  }
  const removed = await nomineesRepository.removeActiveNominee(emp.empId);
  if (!removed) {
    throw new AppError('No active nominee found to remove.', 404, 'NOMINEE_NOT_FOUND');
  }
  return { removed: true };
}

async function getNomineeForAdmin(employeeId) {
  const emp = await nomineesRepository.getEmployeeSummaryByCode(employeeId);
  if (!emp) {
    throw new AppError('Employee record not found.', 404, 'EMPLOYEE_NOT_FOUND');
  }
  const row = await nomineesRepository.getLatestNomineeByEmployeeCode(employeeId);
  return mapNomineeDto(row);
}

async function transferPensionToNominee(adminUser, employeeId, { deathDate, remarks }) {
  const res = await nomineesRepository.transferPensionToNominee({
    employeeId,
    deathDate,
    remarks,
    adminUserId: adminUser.userId,
    sessionId: adminUser.sessionId,
  });

  if (res.notFound === 'EMPLOYEE') {
    throw new AppError('Employee record not found.', 404, 'EMPLOYEE_NOT_FOUND');
  }
  if (res.notFound === 'NOMINEE') {
    throw new AppError(
      'No active nominee registered for this pensioner.',
      404,
      'NOMINEE_NOT_FOUND'
    );
  }
  if (res.duplicateMobile) {
    throw new AppError(
      'Nominee mobile number is already linked to an active login account.',
      409,
      'DUPLICATE_MOBILE'
    );
  }

  await notificationsService.notify({
    recipientId: res.newUserId,
    title: 'Family Pension Activated',
    message: `Family pension for Employee ID ${res.employeeId} has been transferred to you. You can now submit Annual Life Verification.`,
    type: 'FAMILY_PENSION',
    referenceId: res.employeeId,
  });

  return res;
}

module.exports = {
  checkNomineeEligibility,
  getMyNominee,
  upsertMyNominee,
  upsertNomineeForAdmin,
  deleteMyNominee,
  deleteNomineeForAdmin,
  getNomineeForAdmin,
  transferPensionToNominee,
};
