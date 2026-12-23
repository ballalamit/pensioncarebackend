const { query } = require('../../config/db');
const { hashToken } = require('../../core/utils/crypto.util');
const { normalizeRole } = require('../../core/middleware/role.middleware');

function mapAccountRow(row) {
  if (!row) return null;
  const roleCode = normalizeRole(row.RoleCode);
  return {
    ...row,
    RoleCode: roleCode,
    UserType: roleCode === 'USER' ? 'EMPLOYEE' : 'ADMIN',
  };
}

async function findActiveAccountByMobile(mobileNo) {
  const result = await query(
    `SELECT TOP 1
        U.UserID,
        U.FullName,
        COALESCE(E.employee_Id, U.EmployeeId) AS EmployeeId,
        RTRIM(U.MobileNo) AS MobileNo,
        U.Email,
        U.UserGroupID,
        G.UserGroupName,
        COALESCE(G.RoleCode, UPPER(G.UserGroupName)) AS RoleCode,
        CAST(ISNULL(G.IsCreateUserAllow, 0) AS BIT) AS IsCreateUserAllow,
        CAST(ISNULL(G.IsDashboardAllow, 1) AS BIT) AS IsDashboardAllow,
        CAST(ISNULL(G.IsEntryAllow, 0) AS BIT) AS IsEntryAllow,
        E.Id AS EmpNumericId
     FROM dbo.users AS U
     INNER JOIN dbo.user_group AS G
        ON G.UserGroupID = U.UserGroupID AND G.isActive = 1 AND G.Deleted = 0
     LEFT JOIN dbo.employees AS E
        ON E.UserID = U.UserID
     WHERE RTRIM(U.MobileNo) = @MobileNo
       AND U.isActive = 1
       AND U.Deleted = 0
       AND (E.Id IS NULL OR ISNULL(E.status, 'Active') = 'Active')`,
    { MobileNo: mobileNo }
  );
  return mapAccountRow(result.recordset && result.recordset[0]);
}

async function findAccountById(userId) {
  const result = await query(
    `SELECT TOP 1
        U.UserID,
        U.FullName,
        COALESCE(E.employee_Id, U.EmployeeId) AS EmployeeId,
        RTRIM(U.MobileNo) AS MobileNo,
        U.Email,
        U.UserGroupID,
        G.UserGroupName,
        COALESCE(G.RoleCode, UPPER(G.UserGroupName)) AS RoleCode,
        CAST(ISNULL(G.IsCreateUserAllow, 0) AS BIT) AS IsCreateUserAllow,
        CAST(ISNULL(G.IsDashboardAllow, 1) AS BIT) AS IsDashboardAllow,
        CAST(ISNULL(G.IsEntryAllow, 0) AS BIT) AS IsEntryAllow,
        E.Id AS EmpNumericId
     FROM dbo.users AS U
     INNER JOIN dbo.user_group AS G
        ON G.UserGroupID = U.UserGroupID AND G.isActive = 1 AND G.Deleted = 0
     LEFT JOIN dbo.employees AS E
        ON E.UserID = U.UserID
     WHERE U.UserID = @UserID
       AND U.isActive = 1
       AND U.Deleted = 0
       AND (E.Id IS NULL OR ISNULL(E.status, 'Active') = 'Active')`,
    { UserID: userId }
  );
  return mapAccountRow(result.recordset && result.recordset[0]);
}

async function isMobileRegistered(mobileNo, { excludeUserId = 0 } = {}) {
  const result = await query(
    `SELECT TOP 1 1 AS Found
     FROM dbo.users
     WHERE RTRIM(MobileNo) = @MobileNo
       AND Deleted = 0
       AND UserID <> @ExcludeUserId`,
    {
      MobileNo: mobileNo,
      ExcludeUserId: excludeUserId || 0,
    }
  );
  return Boolean(result.recordset && result.recordset[0]);
}

async function countRecentOtps(mobileNo, hours = 1) {
  const result = await query(
    `SELECT COUNT(*) AS Total
     FROM dbo.otp
     WHERE RTRIM(MobileNo) = @MobileNo
       AND CreatedOn > DATEADD(HOUR, -@Hours, SYSDATETIME())`,
    { MobileNo: mobileNo, Hours: hours }
  );
  return (result.recordset && result.recordset[0] && result.recordset[0].Total) || 0;
}

async function createOtp({ mobileNo, otp, expirySeconds, createdBy, purpose = 'LOGIN' }) {
  await query(
    `UPDATE dbo.otp
     SET isActive = 0
     WHERE RTRIM(MobileNo) = @MobileNo AND purpose = @Purpose AND isActive = 1 AND Deleted = 0`,
    { MobileNo: mobileNo, Purpose: purpose }
  );

  const result = await query(
    `INSERT INTO dbo.otp (MobileNo, OTP, ValidTo, Attempts, isActive, Deleted, CreatedOn, CreatedBy, purpose)
     OUTPUT INSERTED.OTPID, INSERTED.ValidTo
     VALUES (@MobileNo, @OTP, DATEADD(SECOND, @ExpirySeconds, SYSDATETIME()), 0, 1, 0, SYSDATETIME(), @CreatedBy, @Purpose)`,
    {
      MobileNo: mobileNo,
      OTP: hashToken(otp),
      ExpirySeconds: expirySeconds,
      CreatedBy: createdBy || null,
      Purpose: purpose,
    }
  );
  return result.recordset[0];
}

async function getLatestActiveOtp(mobileNo, purpose = 'LOGIN') {
  const result = await query(
    `SELECT TOP 1
        OTPID,
        RTRIM(MobileNo) AS MobileNo,
        OTP,
        ValidTo,
        Attempts,
        purpose,
        CASE WHEN ValidTo <= SYSDATETIME() THEN 1 ELSE 0 END AS IsExpired
     FROM dbo.otp
     WHERE RTRIM(MobileNo) = @MobileNo
       AND purpose = @Purpose
       AND isActive = 1
       AND Deleted = 0
     ORDER BY OTPID DESC`,
    { MobileNo: mobileNo, Purpose: purpose }
  );
  return (result.recordset && result.recordset[0]) || null;
}

async function deactivateOtp(otpId) {
  await query('UPDATE dbo.otp SET isActive = 0 WHERE OTPID = @OTPID', { OTPID: otpId });
}

async function incrementOtpAttempts(otpId) {
  await query('UPDATE dbo.otp SET Attempts = Attempts + 1 WHERE OTPID = @OTPID', { OTPID: otpId });
}

async function markOtpUsed(otpId) {
  await query(
    'UPDATE dbo.otp SET isActive = 0, UsedOn = SYSDATETIME() WHERE OTPID = @OTPID',
    { OTPID: otpId }
  );
}

async function startUserSession({
  userId,
  sessionToken,
  refreshToken,
  ipAddress,
  userAgent,
  ttlHours,
  refreshTtlHours = 168,
}) {
  await query(
    `UPDATE dbo.user_session
     SET isActive = 0, EndedOn = SYSDATETIME()
     WHERE UserID = @UserID AND isActive = 1`,
    { UserID: userId }
  );

  const result = await query(
    `INSERT INTO dbo.user_session
        (UserID, SessionToken, refresh_token, IPAddress, UserAgent, isActive, StartedOn, ExpiresAt, refresh_expires_at)
     OUTPUT INSERTED.SessionID
     VALUES
        (@UserID, @SessionToken, @RefreshToken, @IPAddress, @UserAgent, 1, SYSDATETIME(),
         DATEADD(HOUR, @TtlHours, SYSDATETIME()), DATEADD(HOUR, @RefreshTtlHours, SYSDATETIME()))`,
    {
      UserID: userId,
      SessionToken: hashToken(sessionToken),
      RefreshToken: hashToken(refreshToken),
      IPAddress: ipAddress || null,
      UserAgent: userAgent || null,
      TtlHours: ttlHours,
      RefreshTtlHours: refreshTtlHours,
    }
  );
  return result.recordset[0].SessionID;
}

async function findActiveSessionByRefreshToken(refreshToken) {
  const result = await query(
    `SELECT TOP 1 SessionID, UserID
     FROM dbo.user_session
     WHERE refresh_token = @RefreshToken
       AND isActive = 1
       AND (refresh_expires_at IS NULL OR refresh_expires_at > SYSDATETIME())`,
    { RefreshToken: hashToken(refreshToken) }
  );
  return (result.recordset && result.recordset[0]) || null;
}

async function rotateSessionTokens({ sessionId, sessionToken, refreshToken, ttlHours, refreshTtlHours = 168 }) {
  await query(
    `UPDATE dbo.user_session
     SET
        SessionToken = @SessionToken,
        refresh_token = @RefreshToken,
        ExpiresAt = DATEADD(HOUR, @TtlHours, SYSDATETIME()),
        refresh_expires_at = DATEADD(HOUR, @RefreshTtlHours, SYSDATETIME())
     WHERE SessionID = @SessionID AND isActive = 1`,
    {
      SessionID: sessionId,
      SessionToken: hashToken(sessionToken),
      RefreshToken: hashToken(refreshToken),
      TtlHours: ttlHours,
      RefreshTtlHours: refreshTtlHours,
    }
  );
}

async function endUserSession(userId, sessionToken) {
  await query(
    `UPDATE dbo.user_session
     SET isActive = 0, EndedOn = SYSDATETIME()
     WHERE UserID = @UserID AND SessionToken = @SessionToken AND isActive = 1`,
    { UserID: userId, SessionToken: hashToken(sessionToken) }
  );
}

module.exports = {
  findActiveAccountByMobile,
  findAccountById,
  isMobileRegistered,
  countRecentOtps,
  createOtp,
  getLatestActiveOtp,
  deactivateOtp,
  incrementOtpAttempts,
  markOtpUsed,
  startUserSession,
  findActiveSessionByRefreshToken,
  rotateSessionTokens,
  endUserSession,
};
