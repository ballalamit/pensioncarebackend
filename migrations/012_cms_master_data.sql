/*
  Migration 012: CMS Master Data (Categories & Values) for MMRDA_Life_Certificate
  Dumps initial dropdown categories and bilingual (English + Marathi) values.
  Safe / idempotent for repeated execution.
*/

USE [MMRDA_Life_Certificate];
GO

IF OBJECT_ID('dbo.cms_categories', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.cms_categories (
        category_id       INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_cms_categories PRIMARY KEY CLUSTERED,
        category_code     VARCHAR(60)  NOT NULL,
        category_name     NVARCHAR(150) NOT NULL,
        category_name_mr  NVARCHAR(150) NULL,
        description       NVARCHAR(500) NULL,
        is_system_managed BIT NOT NULL CONSTRAINT DF_cms_categories_sys DEFAULT (0),
        is_active         BIT NOT NULL CONSTRAINT DF_cms_categories_active DEFAULT (1),
        created_on        DATETIME2(0) NOT NULL CONSTRAINT DF_cms_categories_created DEFAULT (SYSDATETIME()),
        updated_on        DATETIME2(0) NOT NULL CONSTRAINT DF_cms_categories_updated DEFAULT (SYSDATETIME())
    );
    CREATE UNIQUE INDEX UX_cms_categories_code ON dbo.cms_categories (category_code);
END
GO

IF OBJECT_ID('dbo.cms_values', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.cms_values (
        value_id          INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_cms_values PRIMARY KEY CLUSTERED,
        category_id       INT NOT NULL,
        value_code        VARCHAR(80)  NOT NULL,
        value_label       NVARCHAR(200) NOT NULL,
        value_label_mr    NVARCHAR(200) NULL,
        display_order     INT NOT NULL CONSTRAINT DF_cms_values_order DEFAULT (1),
        is_system_managed BIT NOT NULL CONSTRAINT DF_cms_values_sys DEFAULT (0),
        is_active         BIT NOT NULL CONSTRAINT DF_cms_values_active DEFAULT (1),
        created_on        DATETIME2(0) NOT NULL CONSTRAINT DF_cms_values_created DEFAULT (SYSDATETIME()),
        updated_on        DATETIME2(0) NOT NULL CONSTRAINT DF_cms_values_updated DEFAULT (SYSDATETIME()),
        CONSTRAINT FK_cms_values_category FOREIGN KEY (category_id) REFERENCES dbo.cms_categories (category_id) ON DELETE CASCADE
    );
    CREATE UNIQUE INDEX UX_cms_values_cat_code ON dbo.cms_values (category_id, value_code);
    CREATE INDEX IX_cms_values_cat_order ON dbo.cms_values (category_id, is_active, display_order);
END
GO

/* Seed Categories */
MERGE dbo.cms_categories AS target
USING (
    VALUES
        ('PENSION_TYPE',        N'Pension Type',        N'पेन्शन प्रकार',         N'Manage the available pension type options.',       1),
        ('DESIGNATION',         N'Designation',         N'पदनाम',                 N'Manage employee designation options.',              0),
        ('DEPARTMENT',          N'Department',          N'विभाग',                 N'Manage department options.',                      0),
        ('DEACTIVATION_REASON', N'Deactivation Reason', N'निष्क्रिय करण्याचे कारण', N'Manage employee deactivation reason options.',     1),
        ('STATE',               N'State',               N'राज्य',                 N'Manage state options.',                           0),
        ('BANK',                N'Bank Name',           N'बँकेचे नाव',            N'Manage bank name options.',                       0)
) AS src (category_code, category_name, category_name_mr, description, is_system_managed)
ON target.category_code = src.category_code
WHEN NOT MATCHED THEN
    INSERT (category_code, category_name, category_name_mr, description, is_system_managed, is_active)
    VALUES (src.category_code, src.category_name, src.category_name_mr, src.description, src.is_system_managed, 1);
GO

/* Helper insert block per category */
DECLARE @CatPension INT = (SELECT category_id FROM dbo.cms_categories WHERE category_code = 'PENSION_TYPE');
DECLARE @CatDesig   INT = (SELECT category_id FROM dbo.cms_categories WHERE category_code = 'DESIGNATION');
DECLARE @CatDept    INT = (SELECT category_id FROM dbo.cms_categories WHERE category_code = 'DEPARTMENT');
DECLARE @CatDeact   INT = (SELECT category_id FROM dbo.cms_categories WHERE category_code = 'DEACTIVATION_REASON');
DECLARE @CatState   INT = (SELECT category_id FROM dbo.cms_categories WHERE category_code = 'STATE');
DECLARE @CatBank    INT = (SELECT category_id FROM dbo.cms_categories WHERE category_code = 'BANK');

MERGE dbo.cms_values AS target
USING (
    VALUES
        -- PENSION_TYPE
        (@CatPension, 'SUPERANNUATION',  N'Superannuation',               N'नियत वयोमान निवृत्ती वेतन', 1, 1),
        (@CatPension, 'PENSION',         N'Pension',                      N'पेन्शन',                    2, 1),
        (@CatPension, 'FAMILY_PENSION',  N'Family Pension',               N'कुटुंब निवृत्ती वेतन',      3, 1),
        (@CatPension, 'SERVICE_PENSION', N'Service Pension',              N'सेवा निवृत्ती वेतन',        4, 0),

        -- DESIGNATION
        (@CatDesig, 'ASST_ENGINEER',   N'Assistant Engineer',           N'सहायक अभियंता',              1, 0),
        (@CatDesig, 'JR_ENGINEER',     N'Junior Engineer',              N'कनिष्ठ अभियंता',             2, 0),
        (@CatDesig, 'SENIOR_CLERK',    N'Senior Clerk',                 N'वरिष्ठ लिपिक',               3, 0),
        (@CatDesig, 'ACCOUNTS_OFFICER',N'Accounts Officer',             N'लेखा अधिकारी',               4, 0),
        (@CatDesig, 'SECTION_OFFICER', N'Section Officer',              N'कक्ष अधिकारी',               5, 0),
        (@CatDesig, 'SUPERINTENDENT',  N'Superintendent',               N'अधीक्षक',                    6, 0),
        (@CatDesig, 'TECHNICIAN',      N'Technician',                   N'तंत्रज्ञ',                    7, 0),
        (@CatDesig, 'DY_ENGINEER',     N'Deputy Engineer',              N'उप अभियंता',                 8, 0),
        (@CatDesig, 'EXEC_ENGINEER',   N'Executive Engineer',           N'कार्यकारी अभियंता',          9, 0),
        (@CatDesig, 'ADMIN_OFFICER',   N'Administrative Officer',       N'प्रशासकीय अधिकारी',         10, 0),
        (@CatDesig, 'STENO',           N'Stenographer',                 N'लघुलेखक',                   11, 0),
        (@CatDesig, 'PEON',            N'Peon',                         N'शिपाई',                     12, 0),

        -- DEPARTMENT
        (@CatDept, 'ENGINEERING',      N'Engineering',                  N'अभियांत्रिकी',               1, 0),
        (@CatDept, 'FINANCE',          N'Finance',                      N'वित्त',                      2, 0),
        (@CatDept, 'ADMINISTRATION',   N'Administration',               N'प्रशासन',                    3, 0),
        (@CatDept, 'HR',               N'Human Resources',              N'मानव संसाधन',                4, 0),
        (@CatDept, 'PLANNING',         N'Planning',                     N'नियोजन',                     5, 0),
        (@CatDept, 'OPERATIONS',       N'Operations',                   N'संचालन',                     6, 0),
        (@CatDept, 'LEGAL',            N'Legal',                        N'विधी',                       7, 0),
        (@CatDept, 'IT',               N'Information Technology',       N'माहिती तंत्रज्ञान',           8, 0),

        -- DEACTIVATION_REASON
        (@CatDeact, 'DUPLICATE_RECORD', N'Duplicate Employee Record',      N'दुहेरी कर्मचारी नोंद',         1, 0),
        (@CatDeact, 'DECEASED',         N'Employee Deceased',              N'कर्मचारी निधन',               2, 1),
        (@CatDeact, 'INCORRECT_INFO',   N'Incorrect Employee Information', N'चुकीची कर्मचारी माहिती',        3, 0),
        (@CatDeact, 'ADMIN_DECISION',   N'Administrative Decision',        N'प्रशासकीय निर्णय',             4, 0),
        (@CatDeact, 'OTHER',            N'Other',                          N'इतर',                        5, 1),

        -- STATE
        (@CatState, 'MH', N'Maharashtra', N'महाराष्ट्र', 1, 0),
        (@CatState, 'GJ', N'Gujarat',     N'गुजरात',     2, 0),
        (@CatState, 'KA', N'Karnataka',   N'कर्नाटक',    3, 0),
        (@CatState, 'GA', N'Goa',         N'गोवा',       4, 0),
        (@CatState, 'DL', N'Delhi',       N'दिल्ली',     5, 0),

        -- BANK
        (@CatBank, 'SBI',   N'State Bank of India',  N'स्टेट बँक ऑफ इंडिया',   1, 0),
        (@CatBank, 'BOM',   N'Bank of Maharashtra',  N'बँक ऑफ महाराष्ट्र',     2, 0),
        (@CatBank, 'BOB',   N'Bank of Baroda',       N'बँक ऑफ बडोदा',          3, 0),
        (@CatBank, 'PNB',   N'Punjab National Bank', N'पंजाब नॅशनल बँक',       4, 0),
        (@CatBank, 'CBI',   N'Canara Bank',          N'कॅनरा बँक',             5, 0),
        (@CatBank, 'HDFC',  N'HDFC Bank',            N'एचडीएफसी बँक',           6, 0),
        (@CatBank, 'ICICI', N'ICICI Bank',           N'आयसीआयसीआय बँक',         7, 0),
        (@CatBank, 'AXIS',  N'Axis Bank',            N'अ‍ॅक्सिस बँक',          8, 0)
) AS src (category_id, value_code, value_label, value_label_mr, display_order, is_system_managed)
ON target.category_id = src.category_id AND target.value_code = src.value_code
WHEN NOT MATCHED THEN
    INSERT (category_id, value_code, value_label, value_label_mr, display_order, is_system_managed, is_active)
    VALUES (src.category_id, src.value_code, src.value_label, src.value_label_mr, src.display_order, src.is_system_managed, 1);
GO

/* Keep dbo.state synced with active CMS STATE entries so address StateId lookups also work */
MERGE dbo.state AS target
USING (
    SELECT v.value_code AS StateCode, v.value_label AS StateName
    FROM dbo.cms_values v
    INNER JOIN dbo.cms_categories c ON c.category_id = v.category_id
    WHERE c.category_code = 'STATE' AND v.is_active = 1
) AS src
ON target.StateCode = src.StateCode
WHEN NOT MATCHED THEN
    INSERT (StateName, StateCode, Status)
    VALUES (src.StateName, src.StateCode, 1);
GO

IF OBJECT_ID('dbo.schema_migrations', 'U') IS NOT NULL
BEGIN
    IF NOT EXISTS (SELECT 1 FROM dbo.schema_migrations WHERE migration_name = '012_cms_master_data.sql')
        INSERT INTO dbo.schema_migrations (migration_name) VALUES ('012_cms_master_data.sql');
END
GO
