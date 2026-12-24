const crypto = require('crypto');
const { query, withTransaction } = require('../../config/db');

async function getCurrentYearApplication(employeeId, year, userId = null) {
  const result = await query(
    `SELECT TOP 1
        A.*,
        E.organization_name,
        E.organization_address,
        E.new_Company_appointment_date,
        E.salary_details
     FROM dbo.applications AS A
     LEFT JOIN dbo.employment_details AS E
        ON E.application_id = A.Id
     WHERE A.employee_id = @EmployeeId
       AND A.verification_year = @Year
       AND ISNULL(A.application_status, '') <> 'CANCELLED'
       AND (@UserId IS NULL OR A.applicant_user_id IS NULL OR A.applicant_user_id = @UserId)
     ORDER BY A.Id DESC`,
    { EmployeeId: employeeId, Year: year, UserId: userId }
  );
  return (result.recordset && result.recordset[0]) || null;
}

async function getApplicationByNumber(applicationNumber) {
  const result = await query(
    `SELECT TOP 1
        A.*,
        ED.organization_name,
        ED.organization_address,
        ED.new_Company_appointment_date,
        ED.salary_details,
        EMP.Id AS EmpNumericId,
        EMP.UserID AS EmpUserId,
        U.FullName AS employee_name,
        EMP.dob,
        EMP.retirement_date,
        EMP.designation,
        EMP.department,
        EMP.pension_type,
        RTRIM(U.MobileNo) AS mobile_number,
        U.Email AS email,
        EMP.aadhaar_encrypted,
        EMP.pan_encrypted
     FROM dbo.applications AS A
     INNER JOIN dbo.employees AS EMP
        ON EMP.employee_Id = A.employee_id
     INNER JOIN dbo.users AS U
        ON U.UserID = EMP.UserID
     LEFT JOIN dbo.employment_details AS ED
        ON ED.application_id = A.Id
     WHERE A.APPLICATION_ID = @ApplicationNumber`,
    { ApplicationNumber: applicationNumber }
  );
  return (result.recordset && result.recordset[0]) || null;
}

async function getVerificationHistory(employeeId, excludeYear = null, userId = null) {
  const result = await query(
    `SELECT
        Id,
        APPLICATION_ID,
        verification_year,
        application_date,
        submitted_at,
        verification_date,
        application_approved_date,
        application_status,
        current_stage,
        rejection_reason
     FROM dbo.applications
     WHERE employee_id = @EmployeeId
       AND ISNULL(application_status, '') <> 'CANCELLED'
       AND (@ExcludeYear IS NULL OR verification_year <> @ExcludeYear OR application_status = 'APPROVED')
       AND (@UserId IS NULL OR applicant_user_id IS NULL OR applicant_user_id = @UserId)
     ORDER BY verification_year DESC, Id DESC`,
    { EmployeeId: employeeId, ExcludeYear: excludeYear, UserId: userId }
  );
  return result.recordset || [];
}

async function upsertDraftApplication({
  employeeId,
  empNumericId,
  applicantUserId = null,
  year,
  bank,
  bankAccountEncrypted,
  employmentStatus,
  employmentDetails,
  remarriageStatus,
  remarriageDate,
  isRemarriageExempt,
  certificateDeclaration,
  place,
  declarationDate,
  userSessionId,
  createdBy,
}) {
  return withTransaction(async (tx) => {
    // 1. Upsert bank details if provided
    if (bank && Object.keys(bank).length > 0) {
      const bankRes = await tx.query(
        'SELECT TOP 1 bank_id FROM dbo.bank_details WHERE EmpId = @EmpId ORDER BY bank_id DESC',
        { EmpId: empNumericId }
      );
      if (bankRes.recordset && bankRes.recordset[0]) {
        await tx.query(
          `UPDATE dbo.bank_details
           SET
              account_holder_name = COALESCE(@Holder, account_holder_name),
              bank_name = COALESCE(@BankName, bank_name),
              branch_name = COALESCE(@BranchName, branch_name),
              account_number_encrypted = COALESCE(@AccEnc, account_number_encrypted),
              ifsc_code = COALESCE(@Ifsc, ifsc_code),
              account_type = COALESCE(@AccType, account_type),
              updatedOn = SYSDATETIME()
           WHERE bank_id = @BankId`,
          {
            BankId: bankRes.recordset[0].bank_id,
            Holder: bank.accountHolderName || null,
            BankName: bank.bankName || null,
            BranchName: bank.branchName || null,
            AccEnc: bankAccountEncrypted || null,
            Ifsc: bank.ifscCode ? bank.ifscCode.toUpperCase() : null,
            AccType: bank.accountType || null,
          }
        );
      } else {
        await tx.query(
          `INSERT INTO dbo.bank_details
              (EmpId, employee_Number, account_holder_name, bank_name, branch_name, account_number_encrypted, ifsc_code, account_type, updatedOn)
           VALUES
              (@EmpId, @EmpNum, @Holder, @BankName, @BranchName, @AccEnc, @Ifsc, @AccType, SYSDATETIME())`,
          {
            EmpId: empNumericId,
            EmpNum: employeeId,
            Holder: bank.accountHolderName || null,
            BankName: bank.bankName || null,
            BranchName: bank.branchName || null,
            AccEnc: bankAccountEncrypted || null,
            Ifsc: bank.ifscCode ? bank.ifscCode.toUpperCase() : null,
            AccType: bank.accountType || 'Savings',
          }
        );
      }
    }

    // 2. Check if active (non-cancelled) application already exists for this employee + year + applicant
    const existingAppRes = await tx.query(
      `SELECT TOP 1 Id, APPLICATION_ID, application_status, aadhaar_verification_status
       FROM dbo.applications
       WHERE employee_id = @EmployeeId
         AND verification_year = @Year
         AND ISNULL(application_status, '') <> 'CANCELLED'
         AND (@ApplicantUserId IS NULL OR applicant_user_id IS NULL OR applicant_user_id = @ApplicantUserId)
       ORDER BY Id DESC`,
      { EmployeeId: employeeId, Year: year, ApplicantUserId: applicantUserId }
    );
    const existingApp = existingAppRes.recordset && existingAppRes.recordset[0];

    let appNumericId;
    let applicationNumber;

    if (existingApp) {
      appNumericId = existingApp.Id;
      applicationNumber = existingApp.APPLICATION_ID;

      await tx.query(
        `UPDATE dbo.applications
         SET
            applicant_user_id = COALESCE(applicant_user_id, @ApplicantUserId),
            employment_status = COALESCE(@EmploymentStatus, employment_status),
            remarriage_status = COALESCE(@RemarriageStatus, remarriage_status),
            remarriage_date = @RemarriageDate,
            is_remarriage_exempt = @IsRemarriageExempt,
            certificate_declaration = COALESCE(@CertDecl, certificate_declaration),
            place = COALESCE(@Place, place),
            declaration_date = COALESCE(@DeclDate, declaration_date),
            application_status = CASE WHEN application_status = 'REJECTED' THEN 'DRAFT' ELSE application_status END,
            current_stage = CASE WHEN application_status = 'REJECTED' THEN 'DRAFT' ELSE current_stage END,
            UserSessionId = @UserSessionId,
            updated_at = SYSDATETIME()
         WHERE Id = @Id`,
        {
          Id: appNumericId,
          ApplicantUserId: applicantUserId || null,
          EmploymentStatus: employmentStatus,
          RemarriageStatus: remarriageStatus,
          RemarriageDate: remarriageDate || null,
          IsRemarriageExempt: isRemarriageExempt ? 1 : 0,
          CertDecl: certificateDeclaration !== undefined ? (certificateDeclaration ? 1 : 0) : null,
          Place: place || null,
          DeclDate: declarationDate || null,
          UserSessionId: userSessionId || null,
        }
      );
    } else {
      const insertRes = await tx.query(
        `INSERT INTO dbo.applications
            (APPLICATION_ID, employee_id, applicant_user_id, application_date, verification_year,
             employment_status, remarriage_status, remarriage_date, is_remarriage_exempt,
             certificate_declaration, aadhaar_verification_status, application_status,
             current_stage, place, declaration_date, UserSessionId, CreatedBy, createdOn, updated_at)
         OUTPUT INSERTED.Id
         VALUES
            (@TempId, @EmployeeId, @ApplicantUserId, SYSDATETIME(), @Year,
             @EmploymentStatus, @RemarriageStatus, @RemarriageDate, @IsRemarriageExempt,
             @CertDecl, 'PENDING', 'DRAFT',
             'DRAFT', @Place, @DeclDate, @UserSessionId, @CreatedBy, SYSDATETIME(), SYSDATETIME())`,
        {
          TempId: `TMP-${crypto.randomBytes(6).toString('hex')}`,
          EmployeeId: employeeId,
          ApplicantUserId: applicantUserId || null,
          Year: year,
          EmploymentStatus: employmentStatus ?? 0,
          RemarriageStatus: remarriageStatus ?? 0,
          RemarriageDate: remarriageDate || null,
          IsRemarriageExempt: isRemarriageExempt ? 1 : 0,
          CertDecl: certificateDeclaration ? 1 : 0,
          Place: place || null,
          DeclDate: declarationDate || null,
          UserSessionId: userSessionId || null,
          CreatedBy: createdBy || null,
        }
      );

      appNumericId = insertRes.recordset[0].Id;
      applicationNumber = `ALV${year}/${String(appNumericId).padStart(6, '0')}`;

      await tx.query(
        'UPDATE dbo.applications SET APPLICATION_ID = @AppNumber WHERE Id = @Id',
        { AppNumber: applicationNumber, Id: appNumericId }
      );
    }

    // 3. Upsert EMPLOYMENT_DETAILS
    const empDetRes = await tx.query(
      'SELECT TOP 1 employment_detail_id FROM dbo.employment_details WHERE application_id = @AppId',
      { AppId: appNumericId }
    );
    const ed = employmentDetails || {};
    if (empDetRes.recordset && empDetRes.recordset[0]) {
      await tx.query(
        `UPDATE dbo.employment_details
         SET
            organization_name = @OrgName,
            organization_address = @OrgAddr,
            new_Company_appointment_date = @AppDate,
            salary_details = @Salary
         WHERE application_id = @AppId`,
        {
          AppId: appNumericId,
          OrgName: employmentStatus ? ed.organizationName || null : null,
          OrgAddr: employmentStatus ? ed.organizationAddress || null : null,
          AppDate: employmentStatus && ed.appointmentDate ? ed.appointmentDate : null,
          Salary: employmentStatus ? ed.salaryDetails || null : null,
        }
      );
    } else {
      await tx.query(
        `INSERT INTO dbo.employment_details
            (application_id, organization_name, organization_address, new_Company_appointment_date, salary_details)
         VALUES
            (@AppId, @OrgName, @OrgAddr, @AppDate, @Salary)`,
        {
          AppId: appNumericId,
          OrgName: employmentStatus ? ed.organizationName || null : null,
          OrgAddr: employmentStatus ? ed.organizationAddress || null : null,
          AppDate: employmentStatus && ed.appointmentDate ? ed.appointmentDate : null,
          Salary: employmentStatus ? ed.salaryDetails || null : null,
        }
      );
    }

    return applicationNumber;
  });
}

async function markApplicationSubmitted({
  applicationNumber,
  nextStatus,
  nextStage,
  aadhaarUnverifiedReason = null,
}) {
  await query(
    `UPDATE dbo.applications
     SET
        application_status = @Status,
        current_stage = @Stage,
        rejection_reason = NULL,
        aadhaar_unverified_reason = @UnverifiedReason,
        submitted_at = COALESCE(submitted_at, SYSDATETIME()),
        application_date = COALESCE(application_date, SYSDATETIME()),
        application_approved_date = CASE WHEN @Status = 'APPROVED' THEN SYSDATETIME() ELSE application_approved_date END,
        updated_at = SYSDATETIME()
     WHERE APPLICATION_ID = @AppNumber`,
    {
      AppNumber: applicationNumber,
      Status: nextStatus,
      Stage: nextStage,
      UnverifiedReason: aadhaarUnverifiedReason || null,
    }
  );
}

async function recordStatusHistory({
  applicationId,
  fromStatus = null,
  toStatus,
  stage = null,
  remarks = null,
  changedById = null,
}) {
  try {
    await query(
      `INSERT INTO dbo.application_status_history
          (application_id, from_status, to_status, stage, remarks, changed_by_id)
       VALUES
          (@ApplicationId, @FromStatus, @ToStatus, @Stage, @Remarks, @ChangedById)`,
      {
        ApplicationId: applicationId,
        FromStatus: fromStatus || null,
        ToStatus: toStatus,
        Stage: stage || null,
        Remarks: remarks || null,
        ChangedById: changedById || null,
      }
    );
  } catch (err) {
    if (err && (err.number === 208 || /Invalid object name/i.test(err.message))) {
      return;
    }
    throw err;
  }
}

async function getStatusHistory(applicationId) {
  try {
    const result = await query(
      `SELECT
          H.history_id, H.application_id, H.from_status, H.to_status, H.stage,
          H.remarks, H.changed_by_id, U.FullName AS changed_by_name, H.changed_at
       FROM dbo.application_status_history AS H
       LEFT JOIN dbo.users AS U ON U.UserID = H.changed_by_id
       WHERE H.application_id = @ApplicationId
       ORDER BY H.changed_at ASC, H.history_id ASC`,
      { ApplicationId: applicationId }
    );
    return result.recordset || [];
  } catch (err) {
    if (err && (err.number === 208 || /Invalid object name/i.test(err.message))) {
      return [];
    }
    throw err;
  }
}

module.exports = {
  getCurrentYearApplication,
  getApplicationByNumber,
  getVerificationHistory,
  upsertDraftApplication,
  markApplicationSubmitted,
  recordStatusHistory,
  getStatusHistory,
};
