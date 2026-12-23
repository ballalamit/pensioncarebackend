const { query } = require('../../config/db');

async function getAccountantDashboard(year) {
  const result = await query(
    `SELECT
        COUNT(*) AS TotalApplications,
        SUM(CASE WHEN application_status = 'APPROVED' THEN 1 ELSE 0 END) AS ApprovedCount,
        SUM(CASE WHEN application_status = 'PENDING_APPROVAL' THEN 1 ELSE 0 END) AS PendingApprovalCount,
        SUM(CASE WHEN application_status = 'APPROVED' AND employment_status = 1 THEN 1 ELSE 0 END) AS ReEmployedCount,
        SUM(CASE WHEN application_status = 'APPROVED' AND remarriage_status = 1 THEN 1 ELSE 0 END) AS RemarriedCount
     FROM dbo.applications
     WHERE verification_year = @Year`,
    { Year: year }
  );
  return result.recordset[0];
}

async function listPensionClearanceRecords({ year, status = 'APPROVED', search, page = 1, limit = 50 }) {
  const applyPaging = limit !== null && limit !== undefined;
  const offset = applyPaging ? (page - 1) * limit : 0;
  const pagingClause = applyPaging ? 'OFFSET @Offset ROWS FETCH NEXT @Limit ROWS ONLY' : '';
  const result = await query(
    `SELECT
        A.APPLICATION_ID,
        A.verification_year,
        A.application_status,
        A.aadhaar_verification_status,
        A.verification_date,
        A.application_approved_date,
        A.certificate_number,
        A.accountant_status,
        A.accountant_reviewed_on,
        A.accountant_remarks,
        A.employment_status,
        A.remarriage_status,
        A.remarriage_date,
        E.employee_Id,
        U.FullName AS employee_name,
        RTRIM(U.MobileNo) AS mobile_number,
        E.department,
        E.designation,
        E.pension_type,
        B.account_holder_name,
        B.bank_name,
        B.branch_name,
        B.account_number_encrypted,
        B.ifsc_code,
        B.account_type,
        ED.organization_name,
        ED.salary_details,
        COUNT(*) OVER() AS TotalCount
     FROM dbo.applications AS A
     INNER JOIN dbo.employees AS E ON E.employee_Id = A.employee_id
     INNER JOIN dbo.users AS U ON U.UserID = E.UserID
     LEFT JOIN dbo.bank_details AS B ON B.EmpId = E.Id
     LEFT JOIN dbo.employment_details AS ED ON ED.application_id = A.Id
     WHERE (@Year IS NULL OR A.verification_year = @Year)
       AND (@Status IS NULL OR A.application_status = @Status)
       AND (@Search IS NULL OR A.APPLICATION_ID LIKE '%' + @Search + '%' OR E.employee_Id LIKE '%' + @Search + '%' OR U.FullName LIKE '%' + @Search + '%')
     ORDER BY A.application_approved_date DESC, A.Id DESC
     ${pagingClause}`,
    {
      Year: year || null,
      Status: status || null,
      Search: search || null,
      Offset: offset,
      Limit: applyPaging ? limit : 0,
    }
  );
  return result.recordset || [];
}

async function updateAccountantClearance({
  applicationNumber,
  decision,
  remarks,
  accountantUserId,
}) {
  const res = await query(
    `SELECT TOP 1 A.Id, A.application_status, E.Id AS EmpNumericId, E.UserID AS EmpUserId
     FROM dbo.applications AS A
     INNER JOIN dbo.employees AS E ON E.employee_Id = A.employee_id
     WHERE A.APPLICATION_ID = @AppNo`,
    { AppNo: applicationNumber }
  );
  const row = res.recordset && res.recordset[0];
  if (!row) return null;

  if (String(row.application_status).toUpperCase() !== 'APPROVED') {
    return {
      notApproved: true,
      currentStatus: row.application_status,
    };
  }

  await query(
    `UPDATE dbo.applications
     SET
        accountant_status = @Decision,
        accountant_reviewed_by = @ReviewedBy,
        accountant_reviewed_on = SYSDATETIME(),
        accountant_remarks = @Remarks,
        updated_at = SYSDATETIME()
     WHERE APPLICATION_ID = @AppNo`,
    {
      AppNo: applicationNumber,
      Decision: decision,
      ReviewedBy: accountantUserId,
      Remarks: remarks || null,
    }
  );

  return {
    applicationStatus: row.application_status,
    empNumericId: row.EmpNumericId,
    empUserId: row.EmpUserId,
  };
}

module.exports = {
  getAccountantDashboard,
  listPensionClearanceRecords,
  updateAccountantClearance,
};
