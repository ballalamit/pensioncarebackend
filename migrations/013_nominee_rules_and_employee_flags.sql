/*
  Migration 013: Employee marriage-after-60 nominee eligibility & status audit columns
*/

USE [MMRDA_Life_Certificate];
GO

IF COL_LENGTH('dbo.employees', 'is_married_after_60') IS NULL
    ALTER TABLE dbo.employees
    ADD is_married_after_60 BIT NOT NULL CONSTRAINT DF_employees_married_after_60 DEFAULT (0);
GO

IF COL_LENGTH('dbo.employees', 'marriage_date') IS NULL
    ALTER TABLE dbo.employees ADD marriage_date DATE NULL;
GO

IF COL_LENGTH('dbo.employees', 'status_changed_at') IS NULL
    ALTER TABLE dbo.employees ADD status_changed_at DATETIME2(0) NULL;
GO

IF COL_LENGTH('dbo.employees', 'status_changed_by') IS NULL
    ALTER TABLE dbo.employees ADD status_changed_by INT NULL;
GO

IF OBJECT_ID('dbo.schema_migrations', 'U') IS NOT NULL
BEGIN
    IF NOT EXISTS (SELECT 1 FROM dbo.schema_migrations WHERE migration_name = '013_nominee_rules_and_employee_flags.sql')
        INSERT INTO dbo.schema_migrations (migration_name) VALUES ('013_nominee_rules_and_employee_flags.sql');
END
GO
