/*
  Migration 007: Unique integrity indexes & schema_migrations tracking
*/

USE [MMRDA_Life_Certificate];
GO

/* 1. Schema migrations tracking table */
IF OBJECT_ID('dbo.schema_migrations', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.schema_migrations (
        migration_name VARCHAR(200) NOT NULL CONSTRAINT PK_schema_migrations PRIMARY KEY CLUSTERED,
        applied_at DATETIME2(0) NOT NULL CONSTRAINT DF_schema_migrations_applied_at DEFAULT (SYSDATETIME())
    );
END
GO

/* Backfill already-applied migrations */
INSERT INTO dbo.schema_migrations (migration_name)
SELECT v.name
FROM (VALUES
    ('001_schema_fixes_and_extensions.sql'),
    ('002_rename_tables_snake_case.sql'),
    ('003_update_stored_procedures_snake_case.sql'),
    ('004_rename_users_to_admin_and_add_session_usertype.sql'),
    ('005_notifications_faqs_history_and_gaps.sql'),
    ('006_drop_usersession_fk.sql')
) AS v(name)
WHERE NOT EXISTS (SELECT 1 FROM dbo.schema_migrations sm WHERE sm.migration_name = v.name);
GO

/* 2. Prevent duplicate applications per employee per year */
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'UX_applications_emp_year' AND object_id = OBJECT_ID('dbo.applications'))
BEGIN
    CREATE UNIQUE NONCLUSTERED INDEX UX_applications_emp_year
    ON dbo.applications (employee_id, verification_year)
    WHERE verification_year IS NOT NULL;
END
GO

/* 3. Deduplicate & enforce 1-to-1 uniqueness on child tables to prevent JOIN row multiplication */
;WITH cte_bank AS (
    SELECT bank_id, ROW_NUMBER() OVER (PARTITION BY EmpId ORDER BY bank_id DESC) AS rn
    FROM dbo.bank_details
)
DELETE FROM cte_bank WHERE rn > 1;
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'UX_bank_details_emp' AND object_id = OBJECT_ID('dbo.bank_details'))
BEGIN
    CREATE UNIQUE NONCLUSTERED INDEX UX_bank_details_emp ON dbo.bank_details (EmpId);
END
GO

;WITH cte_addr AS (
    SELECT address_id, ROW_NUMBER() OVER (PARTITION BY EmpId ORDER BY address_id DESC) AS rn
    FROM dbo.employee_address
)
DELETE FROM cte_addr WHERE rn > 1;
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'UX_employee_address_emp' AND object_id = OBJECT_ID('dbo.employee_address'))
BEGIN
    CREATE UNIQUE NONCLUSTERED INDEX UX_employee_address_emp ON dbo.employee_address (EmpId);
END
GO

;WITH cte_empdet AS (
    SELECT employment_detail_id, ROW_NUMBER() OVER (PARTITION BY application_id ORDER BY employment_detail_id DESC) AS rn
    FROM dbo.employment_details
)
DELETE FROM cte_empdet WHERE rn > 1;
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'UX_employment_details_app' AND object_id = OBJECT_ID('dbo.employment_details'))
BEGIN
    CREATE UNIQUE NONCLUSTERED INDEX UX_employment_details_app ON dbo.employment_details (application_id);
END
GO
