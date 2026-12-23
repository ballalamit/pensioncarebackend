/*
  Migration 004: Rename dbo.users -> dbo.admin (Admins & Accountants only)
  and add UserType to dbo.user_session so employees (Pensioners) and admin
  (Admins & Accountants) can both authenticate via OTP without ID collisions.
*/

USE [MMRDA_Life_Certificate];
GO

/* 1. Rename dbo.users -> dbo.admin */
IF EXISTS (SELECT 1 FROM sys.tables WHERE schema_id = SCHEMA_ID('dbo') AND name COLLATE Latin1_General_CS_AS = 'users')
   AND NOT EXISTS (SELECT 1 FROM sys.tables WHERE schema_id = SCHEMA_ID('dbo') AND name COLLATE Latin1_General_CS_AS = 'admin')
BEGIN
    EXEC sp_rename 'dbo.users', 'admin';
END
GO

/* 2. Allow EmployeeId to be NULL on dbo.admin (Admins/Accountants may not have an employee ID) */
IF COL_LENGTH('dbo.admin', 'EmployeeId') IS NOT NULL
    ALTER TABLE dbo.admin ALTER COLUMN EmployeeId VARCHAR(20) NULL;
GO

/* 3. Add UserType ('EMPLOYEE' | 'ADMIN') to dbo.user_session */
IF COL_LENGTH('dbo.user_session', 'UserType') IS NULL
    ALTER TABLE dbo.user_session ADD UserType VARCHAR(20) NOT NULL CONSTRAINT DF_user_session_UserType DEFAULT ('EMPLOYEE');
GO

/* 4. Add UserType ('EMPLOYEE' | 'ADMIN') to dbo.otp for audit clarity */
IF COL_LENGTH('dbo.otp', 'UserType') IS NULL
    ALTER TABLE dbo.otp ADD UserType VARCHAR(20) NULL;
GO

/* 5. Update LoginDetails SP */
CREATE OR ALTER PROCEDURE [dbo].[LoginDetails]
    @mobileNumber VARCHAR(20)
AS
BEGIN
    SET NOCOUNT ON;
    SELECT
        'EMPLOYEE' AS UserType,
        E.Id AS UserID,
        2 AS UserGroupID,
        E.employee_Id AS EmployeeId,
        E.*
    FROM dbo.employees AS E
    WHERE E.mobile_number = @mobileNumber;
END;
GO

/* 6. Update UserSessionTransaction SP */
CREATE OR ALTER PROCEDURE [dbo].[UserSessionTransaction]
	@UserID INT = 0,
	@UserType VARCHAR(20) = 'ADMIN',
	@SessionToken VARCHAR(128) = NULL,
	@IPAddress VARCHAR(64) = NULL,
	@UserAgent NVARCHAR(500) = NULL,
	@status VARCHAR(50) = NULL
AS
BEGIN
	SET NOCOUNT ON;

	IF(@status = 'Start')
	BEGIN
		IF(@UserType = 'EMPLOYEE')
		BEGIN
			IF(NOT EXISTS (SELECT 1 FROM dbo.employees WHERE Id = @UserID AND ISNULL(status, 'Active') = 'Active') OR ISNULL(@SessionToken, '') = '')
			BEGIN
				SELECT CAST(0 AS BIGINT) AS SessionID, 'Unable to start the session' AS Message;
				RETURN;
			END
		END
		ELSE
		BEGIN
			IF(NOT EXISTS (SELECT 1 FROM dbo.admin WHERE UserID = @UserID AND Deleted = 0 AND isActive = 1) OR ISNULL(@SessionToken, '') = '')
			BEGIN
				SELECT CAST(0 AS BIGINT) AS SessionID, 'Unable to start the session' AS Message;
				RETURN;
			END
		END

		UPDATE dbo.user_session SET isActive = 0, EndedOn = SYSDATETIME()
		WHERE UserID = @UserID AND UserType = @UserType AND isActive = 1;

		INSERT INTO dbo.user_session (UserID, UserType, SessionToken, IPAddress, UserAgent)
		VALUES (@UserID, @UserType, @SessionToken, @IPAddress, @UserAgent);

		SELECT CAST(SCOPE_IDENTITY() AS BIGINT) AS SessionID, 'Session started' AS Message;
	END
	ELSE IF(@status = 'Validate')
	BEGIN
		SELECT CAST(CASE WHEN EXISTS (
			SELECT 1 FROM dbo.user_session AS S
			WHERE S.UserID = @UserID AND S.UserType = @UserType AND S.SessionToken = @SessionToken AND S.isActive = 1
		) THEN 1 ELSE 0 END AS BIT) AS IsValid;
	END
	ELSE IF(@status = 'End')
	BEGIN
		UPDATE dbo.user_session SET isActive = 0, EndedOn = SYSDATETIME()
		WHERE UserID = @UserID AND UserType = @UserType AND SessionToken = @SessionToken AND isActive = 1;

		SELECT CAST(1 AS BIGINT) AS SessionID, 'Session ended' AS Message;
	END
END;
GO

/* 7. Update UserTransaction SP to target dbo.admin (Admins & Accountants) */
CREATE OR ALTER PROCEDURE [dbo].[UserTransaction]
	@UserID INT = 0,
	@UserSessionID BIGINT = 0,
	@TargetUserID INT = 0,
	@FullName NVARCHAR(150) = NULL,
	@MobileNo VARCHAR(20) = NULL,
	@UserGroupID INT = 0,
	@IsActive BIT = 1,
	@OTP VARCHAR(10) = NULL,
	@TestOTP VARCHAR(10) = NULL,
	@status VARCHAR(50) = NULL,
	@EmpId VARCHAR(20) = NULL
AS
BEGIN
	SET NOCOUNT ON;

	DECLARE @CUserID INT = NULLIF(@UserID, 0);
	DECLARE @CSessionID BIGINT = NULLIF(@UserSessionID, 0);
	DECLARE @Message NVARCHAR(500) = '';
	DECLARE @Result INT = 0;

	IF(@status = 'Get')
	BEGIN
		SELECT AM.UserID, AM.FullName, RTRIM(AM.MobileNo) AS MobileNo, AM.UserGroupID, UG.UserGroupName, AM.isActive AS IsActive
		FROM dbo.admin AS AM
			INNER JOIN dbo.user_group AS UG ON UG.UserGroupID = AM.UserGroupID
		WHERE AM.Deleted = 0 AND (@TargetUserID = 0 OR AM.UserID = @TargetUserID)
		ORDER BY AM.FullName;
	END
	ELSE IF(@status = 'GetGroups')
	BEGIN
		SELECT UserGroupID, UserGroupName FROM dbo.user_group WHERE Deleted = 0 AND isActive = 1 ORDER BY UserGroupName;
	END
	ELSE IF(@status = 'Save')
	BEGIN
		SET @FullName = LTRIM(RTRIM(ISNULL(@FullName, '')));
		SET @MobileNo = LTRIM(RTRIM(ISNULL(@MobileNo, '')));

		IF(@FullName = '' OR LEN(@FullName) > 150) SET @Message = 'Enter the full name';
		ELSE IF(LEN(@MobileNo) <> 10 OR @MobileNo LIKE '%[^0-9]%' OR @MobileNo NOT LIKE '[6-9]%') SET @Message = 'Enter a valid 10 digit mobile number';
		ELSE IF(NOT EXISTS (SELECT 1 FROM dbo.user_group WHERE UserGroupID = @UserGroupID AND Deleted = 0 AND isActive = 1)) SET @Message = 'Select a role';
		ELSE IF(@TargetUserID > 0 AND NOT EXISTS (SELECT 1 FROM dbo.admin WHERE UserID = @TargetUserID AND Deleted = 0)) SET @Message = 'This user no longer exists';
		ELSE IF(EXISTS (SELECT 1 FROM dbo.admin WHERE MobileNo = @MobileNo AND Deleted = 0 AND UserID <> @TargetUserID)) SET @Message = 'This mobile number is already used by another admin/accountant';

		IF(@Message = '')
		BEGIN
			IF(@TargetUserID = 0)
			BEGIN
				INSERT INTO dbo.admin (FullName, MobileNo, UserGroupID, isActive, CreatedBy, UserSessionID, EmployeeId)
				VALUES (@FullName, @MobileNo, @UserGroupID, @IsActive, @CUserID, @CSessionID, @EmpId);
				SET @Result = SCOPE_IDENTITY();
			END
			ELSE
			BEGIN
				UPDATE dbo.admin SET FullName = @FullName, MobileNo = @MobileNo, UserGroupID = @UserGroupID, isActive = @IsActive,
					LastModifiedBy = @CUserID, LastModifiedOn = SYSDATETIME(), UserSessionID = @CSessionID, EmployeeId = @EmpId
				WHERE UserID = @TargetUserID;
				SET @Result = @TargetUserID;

				IF(@IsActive = 0)
					UPDATE dbo.user_session SET isActive = 0, EndedOn = SYSDATETIME() WHERE UserID = @TargetUserID AND UserType = 'ADMIN' AND isActive = 1;
			END
		END

		SELECT @Result AS UserID, @Message AS Message;
	END
END;
GO
