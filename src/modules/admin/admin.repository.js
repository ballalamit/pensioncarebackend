const { query, withTransaction } = require('../../config/db');
const authRepository = require('../auth/auth.repository');

async function getDashboardStats(year) {
  const result = await query(
    `SELECT
        (SELECT COUNT(*) FROM dbo.employees WHERE ISNULL(status, 'Active') = 'Active') AS TotalActiveEmployees,
        (SELECT COUNT(*) FROM dbo.applications WHERE verification_year = @Year) AS TotalApplications,
        (SELECT COUNT(*) FROM dbo.applications WHERE verification_year = @Year AND application_status = 'DRAFT') AS DraftCount,
        (SELECT COUNT(*) FROM dbo.applications WHERE verification_year = @Year AND aadhaar_verification_status = 'VERIFIED') AS AadhaarVerifiedCount,
        (SELECT COUNT(*) FROM dbo.applications WHERE verification_year = @Year AND application_status = 'PENDING_APPROVAL') AS PendingApprovalCount,
        (SELECT COUNT(*) FROM dbo.applications WHERE verification_year = @Year AND application_status = 'APPROVED') AS ApprovedCount,
        (SELECT COUNT(*) FROM dbo.applications WHERE verification_year = @Year AND application_status = 'REJECTED') AS RejectedCount,
        (SELECT COUNT(*) FROM dbo.change_request WHERE Status IS NULL) AS PendingChangeRequests`,
    { Year: year }
  );
  return result.recordset[0];
}

async function listApplications({ year, status, search, page = 1, limit = 25 }) {
  const offset = (page - 1) * limit;
  const result = await query(
    `SELECT
        A.Id,
        A.APPLICATION_ID,
        A.employee_id,
        U.FullName AS employee_name,
        RTRIM(U.MobileNo) AS mobile_number,
        E.department,
        E.designation,
        E.pension_type,
        A.verification_year,
        A.application_date,
        A.submitted_at,
        A.aadhaar_verification_status,
        A.aadhaar_unverified_reason,
        A.verification_date,
        A.application_status,
        A.current_stage,
        A.application_approved_date,
        A.rejection_reason,
        A.employment_status,
        A.remarriage_status,
        COUNT(*) OVER() AS TotalCount
     FROM dbo.applications AS A
     INNER JOIN dbo.employees AS E ON E.employee_Id = A.employee_id
     INNER JOIN dbo.users AS U ON U.UserID = E.UserID
     WHERE (@Year IS NULL OR A.verification_year = @Year)
       AND (@Status IS NULL OR A.application_status = @Status)
       AND (@Search IS NULL OR A.APPLICATION_ID LIKE '%' + @Search + '%' OR A.employee_id LIKE '%' + @Search + '%' OR U.FullName LIKE '%' + @Search + '%')
     ORDER BY A.Id DESC
     OFFSET @Offset ROWS FETCH NEXT @Limit ROWS ONLY`,
    {
      Year: year || null,
      Status: status || null,
      Search: search || null,
      Offset: offset,
      Limit: limit,
    }
  );
  return result.recordset || [];
}

async function reviewApplication({ applicationNumber, decision, remarks, adminUserId }) {
  const rowRes = await query(
    `SELECT TOP 1 A.Id, A.verification_year, A.application_status, A.aadhaar_verification_status, A.aadhaar_unverified_reason, E.Id AS EmpNumericId, E.UserID AS EmpUserId
     FROM dbo.applications AS A
     INNER JOIN dbo.employees AS E ON E.employee_Id = A.employee_id
     WHERE A.APPLICATION_ID = @AppNo`,
    { AppNo: applicationNumber }
  );
  const existing = rowRes.recordset && rowRes.recordset[0];
  if (!existing) return null;

  const isAadhaarVerified =
    String(existing.aadhaar_verification_status).toUpperCase() === 'VERIFIED';
  const hasUnverifiedReason = Boolean(
    existing.aadhaar_unverified_reason && String(existing.aadhaar_unverified_reason).trim()
  );

  if (
    String(existing.application_status).toUpperCase() !== 'PENDING_APPROVAL' ||
    (!isAadhaarVerified && !hasUnverifiedReason)
  ) {
    return {
      invalidState: true,
      currentStatus: existing.application_status,
      aadhaarStatus: existing.aadhaar_verification_status,
    };
  }

  await query(
    `UPDATE dbo.applications
     SET
        application_status = @Decision,
        current_stage = CASE WHEN @Decision = 'APPROVED' THEN 'COMPLETED' ELSE 'REJECTED' END,
        application_approved_date = CASE WHEN @Decision = 'APPROVED' THEN SYSDATETIME() ELSE application_approved_date END,
        approved_by = @AdminUserId,
        rejection_reason = CASE WHEN @Decision = 'REJECTED' THEN @Remarks ELSE NULL END,
        updated_at = SYSDATETIME()
     WHERE APPLICATION_ID = @AppNo`,
    {
      AppNo: applicationNumber,
      Decision: decision,
      Remarks: remarks || null,
      AdminUserId: adminUserId,
    }
  );
  return {
    previousStatus: existing.application_status,
    empNumericId: existing.EmpNumericId,
    empUserId: existing.EmpUserId,
  };
}

async function listChangeRequests(statusFilter = null) {
  const result = await query(
    `SELECT ChangeRequestID, OldNumber, NewNumber, EmpId, EmpName, CreatedDate, Status, RejectedReason, ReviewedBy, ReviewedOn
     FROM dbo.change_request
     WHERE (@Filter IS NULL
        OR (@Filter = 'PENDING' AND Status IS NULL)
        OR (@Filter = 'APPROVED' AND Status = 1)
        OR (@Filter = 'REJECTED' AND Status = 0))
     ORDER BY ChangeRequestID DESC`,
    { Filter: statusFilter }
  );
  return result.recordset || [];
}

async function reviewChangeRequest({ changeRequestId, decision, rejectedReason, adminUserId }) {
  return withTransaction(async (tx) => {
    const res = await tx.query(
      'SELECT TOP 1 * FROM dbo.change_request WHERE ChangeRequestID = @Id',
      { Id: changeRequestId }
    );
    const reqRow = res.recordset && res.recordset[0];
    if (!reqRow) return null;
    if (reqRow.Status !== null && reqRow.Status !== undefined) {
      return { alreadyReviewed: true };
    }

    const empRes = await tx.query(
      'SELECT TOP 1 Id, UserID FROM dbo.employees WHERE employee_Id = @EmpId',
      { EmpId: reqRow.EmpId }
    );
    const empRow = empRes.recordset && empRes.recordset[0];
    if (!empRow) {
      return { employeeNotFound: true };
    }

    const approvedBit = decision === 'APPROVED' ? 1 : 0;

    if (approvedBit === 1) {
      const conflictRes = await tx.query(
        `SELECT TOP 1 UserID
         FROM dbo.users
         WHERE RTRIM(MobileNo) = @NewNum
           AND Deleted = 0
           AND UserID <> @TargetUserId`,
        { NewNum: String(reqRow.NewNumber).trim(), TargetUserId: empRow.UserID }
      );
      if (conflictRes.recordset && conflictRes.recordset[0]) {
        return { mobileTaken: true };
      }
    }

    await tx.query(
      `UPDATE dbo.change_request
       SET
          Status = @Status,
          RejectedReason = CASE WHEN @Status = 0 THEN @Reason ELSE NULL END,
          ReviewedBy = @AdminUserId,
          ReviewedOn = SYSDATETIME()
       WHERE ChangeRequestID = @Id`,
      {
        Id: changeRequestId,
        Status: approvedBit,
        Reason: rejectedReason || null,
        AdminUserId: adminUserId,
      }
    );

    if (approvedBit === 1) {
      await tx.query(
        `UPDATE dbo.users
         SET
            MobileNo = @NewNum,
            LastModifiedBy = @AdminUserId,
            LastModifiedOn = SYSDATETIME()
         WHERE UserID = @TargetUserId AND Deleted = 0`,
        {
          NewNum: String(reqRow.NewNumber).trim(),
          TargetUserId: empRow.UserID,
          AdminUserId: adminUserId,
        }
      );

      await tx.query(
        'UPDATE dbo.user_session SET isActive = 0, EndedOn = SYSDATETIME() WHERE UserID = @TargetUserId AND isActive = 1',
        { TargetUserId: empRow.UserID }
      );
    }

    return {
      empNumericId: empRow.Id,
      empUserId: empRow.UserID,
      newNumber: reqRow.NewNumber,
    };
  });
}

async function listEmployees({ search, page = 1, limit = 25 }) {
  const offset = (page - 1) * limit;
  const result = await query(
    `SELECT
        E.Id, E.UserID, E.employee_Id,
        U.FullName AS employee_name,
        RTRIM(U.MobileNo) AS mobile_number,
        U.Email AS email,
        E.dob, E.retirement_date, E.designation, E.pension_type, E.department, E.gender, E.status,
        E.inactive_reason, E.status_changed_at,
        ISNULL(E.is_married_after_60, 0) AS is_married_after_60,
        E.marriage_date,
        COUNT(*) OVER() AS TotalCount
     FROM dbo.employees AS E
     INNER JOIN dbo.users AS U ON U.UserID = E.UserID
     WHERE U.Deleted = 0
       AND (@Search IS NULL OR E.employee_Id LIKE '%' + @Search + '%' OR U.FullName LIKE '%' + @Search + '%' OR U.MobileNo LIKE '%' + @Search + '%')
     ORDER BY E.Id DESC
     OFFSET @Offset ROWS FETCH NEXT @Limit ROWS ONLY`,
    { Search: search || null, Offset: offset, Limit: limit }
  );
  return result.recordset || [];
}

async function upsertEmployee({
  id,
  employeeId,
  employeeName,
  mobileNumber,
  email,
  aadhaarEncrypted,
  panEncrypted,
  dob,
  retirementDate,
  designation,
  pensionType,
  department,
  gender,
  status,
  inactiveReason,
  isMarriedAfter60 = false,
  marriageDate = null,
  userSessionId,
  adminUserId,
}) {
  return withTransaction(async (tx) => {
    let empNumericId = id || 0;
    let empUserId = null;

    if (empNumericId > 0) {
      const existingEmpRes = await tx.query(
        'SELECT TOP 1 Id, UserID, employee_Id FROM dbo.employees WHERE Id = @Id',
        { Id: empNumericId }
      );
      if (!existingEmpRes.recordset || !existingEmpRes.recordset[0]) {
        empNumericId = 0;
      } else {
        empUserId = existingEmpRes.recordset[0].UserID;
        const existingCode = existingEmpRes.recordset[0].employee_Id;
        if (employeeId && existingCode && employeeId.trim() !== existingCode.trim()) {
          return { immutableEmployeeId: true };
        }
      }
    }

    const dupRes = await tx.query(
      'SELECT TOP 1 Id FROM dbo.employees WHERE employee_Id = @EmployeeId AND Id <> @Id',
      { EmployeeId: employeeId, Id: empNumericId }
    );
    if (dupRes.recordset && dupRes.recordset[0]) {
      return { duplicate: 'employeeId' };
    }

    if (mobileNumber) {
      const mobileDup = await tx.query(
        `SELECT TOP 1 1 AS Found
         FROM dbo.users
         WHERE RTRIM(MobileNo) = @MobileNo AND Deleted = 0 AND UserID <> @UserID`,
        { MobileNo: mobileNumber, UserID: empUserId || 0 }
      );
      if (mobileDup.recordset && mobileDup.recordset[0]) {
        return { duplicate: 'mobileNumber' };
      }
    }

    const activeBit = !status || status === 'Active' ? 1 : 0;

    if (empNumericId === 0) {
      const userIns = await tx.query(
        `INSERT INTO dbo.users
            (FullName, EmployeeId, MobileNo, Email, UserGroupID, isActive, Deleted, CreatedOn, CreatedBy, UserSessionID)
         OUTPUT INSERTED.UserID
         VALUES
            (@FullName, @EmployeeId, @MobileNumber, @Email, 2, @IsActive, 0, SYSDATETIME(), @AdminId, @SessionId)`,
        {
          FullName: employeeName,
          EmployeeId: employeeId,
          MobileNumber: mobileNumber || null,
          Email: email || null,
          IsActive: activeBit,
          AdminId: adminUserId || null,
          SessionId: userSessionId || null,
        }
      );
      empUserId = userIns.recordset[0].UserID;

      const ins = await tx.query(
        `INSERT INTO dbo.employees
            (UserID, employee_Id, aadhaar_encrypted, pan_encrypted,
             dob, retirement_date, designation, pension_type, department, gender, status, inactive_reason,
             is_married_after_60, marriage_date, status_changed_at, status_changed_by, UserSessionId)
         OUTPUT INSERTED.Id
         VALUES
            (@UserID, @EmployeeId, @AadhaarEnc, @PanEnc,
             @Dob, @RetirementDate, @Designation, @PensionType, @Department, @Gender, @Status, @InactiveReason,
             @MarriedAfter60, @MarriageDate, SYSDATETIME(), @AdminId, @UserSessionId)`,
        {
          UserID: empUserId,
          EmployeeId: employeeId,
          AadhaarEnc: aadhaarEncrypted || null,
          PanEnc: panEncrypted || null,
          Dob: dob || null,
          RetirementDate: retirementDate || null,
          Designation: designation || null,
          PensionType: pensionType || null,
          Department: department || null,
          Gender: gender || null,
          Status: status || 'Active',
          InactiveReason: inactiveReason || null,
          MarriedAfter60: isMarriedAfter60 ? 1 : 0,
          MarriageDate: marriageDate || null,
          AdminId: adminUserId || null,
          UserSessionId: userSessionId || null,
        }
      );
      empNumericId = ins.recordset[0].Id;
    } else {
      await tx.query(
        `UPDATE dbo.users
         SET
            FullName = @FullName,
            MobileNo = COALESCE(@MobileNumber, MobileNo),
            Email = COALESCE(@Email, Email),
            isActive = @IsActive,
            LastModifiedBy = @AdminId,
            LastModifiedOn = SYSDATETIME(),
            UserSessionID = @UserSessionId
         WHERE UserID = @UserID AND Deleted = 0`,
        {
          UserID: empUserId,
          FullName: employeeName,
          MobileNumber: mobileNumber || null,
          Email: email || null,
          IsActive: activeBit,
          AdminId: adminUserId || null,
          UserSessionId: userSessionId || null,
        }
      );

      await tx.query(
        `UPDATE dbo.employees
         SET
            aadhaar_encrypted = COALESCE(@AadhaarEnc, aadhaar_encrypted),
            pan_encrypted = COALESCE(@PanEnc, pan_encrypted),
            dob = COALESCE(@Dob, dob),
            retirement_date = COALESCE(@RetirementDate, retirement_date),
            designation = COALESCE(@Designation, designation),
            pension_type = COALESCE(@PensionType, pension_type),
            department = COALESCE(@Department, department),
            gender = COALESCE(@Gender, gender),
            status = COALESCE(@Status, status),
            inactive_reason = CASE
              WHEN COALESCE(@Status, status) = 'Active' THEN NULL
              ELSE COALESCE(@InactiveReason, inactive_reason)
            END,
            is_married_after_60 = @MarriedAfter60,
            marriage_date = @MarriageDate,
            status_changed_at = CASE WHEN ISNULL(status, 'Active') <> COALESCE(@Status, status) THEN SYSDATETIME() ELSE status_changed_at END,
            status_changed_by = CASE WHEN ISNULL(status, 'Active') <> COALESCE(@Status, status) THEN @AdminId ELSE status_changed_by END,
            UserSessionId = @UserSessionId,
            updatedOn = SYSDATETIME()
         WHERE Id = @Id`,
        {
          Id: empNumericId,
          AadhaarEnc: aadhaarEncrypted || null,
          PanEnc: panEncrypted || null,
          Dob: dob || null,
          RetirementDate: retirementDate || null,
          Designation: designation || null,
          PensionType: pensionType || null,
          Department: department || null,
          Gender: gender || null,
          Status: status || 'Active',
          InactiveReason: inactiveReason || null,
          MarriedAfter60: isMarriedAfter60 ? 1 : 0,
          MarriageDate: marriageDate || null,
          AdminId: adminUserId || null,
          UserSessionId: userSessionId || null,
        }
      );

      if (status && status !== 'Active') {
        await tx.query(
          'UPDATE dbo.user_session SET isActive = 0, EndedOn = SYSDATETIME() WHERE UserID = @UserID AND isActive = 1',
          { UserID: empUserId }
        );
      }
    }

    return { id: empNumericId, userId: empUserId };
  });
}

async function listUsers() {
  const result = await query(
    `SELECT
        U.UserID, U.FullName, U.EmployeeId, RTRIM(U.MobileNo) AS MobileNo,
        U.UserGroupID, G.UserGroupName, COALESCE(G.RoleCode, UPPER(G.UserGroupName)) AS RoleCode,
        U.isActive
     FROM dbo.users AS U
     INNER JOIN dbo.user_group AS G ON G.UserGroupID = U.UserGroupID
     WHERE U.Deleted = 0
       AND COALESCE(G.RoleCode, UPPER(G.UserGroupName)) IN ('ADMIN', 'ACCOUNTANT')
     ORDER BY U.FullName`
  );
  return result.recordset || [];
}

async function listUserGroups() {
  const result = await query(
    `SELECT UserGroupID, UserGroupName, COALESCE(RoleCode, UPPER(UserGroupName)) AS RoleCode, IsCreateUserAllow
     FROM dbo.user_group
     WHERE Deleted = 0 AND isActive = 1 AND COALESCE(RoleCode, UPPER(UserGroupName)) IN ('ADMIN', 'ACCOUNTANT')
     ORDER BY UserGroupName`
  );
  return result.recordset || [];
}

async function saveUser({ targetUserId, fullName, mobileNo, userGroupId, employeeId, isActive, adminUserId, sessionId }) {
  const grpRes = await query(
    `SELECT TOP 1 COALESCE(RoleCode, UPPER(UserGroupName)) AS RoleCode, IsCreateUserAllow
     FROM dbo.user_group
     WHERE UserGroupID = @GroupId AND Deleted = 0 AND isActive = 1`,
    { GroupId: userGroupId }
  );
  const targetGroup = grpRes.recordset && grpRes.recordset[0];
  if (!targetGroup || !['ADMIN', 'ACCOUNTANT'].includes(targetGroup.RoleCode)) {
    return { invalidStaffGroup: true };
  }

  const isDup = await authRepository.isMobileRegistered(mobileNo, {
    excludeUserId: targetUserId || 0,
  });
  if (isDup) {
    return { duplicate: true };
  }

  if (targetUserId > 0) {
    const targetIsAdmin =
      targetGroup.RoleCode === 'ADMIN' || Boolean(targetGroup.IsCreateUserAllow);

    if (!isActive || !targetIsAdmin) {
      const otherAdmins = await query(
        `SELECT COUNT(*) AS OtherCount
         FROM dbo.users AS U
         INNER JOIN dbo.user_group AS G ON G.UserGroupID = U.UserGroupID
         WHERE U.Deleted = 0 AND U.isActive = 1
           AND G.Deleted = 0 AND G.isActive = 1
           AND (COALESCE(G.RoleCode, UPPER(G.UserGroupName)) = 'ADMIN' OR G.IsCreateUserAllow = 1)
           AND U.UserID <> @TargetId`,
        { TargetId: targetUserId }
      );
      if (!otherAdmins.recordset[0].OtherCount) {
        return { lastAdmin: true };
      }
    }
  }

  if (!targetUserId || targetUserId === 0) {
    const ins = await query(
      `INSERT INTO dbo.users (FullName, EmployeeId, MobileNo, UserGroupID, isActive, Deleted, CreatedOn, CreatedBy, UserSessionID)
       OUTPUT INSERTED.UserID
       VALUES (@FullName, @EmpId, @MobileNo, @GroupId, @IsActive, 0, SYSDATETIME(), @AdminId, @SessionId)`,
      {
        FullName: fullName,
        EmpId: employeeId || null,
        MobileNo: mobileNo,
        GroupId: userGroupId,
        IsActive: isActive ? 1 : 0,
        AdminId: adminUserId,
        SessionId: sessionId,
      }
    );
    return { userId: ins.recordset[0].UserID };
  }

  await query(
    `UPDATE dbo.users
     SET
        FullName = @FullName,
        EmployeeId = COALESCE(@EmpId, EmployeeId),
        MobileNo = @MobileNo,
        UserGroupID = @GroupId,
        isActive = @IsActive,
        LastModifiedBy = @AdminId,
        LastModifiedOn = SYSDATETIME(),
        UserSessionID = @SessionId
     WHERE UserID = @TargetId AND Deleted = 0`,
    {
      TargetId: targetUserId,
      FullName: fullName,
      EmpId: employeeId || null,
      MobileNo: mobileNo,
      GroupId: userGroupId,
      IsActive: isActive ? 1 : 0,
      AdminId: adminUserId,
      SessionId: sessionId,
    }
  );

  if (!isActive) {
    await query(
      'UPDATE dbo.user_session SET isActive = 0, EndedOn = SYSDATETIME() WHERE UserID = @TargetId AND isActive = 1',
      { TargetId: targetUserId }
    );
  }

  return { userId: targetUserId };
}

async function createAnnouncement({ title, message, isActive, expiresOn, adminUserId }) {
  const res = await query(
    `INSERT INTO dbo.announcements (Title, Message, IsActive, CreatedBy, ExpiresOn)
     OUTPUT INSERTED.AnnouncementID
     VALUES (@Title, @Message, @IsActive, @AdminId, @ExpiresOn)`,
    {
      Title: title || null,
      Message: message,
      IsActive: isActive ? 1 : 0,
      AdminId: adminUserId,
      ExpiresOn: expiresOn || null,
    }
  );
  return res.recordset[0].AnnouncementID;
}

async function deactivateAnnouncement(id) {
  await query('UPDATE dbo.announcements SET IsActive = 0 WHERE AnnouncementID = @Id', { Id: id });
}

async function createFaq({ questionEn, questionMr, answerEn, answerMr, sortOrder, isActive, adminUserId }) {
  const res = await query(
    `INSERT INTO dbo.faqs (question_en, question_mr, answer_en, answer_mr, sort_order, is_active, created_by)
     OUTPUT INSERTED.faq_id
     VALUES (@QEn, @QMr, @AEn, @AMr, @Sort, @Active, @AdminId)`,
    {
      QEn: questionEn,
      QMr: questionMr || null,
      AEn: answerEn,
      AMr: answerMr || null,
      Sort: sortOrder || 0,
      Active: isActive ? 1 : 0,
      AdminId: adminUserId,
    }
  );
  return res.recordset[0].faq_id;
}

async function updateFaq(faqId, { questionEn, questionMr, answerEn, answerMr, sortOrder, isActive }) {
  await query(
    `UPDATE dbo.faqs
     SET
        question_en = @QEn,
        question_mr = @QMr,
        answer_en = @AEn,
        answer_mr = @AMr,
        sort_order = @Sort,
        is_active = @Active,
        updated_at = SYSDATETIME()
     WHERE faq_id = @FaqId`,
    {
      FaqId: faqId,
      QEn: questionEn,
      QMr: questionMr || null,
      AEn: answerEn,
      AMr: answerMr || null,
      Sort: sortOrder || 0,
      Active: isActive ? 1 : 0,
    }
  );
}

async function deleteFaq(faqId) {
  await query('UPDATE dbo.faqs SET is_active = 0, updated_at = SYSDATETIME() WHERE faq_id = @FaqId', {
    FaqId: faqId,
  });
}

async function setEmployeeStatus({ employeeId, isActive, inactiveReason = null, adminUserId }) {
  return withTransaction(async (tx) => {
    const empRes = await tx.query(
      `SELECT TOP 1 E.Id, E.UserID, E.employee_Id
       FROM dbo.employees AS E
       INNER JOIN dbo.users AS U ON U.UserID = E.UserID
       WHERE E.employee_Id = @EmployeeId AND U.Deleted = 0`,
      { EmployeeId: employeeId }
    );
    const emp = empRes.recordset && empRes.recordset[0];
    if (!emp) return null;

    const statusText = isActive ? 'Active' : 'Inactive';
    const activeBit = isActive ? 1 : 0;

    await tx.query(
      `UPDATE dbo.employees
       SET
          status = @Status,
          inactive_reason = @Reason,
          status_changed_at = SYSDATETIME(),
          status_changed_by = @AdminId,
          updatedOn = SYSDATETIME()
       WHERE Id = @Id`,
      {
        Id: emp.Id,
        Status: statusText,
        Reason: isActive ? null : inactiveReason || 'Temporarily disabled by Admin',
        AdminId: adminUserId || null,
      }
    );

    await tx.query(
      `UPDATE dbo.users
       SET
          isActive = @IsActive,
          LastModifiedBy = @AdminId,
          LastModifiedOn = SYSDATETIME()
       WHERE UserID = @UserID AND Deleted = 0`,
      {
        UserID: emp.UserID,
        IsActive: activeBit,
        AdminId: adminUserId || null,
      }
    );

    if (!isActive) {
      await tx.query(
        'UPDATE dbo.user_session SET isActive = 0, EndedOn = SYSDATETIME() WHERE UserID = @UserID AND isActive = 1',
        { UserID: emp.UserID }
      );
    }

    return {
      employeeId: emp.employee_Id,
      status: statusText,
      isActive: Boolean(isActive),
      inactiveReason: isActive ? null : inactiveReason || 'Temporarily disabled by Admin',
    };
  });
}

async function getEmployeeDetailExtras(employeeId) {
  const [appsRes, changeRes] = await Promise.all([
    query(
      `SELECT
          Id,
          APPLICATION_ID,
          verification_year,
          application_status,
          current_stage,
          aadhaar_verification_status,
          aadhaar_unverified_reason,
          submitted_at,
          application_date,
          application_approved_date,
          rejection_reason,
          accountant_status,
          accountant_remarks,
          employment_status,
          remarriage_status
       FROM dbo.applications
       WHERE employee_id = @EmployeeId
       ORDER BY verification_year DESC, Id DESC`,
      { EmployeeId: employeeId }
    ),
    query(
      `SELECT
          ChangeRequestID,
          OldNumber,
          NewNumber,
          CreatedDate,
          Status,
          RejectedReason,
          ReviewedOn
       FROM dbo.change_request
       WHERE EmpId = @EmployeeId
       ORDER BY ChangeRequestID DESC`,
      { EmployeeId: employeeId }
    ),
  ]);

  return {
    applications: appsRes.recordset || [],
    changeRequests: changeRes.recordset || [],
  };
}

module.exports = {
  getDashboardStats,
  listApplications,
  reviewApplication,
  listChangeRequests,
  reviewChangeRequest,
  listEmployees,
  getEmployeeDetailExtras,
  upsertEmployee,
  setEmployeeStatus,
  listUsers,
  listUserGroups,
  saveUser,
  createAnnouncement,
  deactivateAnnouncement,
  createFaq,
  updateFaq,
  deleteFaq,
};
