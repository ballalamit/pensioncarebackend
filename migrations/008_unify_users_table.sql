/*
  Migration 008: Unify authentication into dbo.users (single source of truth
  for Pensioners, Admins, and Accountants), link dbo.employees via UserID FK,
  remove duplicated identity/mobile/email columns from dbo.employees, and
  replace UserType/recipient_type/changed_by_type discriminators with direct
  foreign keys to dbo.users(UserID).
*/

USE [MMRDA_Life_Certificate];
GO

/* 1. Rename dbo.admin -> dbo.users */
IF EXISTS (SELECT 1 FROM sys.tables WHERE schema_id = SCHEMA_ID('dbo') AND name COLLATE Latin1_General_CS_AS = 'admin')
   AND NOT EXISTS (SELECT 1 FROM sys.tables WHERE schema_id = SCHEMA_ID('dbo') AND name COLLATE Latin1_General_CS_AS = 'users')
BEGIN
    EXEC sp_rename 'dbo.admin', 'users';
END
GO

/* 2. Standardize dbo.users columns & add Email */
IF COL_LENGTH('dbo.users', 'EmployeeId') IS NOT NULL
    ALTER TABLE dbo.users ALTER COLUMN EmployeeId VARCHAR(50) NULL;
GO

IF COL_LENGTH('dbo.users', 'MobileNo') IS NOT NULL
    ALTER TABLE dbo.users ALTER COLUMN MobileNo VARCHAR(15) NULL;
GO

UPDATE dbo.users
SET MobileNo = NULLIF(LTRIM(RTRIM(MobileNo)), '')
WHERE MobileNo IS NOT NULL;
GO

IF COL_LENGTH('dbo.users', 'Email') IS NULL
    ALTER TABLE dbo.users ADD Email VARCHAR(150) NULL;
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'UX_users_mobile' AND object_id = OBJECT_ID('dbo.users'))
BEGIN
    CREATE UNIQUE NONCLUSTERED INDEX UX_users_mobile
    ON dbo.users (MobileNo)
    WHERE Deleted = 0 AND MobileNo IS NOT NULL;
END
GO

/* 3. Add UserID to dbo.employees and migrate existing employees into dbo.users */
IF COL_LENGTH('dbo.employees', 'UserID') IS NULL
    ALTER TABLE dbo.employees ADD UserID INT NULL;
GO

IF COL_LENGTH('dbo.employees', 'employee_name') IS NOT NULL
BEGIN
    DECLARE @EmpId INT, @EmpCode VARCHAR(50), @EmpName NVARCHAR(200), @EmpMob VARCHAR(15), @EmpEmail VARCHAR(150), @EmpStatus VARCHAR(50), @EmpCreated DATETIME2(0);
    DECLARE @ExistingUserId INT;

    DECLARE emp_cursor CURSOR LOCAL FAST_FORWARD FOR
        SELECT
            Id,
            employee_Id,
            employee_name,
            NULLIF(LTRIM(RTRIM(mobile_number)), ''),
            NULLIF(LTRIM(RTRIM(email)), ''),
            status,
            createdOn
        FROM dbo.employees
        WHERE UserID IS NULL
        ORDER BY Id ASC;

    OPEN emp_cursor;
    FETCH NEXT FROM emp_cursor INTO @EmpId, @EmpCode, @EmpName, @EmpMob, @EmpEmail, @EmpStatus, @EmpCreated;

    WHILE @@FETCH_STATUS = 0
    BEGIN
        SET @ExistingUserId = NULL;

        IF @EmpMob IS NOT NULL
            SELECT TOP 1 @ExistingUserId = UserID FROM dbo.users WHERE MobileNo = @EmpMob AND Deleted = 0;

        IF @ExistingUserId IS NULL
            SELECT TOP 1 @ExistingUserId = UserID FROM dbo.users WHERE EmployeeId = @EmpCode AND Deleted = 0;

        IF @ExistingUserId IS NULL
        BEGIN
            INSERT INTO dbo.users (FullName, EmployeeId, MobileNo, Email, UserGroupID, isActive, Deleted, CreatedOn)
            VALUES (
                ISNULL(@EmpName, @EmpCode),
                @EmpCode,
                @EmpMob,
                @EmpEmail,
                2,
                CASE WHEN ISNULL(@EmpStatus, 'Active') = 'Active' THEN 1 ELSE 0 END,
                0,
                ISNULL(@EmpCreated, SYSDATETIME())
            );
            SET @ExistingUserId = CAST(SCOPE_IDENTITY() AS INT);
        END

        UPDATE dbo.employees SET UserID = @ExistingUserId WHERE Id = @EmpId;

        FETCH NEXT FROM emp_cursor INTO @EmpId, @EmpCode, @EmpName, @EmpMob, @EmpEmail, @EmpStatus, @EmpCreated;
    END

    CLOSE emp_cursor;
    DEALLOCATE emp_cursor;
END
GO

IF EXISTS (SELECT 1 FROM dbo.employees WHERE UserID IS NULL)
BEGIN
    RAISERROR('Migration failed: some dbo.employees rows could not be linked to dbo.users.', 16, 1);
END
GO

ALTER TABLE dbo.employees ALTER COLUMN UserID INT NOT NULL;
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'UX_employees_userid' AND object_id = OBJECT_ID('dbo.employees'))
BEGIN
    CREATE UNIQUE NONCLUSTERED INDEX UX_employees_userid ON dbo.employees (UserID);
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.foreign_keys WHERE name = 'FK_employees_users' AND parent_object_id = OBJECT_ID('dbo.employees'))
BEGIN
    ALTER TABLE dbo.employees WITH CHECK ADD CONSTRAINT FK_employees_users FOREIGN KEY (UserID) REFERENCES dbo.users(UserID);
END
GO

/* 4. Drop duplicated identity/contact columns from dbo.employees */
IF EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'UX_employees_mobile_number' AND object_id = OBJECT_ID('dbo.employees'))
    DROP INDEX UX_employees_mobile_number ON dbo.employees;
GO

IF COL_LENGTH('dbo.employees', 'mobile_number') IS NOT NULL
    ALTER TABLE dbo.employees DROP COLUMN mobile_number;
GO

IF COL_LENGTH('dbo.employees', 'email') IS NOT NULL
    ALTER TABLE dbo.employees DROP COLUMN email;
GO

IF COL_LENGTH('dbo.employees', 'employee_name') IS NOT NULL
    ALTER TABLE dbo.employees DROP COLUMN employee_name;
GO

/* 5. Remap & enforce FK on dbo.user_session */
IF COL_LENGTH('dbo.user_session', 'UserType') IS NOT NULL
BEGIN
    UPDATE S
    SET S.UserID = E.UserID
    FROM dbo.user_session AS S
    INNER JOIN dbo.employees AS E ON E.Id = S.UserID
    WHERE UPPER(ISNULL(S.UserType, 'EMPLOYEE')) = 'EMPLOYEE';

    DELETE FROM dbo.user_session WHERE UserID NOT IN (SELECT UserID FROM dbo.users);

    DECLARE @DefSess NVARCHAR(200);
    SELECT @DefSess = dc.name
    FROM sys.default_constraints dc
    JOIN sys.columns c ON dc.parent_object_id = c.object_id AND dc.parent_column_id = c.column_id
    WHERE dc.parent_object_id = OBJECT_ID('dbo.user_session') AND c.name = 'UserType';
    IF @DefSess IS NOT NULL
        EXEC('ALTER TABLE dbo.user_session DROP CONSTRAINT [' + @DefSess + ']');

    ALTER TABLE dbo.user_session DROP COLUMN UserType;
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.foreign_keys WHERE name = 'FK_user_session_users' AND parent_object_id = OBJECT_ID('dbo.user_session'))
BEGIN
    ALTER TABLE dbo.user_session WITH CHECK ADD CONSTRAINT FK_user_session_users FOREIGN KEY (UserID) REFERENCES dbo.users(UserID);
END
GO

/* 6. Clean up dbo.otp UserType */
IF COL_LENGTH('dbo.otp', 'UserType') IS NOT NULL
BEGIN
    UPDATE O
    SET O.CreatedBy = E.UserID
    FROM dbo.otp AS O
    INNER JOIN dbo.employees AS E ON E.Id = O.CreatedBy
    WHERE UPPER(ISNULL(O.UserType, '')) = 'EMPLOYEE';

    ALTER TABLE dbo.otp DROP COLUMN UserType;
END
GO

/* 7. Remap & enforce FK on dbo.notifications */
IF COL_LENGTH('dbo.notifications', 'recipient_type') IS NOT NULL
BEGIN
    UPDATE N
    SET N.recipient_id = E.UserID
    FROM dbo.notifications AS N
    INNER JOIN dbo.employees AS E ON E.Id = N.recipient_id
    WHERE UPPER(ISNULL(N.recipient_type, 'EMPLOYEE')) = 'EMPLOYEE';

    DELETE FROM dbo.notifications WHERE recipient_id NOT IN (SELECT UserID FROM dbo.users);

    IF EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_notifications_recipient' AND object_id = OBJECT_ID('dbo.notifications'))
        DROP INDEX IX_notifications_recipient ON dbo.notifications;

    DECLARE @DefNotif NVARCHAR(200);
    SELECT @DefNotif = dc.name
    FROM sys.default_constraints dc
    JOIN sys.columns c ON dc.parent_object_id = c.object_id AND dc.parent_column_id = c.column_id
    WHERE dc.parent_object_id = OBJECT_ID('dbo.notifications') AND c.name = 'recipient_type';
    IF @DefNotif IS NOT NULL
        EXEC('ALTER TABLE dbo.notifications DROP CONSTRAINT [' + @DefNotif + ']');

    ALTER TABLE dbo.notifications DROP COLUMN recipient_type;
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_notifications_recipient' AND object_id = OBJECT_ID('dbo.notifications'))
BEGIN
    CREATE INDEX IX_notifications_recipient ON dbo.notifications (recipient_id, is_read, created_at DESC);
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.foreign_keys WHERE name = 'FK_notifications_users' AND parent_object_id = OBJECT_ID('dbo.notifications'))
BEGIN
    ALTER TABLE dbo.notifications WITH CHECK ADD CONSTRAINT FK_notifications_users FOREIGN KEY (recipient_id) REFERENCES dbo.users(UserID);
END
GO

/* 8. Remap & enforce FK on dbo.application_status_history */
IF COL_LENGTH('dbo.application_status_history', 'changed_by_type') IS NOT NULL
BEGIN
    UPDATE H
    SET H.changed_by_id = E.UserID
    FROM dbo.application_status_history AS H
    INNER JOIN dbo.employees AS E ON E.Id = H.changed_by_id
    WHERE UPPER(ISNULL(H.changed_by_type, '')) = 'EMPLOYEE';

    UPDATE dbo.application_status_history
    SET changed_by_id = NULL
    WHERE changed_by_id IS NOT NULL AND changed_by_id NOT IN (SELECT UserID FROM dbo.users);

    ALTER TABLE dbo.application_status_history DROP COLUMN changed_by_type;
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.foreign_keys WHERE name = 'FK_app_status_history_users' AND parent_object_id = OBJECT_ID('dbo.application_status_history'))
BEGIN
    ALTER TABLE dbo.application_status_history WITH CHECK ADD CONSTRAINT FK_app_status_history_users FOREIGN KEY (changed_by_id) REFERENCES dbo.users(UserID);
END
GO

/* 9. Add FKs on reviewer / approver columns */
IF NOT EXISTS (SELECT 1 FROM sys.foreign_keys WHERE name = 'FK_applications_approved_by' AND parent_object_id = OBJECT_ID('dbo.applications'))
    ALTER TABLE dbo.applications WITH CHECK ADD CONSTRAINT FK_applications_approved_by FOREIGN KEY (approved_by) REFERENCES dbo.users(UserID);
GO

IF NOT EXISTS (SELECT 1 FROM sys.foreign_keys WHERE name = 'FK_applications_accountant_by' AND parent_object_id = OBJECT_ID('dbo.applications'))
    ALTER TABLE dbo.applications WITH CHECK ADD CONSTRAINT FK_applications_accountant_by FOREIGN KEY (accountant_reviewed_by) REFERENCES dbo.users(UserID);
GO

IF NOT EXISTS (SELECT 1 FROM sys.foreign_keys WHERE name = 'FK_change_request_reviewed_by' AND parent_object_id = OBJECT_ID('dbo.change_request'))
    ALTER TABLE dbo.change_request WITH CHECK ADD CONSTRAINT FK_change_request_reviewed_by FOREIGN KEY (ReviewedBy) REFERENCES dbo.users(UserID);
GO

/* 10. Update Stored Procedures for unified dbo.users schema */
CREATE OR ALTER PROCEDURE [dbo].[LoginDetails]
    @mobileNumber VARCHAR(20)
AS
BEGIN
    SET NOCOUNT ON;
    SELECT
        U.UserID,
        U.FullName,
        U.EmployeeId,
        U.MobileNo,
        U.Email,
        U.UserGroupID,
        G.UserGroupName,
        COALESCE(G.RoleCode, UPPER(G.UserGroupName)) AS RoleCode,
        E.Id AS EmpNumericId,
        E.dob,
        E.retirement_date,
        E.designation,
        E.pension_type,
        E.department,
        E.status AS employee_status
    FROM dbo.users AS U
    INNER JOIN dbo.user_group AS G ON G.UserGroupID = U.UserGroupID AND G.isActive = 1 AND G.Deleted = 0
    LEFT JOIN dbo.employees AS E ON E.UserID = U.UserID
    WHERE U.MobileNo = LTRIM(RTRIM(@mobileNumber))
      AND U.isActive = 1
      AND U.Deleted = 0;
END;
GO

CREATE OR ALTER PROCEDURE [dbo].[UserSessionTransaction]
	@UserID INT = 0,
	@SessionToken VARCHAR(128) = NULL,
	@IPAddress VARCHAR(64) = NULL,
	@UserAgent NVARCHAR(500) = NULL,
	@status VARCHAR(50) = NULL
AS
BEGIN
	SET NOCOUNT ON;

	IF(@status = 'Start')
	BEGIN
		IF(NOT EXISTS (SELECT 1 FROM dbo.users WHERE UserID = @UserID AND Deleted = 0 AND isActive = 1) OR ISNULL(@SessionToken, '') = '')
		BEGIN
			SELECT CAST(0 AS BIGINT) AS SessionID, 'Unable to start the session' AS Message;
			RETURN;
		END

		UPDATE dbo.user_session SET isActive = 0, EndedOn = SYSDATETIME()
		WHERE UserID = @UserID AND isActive = 1;

		INSERT INTO dbo.user_session (UserID, SessionToken, IPAddress, UserAgent)
		VALUES (@UserID, @SessionToken, @IPAddress, @UserAgent);

		SELECT CAST(SCOPE_IDENTITY() AS BIGINT) AS SessionID, 'Session started' AS Message;
	END
	ELSE IF(@status = 'Validate')
	BEGIN
		SELECT CAST(CASE WHEN EXISTS (
			SELECT 1 FROM dbo.user_session AS S
			WHERE S.UserID = @UserID AND S.SessionToken = @SessionToken AND S.isActive = 1
		) THEN 1 ELSE 0 END AS BIT) AS IsValid;
	END
	ELSE IF(@status = 'End')
	BEGIN
		UPDATE dbo.user_session SET isActive = 0, EndedOn = SYSDATETIME()
		WHERE UserID = @UserID AND SessionToken = @SessionToken AND isActive = 1;

		SELECT 'Session ended' AS Message;
	END
END;
GO
