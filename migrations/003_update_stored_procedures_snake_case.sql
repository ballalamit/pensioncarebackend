/*
  Migration 003: Update Stored Procedures to reference lowercase snake_case tables
*/

USE [MMRDA_Life_Certificate];
GO

CREATE OR ALTER PROCEDURE [dbo].[AadhaarVerificationsTransaction]
(
    @verification_id BIGINT = 0,
    @application_id VARCHAR(25) = NULL,
    @provider_transaction_id VARCHAR(150) = NULL,
    @verification_status VARCHAR(50) = NULL,
    @failure_reason VARCHAR(MAX) = NULL,
    @Flag VARCHAR(10)
)
AS
BEGIN
    SET NOCOUNT ON;

    BEGIN TRY
        IF (@Flag = 'INSERT')
        BEGIN
            INSERT INTO dbo.aadhaar_verifications
            (
                application_id,
                provider_transaction_id,
                verification_status,
                verification_date,
                failure_reason
            )
            VALUES
            (
                @application_id,
                @provider_transaction_id,
                @verification_status,
                GETDATE(),
                @failure_reason
            );

            DECLARE @NewID BIGINT = SCOPE_IDENTITY();

            SELECT
                verification_id,
                application_id,
                'Aadhaar verification inserted successfully' AS Message
            FROM dbo.aadhaar_verifications
            WHERE verification_id = @NewID;
        END
        ELSE IF (@Flag = 'UPDATE')
        BEGIN
            UPDATE dbo.aadhaar_verifications
            SET
                application_id = @application_id,
                provider_transaction_id = @provider_transaction_id,
                verification_status = @verification_status,
                verification_date = GETDATE(),
                failure_reason = @failure_reason
            WHERE verification_id = @verification_id;

            SELECT @@ROWCOUNT AS AffectedRows;
        END
        ELSE IF (@Flag = 'SELECT')
        BEGIN
            SELECT *
            FROM dbo.aadhaar_verifications
            WHERE
                (@verification_id = 0 OR verification_id = @verification_id)
                AND (@application_id IS NULL OR application_id = @application_id);
        END
        ELSE IF (@Flag = 'DELETE')
        BEGIN
            DELETE FROM dbo.aadhaar_verifications
            WHERE verification_id = @verification_id;

            SELECT @@ROWCOUNT AS AffectedRows;
        END
        ELSE
        BEGIN
            THROW 50001, 'Invalid Flag. Use INSERT, UPDATE, SELECT or DELETE.', 1;
        END
    END TRY
    BEGIN CATCH
        SELECT
            ERROR_NUMBER() AS ErrorNumber,
            ERROR_MESSAGE() AS ErrorMessage,
            ERROR_LINE() AS ErrorLine;
    END CATCH
END;
GO

CREATE OR ALTER PROCEDURE [dbo].[ApplicationsTransaction]
(
    @Id BIGINT = 0,
    @employee_id VARCHAR(50) = NULL,
    @employment_status BIT = NULL,
    @remarriage_status BIT = NULL,
    @remarriage_date DATE = NULL,
    @certificate_declaration BIT = NULL,
    @aadhaar_verification_status VARCHAR(50) = NULL,
    @verification_date DATE = NULL,
    @aadhaar_unverified_reason VARCHAR(MAX) = NULL,
    @application_status VARCHAR(50) = NULL,
    @rejection_reason VARCHAR(MAX) = NULL,
    @organization_name VARCHAR(200) = NULL,
    @organization_address VARCHAR(MAX) = NULL,
    @new_Company_appointment_date DATE = NULL,
    @salary_details VARCHAR(MAX) = NULL,
    @UserSessionId INT = NULL,
    @CreatedBy VARCHAR(30) = NULL,
    @Flag VARCHAR(10)
)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    BEGIN TRY
        IF UPPER(@Flag) = 'INSERT'
        BEGIN
            BEGIN TRANSACTION;

            INSERT INTO dbo.applications
            (
                APPLICATION_ID,
                employee_id,
                application_date,
                verification_year,
                employment_status,
                remarriage_status,
                remarriage_date,
                certificate_declaration,
                aadhaar_verification_status,
                verification_date,
                aadhaar_unverified_reason,
                application_approved_date,
                application_status,
                rejection_reason,
                CreatedBy,
                createdOn,
                UserSessionId
            )
            VALUES
            (
                'TEMP',
                @employee_id,
                GETDATE(),
                YEAR(GETDATE()),
                @employment_status,
                @remarriage_status,
                @remarriage_date,
                @certificate_declaration,
                @aadhaar_verification_status,
                @verification_date,
                @aadhaar_unverified_reason,
                GETDATE(),
                @application_status,
                @rejection_reason,
                @CreatedBy,
                GETDATE(),
                @UserSessionId
            );

            DECLARE @NewId BIGINT = SCOPE_IDENTITY();
            DECLARE @NewApplicationId VARCHAR(25);

            SET @NewApplicationId =
                'ALV' + CAST(YEAR(GETDATE()) AS VARCHAR(4)) + '/' + RIGHT('000000' + CAST(@NewId AS VARCHAR(20)), 6);

            UPDATE dbo.applications
            SET APPLICATION_ID = @NewApplicationId
            WHERE Id = @NewId;

            INSERT INTO dbo.employment_details
            (
                application_id,
                organization_name,
                organization_address,
                new_Company_appointment_date,
                salary_details
            )
            VALUES
            (
                @NewId,
                @organization_name,
                @organization_address,
                @new_Company_appointment_date,
                @salary_details
            );

            COMMIT TRANSACTION;

            SELECT
                Id,
                APPLICATION_ID,
                'Application inserted successfully' AS Message
            FROM dbo.applications
            WHERE Id = @NewId;
        END
        ELSE IF UPPER(@Flag) = 'UPDATE'
        BEGIN
            UPDATE dbo.applications
            SET
                employee_id = @employee_id,
                verification_year = YEAR(GETDATE()),
                employment_status = @employment_status,
                remarriage_status = @remarriage_status,
                remarriage_date = @remarriage_date,
                certificate_declaration = @certificate_declaration,
                aadhaar_verification_status = @aadhaar_verification_status,
                verification_date = @verification_date,
                aadhaar_unverified_reason = @aadhaar_unverified_reason,
                application_approved_date = GETDATE(),
                application_status = @application_status,
                rejection_reason = @rejection_reason,
                UserSessionId = @UserSessionId
            WHERE Id = @Id;

            SELECT @@ROWCOUNT AS AffectedRows;
        END
        ELSE IF UPPER(@Flag) = 'SELECT'
        BEGIN
            SELECT *
            FROM dbo.applications
            WHERE (@Id = 0 OR Id = @Id);
        END
        ELSE IF UPPER(@Flag) = 'DELETE'
        BEGIN
            DELETE FROM dbo.applications
            WHERE Id = @Id;

            SELECT @@ROWCOUNT AS AffectedRows;
        END
        ELSE
        BEGIN
            ;THROW 50001, 'Invalid Flag.', 1;
        END
    END TRY
    BEGIN CATCH
        IF XACT_STATE() <> 0
            ROLLBACK TRANSACTION;
        ;THROW;
    END CATCH
END;
GO

CREATE OR ALTER PROCEDURE [dbo].[ChangeRequestTransaction]
(
    @ChangeRequestID INT = 0,
    @OldNumber VARCHAR(15) = NULL,
    @NewNumber VARCHAR(15) = NULL,
    @AdharNumber VARCHAR(MAX) = NULL,
    @EmpId VARCHAR(50) = NULL,
    @Status BIT = NULL,
    @EmpName VARCHAR(50) = NULL,
    @UserSessionId INT = NULL,
    @RejectedReason VARCHAR(MAX) = NULL,
    @Flag VARCHAR(10)
)
AS
BEGIN
    SET NOCOUNT ON;

    BEGIN TRY
        IF @Flag = 'INSERT'
        BEGIN
            INSERT INTO dbo.change_request
            (
                OldNumber,
                NewNumber,
                AdharNumber,
                EmpId,
                CreatedDate,
                Status,
                EmpName,
                UserSessionId,
                RejectedReason
            )
            VALUES
            (
                @OldNumber,
                @NewNumber,
                @AdharNumber,
                @EmpId,
                GETDATE(),
                @Status,
                @EmpName,
                @UserSessionId,
                @RejectedReason
            );

            DECLARE @NewID INT = SCOPE_IDENTITY();

            SELECT
                ChangeRequestID,
                'Change request inserted successfully' AS Message
            FROM dbo.change_request
            WHERE ChangeRequestID = @NewID;
        END
        ELSE IF @Flag = 'UPDATE'
        BEGIN
            UPDATE dbo.change_request
            SET
                OldNumber = @OldNumber,
                NewNumber = @NewNumber,
                AdharNumber = @AdharNumber,
                EmpId = @EmpId,
                Status = @Status,
                EmpName = @EmpName,
                UserSessionId = @UserSessionId,
                RejectedReason = @RejectedReason
            WHERE ChangeRequestID = @ChangeRequestID;

            SELECT @@ROWCOUNT AS AffectedRows;
        END
        ELSE IF @Flag = 'SELECT'
        BEGIN
            SELECT *
            FROM dbo.change_request
            WHERE
                (@ChangeRequestID = 0 OR ChangeRequestID = @ChangeRequestID)
                AND (@EmpId IS NULL OR EmpId = @EmpId);
        END
        ELSE IF @Flag = 'DELETE'
        BEGIN
            DELETE FROM dbo.change_request
            WHERE ChangeRequestID = @ChangeRequestID;

            SELECT @@ROWCOUNT AS AffectedRows;
        END
        ELSE
        BEGIN
            THROW 50001, 'Invalid Flag.', 1;
        END
    END TRY
    BEGIN CATCH
        SELECT
            ERROR_NUMBER() AS ErrorNumber,
            ERROR_MESSAGE() AS ErrorMessage,
            ERROR_LINE() AS ErrorLine;
    END CATCH
END;
GO

CREATE OR ALTER PROCEDURE [dbo].[EmployeeTransaction]
(
    @Id INT = 0,
    @employee_Id VARCHAR(50) = NULL,
    @employee_name VARCHAR(200) = NULL,
    @mobile_number VARCHAR(20) = NULL,
    @email VARCHAR(150) = NULL,
    @aadhaar_encrypted VARCHAR(500) = NULL,
    @pan_encrypted VARCHAR(500) = NULL,
    @dob DATE = NULL,
    @retirement_date DATE = NULL,
    @designation VARCHAR(150) = NULL,
    @pension_type VARCHAR(100) = NULL,
    @department VARCHAR(150) = NULL,
    @status VARCHAR(50) = 'Active',
    @inactive_reason VARCHAR(MAX) = NULL,
    @UserSessionId INT = NULL,

    @account_holder_name VARCHAR(200) = NULL,
    @bank_name VARCHAR(150) = NULL,
    @branch_name VARCHAR(150) = NULL,
    @account_number_encrypted VARCHAR(500) = NULL,
    @ifsc_code VARCHAR(20) = NULL,

    @State VARCHAR(150) = NULL,
    @City VARCHAR(150) = NULL,
    @address VARCHAR(MAX) = NULL,
    @pincode VARCHAR(10) = NULL,

    @Message VARCHAR(500) OUTPUT,
    @IsSuccess BIT OUTPUT
)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    SET @IsSuccess = 0;
    SET @Message = '';

    BEGIN TRY
        IF NULLIF(LTRIM(RTRIM(@employee_Id)), '') IS NULL
        BEGIN
            SET @Message = 'Enter Employee ID.';
            RETURN;
        END;

        IF NULLIF(LTRIM(RTRIM(@employee_name)), '') IS NULL
        BEGIN
            SET @Message = 'Enter the full name.';
            RETURN;
        END;

        IF EXISTS
        (
            SELECT 1
            FROM dbo.employees
            WHERE employee_Id = @employee_Id
              AND Id <> ISNULL(@Id, 0)
        )
        BEGIN
            SET @Message = 'Employee ID already exists.';
            RETURN;
        END;

        IF @dob IS NOT NULL
           AND @retirement_date IS NOT NULL
           AND @retirement_date < @dob
        BEGIN
            SET @Message = 'Retirement date cannot be earlier than date of birth.';
            RETURN;
        END;

        BEGIN TRANSACTION;

        IF ISNULL(@Id, 0) = 0
        BEGIN
            INSERT INTO dbo.employees
            (
                employee_Id, employee_name, mobile_number,
                email, aadhaar_encrypted, pan_encrypted,
                dob, retirement_date, designation,
                pension_type, department, status,
                inactive_reason, UserSessionId
            )
            VALUES
            (
                @employee_Id, @employee_name, @mobile_number,
                @email, @aadhaar_encrypted, @pan_encrypted,
                @dob, @retirement_date, @designation,
                @pension_type, @department, @status,
                @inactive_reason, @UserSessionId
            );

            SET @Id = CONVERT(INT, SCOPE_IDENTITY());
        END
        ELSE
        BEGIN
            IF NOT EXISTS (SELECT 1 FROM dbo.employees WHERE Id = @Id)
                THROW 50001, 'Employee record not found.', 1;

            UPDATE dbo.employees
            SET
                employee_Id = @employee_Id,
                employee_name = @employee_name,
                mobile_number = @mobile_number,
                email = @email,
                aadhaar_encrypted = @aadhaar_encrypted,
                pan_encrypted = @pan_encrypted,
                dob = @dob,
                retirement_date = @retirement_date,
                designation = @designation,
                pension_type = @pension_type,
                department = @department,
                status = @status,
                inactive_reason = @inactive_reason,
                UserSessionId = @UserSessionId
            WHERE Id = @Id;
        END;

        IF EXISTS (SELECT 1 FROM dbo.bank_details WHERE EmpId = @Id)
        BEGIN
            UPDATE dbo.bank_details
            SET
                employee_Number = @employee_Id,
                account_holder_name = @account_holder_name,
                bank_name = @bank_name,
                branch_name = @branch_name,
                account_number_encrypted = @account_number_encrypted,
                ifsc_code = @ifsc_code
            WHERE EmpId = @Id;
        END
        ELSE IF
        (
            ISNULL(@bank_name, '') <> ''
            OR ISNULL(@account_holder_name, '') <> ''
            OR ISNULL(@account_number_encrypted, '') <> ''
        )
        BEGIN
            INSERT INTO dbo.bank_details
            (
                EmpId, employee_Number, account_holder_name,
                bank_name, branch_name,
                account_number_encrypted, ifsc_code
            )
            VALUES
            (
                @Id, @employee_Id, @account_holder_name,
                @bank_name, @branch_name,
                @account_number_encrypted, @ifsc_code
            );
        END;

        IF EXISTS (SELECT 1 FROM dbo.employee_address WHERE EmpId = @Id)
        BEGIN
            UPDATE dbo.employee_address
            SET
                employee_Number = @employee_Id,
                state = @State,
                city = @City,
                address = @address,
                pincode = @pincode
            WHERE EmpId = @Id;
        END
        ELSE IF
        (
            @State IS NOT NULL
            OR @City IS NOT NULL
            OR ISNULL(@address, '') <> ''
            OR ISNULL(@pincode, '') <> ''
        )
        BEGIN
            INSERT INTO dbo.employee_address
            (
                EmpId, employee_Number, state,
                city, address, pincode
            )
            VALUES
            (
                @Id, @employee_Id, @State,
                @City, @address, @pincode
            );
        END;

        COMMIT TRANSACTION;

        SET @IsSuccess = 1;
        SET @Message = 'Employee details saved successfully.';

        SELECT
            @Id AS EmployeeId,
            @employee_Id AS EmployeeNumber,
            @Message AS Message,
            @IsSuccess AS IsSuccess;
    END TRY
    BEGIN CATCH
        IF XACT_STATE() <> 0
            ROLLBACK TRANSACTION;

        SET @IsSuccess = 0;
        SET @Message = ERROR_MESSAGE();

        SELECT
            @Message AS Message,
            @IsSuccess AS IsSuccess;
    END CATCH
END;
GO

CREATE OR ALTER PROCEDURE [dbo].[LoginDetails]
    @mobileNumber VARCHAR(20)
AS
BEGIN
    SET NOCOUNT ON;
    SELECT
        U.UserID,
        U.UserGroupID,
        U.EmployeeId,
        E.*
    FROM dbo.users AS U
    LEFT JOIN dbo.employees AS E
        ON U.EmployeeId = E.employee_Id
    WHERE E.mobile_number = @mobileNumber OR U.MobileNo = @mobileNumber;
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
	SET NOCOUNT ON

	IF(@status = 'Start')
	BEGIN
		IF(NOT EXISTS (SELECT 1 FROM dbo.users WHERE UserID = @UserID AND Deleted = 0 AND isActive = 1) OR ISNULL(@SessionToken, '') = '')
		BEGIN
			SELECT CAST(0 AS BIGINT) AS SessionID, 'Unable to start the session' AS Message
			RETURN
		END

		UPDATE dbo.user_session SET isActive = 0, EndedOn = SYSDATETIME() WHERE UserID = @UserID AND isActive = 1

		INSERT INTO dbo.user_session (UserID, SessionToken, IPAddress, UserAgent) VALUES (@UserID, @SessionToken, @IPAddress, @UserAgent)

		SELECT CAST(SCOPE_IDENTITY() AS BIGINT) AS SessionID, 'Session started' AS Message
	END
	ELSE IF(@status = 'Validate')
	BEGIN
		SELECT CAST(CASE WHEN EXISTS (SELECT 1 FROM dbo.user_session AS S INNER JOIN dbo.users AS U ON U.UserID = S.UserID AND U.isActive = 1 AND U.Deleted = 0
				WHERE S.UserID = @UserID AND S.SessionToken = @SessionToken AND S.isActive = 1)
			THEN 1 ELSE 0 END AS BIT) AS IsValid
	END
	ELSE IF(@status = 'Resolve')
	BEGIN
		SELECT S.SessionID, U.UserID, U.FullName, RTRIM(U.MobileNo) AS MobileNo, G.UserGroupName AS RoleName,
			CAST(G.IsDashboardAllow AS BIT) AS IsDashboardAllow,
			CAST(G.IsProjectAllow AS BIT) AS IsProjectAllow,
			CAST(G.IsCreateUserAllow AS BIT) AS IsCreateUserAllow,
			CAST(G.IsEntryAllow AS BIT) AS IsEntryAllow
		FROM dbo.user_session AS S
			INNER JOIN dbo.users AS U ON U.UserID = S.UserID AND U.isActive = 1 AND U.Deleted = 0
			INNER JOIN dbo.user_group AS G ON G.UserGroupID = U.UserGroupID AND G.isActive = 1 AND G.Deleted = 0
		WHERE S.SessionToken = @SessionToken AND S.isActive = 1
	END
	ELSE IF(@status = 'End')
	BEGIN
		UPDATE dbo.user_session SET isActive = 0, EndedOn = SYSDATETIME() WHERE UserID = @UserID AND SessionToken = @SessionToken AND isActive = 1

		SELECT CAST(1 AS BIGINT) AS SessionID, 'Session ended' AS Message
	END
END;
GO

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
	SET NOCOUNT ON

	DECLARE @CUserID INT = NULLIF(@UserID, 0)
	DECLARE @CSessionID BIGINT = NULLIF(@UserSessionID, 0)
	DECLARE @Message NVARCHAR(500) = ''
	DECLARE @Result INT = 0
	DECLARE @OtpID INT, @OtpValue VARCHAR(10), @OtpValidTo DATETIME2(0), @OtpAttempts INT, @LoginUserID INT

	IF(@status = 'GenerateOTP')
	BEGIN
		IF(NOT EXISTS (SELECT 1 FROM dbo.users AS U INNER JOIN dbo.user_group AS G ON G.UserGroupID = U.UserGroupID AND G.isActive = 1 AND G.Deleted = 0
				WHERE U.MobileNo = @MobileNo AND U.Deleted = 0 AND U.isActive = 1))
		BEGIN
			SELECT 0 AS OTPID
		END
		ELSE IF((SELECT COUNT(*) FROM dbo.otp WHERE MobileNo = @MobileNo AND CreatedOn > DATEADD(HOUR, -1, SYSDATETIME())) >= 10)
		BEGIN
			SELECT -1 AS OTPID
		END
		ELSE
		BEGIN
			UPDATE dbo.otp SET isActive = 0 WHERE MobileNo = @MobileNo AND isActive = 1 AND Deleted = 0

			INSERT INTO dbo.otp (MobileNo, OTP, ValidTo, CreatedBy)
			SELECT @MobileNo, @OTP, DATEADD(MINUTE, 1, SYSDATETIME()), UserID
			FROM dbo.users WHERE MobileNo = @MobileNo AND Deleted = 0 AND isActive = 1

			SELECT CAST(SCOPE_IDENTITY() AS INT) AS OTPID
		END
	END
	ELSE IF(@status = 'VerifyOTP')
	BEGIN
		SELECT @LoginUserID = U.UserID
		FROM dbo.users AS U INNER JOIN dbo.user_group AS G ON G.UserGroupID = U.UserGroupID AND G.isActive = 1 AND G.Deleted = 0
		WHERE U.MobileNo = @MobileNo AND U.Deleted = 0 AND U.isActive = 1

		SELECT TOP 1 @OtpID = OTPID, @OtpValue = OTP, @OtpValidTo = ValidTo, @OtpAttempts = Attempts
		FROM dbo.otp WHERE MobileNo = @MobileNo AND isActive = 1 AND Deleted = 0
		ORDER BY OTPID DESC

		IF(@LoginUserID IS NULL) SET @Message = 'Please request a new OTP'
		ELSE IF(ISNULL(@TestOTP, '') <> '' AND ISNULL(@OTP, '') = @TestOTP) SET @Message = ''
		ELSE IF(@OtpID IS NULL) SET @Message = 'Please request a new OTP'
		ELSE IF(@OtpValidTo <= SYSDATETIME())
		BEGIN
			UPDATE dbo.otp SET isActive = 0 WHERE OTPID = @OtpID
			SET @Message = 'The OTP has expired. Please request a new OTP'
		END
		ELSE IF(@OtpAttempts >= 5)
		BEGIN
			UPDATE dbo.otp SET isActive = 0 WHERE OTPID = @OtpID
			SET @Message = 'Too many wrong attempts. Please request a new OTP'
		END
		ELSE IF(@OtpValue <> ISNULL(@OTP, ''))
		BEGIN
			UPDATE dbo.otp SET Attempts = Attempts + 1 WHERE OTPID = @OtpID
			SET @Message = 'Incorrect OTP. Please try again'
		END

		IF(@Message = '')
		BEGIN
			UPDATE dbo.otp SET isActive = 0, UsedOn = SYSDATETIME() WHERE OTPID = @OtpID

			SELECT UM.UserID, UM.FullName, RTRIM(UM.MobileNo) AS MobileNo,
				UG.UserGroupName AS RoleName
			FROM dbo.users AS UM INNER JOIN dbo.user_group AS UG ON UG.UserGroupID = UM.UserGroupID
			WHERE UM.UserID = @LoginUserID
		END
		ELSE
		BEGIN
			SELECT CAST(NULL AS INT) AS UserID, CAST(NULL AS NVARCHAR(150)) AS FullName, CAST(NULL AS VARCHAR(10)) AS MobileNo,
				CAST(NULL AS NVARCHAR(100)) AS RoleName, CAST(0 AS BIT) AS IsDashboardAllow, CAST(0 AS BIT) AS IsProjectAllow,
				CAST(0 AS BIT) AS IsCreateUserAllow, CAST(0 AS BIT) AS IsEntryAllow, @Message AS Message
		END
	END
	ELSE IF(@status = 'Get')
	BEGIN
		SELECT UM.UserID, UM.FullName, RTRIM(UM.MobileNo) AS MobileNo, UM.UserGroupID, UG.UserGroupName, UM.isActive AS IsActive,
			0 AS LocationCount
		FROM dbo.users AS UM
			INNER JOIN dbo.user_group AS UG ON UG.UserGroupID = UM.UserGroupID
		WHERE UM.Deleted = 0 AND (@TargetUserID = 0 OR UM.UserID = @TargetUserID)
		ORDER BY UM.FullName
	END
	ELSE IF(@status = 'GetGroups')
	BEGIN
		SELECT UserGroupID, UserGroupName FROM dbo.user_group WHERE Deleted = 0 AND isActive = 1 ORDER BY UserGroupName
	END
	ELSE IF(@status = 'Save')
	BEGIN
		SET @FullName = LTRIM(RTRIM(ISNULL(@FullName, '')))
		SET @MobileNo = LTRIM(RTRIM(ISNULL(@MobileNo, '')))

		IF(@FullName = '' OR LEN(@FullName) > 150) SET @Message = 'Enter the full name'
		ELSE IF(LEN(@MobileNo) <> 10 OR @MobileNo LIKE '%[^0-9]%' OR @MobileNo NOT LIKE '[6-9]%') SET @Message = 'Enter a valid 10 digit mobile number'
		ELSE IF(NOT EXISTS (SELECT 1 FROM dbo.user_group WHERE UserGroupID = @UserGroupID AND Deleted = 0 AND isActive = 1)) SET @Message = 'Select a role'
		ELSE IF(@TargetUserID > 0 AND NOT EXISTS (SELECT 1 FROM dbo.users WHERE UserID = @TargetUserID AND Deleted = 0)) SET @Message = 'This user no longer exists'
		ELSE IF(EXISTS (SELECT 1 FROM dbo.users WHERE MobileNo = @MobileNo AND Deleted = 0 AND UserID <> @TargetUserID)) SET @Message = 'This mobile number is already used by another user'
		ELSE IF(@TargetUserID > 0
			AND (@IsActive = 0 OR NOT EXISTS (SELECT 1 FROM dbo.user_group WHERE UserGroupID = @UserGroupID AND IsCreateUserAllow = 1))
			AND NOT EXISTS (SELECT 1 FROM dbo.users AS U INNER JOIN dbo.user_group AS G ON G.UserGroupID = U.UserGroupID
				WHERE G.IsCreateUserAllow = 1 AND G.isActive = 1 AND G.Deleted = 0 AND U.isActive = 1 AND U.Deleted = 0 AND U.UserID <> @TargetUserID))
			SET @Message = 'At least one active admin who can manage users is required'

		IF(@Message = '')
		BEGIN
			IF(@TargetUserID = 0)
			BEGIN
				INSERT INTO dbo.users (FullName, MobileNo, UserGroupID, isActive, CreatedBy, UserSessionID, EmployeeId)
				VALUES (@FullName, @MobileNo, @UserGroupID, @IsActive, @CUserID, @CSessionID, @EmpId)
				SET @Result = SCOPE_IDENTITY()
			END
			ELSE
			BEGIN
				UPDATE dbo.users SET FullName = @FullName, MobileNo = @MobileNo, UserGroupID = @UserGroupID, isActive = @IsActive,
					LastModifiedBy = @CUserID, LastModifiedOn = SYSDATETIME(), UserSessionID = @CSessionID, EmployeeId = @EmpId
				WHERE UserID = @TargetUserID
				SET @Result = @TargetUserID

				IF(@IsActive = 0)
					UPDATE dbo.user_session SET isActive = 0, EndedOn = SYSDATETIME() WHERE UserID = @TargetUserID AND isActive = 1
			END
		END

		SELECT @Result AS UserID, @Message AS Message
	END
END;
GO
