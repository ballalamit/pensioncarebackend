/*
  Migration 002: Standardize all table names to lowercase snake_case
  Generated for manual review/execution in SSMS.
  Note: After running this script, stored procedures and backend SQL queries
  will need to reference the new snake_case names if case-sensitive or when
  tables like ChangeRequest / UserGroup / UserSession change from PascalCase.
*/

USE [MMRDA_Life_Certificate];
GO

BEGIN TRANSACTION;

IF EXISTS (SELECT 1 FROM sys.tables WHERE schema_id = SCHEMA_ID('dbo') AND name COLLATE Latin1_General_CS_AS = 'AADHAAR_VERIFICATIONS')
    EXEC sp_rename 'dbo.AADHAAR_VERIFICATIONS', 'aadhaar_verifications';

IF EXISTS (SELECT 1 FROM sys.tables WHERE schema_id = SCHEMA_ID('dbo') AND name COLLATE Latin1_General_CS_AS = 'ANNOUNCEMENTS')
    EXEC sp_rename 'dbo.ANNOUNCEMENTS', 'announcements';

IF EXISTS (SELECT 1 FROM sys.tables WHERE schema_id = SCHEMA_ID('dbo') AND name COLLATE Latin1_General_CS_AS = 'APPLICATIONS')
    EXEC sp_rename 'dbo.APPLICATIONS', 'applications';

IF EXISTS (SELECT 1 FROM sys.tables WHERE schema_id = SCHEMA_ID('dbo') AND name COLLATE Latin1_General_CS_AS = 'BANK_DETAILS')
    EXEC sp_rename 'dbo.BANK_DETAILS', 'bank_details';

IF EXISTS (SELECT 1 FROM sys.tables WHERE schema_id = SCHEMA_ID('dbo') AND name COLLATE Latin1_General_CS_AS = 'ChangeRequest')
    EXEC sp_rename 'dbo.ChangeRequest', 'change_request';

IF EXISTS (SELECT 1 FROM sys.tables WHERE schema_id = SCHEMA_ID('dbo') AND name COLLATE Latin1_General_CS_AS = 'CITY')
    EXEC sp_rename 'dbo.CITY', 'city';

IF EXISTS (SELECT 1 FROM sys.tables WHERE schema_id = SCHEMA_ID('dbo') AND name COLLATE Latin1_General_CS_AS = 'EMPLOYEE_ADDRESS')
    EXEC sp_rename 'dbo.EMPLOYEE_ADDRESS', 'employee_address';

IF EXISTS (SELECT 1 FROM sys.tables WHERE schema_id = SCHEMA_ID('dbo') AND name COLLATE Latin1_General_CS_AS = 'EMPLOYEES')
    EXEC sp_rename 'dbo.EMPLOYEES', 'employees';

IF EXISTS (SELECT 1 FROM sys.tables WHERE schema_id = SCHEMA_ID('dbo') AND name COLLATE Latin1_General_CS_AS = 'EMPLOYMENT_DETAILS')
    EXEC sp_rename 'dbo.EMPLOYMENT_DETAILS', 'employment_details';

IF EXISTS (SELECT 1 FROM sys.tables WHERE schema_id = SCHEMA_ID('dbo') AND name COLLATE Latin1_General_CS_AS = 'OTP')
    EXEC sp_rename 'dbo.OTP', 'otp';

IF EXISTS (SELECT 1 FROM sys.tables WHERE schema_id = SCHEMA_ID('dbo') AND name COLLATE Latin1_General_CS_AS = 'STATE')
    EXEC sp_rename 'dbo.STATE', 'state';

IF EXISTS (SELECT 1 FROM sys.tables WHERE schema_id = SCHEMA_ID('dbo') AND name COLLATE Latin1_General_CS_AS = 'SYSTEM_CONFIG')
    EXEC sp_rename 'dbo.SYSTEM_CONFIG', 'system_config';

IF EXISTS (SELECT 1 FROM sys.tables WHERE schema_id = SCHEMA_ID('dbo') AND name COLLATE Latin1_General_CS_AS = 'UserGroup')
    EXEC sp_rename 'dbo.UserGroup', 'user_group';

IF EXISTS (SELECT 1 FROM sys.tables WHERE schema_id = SCHEMA_ID('dbo') AND name COLLATE Latin1_General_CS_AS = 'Users')
    EXEC sp_rename 'dbo.Users', 'users';

IF EXISTS (SELECT 1 FROM sys.tables WHERE schema_id = SCHEMA_ID('dbo') AND name COLLATE Latin1_General_CS_AS = 'UserSession')
    EXEC sp_rename 'dbo.UserSession', 'user_session';

COMMIT TRANSACTION;
GO
