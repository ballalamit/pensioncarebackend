/*
  Migration 014: Production integrity fixes
  - Track applicant_user_id on dbo.applications so a deceased pensioner's applications
    and a Family Pension nominee's applications remain distinct even within the same year.
  - Update UX_applications_emp_year filtered unique index to include applicant_user_id.
*/

USE [MMRDA_Life_Certificate];
GO

IF COL_LENGTH('dbo.applications', 'applicant_user_id') IS NULL
BEGIN
    ALTER TABLE dbo.applications ADD applicant_user_id INT NULL;
END
GO

IF NOT EXISTS (
    SELECT 1
    FROM sys.foreign_keys
    WHERE name = 'FK_applications_applicant_user'
      AND parent_object_id = OBJECT_ID('dbo.applications')
)
BEGIN
    ALTER TABLE dbo.applications WITH CHECK
    ADD CONSTRAINT FK_applications_applicant_user
    FOREIGN KEY (applicant_user_id) REFERENCES dbo.users(UserID);
END
GO

/* Backfill applicant_user_id cleanly (preserving pre-transfer deceased owner if applicable) */
UPDATE A
SET A.applicant_user_id = COALESCE(N.previous_user_id, E.UserID)
FROM dbo.applications AS A
INNER JOIN dbo.employees AS E
    ON E.employee_Id = A.employee_id
OUTER APPLY (
    SELECT TOP 1 nom.previous_user_id
    FROM dbo.nominees AS nom
    WHERE nom.emp_id = E.Id
      AND nom.nominee_status = 'TRANSFERRED'
      AND nom.transferred_at IS NOT NULL
      AND A.createdOn <= nom.transferred_at
    ORDER BY nom.nominee_id DESC
) AS N
WHERE A.applicant_user_id IS NULL;
GO

/* Replace UX_applications_emp_year so surviving spouse can submit in the same year after transfer */
IF EXISTS (
    SELECT 1
    FROM sys.indexes
    WHERE name = 'UX_applications_emp_year'
      AND object_id = OBJECT_ID('dbo.applications')
)
BEGIN
    DROP INDEX UX_applications_emp_year ON dbo.applications;
END
GO

CREATE UNIQUE NONCLUSTERED INDEX UX_applications_emp_year
ON dbo.applications (employee_id, verification_year, applicant_user_id)
WHERE verification_year IS NOT NULL
  AND application_status <> 'CANCELLED'
  AND applicant_user_id IS NOT NULL;
GO

IF OBJECT_ID('dbo.schema_migrations', 'U') IS NOT NULL
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM dbo.schema_migrations WHERE migration_name = '014_production_integrity_fixes.sql'
    )
        INSERT INTO dbo.schema_migrations (migration_name)
        VALUES ('014_production_integrity_fixes.sql');
END
GO
