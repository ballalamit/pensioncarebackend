/*
  Migration 005: Notifications, FAQs, Application Status History,
  OTP purpose, Session refresh token, Aadhaar timestamp, Accountant clearance,
  and Employees mobile uniqueness index.
*/

USE [MMRDA_Life_Certificate];
GO

/* 1. Notifications table (per-user alerts for Pensioners & Staff) */
IF OBJECT_ID('dbo.notifications', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.notifications (
        notification_id BIGINT IDENTITY(1,1) NOT NULL CONSTRAINT PK_notifications PRIMARY KEY CLUSTERED,
        recipient_id INT NOT NULL,
        recipient_type VARCHAR(20) NOT NULL CONSTRAINT DF_notifications_recipient_type DEFAULT ('EMPLOYEE'),
        title NVARCHAR(200) NOT NULL,
        message NVARCHAR(1000) NOT NULL,
        type VARCHAR(50) NOT NULL CONSTRAINT DF_notifications_type DEFAULT ('INFO'),
        reference_id VARCHAR(50) NULL,
        is_read BIT NOT NULL CONSTRAINT DF_notifications_is_read DEFAULT (0),
        read_at DATETIME2(0) NULL,
        created_at DATETIME2(0) NOT NULL CONSTRAINT DF_notifications_created_at DEFAULT (SYSDATETIME())
    );
    CREATE INDEX IX_notifications_recipient ON dbo.notifications (recipient_id, recipient_type, is_read, created_at DESC);
END
GO

/* 2. FAQs table (bilingual EN/MR) */
IF OBJECT_ID('dbo.faqs', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.faqs (
        faq_id INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_faqs PRIMARY KEY CLUSTERED,
        question_en NVARCHAR(500) NOT NULL,
        question_mr NVARCHAR(500) NULL,
        answer_en NVARCHAR(MAX) NOT NULL,
        answer_mr NVARCHAR(MAX) NULL,
        sort_order INT NOT NULL CONSTRAINT DF_faqs_sort_order DEFAULT (0),
        is_active BIT NOT NULL CONSTRAINT DF_faqs_is_active DEFAULT (1),
        created_by INT NULL,
        created_at DATETIME2(0) NOT NULL CONSTRAINT DF_faqs_created_at DEFAULT (SYSDATETIME()),
        updated_at DATETIME2(0) NULL
    );

    INSERT INTO dbo.faqs (question_en, question_mr, answer_en, answer_mr, sort_order, is_active) VALUES
    (
        'When is the Annual Life Verification portal open?',
        N'वार्षिक जीवन पडताळणी पोर्टल केव्हा सुरू असते?',
        'The online Annual Life Verification portal is open every year from November 1 to November 30.',
        N'ऑनलाइन वार्षिक जीवन पडताळणी पोर्टल दरवर्षी १ नोव्हेंबर ते ३० नोव्हेंबर दरम्यान सुरू असते.',
        1,
        1
    ),
    (
        'Do I need to upload any documents for life verification?',
        N'जीवन पडताळणीसाठी कोणतीही कागदपत्रे अपलोड करणे आवश्यक आहे का?',
        'No document uploads are required. You only need to confirm your details, submit the declarations, and complete Aadhaar QR Face Verification.',
        N'कोणतीही कागदपत्रे अपलोड करण्याची आवश्यकता नाही. फक्त तुमचा तपशील व घोषणापत्रे पूर्ण करून आधार QR चेहरा पडताळणी करावी.',
        2,
        1
    ),
    (
        'How do I complete Aadhaar QR Face Verification?',
        N'आधार QR चेहरा पडताळणी कशी पूर्ण करावी?',
        'Scan the QR code shown on the portal using the official Aadhaar mobile application and complete Face Authentication. Once verified, return to the portal and submit your application.',
        N'पोर्टलवर दिसणारा QR कोड अधिकृत आधार ॲपद्वारे स्कॅन करा आणि चेहरा पडताळणी पूर्ण करा. पडताळणी झाल्यानंतर पोर्टलवर येऊन अर्ज सादर करा.',
        3,
        1
    );
END
GO

/* 3. Application Status History / Audit Trail */
IF OBJECT_ID('dbo.application_status_history', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.application_status_history (
        history_id BIGINT IDENTITY(1,1) NOT NULL CONSTRAINT PK_application_status_history PRIMARY KEY CLUSTERED,
        application_id VARCHAR(25) NOT NULL,
        from_status VARCHAR(50) NULL,
        to_status VARCHAR(50) NOT NULL,
        stage VARCHAR(50) NULL,
        remarks NVARCHAR(1000) NULL,
        changed_by_id INT NULL,
        changed_by_type VARCHAR(20) NULL,
        changed_at DATETIME2(0) NOT NULL CONSTRAINT DF_app_status_history_changed_at DEFAULT (SYSDATETIME())
    );
    CREATE INDEX IX_app_status_history_app ON dbo.application_status_history (application_id, changed_at DESC);
END
GO

/* 4. OTP purpose column */
IF COL_LENGTH('dbo.otp', 'purpose') IS NULL
    ALTER TABLE dbo.otp ADD purpose VARCHAR(30) NOT NULL CONSTRAINT DF_otp_purpose DEFAULT ('LOGIN');
GO

/* 5. Applications extra tracking & Accountant clearance columns */
IF COL_LENGTH('dbo.applications', 'aadhaar_verified_at') IS NULL
    ALTER TABLE dbo.applications ADD aadhaar_verified_at DATETIME2(0) NULL;
GO
IF COL_LENGTH('dbo.applications', 'application_type') IS NULL
    ALTER TABLE dbo.applications ADD application_type VARCHAR(100) NOT NULL CONSTRAINT DF_applications_type DEFAULT ('Annual Life Verification');
GO
IF COL_LENGTH('dbo.applications', 'accountant_status') IS NULL
    ALTER TABLE dbo.applications ADD accountant_status VARCHAR(30) NULL;
GO
IF COL_LENGTH('dbo.applications', 'accountant_reviewed_by') IS NULL
    ALTER TABLE dbo.applications ADD accountant_reviewed_by INT NULL;
GO
IF COL_LENGTH('dbo.applications', 'accountant_reviewed_on') IS NULL
    ALTER TABLE dbo.applications ADD accountant_reviewed_on DATETIME2(0) NULL;
GO
IF COL_LENGTH('dbo.applications', 'accountant_remarks') IS NULL
    ALTER TABLE dbo.applications ADD accountant_remarks NVARCHAR(1000) NULL;
GO

/* 6. Refresh token support on dbo.user_session */
IF COL_LENGTH('dbo.user_session', 'refresh_token') IS NULL
    ALTER TABLE dbo.user_session ADD refresh_token VARCHAR(128) NULL;
GO
IF COL_LENGTH('dbo.user_session', 'refresh_expires_at') IS NULL
    ALTER TABLE dbo.user_session ADD refresh_expires_at DATETIME2(0) NULL;
GO

/* 7. Filtered unique index on dbo.employees(mobile_number) */
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'UX_employees_mobile_number' AND object_id = OBJECT_ID('dbo.employees'))
BEGIN
    CREATE UNIQUE NONCLUSTERED INDEX UX_employees_mobile_number
    ON dbo.employees (mobile_number)
    WHERE mobile_number IS NOT NULL;
END
GO
