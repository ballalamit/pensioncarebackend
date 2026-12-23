/*
  Migration 010: Allow a new same-year Family Pension application when a prior
  deceased pensioner's unapproved application was CANCELLED during transfer.
*/

USE [MMRDA_Life_Certificate];
GO

UPDATE dbo.applications
SET application_status = 'DRAFT'
WHERE application_status IS NULL;
GO

IF EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'UX_applications_emp_year' AND object_id = OBJECT_ID('dbo.applications'))
    DROP INDEX UX_applications_emp_year ON dbo.applications;
GO

CREATE UNIQUE NONCLUSTERED INDEX UX_applications_emp_year
ON dbo.applications (employee_id, verification_year)
WHERE verification_year IS NOT NULL AND application_status <> 'CANCELLED';
GO
