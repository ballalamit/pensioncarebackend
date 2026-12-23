const AppError = require('../errors/AppError');
const { query } = require('../../config/db');
const { hashToken } = require('../utils/crypto.util');
const { normalizeRole } = require('./role.middleware');

async function authenticate(req, res, next) {
  try {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) {
      return next(new AppError('Missing or invalid Authorization header.', 401, 'UNAUTHORIZED'));
    }
    const token = authHeader.slice(7).trim();
    if (!token) {
      return next(new AppError('Missing session token.', 401, 'UNAUTHORIZED'));
    }

    const tokenHash = hashToken(token);
    const sessionRes = await query(
      `SELECT TOP 1
          SessionID,
          UserID,
          ExpiresAt
       FROM dbo.user_session
       WHERE SessionToken = @SessionToken
         AND isActive = 1
         AND (ExpiresAt IS NULL OR ExpiresAt > SYSDATETIME())`,
      { SessionToken: tokenHash }
    );

    const session = sessionRes.recordset && sessionRes.recordset[0];
    if (!session) {
      return next(new AppError('Session is invalid or expired. Please log in again.', 401, 'SESSION_INVALID'));
    }

    const userRes = await query(
      `SELECT TOP 1
          U.UserID,
          U.FullName,
          RTRIM(U.MobileNo) AS MobileNo,
          COALESCE(E.employee_Id, U.EmployeeId) AS EmployeeId,
          U.Email,
          U.UserGroupID,
          G.UserGroupName,
          COALESCE(G.RoleCode, UPPER(G.UserGroupName)) AS RoleCode,
          CAST(ISNULL(G.IsCreateUserAllow, 0) AS BIT) AS IsCreateUserAllow,
          CAST(ISNULL(G.IsDashboardAllow, 1) AS BIT) AS IsDashboardAllow,
          CAST(ISNULL(G.IsEntryAllow, 0) AS BIT) AS IsEntryAllow,
          E.Id AS EmpNumericId,
          E.status AS EmpStatus
       FROM dbo.users AS U
       INNER JOIN dbo.user_group AS G
          ON G.UserGroupID = U.UserGroupID AND G.isActive = 1 AND G.Deleted = 0
       LEFT JOIN dbo.employees AS E
          ON E.UserID = U.UserID
       WHERE U.UserID = @UserID AND U.isActive = 1 AND U.Deleted = 0`,
      { UserID: session.UserID }
    );

    const account = userRes.recordset && userRes.recordset[0];
    if (!account) {
      return next(new AppError('Account is inactive or not found.', 401, 'SESSION_INVALID'));
    }

    const roleCode = normalizeRole(account.RoleCode);
    if (roleCode === 'USER' && account.EmpStatus && account.EmpStatus !== 'Active') {
      return next(new AppError('Employee account is inactive.', 401, 'SESSION_INVALID'));
    }

    req.user = {
      sessionId: session.SessionID,
      userId: account.UserID,
      empNumericId: account.EmpNumericId || null,
      userType: roleCode === 'USER' ? 'EMPLOYEE' : 'ADMIN',
      fullName: account.FullName,
      mobileNo: account.MobileNo,
      email: account.Email || '',
      employeeId: account.EmployeeId,
      userGroupId: account.UserGroupID,
      roleName: account.UserGroupName,
      roleCode,
      permissions: {
        isCreateUserAllow: Boolean(account.IsCreateUserAllow),
        isDashboardAllow: Boolean(account.IsDashboardAllow),
        isEntryAllow: Boolean(account.IsEntryAllow),
      },
    };

    req.sessionToken = token;
    return next();
  } catch (err) {
    return next(err);
  }
}

module.exports = { authenticate };
