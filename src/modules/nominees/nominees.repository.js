const { query, withTransaction } = require('../../config/db');

async function getEmployeeSummaryByCode(employeeId) {
  const res = await query(
    `SELECT TOP 1
        E.Id AS empId,
        E.UserID AS userId,
        E.employee_Id AS employeeId,
        E.dob AS dob,
        E.pension_type AS pensionType,
        E.status AS empStatus,
        ISNULL(E.is_married_after_60, 0) AS isMarriedAfter60,
        E.marriage_date AS marriageDate,
        U.FullName AS fullName,
        RTRIM(U.MobileNo) AS mobileNumber,
        CASE
          WHEN EXISTS (
            SELECT 1
            FROM dbo.applications AS A
            WHERE A.employee_id = E.employee_Id
              AND A.remarriage_status = 1
              AND A.application_status <> 'CANCELLED'
          ) THEN CAST(1 AS BIT)
          ELSE CAST(0 AS BIT)
        END AS hasRemarriageDeclaration
     FROM dbo.employees AS E
     INNER JOIN dbo.users AS U ON U.UserID = E.UserID
     WHERE E.employee_Id = @EmployeeId AND U.Deleted = 0`,
    { EmployeeId: employeeId }
  );
  return (res.recordset && res.recordset[0]) || null;
}

async function getActiveNomineeByEmpId(empId) {
  const res = await query(
    `SELECT TOP 1 *
     FROM dbo.nominees
     WHERE emp_id = @EmpId AND nominee_status = 'ACTIVE'
     ORDER BY nominee_id DESC`,
    { EmpId: empId }
  );
  return (res.recordset && res.recordset[0]) || null;
}

async function getLatestNomineeByEmployeeCode(employeeId) {
  const res = await query(
    `SELECT TOP 1 *
     FROM dbo.nominees
     WHERE employee_number = @EmployeeId AND nominee_status IN ('ACTIVE', 'TRANSFERRED')
     ORDER BY CASE WHEN nominee_status = 'ACTIVE' THEN 0 ELSE 1 END, nominee_id DESC`,
    { EmployeeId: employeeId }
  );
  return (res.recordset && res.recordset[0]) || null;
}

async function upsertActiveNominee({
  empId,
  employeeNumber,
  createdByUserId,
  nomineeName,
  relationship,
  mobileNumber,
  email,
  dob,
  gender,
  aadhaarEncrypted,
  panEncrypted,
  bank,
  bankAccountEncrypted,
  address,
}) {
  return withTransaction(async (tx) => {
    const existingRes = await tx.query(
      `SELECT TOP 1 nominee_id
       FROM dbo.nominees
       WHERE emp_id = @EmpId AND nominee_status = 'ACTIVE'`,
      { EmpId: empId }
    );
    const existing = existingRes.recordset && existingRes.recordset[0];

    const b = bank || {};
    const a = address || {};

    if (existing) {
      await tx.query(
        `UPDATE dbo.nominees
         SET
            nominee_name = @NomineeName,
            relationship = @Relationship,
            mobile_number = @MobileNumber,
            email = @Email,
            dob = @Dob,
            gender = @Gender,
            aadhaar_encrypted = COALESCE(@AadhaarEnc, aadhaar_encrypted),
            pan_encrypted = COALESCE(@PanEnc, pan_encrypted),
            bank_account_holder_name = COALESCE(@BankHolder, bank_account_holder_name),
            bank_name = COALESCE(@BankName, bank_name),
            branch_name = COALESCE(@BranchName, branch_name),
            bank_account_number_encrypted = COALESCE(@BankAccEnc, bank_account_number_encrypted),
            ifsc_code = COALESCE(@Ifsc, ifsc_code),
            bank_account_type = COALESCE(@BankType, bank_account_type),
            state = COALESCE(@State, state),
            city = COALESCE(@City, city),
            address = COALESCE(@Address, address),
            pincode = COALESCE(@Pincode, pincode),
            updated_at = SYSDATETIME()
         WHERE nominee_id = @NomineeId`,
        {
          NomineeId: existing.nominee_id,
          NomineeName: nomineeName,
          Relationship: relationship,
          MobileNumber: mobileNumber,
          Email: email || null,
          Dob: dob || null,
          Gender: gender || null,
          AadhaarEnc: aadhaarEncrypted || null,
          PanEnc: panEncrypted || null,
          BankHolder: b.accountHolderName || null,
          BankName: b.bankName || null,
          BranchName: b.branchName || null,
          BankAccEnc: bankAccountEncrypted || null,
          Ifsc: b.ifscCode ? b.ifscCode.toUpperCase() : null,
          BankType: b.accountType || null,
          State: a.state || null,
          City: a.city || null,
          Address: a.address || null,
          Pincode: a.pincode || null,
        }
      );
      return existing.nominee_id;
    }

    const ins = await tx.query(
      `INSERT INTO dbo.nominees (
          emp_id, employee_number, nominee_name, relationship, mobile_number, email, dob, gender,
          aadhaar_encrypted, pan_encrypted,
          bank_account_holder_name, bank_name, branch_name, bank_account_number_encrypted, ifsc_code, bank_account_type,
          state, city, address, pincode,
          nominee_status, created_by
       )
       OUTPUT INSERTED.nominee_id
       VALUES (
          @EmpId, @EmployeeNumber, @NomineeName, @Relationship, @MobileNumber, @Email, @Dob, @Gender,
          @AadhaarEnc, @PanEnc,
          @BankHolder, @BankName, @BranchName, @BankAccEnc, @Ifsc, @BankType,
          @State, @City, @Address, @Pincode,
          'ACTIVE', @CreatedBy
       )`,
      {
        EmpId: empId,
        EmployeeNumber: employeeNumber,
        NomineeName: nomineeName,
        Relationship: relationship,
        MobileNumber: mobileNumber,
        Email: email || null,
        Dob: dob || null,
        Gender: gender || null,
        AadhaarEnc: aadhaarEncrypted || null,
        PanEnc: panEncrypted || null,
        BankHolder: b.accountHolderName || null,
        BankName: b.bankName || null,
        BranchName: b.branchName || null,
        BankAccEnc: bankAccountEncrypted || null,
        Ifsc: b.ifscCode ? b.ifscCode.toUpperCase() : null,
        BankType: b.accountType || null,
        State: a.state || null,
        City: a.city || null,
        Address: a.address || null,
        Pincode: a.pincode || null,
        CreatedBy: createdByUserId,
      }
    );
    return ins.recordset[0].nominee_id;
  });
}

async function removeActiveNominee(empId) {
  const res = await query(
    `UPDATE dbo.nominees
     SET nominee_status = 'REMOVED', updated_at = SYSDATETIME()
     WHERE emp_id = @EmpId AND nominee_status = 'ACTIVE'`,
    { EmpId: empId }
  );
  return res.rowsAffected ? res.rowsAffected[0] > 0 : false;
}

async function transferPensionToNominee({
  employeeId,
  deathDate,
  remarks,
  adminUserId,
  sessionId,
}) {
  return withTransaction(async (tx) => {
    const empRes = await tx.query(
      `SELECT TOP 1
          E.Id AS empId,
          E.UserID AS prevUserId,
          E.employee_Id AS employeeId,
          U.FullName AS prevFullName
       FROM dbo.employees AS E
       INNER JOIN dbo.users AS U ON U.UserID = E.UserID
       WHERE E.employee_Id = @EmployeeId AND U.Deleted = 0`,
      { EmployeeId: employeeId }
    );
    const emp = empRes.recordset && empRes.recordset[0];
    if (!emp) return { notFound: 'EMPLOYEE' };

    const nomRes = await tx.query(
      `SELECT TOP 1 *
       FROM dbo.nominees
       WHERE emp_id = @EmpId AND nominee_status = 'ACTIVE'
       ORDER BY nominee_id DESC`,
      { EmpId: emp.empId }
    );
    const nominee = nomRes.recordset && nomRes.recordset[0];
    if (!nominee) return { notFound: 'NOMINEE' };

    const dupMobRes = await tx.query(
      `SELECT TOP 1 UserID
       FROM dbo.users
       WHERE RTRIM(MobileNo) = @MobileNo AND Deleted = 0`,
      { MobileNo: String(nominee.mobile_number).trim() }
    );
    if (dupMobRes.recordset && dupMobRes.recordset[0]) {
      return { duplicateMobile: true };
    }

    // 1. Deactivate deceased pensioner's login & revoke active sessions
    await tx.query(
      `UPDATE dbo.users
       SET isActive = 0, LastModifiedBy = @AdminId, LastModifiedOn = SYSDATETIME()
       WHERE UserID = @PrevUserId`,
      { PrevUserId: emp.prevUserId, AdminId: adminUserId }
    );
    await tx.query(
      `UPDATE dbo.user_session
       SET isActive = 0, EndedOn = SYSDATETIME()
       WHERE UserID = @PrevUserId AND isActive = 1`,
      { PrevUserId: emp.prevUserId }
    );

    // 2. Cancel unapproved current applications so historical APPROVED apps stay intact
    await tx.query(
      `UPDATE dbo.applications
       SET
          application_status = 'CANCELLED',
          current_stage = 'CANCELLED',
          rejection_reason = 'Pensioner deceased prior to approval; transferred to Family Pension nominee.',
          updated_at = SYSDATETIME()
       WHERE employee_id = @EmployeeId
         AND application_status IN ('DRAFT', 'AADHAAR_PENDING', 'AADHAAR_VERIFIED', 'AADHAAR_FAILED', 'PENDING_APPROVAL')`,
      { EmployeeId: employeeId }
    );

    // 3. Create dbo.users login for the nominee linked to the same employee_Id
    const newUserRes = await tx.query(
      `INSERT INTO dbo.users
          (FullName, EmployeeId, MobileNo, Email, UserGroupID, isActive, Deleted, CreatedOn, CreatedBy, UserSessionID)
       OUTPUT INSERTED.UserID
       VALUES
          (@FullName, @EmployeeId, @MobileNo, @Email, 2, 1, 0, SYSDATETIME(), @AdminId, @SessionId)`,
      {
        FullName: nominee.nominee_name,
        EmployeeId: emp.employeeId,
        MobileNo: String(nominee.mobile_number).trim(),
        Email: nominee.email || null,
        AdminId: adminUserId,
        SessionId: sessionId || null,
      }
    );
    const newNomineeUserId = newUserRes.recordset[0].UserID;

    // 4. Switch dbo.employees ownership & Aadhaar/DOB to nominee (Family Pension)
    await tx.query(
      `UPDATE dbo.employees
       SET
          UserID = @NewUserId,
          aadhaar_encrypted = COALESCE(@AadhaarEnc, aadhaar_encrypted),
          pan_encrypted = COALESCE(@PanEnc, pan_encrypted),
          dob = COALESCE(@Dob, dob),
          gender = COALESCE(@Gender, gender),
          pension_type = 'Family Pension',
          status = 'Active',
          inactive_reason = NULL,
          updatedOn = SYSDATETIME()
       WHERE Id = @EmpId`,
      {
        EmpId: emp.empId,
        NewUserId: newNomineeUserId,
        AadhaarEnc: nominee.aadhaar_encrypted || null,
        PanEnc: nominee.pan_encrypted || null,
        Dob: nominee.dob || null,
        Gender: nominee.gender || null,
      }
    );

    // 5. Update bank details if nominee bank details were supplied
    if (nominee.bank_account_number_encrypted || nominee.bank_name) {
      const bankRes = await tx.query(
        'SELECT TOP 1 bank_id FROM dbo.bank_details WHERE EmpId = @EmpId',
        { EmpId: emp.empId }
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
           WHERE EmpId = @EmpId`,
          {
            EmpId: emp.empId,
            Holder: nominee.bank_account_holder_name || nominee.nominee_name,
            BankName: nominee.bank_name || null,
            BranchName: nominee.branch_name || null,
            AccEnc: nominee.bank_account_number_encrypted || null,
            Ifsc: nominee.ifsc_code || null,
            AccType: nominee.bank_account_type || 'Savings',
          }
        );
      } else {
        await tx.query(
          `INSERT INTO dbo.bank_details
              (EmpId, employee_Number, account_holder_name, bank_name, branch_name, account_number_encrypted, ifsc_code, account_type, updatedOn)
           VALUES
              (@EmpId, @EmpNo, @Holder, @BankName, @BranchName, @AccEnc, @Ifsc, @AccType, SYSDATETIME())`,
          {
            EmpId: emp.empId,
            EmpNo: emp.employeeId,
            Holder: nominee.bank_account_holder_name || nominee.nominee_name,
            BankName: nominee.bank_name || null,
            BranchName: nominee.branch_name || null,
            AccEnc: nominee.bank_account_number_encrypted || null,
            Ifsc: nominee.ifsc_code || null,
            AccType: nominee.bank_account_type || 'Savings',
          }
        );
      }
    }

    // 6. Update address if nominee address details were supplied
    if (nominee.address || nominee.city || nominee.state || nominee.pincode) {
      const addrRes = await tx.query(
        'SELECT TOP 1 address_id FROM dbo.employee_address WHERE EmpId = @EmpId',
        { EmpId: emp.empId }
      );
      if (addrRes.recordset && addrRes.recordset[0]) {
        await tx.query(
          `UPDATE dbo.employee_address
           SET
              state = COALESCE(@State, state),
              city = COALESCE(@City, city),
              address = COALESCE(@Address, address),
              pincode = COALESCE(@Pincode, pincode)
           WHERE EmpId = @EmpId`,
          {
            EmpId: emp.empId,
            State: nominee.state || null,
            City: nominee.city || null,
            Address: nominee.address || null,
            Pincode: nominee.pincode || null,
          }
        );
      } else {
        await tx.query(
          `INSERT INTO dbo.employee_address (EmpId, employee_Number, state, city, address, pincode)
           VALUES (@EmpId, @EmpNo, @State, @City, @Address, @Pincode)`,
          {
            EmpId: emp.empId,
            EmpNo: emp.employeeId,
            State: nominee.state || null,
            City: nominee.city || null,
            Address: nominee.address || null,
            Pincode: nominee.pincode || null,
          }
        );
      }
    }

    // 7. Mark nominee record as TRANSFERRED
    await tx.query(
      `UPDATE dbo.nominees
       SET
          nominee_status = 'TRANSFERRED',
          transferred_user_id = @NewUserId,
          previous_user_id = @PrevUserId,
          previous_pensioner_name = @PrevName,
          death_date = @DeathDate,
          transfer_remarks = @Remarks,
          transferred_by = @AdminId,
          transferred_at = SYSDATETIME(),
          updated_at = SYSDATETIME()
       WHERE nominee_id = @NomineeId`,
      {
        NomineeId: nominee.nominee_id,
        NewUserId: newNomineeUserId,
        PrevUserId: emp.prevUserId,
        PrevName: emp.prevFullName,
        DeathDate: deathDate,
        Remarks: remarks || null,
        AdminId: adminUserId,
      }
    );

    return {
      nomineeId: Number(nominee.nominee_id),
      employeeId: emp.employeeId,
      nomineeName: nominee.nominee_name,
      nomineeMobile: String(nominee.mobile_number).trim(),
      newUserId: newNomineeUserId,
      previousPensionerName: emp.prevFullName,
    };
  });
}

module.exports = {
  getEmployeeSummaryByCode,
  getActiveNomineeByEmpId,
  getLatestNomineeByEmployeeCode,
  upsertActiveNominee,
  removeActiveNominee,
  transferPensionToNominee,
};
