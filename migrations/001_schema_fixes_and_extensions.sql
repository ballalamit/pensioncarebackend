/*
  Migration 001: Schema Fixes & Portal Extensions for MMRDA_Life_Certificate
  Safe / idempotent script to run in SSMS against MMRDA_Life_Certificate
*/

USE [MMRDA_Life_Certificate];
GO

/* 1. Fix UserGroup missing columns & constraints + seed default roles */
IF COL_LENGTH('dbo.UserGroup', 'RoleCode') IS NULL
    ALTER TABLE dbo.UserGroup ADD RoleCode VARCHAR(30) NULL;
GO
IF COL_LENGTH('dbo.UserGroup', 'IsDashboardAllow') IS NULL
    ALTER TABLE dbo.UserGroup ADD IsDashboardAllow BIT NOT NULL CONSTRAINT DF_UserGroup_IsDashboardAllow DEFAULT (1);
GO
IF COL_LENGTH('dbo.UserGroup', 'IsProjectAllow') IS NULL
    ALTER TABLE dbo.UserGroup ADD IsProjectAllow BIT NOT NULL CONSTRAINT DF_UserGroup_IsProjectAllow DEFAULT (0);
GO
IF COL_LENGTH('dbo.UserGroup', 'IsEntryAllow') IS NULL
    ALTER TABLE dbo.UserGroup ADD IsEntryAllow BIT NOT NULL CONSTRAINT DF_UserGroup_IsEntryAllow DEFAULT (1);
GO

IF NOT EXISTS (SELECT 1 FROM sys.key_constraints WHERE type = 'PK' AND parent_object_id = OBJECT_ID('dbo.UserGroup'))
    ALTER TABLE dbo.UserGroup ADD CONSTRAINT PK_UserGroup PRIMARY KEY CLUSTERED (UserGroupID);
GO

IF NOT EXISTS (SELECT 1 FROM dbo.UserGroup WHERE RoleCode = 'USER' OR UserGroupName = 'User')
BEGIN
    INSERT INTO dbo.UserGroup (UserGroupName, RoleCode, isActive, Deleted, CreatedOn, IsCreateUserAllow, IsDashboardAllow, IsProjectAllow, IsEntryAllow)
    VALUES ('User', 'USER', 1, 0, SYSDATETIME(), 0, 1, 0, 1);
END
ELSE
BEGIN
    UPDATE dbo.UserGroup SET RoleCode = 'USER' WHERE UserGroupName = 'User' AND RoleCode IS NULL;
END

IF NOT EXISTS (SELECT 1 FROM dbo.UserGroup WHERE RoleCode = 'ADMIN' OR UserGroupName = 'Admin')
BEGIN
    INSERT INTO dbo.UserGroup (UserGroupName, RoleCode, isActive, Deleted, CreatedOn, IsCreateUserAllow, IsDashboardAllow, IsProjectAllow, IsEntryAllow)
    VALUES ('Admin', 'ADMIN', 1, 0, SYSDATETIME(), 1, 1, 1, 1);
END
ELSE
BEGIN
    UPDATE dbo.UserGroup SET RoleCode = 'ADMIN' WHERE UserGroupName = 'Admin' AND RoleCode IS NULL;
END

IF NOT EXISTS (SELECT 1 FROM dbo.UserGroup WHERE RoleCode = 'ACCOUNTANT' OR UserGroupName = 'Accountant')
BEGIN
    INSERT INTO dbo.UserGroup (UserGroupName, RoleCode, isActive, Deleted, CreatedOn, IsCreateUserAllow, IsDashboardAllow, IsProjectAllow, IsEntryAllow)
    VALUES ('Accountant', 'ACCOUNTANT', 1, 0, SYSDATETIME(), 0, 1, 1, 0);
END
ELSE
BEGIN
    UPDATE dbo.UserGroup SET RoleCode = 'ACCOUNTANT' WHERE UserGroupName = 'Accountant' AND RoleCode IS NULL;
END
GO

/* 2. Fix Users defaults & PK (checks by PK type & column name, regardless of constraint name) */
IF NOT EXISTS (SELECT 1 FROM sys.key_constraints WHERE type = 'PK' AND parent_object_id = OBJECT_ID('dbo.Users'))
    ALTER TABLE dbo.Users ADD CONSTRAINT PK_Users PRIMARY KEY CLUSTERED (UserID);
GO
IF NOT EXISTS (
    SELECT 1 FROM sys.default_constraints dc
    INNER JOIN sys.columns c ON dc.parent_object_id = c.object_id AND dc.parent_column_id = c.column_id
    WHERE dc.parent_object_id = OBJECT_ID('dbo.Users') AND c.name = 'isActive'
)
    ALTER TABLE dbo.Users ADD CONSTRAINT DF_Users_isActive DEFAULT (1) FOR isActive;
GO
IF NOT EXISTS (
    SELECT 1 FROM sys.default_constraints dc
    INNER JOIN sys.columns c ON dc.parent_object_id = c.object_id AND dc.parent_column_id = c.column_id
    WHERE dc.parent_object_id = OBJECT_ID('dbo.Users') AND c.name = 'Deleted'
)
    ALTER TABLE dbo.Users ADD CONSTRAINT DF_Users_Deleted DEFAULT (0) FOR Deleted;
GO
IF NOT EXISTS (
    SELECT 1 FROM sys.default_constraints dc
    INNER JOIN sys.columns c ON dc.parent_object_id = c.object_id AND dc.parent_column_id = c.column_id
    WHERE dc.parent_object_id = OBJECT_ID('dbo.Users') AND c.name = 'CreatedOn'
)
    ALTER TABLE dbo.Users ADD CONSTRAINT DF_Users_CreatedOn DEFAULT (SYSDATETIME()) FOR CreatedOn;
GO

/* 3. Fix OTP defaults & PK */
IF NOT EXISTS (SELECT 1 FROM sys.key_constraints WHERE type = 'PK' AND parent_object_id = OBJECT_ID('dbo.OTP'))
    ALTER TABLE dbo.OTP ADD CONSTRAINT PK_OTP PRIMARY KEY CLUSTERED (OTPID);
GO
IF NOT EXISTS (
    SELECT 1 FROM sys.default_constraints dc
    INNER JOIN sys.columns c ON dc.parent_object_id = c.object_id AND dc.parent_column_id = c.column_id
    WHERE dc.parent_object_id = OBJECT_ID('dbo.OTP') AND c.name = 'Attempts'
)
    ALTER TABLE dbo.OTP ADD CONSTRAINT DF_OTP_Attempts DEFAULT (0) FOR Attempts;
GO
IF NOT EXISTS (
    SELECT 1 FROM sys.default_constraints dc
    INNER JOIN sys.columns c ON dc.parent_object_id = c.object_id AND dc.parent_column_id = c.column_id
    WHERE dc.parent_object_id = OBJECT_ID('dbo.OTP') AND c.name = 'isActive'
)
    ALTER TABLE dbo.OTP ADD CONSTRAINT DF_OTP_isActive DEFAULT (1) FOR isActive;
GO
IF NOT EXISTS (
    SELECT 1 FROM sys.default_constraints dc
    INNER JOIN sys.columns c ON dc.parent_object_id = c.object_id AND dc.parent_column_id = c.column_id
    WHERE dc.parent_object_id = OBJECT_ID('dbo.OTP') AND c.name = 'Deleted'
)
    ALTER TABLE dbo.OTP ADD CONSTRAINT DF_OTP_Deleted DEFAULT (0) FOR Deleted;
GO
IF NOT EXISTS (
    SELECT 1 FROM sys.default_constraints dc
    INNER JOIN sys.columns c ON dc.parent_object_id = c.object_id AND dc.parent_column_id = c.column_id
    WHERE dc.parent_object_id = OBJECT_ID('dbo.OTP') AND c.name = 'CreatedOn'
)
    ALTER TABLE dbo.OTP ADD CONSTRAINT DF_OTP_CreatedOn DEFAULT (SYSDATETIME()) FOR CreatedOn;
GO

/* 4. Create or extend UserSession table */
IF OBJECT_ID('dbo.UserSession', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.UserSession (
        SessionID BIGINT IDENTITY(1,1) NOT NULL CONSTRAINT PK_UserSession PRIMARY KEY CLUSTERED,
        UserID INT NOT NULL,
        SessionToken VARCHAR(128) NOT NULL,
        IPAddress VARCHAR(64) NULL,
        UserAgent NVARCHAR(500) NULL,
        isActive BIT NOT NULL CONSTRAINT DF_UserSession_isActive DEFAULT (1),
        StartedOn DATETIME2(0) NOT NULL CONSTRAINT DF_UserSession_StartedOn DEFAULT (SYSDATETIME()),
        EndedOn DATETIME2(0) NULL,
        ExpiresAt DATETIME2(0) NULL
    );
    CREATE INDEX IX_UserSession_Token ON dbo.UserSession (SessionToken, isActive);
END
GO

IF COL_LENGTH('dbo.UserSession', 'ExpiresAt') IS NULL
    ALTER TABLE dbo.UserSession ADD ExpiresAt DATETIME2(0) NULL;
GO
IF COL_LENGTH('dbo.UserSession', 'SessionToken') < 128
    ALTER TABLE dbo.UserSession ALTER COLUMN SessionToken VARCHAR(128) NOT NULL;
GO

/* 5. Extend EMPLOYEES & BANK_DETAILS */
IF COL_LENGTH('dbo.EMPLOYEES', 'gender') IS NULL
    ALTER TABLE dbo.EMPLOYEES ADD gender VARCHAR(20) NULL;
GO
IF COL_LENGTH('dbo.EMPLOYEES', 'createdOn') IS NULL
    ALTER TABLE dbo.EMPLOYEES ADD createdOn DATETIME2(0) NOT NULL CONSTRAINT DF_EMPLOYEES_createdOn DEFAULT (SYSDATETIME());
GO
IF COL_LENGTH('dbo.EMPLOYEES', 'updatedOn') IS NULL
    ALTER TABLE dbo.EMPLOYEES ADD updatedOn DATETIME2(0) NULL;
GO

IF COL_LENGTH('dbo.BANK_DETAILS', 'account_type') IS NULL
    ALTER TABLE dbo.BANK_DETAILS ADD account_type VARCHAR(30) NULL CONSTRAINT DF_BANK_DETAILS_account_type DEFAULT ('Savings');
GO
IF COL_LENGTH('dbo.BANK_DETAILS', 'updatedOn') IS NULL
    ALTER TABLE dbo.BANK_DETAILS ADD updatedOn DATETIME2(0) NULL;
GO

/* 6. Widen APPLICATION_ID (e.g. ALV2026/001458) & extend APPLICATIONS */
IF COL_LENGTH('dbo.APPLICATIONS', 'APPLICATION_ID') < 25
BEGIN
    IF EXISTS (SELECT 1 FROM sys.foreign_keys WHERE name = 'FK_AADHAAR_VERIFICATIONS_APPLICATIONS')
        ALTER TABLE dbo.AADHAAR_VERIFICATIONS DROP CONSTRAINT FK_AADHAAR_VERIFICATIONS_APPLICATIONS;

    DECLARE @AppPkName NVARCHAR(128);
    SELECT @AppPkName = name FROM sys.key_constraints WHERE type = 'PK' AND parent_object_id = OBJECT_ID('dbo.APPLICATIONS');
    IF @AppPkName IS NOT NULL
        EXEC('ALTER TABLE dbo.APPLICATIONS DROP CONSTRAINT [' + @AppPkName + ']');

    ALTER TABLE dbo.APPLICATIONS ALTER COLUMN APPLICATION_ID VARCHAR(25) NOT NULL;
    ALTER TABLE dbo.AADHAAR_VERIFICATIONS ALTER COLUMN application_id VARCHAR(25) NOT NULL;

    ALTER TABLE dbo.APPLICATIONS ADD CONSTRAINT PK_LIFE_VERIFICATION_APPLICATIONS PRIMARY KEY CLUSTERED (APPLICATION_ID);
    ALTER TABLE dbo.AADHAAR_VERIFICATIONS WITH CHECK ADD CONSTRAINT FK_AADHAAR_VERIFICATIONS_APPLICATIONS
        FOREIGN KEY (application_id) REFERENCES dbo.APPLICATIONS (APPLICATION_ID);
END
GO

IF COL_LENGTH('dbo.APPLICATIONS', 'current_stage') IS NULL
    ALTER TABLE dbo.APPLICATIONS ADD current_stage VARCHAR(50) NULL;
GO
IF COL_LENGTH('dbo.APPLICATIONS', 'place') IS NULL
    ALTER TABLE dbo.APPLICATIONS ADD place VARCHAR(100) NULL;
GO
IF COL_LENGTH('dbo.APPLICATIONS', 'declaration_date') IS NULL
    ALTER TABLE dbo.APPLICATIONS ADD declaration_date DATE NULL;
GO
IF COL_LENGTH('dbo.APPLICATIONS', 'is_remarriage_exempt') IS NULL
    ALTER TABLE dbo.APPLICATIONS ADD is_remarriage_exempt BIT NOT NULL CONSTRAINT DF_APPLICATIONS_is_remarriage_exempt DEFAULT (0);
GO
IF COL_LENGTH('dbo.APPLICATIONS', 'submitted_at') IS NULL
    ALTER TABLE dbo.APPLICATIONS ADD submitted_at DATETIME2(0) NULL;
GO
IF COL_LENGTH('dbo.APPLICATIONS', 'updated_at') IS NULL
    ALTER TABLE dbo.APPLICATIONS ADD updated_at DATETIME2(0) NULL;
GO
IF COL_LENGTH('dbo.APPLICATIONS', 'approved_by') IS NULL
    ALTER TABLE dbo.APPLICATIONS ADD approved_by INT NULL;
GO
IF COL_LENGTH('dbo.APPLICATIONS', 'aadhaar_transaction_id') IS NULL
    ALTER TABLE dbo.APPLICATIONS ADD aadhaar_transaction_id VARCHAR(150) NULL;
GO
IF COL_LENGTH('dbo.APPLICATIONS', 'certificate_number') IS NULL
    ALTER TABLE dbo.APPLICATIONS ADD certificate_number VARCHAR(50) NULL;
GO

/* 7. Extend AADHAAR_VERIFICATIONS */
IF COL_LENGTH('dbo.AADHAAR_VERIFICATIONS', 'qr_payload') IS NULL
    ALTER TABLE dbo.AADHAAR_VERIFICATIONS ADD qr_payload VARCHAR(MAX) NULL;
GO
IF COL_LENGTH('dbo.AADHAAR_VERIFICATIONS', 'expires_at') IS NULL
    ALTER TABLE dbo.AADHAAR_VERIFICATIONS ADD expires_at DATETIME2(0) NULL;
GO
IF COL_LENGTH('dbo.AADHAAR_VERIFICATIONS', 'created_at') IS NULL
    ALTER TABLE dbo.AADHAAR_VERIFICATIONS ADD created_at DATETIME2(0) NOT NULL CONSTRAINT DF_AADHAAR_VERIFICATIONS_created_at DEFAULT (SYSDATETIME());
GO
IF COL_LENGTH('dbo.AADHAAR_VERIFICATIONS', 'provider_name') IS NULL
    ALTER TABLE dbo.AADHAAR_VERIFICATIONS ADD provider_name VARCHAR(50) NULL;
GO

/* 8. Fix ChangeRequest mobile number types (INT overflows 10-digit Indian mobiles) */
ALTER TABLE dbo.ChangeRequest ALTER COLUMN OldNumber VARCHAR(15) NOT NULL;
ALTER TABLE dbo.ChangeRequest ALTER COLUMN NewNumber VARCHAR(15) NOT NULL;
GO
IF COL_LENGTH('dbo.ChangeRequest', 'ReviewedBy') IS NULL
    ALTER TABLE dbo.ChangeRequest ADD ReviewedBy INT NULL;
GO
IF COL_LENGTH('dbo.ChangeRequest', 'ReviewedOn') IS NULL
    ALTER TABLE dbo.ChangeRequest ADD ReviewedOn DATETIME2(0) NULL;
GO

/* 9. Add SYSTEM_CONFIG & ANNOUNCEMENTS tables */
IF OBJECT_ID('dbo.SYSTEM_CONFIG', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.SYSTEM_CONFIG (
        ConfigKey VARCHAR(100) NOT NULL CONSTRAINT PK_SYSTEM_CONFIG PRIMARY KEY CLUSTERED,
        ConfigValue NVARCHAR(MAX) NOT NULL,
        Description NVARCHAR(300) NULL,
        UpdatedBy INT NULL,
        UpdatedOn DATETIME2(0) NOT NULL CONSTRAINT DF_SYSTEM_CONFIG_UpdatedOn DEFAULT (SYSDATETIME())
    );

    INSERT INTO dbo.SYSTEM_CONFIG (ConfigKey, ConfigValue, Description) VALUES
    ('VERIFICATION_WINDOW_START', '11-01', 'Annual verification window start (MM-DD)'),
    ('VERIFICATION_WINDOW_END', '11-30', 'Annual verification window end (MM-DD)'),
    ('FORCE_WINDOW_OPEN', 'false', 'Override to keep verification window open outside Nov 1-30'),
    ('AUTO_APPROVE_AFTER_AADHAAR', 'false', 'Whether verified applications auto-approve or require Admin review'),
    ('REMARRIAGE_EXEMPT_AGE', '60', 'Age threshold for remarriage declaration exemption'),
    ('SUPPORT_PHONE', '1800-123-4567', 'Helpdesk phone number'),
    ('SUPPORT_EMAIL', 'support@mmrda.gov.in', 'Helpdesk email');
END
GO

IF OBJECT_ID('dbo.ANNOUNCEMENTS', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.ANNOUNCEMENTS (
        AnnouncementID INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_ANNOUNCEMENTS PRIMARY KEY CLUSTERED,
        Title NVARCHAR(200) NULL,
        Message NVARCHAR(1000) NOT NULL,
        IsActive BIT NOT NULL CONSTRAINT DF_ANNOUNCEMENTS_IsActive DEFAULT (1),
        CreatedBy INT NULL,
        CreatedOn DATETIME2(0) NOT NULL CONSTRAINT DF_ANNOUNCEMENTS_CreatedOn DEFAULT (SYSDATETIME()),
        ExpiresOn DATETIME2(0) NULL
    );

    INSERT INTO dbo.ANNOUNCEMENTS (Title, Message, IsActive) VALUES
    ('Annual Life Verification', 'Annual Life Verification window is open from November 1 to November 30. Please submit your life verification form online.', 1);
END
GO

/* 10. Fix LoginDetails SP (@mobileNumber INT -> VARCHAR(20)) */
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
    FROM dbo.Users AS U
    LEFT JOIN dbo.EMPLOYEES AS E
        ON U.EmployeeId = E.employee_Id
    WHERE E.mobile_number = @mobileNumber OR U.MobileNo = @mobileNumber;
END
GO
