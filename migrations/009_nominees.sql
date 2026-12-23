/*
  Migration 009: Nominee registration & Family Pension transfer support.
  - Only 1 ACTIVE nominee per pensioner (enforced by filtered unique index UX_nominees_emp_active).
  - Nominee is ACTIVE immediately when added by the pensioner (no Admin approval needed).
  - Nominee has no dbo.users login while pensioner is alive; Admin Family Pension transfer
    creates/links the nominee's dbo.users login to the pensioner's employee_Id.
*/

USE [MMRDA_Life_Certificate];
GO

IF OBJECT_ID('dbo.nominees', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.nominees (
        nominee_id BIGINT IDENTITY(1,1) NOT NULL CONSTRAINT PK_nominees PRIMARY KEY CLUSTERED,
        emp_id INT NOT NULL CONSTRAINT FK_nominees_employees FOREIGN KEY REFERENCES dbo.employees(Id),
        employee_number VARCHAR(50) NOT NULL,
        nominee_name NVARCHAR(200) NOT NULL,
        relationship VARCHAR(50) NOT NULL,
        mobile_number VARCHAR(15) NOT NULL,
        email VARCHAR(150) NULL,
        dob DATE NULL,
        gender VARCHAR(20) NULL,
        aadhaar_encrypted VARCHAR(500) NULL,
        pan_encrypted VARCHAR(500) NULL,
        bank_account_holder_name VARCHAR(200) NULL,
        bank_name VARCHAR(150) NULL,
        branch_name VARCHAR(150) NULL,
        bank_account_number_encrypted VARCHAR(500) NULL,
        ifsc_code VARCHAR(20) NULL,
        bank_account_type VARCHAR(30) NULL,
        state VARCHAR(50) NULL,
        city VARCHAR(50) NULL,
        address NVARCHAR(500) NULL,
        pincode VARCHAR(10) NULL,
        nominee_status VARCHAR(30) NOT NULL CONSTRAINT DF_nominees_status DEFAULT ('ACTIVE'),
        transferred_user_id INT NULL CONSTRAINT FK_nominees_transferred_user FOREIGN KEY REFERENCES dbo.users(UserID),
        previous_user_id INT NULL CONSTRAINT FK_nominees_previous_user FOREIGN KEY REFERENCES dbo.users(UserID),
        previous_pensioner_name NVARCHAR(200) NULL,
        death_date DATE NULL,
        transfer_remarks NVARCHAR(1000) NULL,
        transferred_by INT NULL CONSTRAINT FK_nominees_transferred_by FOREIGN KEY REFERENCES dbo.users(UserID),
        transferred_at DATETIME2(0) NULL,
        created_by INT NULL CONSTRAINT FK_nominees_created_by FOREIGN KEY REFERENCES dbo.users(UserID),
        created_at DATETIME2(0) NOT NULL CONSTRAINT DF_nominees_created_at DEFAULT (SYSDATETIME()),
        updated_at DATETIME2(0) NULL
    );
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'UX_nominees_emp_active' AND object_id = OBJECT_ID('dbo.nominees'))
BEGIN
    CREATE UNIQUE NONCLUSTERED INDEX UX_nominees_emp_active
    ON dbo.nominees (emp_id)
    WHERE nominee_status = 'ACTIVE';
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_nominees_emp_number' AND object_id = OBJECT_ID('dbo.nominees'))
BEGIN
    CREATE INDEX IX_nominees_emp_number
    ON dbo.nominees (employee_number, nominee_status);
END
GO
