/*
  Migration 006: Drop legacy FK_UserSession_Users on dbo.user_session
  Since dbo.user_session stores sessions for both dbo.employees (UserType = 'EMPLOYEE')
  and dbo.admin (UserType = 'ADMIN'), UserID cannot have a single-table FK to dbo.admin.
*/

USE [MMRDA_Life_Certificate];
GO

IF EXISTS (
    SELECT 1
    FROM sys.foreign_keys
    WHERE name = 'FK_UserSession_Users'
      AND parent_object_id = OBJECT_ID('dbo.user_session')
)
BEGIN
    ALTER TABLE dbo.user_session DROP CONSTRAINT FK_UserSession_Users;
END
GO
