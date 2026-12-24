const { query, withTransaction } = require('../../config/db');

async function getEmployeeBundleByEmployeeId(employeeId) {
  const empResult = await query(
    `SELECT TOP 1
        E.Id, E.UserID, E.employee_Id,
        U.FullName AS employee_name,
        RTRIM(U.MobileNo) AS mobile_number,
        U.Email AS email,
        E.aadhaar_encrypted, E.pan_encrypted, E.dob, E.retirement_date,
        E.designation, E.pension_type, E.department, E.status, E.inactive_reason, E.status_changed_at, E.gender,
        ISNULL(E.is_married_after_60, 0) AS is_married_after_60,
        E.marriage_date
     FROM dbo.employees AS E
     INNER JOIN dbo.users AS U ON U.UserID = E.UserID
     WHERE E.employee_Id = @EmployeeId AND U.Deleted = 0`,
    { EmployeeId: employeeId }
  );
  const employee = (empResult.recordset && empResult.recordset[0]) || null;
  if (!employee) return null;

  const [bankResult, addressResult, remarriageResult] = await Promise.all([
    query(
      `SELECT TOP 1
          bank_id, EmpId, employee_Number, account_holder_name,
          bank_name, branch_name, account_number_encrypted, ifsc_code, account_type
       FROM dbo.bank_details
       WHERE EmpId = @EmpId
       ORDER BY bank_id DESC`,
      { EmpId: employee.Id }
    ),
    query(
      `SELECT TOP 1
          address_id, EmpId, employee_Number, state, city, address, pincode
       FROM dbo.employee_address
       WHERE EmpId = @EmpId
       ORDER BY address_id DESC`,
      { EmpId: employee.Id }
    ),
    query(
      `SELECT TOP 1 1 AS HasRemarriage
       FROM dbo.applications
       WHERE employee_id = @EmployeeId
         AND remarriage_status = 1
         AND ISNULL(application_status, '') <> 'CANCELLED'`,
      { EmployeeId: employeeId }
    ),
  ]);

  employee.has_remarriage_declaration = Boolean(
    remarriageResult.recordset && remarriageResult.recordset[0]
  );

  return {
    employee,
    bank: (bankResult.recordset && bankResult.recordset[0]) || null,
    address: (addressResult.recordset && addressResult.recordset[0]) || null,
  };
}

async function getApplicationForYear(employeeId, year, userId = null) {
  const result = await query(
    `SELECT TOP 1
        Id, APPLICATION_ID, employee_id, applicant_user_id, application_date, verification_year,
        employment_status, remarriage_status, remarriage_date, certificate_declaration,
        aadhaar_verification_status, verification_date, aadhaar_unverified_reason,
        application_approved_date, application_status, rejection_reason,
        current_stage, submitted_at, updated_at, certificate_number, createdOn
     FROM dbo.applications
     WHERE employee_id = @EmployeeId
       AND verification_year = @Year
       AND ISNULL(application_status, '') <> 'CANCELLED'
       AND (@UserId IS NULL OR applicant_user_id IS NULL OR applicant_user_id = @UserId)
     ORDER BY Id DESC`,
    { EmployeeId: employeeId, Year: year, UserId: userId }
  );
  return (result.recordset && result.recordset[0]) || null;
}

async function updateEmployeeProfile(employeeId, payload, userSessionId) {
  return withTransaction(async (tx) => {
    const existingRes = await tx.query(
      'SELECT TOP 1 Id, UserID FROM dbo.employees WHERE employee_Id = @EmployeeId',
      { EmployeeId: employeeId }
    );
    const emp = existingRes.recordset && existingRes.recordset[0];
    if (!emp) return null;

    await tx.query(
      `UPDATE dbo.users
       SET
          FullName = COALESCE(@Name, FullName),
          Email = COALESCE(@Email, Email),
          LastModifiedOn = SYSDATETIME(),
          UserSessionID = @UserSessionId
       WHERE UserID = @UserID AND Deleted = 0`,
      {
        UserID: emp.UserID,
        Name: payload.name || null,
        Email: payload.email !== undefined ? payload.email : null,
        UserSessionId: userSessionId || null,
      }
    );

    await tx.query(
      `UPDATE dbo.employees
       SET
          dob = COALESCE(@Dob, dob),
          gender = COALESCE(@Gender, gender),
          department = COALESCE(@Department, department),
          designation = COALESCE(@Designation, designation),
          UserSessionId = @UserSessionId,
          updatedOn = SYSDATETIME()
       WHERE Id = @Id`,
      {
        Id: emp.Id,
        Dob: payload.dob || null,
        Gender: payload.gender || null,
        Department: payload.department || null,
        Designation: payload.designation || null,
        UserSessionId: userSessionId || null,
      }
    );

    if (
      payload.state !== undefined ||
      payload.city !== undefined ||
      payload.address !== undefined ||
      payload.pincode !== undefined
    ) {
      const addrRes = await tx.query(
        'SELECT TOP 1 address_id FROM dbo.employee_address WHERE EmpId = @EmpId',
        { EmpId: emp.Id }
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
            EmpId: emp.Id,
            State: payload.state ?? null,
            City: payload.city ?? null,
            Address: payload.address ?? null,
            Pincode: payload.pincode ?? null,
          }
        );
      } else {
        await tx.query(
          `INSERT INTO dbo.employee_address (EmpId, employee_Number, state, city, address, pincode)
           VALUES (@EmpId, @EmployeeNumber, @State, @City, @Address, @Pincode)`,
          {
            EmpId: emp.Id,
            EmployeeNumber: employeeId,
            State: payload.state || null,
            City: payload.city || null,
            Address: payload.address || null,
            Pincode: payload.pincode || null,
          }
        );
      }
    }

    return emp.Id;
  });
}

async function isMobileUsedByAnotherUser(newMobile, currentUserId) {
  const result = await query(
    `SELECT TOP 1 1 AS Found
     FROM dbo.users
     WHERE RTRIM(MobileNo) = @MobileNo AND Deleted = 0 AND UserID <> @UserID`,
    { MobileNo: newMobile, UserID: currentUserId || 0 }
  );
  return Boolean(result.recordset && result.recordset[0]);
}

async function createMobileChangeRequest({
  oldNumber,
  newNumber,
  aadhaarEncrypted,
  empId,
  empName,
  userSessionId,
}) {
  const result = await query(
    `INSERT INTO dbo.change_request
        (OldNumber, NewNumber, AdharNumber, EmpId, CreatedDate, Status, EmpName, UserSessionId)
     OUTPUT INSERTED.ChangeRequestID
     VALUES
        (@OldNumber, @NewNumber, @AdharNumber, @EmpId, SYSDATETIME(), NULL, @EmpName, @UserSessionId)`,
    {
      OldNumber: oldNumber,
      NewNumber: newNumber,
      AdharNumber: aadhaarEncrypted || '',
      EmpId: empId,
      EmpName: empName || '',
      UserSessionId: userSessionId || 0,
    }
  );
  return result.recordset[0].ChangeRequestID;
}

async function listMobileChangeRequestsByEmpId(empId) {
  const result = await query(
    `SELECT ChangeRequestID, OldNumber, NewNumber, EmpId, CreatedDate, Status, EmpName, RejectedReason
     FROM dbo.change_request
     WHERE EmpId = @EmpId
     ORDER BY ChangeRequestID DESC`,
    { EmpId: empId }
  );
  return result.recordset || [];
}

async function hasConflictingPendingMobileRequest(newMobileNumber) {
  const result = await query(
    `SELECT TOP 1 ChangeRequestID, EmpId
     FROM dbo.change_request
     WHERE RTRIM(NewNumber) = @NewNumber AND Status IS NULL`,
    { NewNumber: newMobileNumber }
  );
  return (result.recordset && result.recordset[0]) || null;
}

module.exports = {
  getEmployeeBundleByEmployeeId,
  getApplicationForYear,
  updateEmployeeProfile,
  isMobileUsedByAnotherUser,
  createMobileChangeRequest,
  listMobileChangeRequestsByEmpId,
  hasConflictingPendingMobileRequest,
};
