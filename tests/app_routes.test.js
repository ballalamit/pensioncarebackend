process.env.NODE_ENV = 'test';
process.env.TEST_MODE = 'true';
process.env.TEST_OTP = '123456';

const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');

const { setPoolForTests } = require('../src/config/db');
const createApp = require('../src/app');

function createMockPool({ forceWindowOpen = 'true' } = {}) {
  const state = {
    forceWindowOpen,
    sessions: new Map(),
    application: null,
    aadhaarTxn: null,
    notifications: [],
    history: [],
  };

  return {
    request() {
      const inputs = {};
      return {
        input(name, typeOrVal, maybeVal) {
          inputs[name] = maybeVal !== undefined ? maybeVal : typeOrVal;
          return this;
        },
        async query(sqlText) {
          const q = sqlText.trim();

          if (q === 'SELECT 1 AS ok') {
            return { recordset: [{ ok: 1 }] };
          }

          if (q.includes('FROM dbo.system_config')) {
            return {
              recordset: [
                { ConfigKey: 'VERIFICATION_WINDOW_START', ConfigValue: '11-01' },
                { ConfigKey: 'VERIFICATION_WINDOW_END', ConfigValue: '11-30' },
                { ConfigKey: 'FORCE_WINDOW_OPEN', ConfigValue: state.forceWindowOpen },
                { ConfigKey: 'AUTO_APPROVE_AFTER_AADHAAR', ConfigValue: 'false' },
                { ConfigKey: 'REMARRIAGE_EXEMPT_AGE', ConfigValue: '60' },
                { ConfigKey: 'SUPPORT_PHONE', ConfigValue: '1800-123-4567' },
                { ConfigKey: 'SUPPORT_EMAIL', ConfigValue: 'support@mmrda.gov.in' },
              ],
            };
          }

          if (q.includes('FROM dbo.announcements')) {
            return {
              recordset: [
                {
                  AnnouncementID: 1,
                  Title: 'Notice',
                  Message: 'Portal Open',
                  CreatedOn: new Date(),
                  ExpiresOn: null,
                },
              ],
            };
          }

          if (q.includes('FROM dbo.faqs')) {
            return {
              recordset: [
                {
                  faq_id: 1,
                  question_en: 'When is the portal open?',
                  question_mr: 'पोर्टल केव्हा सुरू असते?',
                  answer_en: 'Nov 1 to Nov 30.',
                  answer_mr: '१ ते ३० नोव्हेंबर.',
                  sort_order: 1,
                },
              ],
            };
          }

          if (q.includes('FROM dbo.users AS U') && q.includes('RTRIM(U.MobileNo) = @MobileNo')) {
            if (inputs.MobileNo === '9876543211') {
              return {
                recordset: [
                  {
                    UserID: 30,
                    FullName: 'Admin User',
                    EmployeeId: 'ADM-001',
                    MobileNo: '9876543211',
                    Email: 'admin@mmrda.gov.in',
                    UserGroupID: 1,
                    UserGroupName: 'Admin',
                    RoleCode: 'ADMIN',
                    IsCreateUserAllow: true,
                    IsDashboardAllow: true,
                    IsEntryAllow: true,
                    EmpNumericId: null,
                  },
                ],
              };
            }
            if (inputs.MobileNo === '9123456789') {
              return {
                recordset: [
                  {
                    UserID: 20,
                    FullName: 'Accountant User',
                    EmployeeId: 'ACC-001',
                    MobileNo: '9123456789',
                    Email: 'acc@mmrda.gov.in',
                    UserGroupID: 3,
                    UserGroupName: 'Accountant',
                    RoleCode: 'ACCOUNTANT',
                    IsCreateUserAllow: false,
                    IsDashboardAllow: true,
                    IsEntryAllow: false,
                    EmpNumericId: null,
                  },
                ],
              };
            }
            if (inputs.MobileNo === '9876543210') {
              return {
                recordset: [
                  {
                    UserID: 1,
                    FullName: 'John Doe',
                    EmployeeId: 'EMP-000001',
                    MobileNo: '9876543210',
                    Email: 'john@mmrda.gov.in',
                    UserGroupID: 2,
                    UserGroupName: 'User',
                    RoleCode: 'USER',
                    IsCreateUserAllow: false,
                    IsDashboardAllow: true,
                    IsEntryAllow: true,
                    EmpNumericId: 1,
                  },
                ],
              };
            }
            return { recordset: [] };
          }

          if (q.includes('FROM dbo.otp') && q.includes('COUNT(*)')) {
            return { recordset: [{ Total: 0 }] };
          }

          if (q.includes('INSERT INTO dbo.otp')) {
            return {
              recordset: [
                {
                  OTPID: 99,
                  ValidTo: new Date(Date.now() + 120000),
                },
              ],
            };
          }

          if (q.includes('FROM dbo.otp') && q.includes('ORDER BY OTPID DESC')) {
            return {
              recordset: [
                {
                  OTPID: 99,
                  MobileNo: inputs.MobileNo,
                  OTP: '123456',
                  Attempts: 0,
                  purpose: inputs.Purpose || 'LOGIN',
                  IsExpired: 0,
                },
              ],
            };
          }

          if (q.includes('INSERT INTO dbo.user_session')) {
            const isEmp = inputs.UserID === 1;
            const session = {
              SessionID: isEmp ? 501 : 502,
              UserID: inputs.UserID,
              SessionToken: inputs.SessionToken,
              refresh_token: inputs.RefreshToken,
              ExpiresAt: null,
            };
            state.sessions.set(inputs.SessionToken, session);
            return { recordset: [{ SessionID: session.SessionID }] };
          }

          if (q.includes('FROM dbo.user_session') && q.includes('WHERE refresh_token = @RefreshToken')) {
            for (const s of state.sessions.values()) {
              if (s.refresh_token === inputs.RefreshToken) return { recordset: [s] };
            }
            return { recordset: [] };
          }

          if (q.includes('UPDATE dbo.user_session') && q.includes('SET') && q.includes('refresh_token = @RefreshToken')) {
            for (const [oldTok, s] of state.sessions.entries()) {
              if (s.SessionID === inputs.SessionID) {
                state.sessions.delete(oldTok);
                s.SessionToken = inputs.SessionToken;
                s.refresh_token = inputs.RefreshToken;
                state.sessions.set(inputs.SessionToken, s);
                break;
              }
            }
            return { recordset: [] };
          }

          if (q.includes('FROM dbo.user_session') && q.includes('WHERE SessionToken = @SessionToken')) {
            const s = state.sessions.get(inputs.SessionToken);
            return { recordset: s ? [s] : [] };
          }

          if (q.includes('FROM dbo.users AS U') && q.includes('WHERE U.UserID = @UserID')) {
            if (inputs.UserID === 30) {
              return {
                recordset: [
                  {
                    UserID: 30,
                    FullName: 'Admin User',
                    MobileNo: '9876543211',
                    EmployeeId: 'ADM-001',
                    Email: 'admin@mmrda.gov.in',
                    UserGroupID: 1,
                    UserGroupName: 'Admin',
                    RoleCode: 'ADMIN',
                    IsCreateUserAllow: true,
                    IsDashboardAllow: true,
                    IsEntryAllow: true,
                    EmpNumericId: null,
                    EmpStatus: null,
                  },
                ],
              };
            }
            if (inputs.UserID === 1) {
              return {
                recordset: [
                  {
                    UserID: 1,
                    FullName: 'John Doe',
                    MobileNo: '9876543210',
                    EmployeeId: 'EMP-000001',
                    Email: 'john@mmrda.gov.in',
                    UserGroupID: 2,
                    UserGroupName: 'User',
                    RoleCode: 'USER',
                    IsCreateUserAllow: false,
                    IsDashboardAllow: true,
                    IsEntryAllow: true,
                    EmpNumericId: 1,
                    EmpStatus: 'Active',
                  },
                ],
              };
            }
            return {
              recordset: [
                {
                  UserID: 20,
                  FullName: 'Accountant User',
                  MobileNo: '9123456789',
                  EmployeeId: 'ACC-001',
                  Email: 'acc@mmrda.gov.in',
                  UserGroupID: 3,
                  UserGroupName: 'Accountant',
                  RoleCode: 'ACCOUNTANT',
                  IsCreateUserAllow: false,
                  IsDashboardAllow: true,
                  IsEntryAllow: false,
                  EmpNumericId: null,
                  EmpStatus: null,
                },
              ],
            };
          }

          if (q.includes('INSERT INTO dbo.notifications')) {
            const id = state.notifications.length + 1;
            state.notifications.push({
              notification_id: id,
              recipient_id: inputs.RecipientId,
              title: inputs.Title,
              message: inputs.Message,
              type: inputs.Type,
              reference_id: inputs.ReferenceId,
              is_read: false,
              read_at: null,
              created_at: new Date(),
            });
            return { recordset: [{ notification_id: id }] };
          }

          if (q.includes('SELECT COUNT(*) AS UnreadCount') && q.includes('FROM dbo.notifications')) {
            const count = state.notifications.filter(
              (n) => n.recipient_id === inputs.RecipientId && !n.is_read
            ).length;
            return { recordset: [{ UnreadCount: count }] };
          }

          if (q.includes('FROM dbo.notifications')) {
            const list = state.notifications.filter((n) => n.recipient_id === inputs.RecipientId);
            return { recordset: list };
          }

          if (q.includes('UPDATE dbo.notifications')) {
            for (const n of state.notifications) {
              if (n.recipient_id === inputs.RecipientId) n.is_read = true;
            }
            return { recordset: [], rowsAffected: [1] };
          }

          if (q.includes('INSERT INTO dbo.application_status_history')) {
            state.history.push({
              history_id: state.history.length + 1,
              application_id: inputs.ApplicationId,
              from_status: inputs.FromStatus,
              to_status: inputs.ToStatus,
              stage: inputs.Stage,
              remarks: inputs.Remarks,
              changed_at: new Date(),
            });
            return { recordset: [] };
          }

          if (q.includes('FROM dbo.application_status_history')) {
            return { recordset: state.history };
          }

          if (q.includes('INSERT INTO dbo.applications')) {
            state.application = {
              Id: 42,
              APPLICATION_ID: 'ALV2026/000042',
              employee_id: inputs.EmployeeId,
              employee_name: 'John Doe',
              designation: 'Officer',
              department: 'MMRDA',
              pension_type: 'Superannuation',
              verification_year: inputs.Year,
              employment_status: inputs.EmploymentStatus,
              remarriage_status: inputs.RemarriageStatus,
              is_remarriage_exempt: inputs.IsRemarriageExempt,
              certificate_declaration: inputs.CertDecl,
              aadhaar_verification_status: 'PENDING',
              application_status: 'DRAFT',
              current_stage: 'DRAFT',
              place: inputs.Place,
            };
            return { recordset: [{ Id: 42 }] };
          }

          if (q.includes('UPDATE dbo.applications SET APPLICATION_ID = @AppNumber')) {
            state.application.APPLICATION_ID = inputs.AppNumber;
            return { recordset: [] };
          }

          if (q.includes('UPDATE dbo.applications') && q.includes("aadhaar_verification_status = 'VERIFIED'")) {
            state.application.aadhaar_verification_status = 'VERIFIED';
            state.application.aadhaar_transaction_id = inputs.TxnId;
            state.application.aadhaar_verified_at = new Date();
            state.application.current_stage = 'AADHAAR_VERIFIED';
            state.application.application_status = 'AADHAAR_VERIFIED';
            return { recordset: [] };
          }

          if (q.includes('UPDATE dbo.applications') && q.includes('accountant_status = @Decision')) {
            state.application.accountant_status = inputs.Decision;
            state.application.accountant_remarks = inputs.Remarks;
            return { recordset: [] };
          }

          if (q.includes('SELECT TOP 1 A.Id, A.application_status, E.Id AS EmpNumericId')) {
            return {
              recordset: state.application
                ? [{ Id: state.application.Id, application_status: state.application.application_status, EmpNumericId: 1 }]
                : [],
            };
          }

          if (q.includes('UPDATE dbo.applications') && q.includes('application_status = @Status')) {
            state.application.application_status = inputs.Status;
            state.application.current_stage = inputs.Stage;
            return { recordset: [] };
          }

          if (q.includes('INSERT INTO dbo.aadhaar_verifications')) {
            state.aadhaarTxn = {
              verification_id: 77,
              application_id: inputs.ApplicationId,
              provider_transaction_id: inputs.TxnId,
              verification_status: 'PENDING',
              qr_payload: inputs.QrPayload,
              expires_at: inputs.ExpiresAt,
              provider_name: inputs.ProviderName,
              employee_id: 'EMP-000001',
              EmpNumericId: 1,
              application_status: state.application ? state.application.application_status : 'DRAFT',
            };
            return { recordset: [{ verification_id: 77 }] };
          }

          if (q.includes('FROM dbo.aadhaar_verifications AS V')) {
            if (state.aadhaarTxn && state.aadhaarTxn.provider_transaction_id === inputs.TxnId) {
              return { recordset: [state.aadhaarTxn] };
            }
            return { recordset: [] };
          }

          if (q.includes('UPDATE dbo.aadhaar_verifications') && q.includes('verification_status = @Status')) {
            if (state.aadhaarTxn) {
              state.aadhaarTxn.verification_status = inputs.Status;
              state.aadhaarTxn.verification_date = inputs.VerifiedAt || new Date();
            }
            return { recordset: [] };
          }

          if (q.includes('FROM dbo.applications AS A') && q.includes('LEFT JOIN dbo.bank_details')) {
            return {
              recordset: [
                {
                  APPLICATION_ID: 'ALV2026/000042',
                  verification_year: 2026,
                  application_status: 'APPROVED',
                  certificate_number: 'CERT-2026-000042',
                  aadhaar_verification_status: 'VERIFIED',
                  employee_Id: 'EMP-000001',
                  employee_name: '=FormulaAttackName',
                  department: 'MMRDA',
                  pension_type: 'Superannuation',
                  employment_status: 0,
                  remarriage_status: 0,
                  account_holder_name: 'John Doe',
                  bank_name: 'SBI',
                  branch_name: 'Mumbai',
                  ifsc_code: 'SBIN0001234',
                  account_type: 'Savings',
                  TotalCount: 1,
                },
              ],
            };
          }

          if (q.includes('FROM dbo.applications')) {
            return { recordset: state.application ? [state.application] : [] };
          }

          if (q.includes('FROM dbo.user_group') && q.includes('WHERE UserGroupID = @GroupId')) {
            if (inputs.GroupId === 2) {
              return {
                recordset: [
                  { UserGroupID: 2, UserGroupName: 'User', RoleCode: 'USER', IsCreateUserAllow: false },
                ],
              };
            }
            return {
              recordset: [
                { UserGroupID: 1, UserGroupName: 'Admin', RoleCode: 'ADMIN', IsCreateUserAllow: true },
              ],
            };
          }

          if (q.includes('FROM dbo.employees')) {
            if (inputs.EmployeeId && inputs.EmployeeId !== 'EMP-000001') {
              return { recordset: [] };
            }
            return {
              recordset: [
                {
                  Id: 1,
                  UserID: 1,
                  UserType: 'EMPLOYEE',
                  FullName: 'John Doe',
                  EmployeeId: 'EMP-000001',
                  employee_Id: 'EMP-000001',
                  employee_name: 'John Doe',
                  mobile_number: '9876543210',
                  MobileNo: '9876543210',
                  email: 'john@mmrda.gov.in',
                  dob: '1960-01-01',
                  retirement_date: '2020-01-01',
                  designation: 'Officer',
                  pension_type: 'Superannuation',
                  department: 'MMRDA',
                  status: 'Active',
                  UserGroupID: 2,
                  UserGroupName: 'User',
                  RoleCode: 'USER',
                },
              ],
            };
          }

          return { recordset: [] };
        },
      };
    },
    setForceOpen(val) {
      state.forceWindowOpen = val ? 'true' : 'false';
    },
    setApprovedForCertTest() {
      if (state.application) {
        state.application.application_status = 'APPROVED';
        state.application.certificate_number = 'CERT-2026-000042';
      }
    },
    async runInTransaction(callback) {
      const txPool = this;
      return callback({
        query: (sqlText, params) => {
          const req = txPool.request();
          for (const [k, v] of Object.entries(params || {})) {
            req.input(k, v);
          }
          return req.query(sqlText);
        },
        executeProc: async () => ({ recordset: [] }),
      });
    },
  };
}

test('End-to-end auth, refresh, FAQs, window guard, form confirm, Aadhaar QR, submit, notifications, PDF cert, and accountant clearance/export', async (t) => {
  const mockPool = createMockPool({ forceWindowOpen: 'false' });
  setPoolForTests(mockPool);

  const app = createApp();
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, resolve));
  t.after(() => new Promise((resolve) => server.close(resolve)));

  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  // 1. Health & FAQs
  const healthRes = await fetch(`${baseUrl}/health`);
  assert.equal(healthRes.status, 200);

  const faqsRes = await fetch(`${baseUrl}/api/v1/config/faqs`);
  assert.equal(faqsRes.status, 200);
  const faqsJson = await faqsRes.json();
  assert.equal(faqsJson.data.length, 1);

  // 2. Unified Tabless Pensioner Login + Refresh Token
  const sendOtpRes = await fetch(`${baseUrl}/api/v1/auth/send-otp`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ mobileNumber: '9876543210' }),
  });
  assert.equal(sendOtpRes.status, 200);
  const sendOtpJson = await sendOtpRes.json();
  assert.ok(sendOtpJson.data.expiresAt);
  assert.ok(sendOtpJson.data.serverTime);

  const verifyRes = await fetch(`${baseUrl}/api/v1/auth/verify-otp`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ mobileNumber: '9876543210', otp: '123456' }),
  });
  assert.equal(verifyRes.status, 200);
  const verifyJson = await verifyRes.json();
  assert.equal(verifyJson.data.userType, 'EMPLOYEE');
  assert.equal(verifyJson.data.user.role, 'PENSIONER');
  assert.ok(verifyJson.data.refreshToken);

  const refreshRes = await fetch(`${baseUrl}/api/v1/auth/refresh`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ refreshToken: verifyJson.data.refreshToken }),
  });
  assert.equal(refreshRes.status, 200);
  const userToken = (await refreshRes.json()).data.accessToken;
  assert.notEqual(userToken, verifyJson.data.accessToken);

  // 3. Dashboard & Role Guard
  const dashRes = await fetch(`${baseUrl}/api/v1/pensioner/dashboard`, {
    headers: { Authorization: `Bearer ${userToken}` },
  });
  assert.equal(dashRes.status, 200);

  const adminRes = await fetch(`${baseUrl}/api/v1/admin/dashboard`, {
    headers: { Authorization: `Bearer ${userToken}` },
  });
  assert.equal(adminRes.status, 403);

  // 4. Window closed blocks draft
  const closedDraftRes = await fetch(`${baseUrl}/api/v1/pensioner/applications/draft`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${userToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ place: 'Mumbai' }),
  });
  assert.equal(closedDraftRes.status, 403);
  assert.equal((await closedDraftRes.json()).code, 'VERIFICATION_WINDOW_CLOSED');

  // 5. Open window -> Confirm Form -> Generate QR -> Verify -> Submit -> Notifications -> Status History -> PDF Cert
  mockPool.setForceOpen(true);
  const confirmRes = await fetch(`${baseUrl}/api/v1/pensioner/applications/confirm`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${userToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      bank: {
        accountHolderName: 'John Doe',
        accountNumber: '123456789012',
        confirmAccountNumber: '123456789012',
        bankName: 'State Bank of India',
        branchName: 'Mumbai Main',
        ifscCode: 'SBIN0001234',
        accountType: 'Savings',
      },
      employmentOption: 'no',
      remarriageOption: 'no',
      declarationAccepted: true,
      place: 'Mumbai',
    }),
  });
  assert.equal(confirmRes.status, 200);
  const appNo = (await confirmRes.json()).data.applicationNumber;

  const qrRes = await fetch(`${baseUrl}/api/v1/aadhaar/qr/generate`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${userToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ applicationId: appNo }),
  });
  assert.equal(qrRes.status, 201);
  const txnId = (await qrRes.json()).data.transactionId;

  const statusRes = await fetch(
    `${baseUrl}/api/v1/aadhaar/status/${encodeURIComponent(txnId)}?simulate=verified`,
    { headers: { Authorization: `Bearer ${userToken}` } }
  );
  assert.equal(statusRes.status, 200);
  assert.equal((await statusRes.json()).data.status, 'verified');

  const submitRes = await fetch(
    `${baseUrl}/api/v1/pensioner/applications/${encodeURIComponent(appNo)}/submit`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${userToken}` },
    }
  );
  assert.equal(submitRes.status, 200);
  const submitJson = await submitRes.json();
  assert.equal(submitJson.data.status, 'PENDING_APPROVAL');
  assert.ok(submitJson.data.timelineHistory.length >= 3);

  const notifRes = await fetch(`${baseUrl}/api/v1/pensioner/notifications`, {
    headers: { Authorization: `Bearer ${userToken}` },
  });
  assert.equal(notifRes.status, 200);
  const notifJson = await notifRes.json();
  assert.ok(notifJson.data.unreadCount >= 2);

  mockPool.setApprovedForCertTest();
  const approvedDetailsRes = await fetch(
    `${baseUrl}/api/v1/pensioner/applications/${encodeURIComponent(appNo)}`,
    { headers: { Authorization: `Bearer ${userToken}` } }
  );
  assert.equal(approvedDetailsRes.status, 200);
  assert.equal((await approvedDetailsRes.json()).data.status, 'APPROVED');

  // 6. Tabless Accountant login + Clearance + CSV export
  const accVerifyRes = await fetch(`${baseUrl}/api/v1/auth/verify-otp`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ mobileNumber: '9123456789', otp: '123456' }),
  });
  assert.equal(accVerifyRes.status, 200);
  const accToken = (await accVerifyRes.json()).data.accessToken;

  const clearanceRes = await fetch(
    `${baseUrl}/api/v1/accountant/applications/${encodeURIComponent(appNo)}/clearance`,
    {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${accToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ decision: 'CLEARED', remarks: 'Payroll cleared' }),
    }
  );
  assert.equal(clearanceRes.status, 200);
  assert.equal((await clearanceRes.json()).data.accountantStatus, 'CLEARED');

  const csvRes = await fetch(`${baseUrl}/api/v1/accountant/reports/export?year=2026`, {
    headers: { Authorization: `Bearer ${accToken}` },
  });
  assert.equal(csvRes.status, 200);
  const csvText = await csvRes.text();
  assert.ok(csvText.includes("'=FormulaAttackName"));

  // 7. Pensioners cannot add, update, or delete nominees (Admin-only)
  const pensionerPutNominee = await fetch(`${baseUrl}/api/v1/pensioner/nominee`, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${userToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      nomineeName: 'Test Nominee',
      relationship: 'Spouse',
      mobileNumber: '9876500000',
    }),
  });
  assert.equal(pensionerPutNominee.status, 403);
  assert.equal((await pensionerPutNominee.json()).code, 'ADMIN_ONLY_NOMINEE_MANAGEMENT');

  const pensionerDelNominee = await fetch(`${baseUrl}/api/v1/pensioner/nominee`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${userToken}` },
  });
  assert.equal(pensionerDelNominee.status, 403);

  // 8. Admin Employee Detail endpoint (role guard, 200 detail, 404 not found)
  const forbiddenEmpDetail = await fetch(`${baseUrl}/api/v1/admin/employees/EMP-000001`, {
    headers: { Authorization: `Bearer ${userToken}` },
  });
  assert.equal(forbiddenEmpDetail.status, 403);

  const adminVerifyRes = await fetch(`${baseUrl}/api/v1/auth/verify-otp`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ mobileNumber: '9876543211', otp: '123456' }),
  });
  assert.equal(adminVerifyRes.status, 200);
  const adminToken = (await adminVerifyRes.json()).data.accessToken;

  const empDetailRes = await fetch(`${baseUrl}/api/v1/admin/employees/EMP-000001`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(empDetailRes.status, 200);
  const empDetailJson = await empDetailRes.json();
  assert.equal(empDetailJson.data.employeeId, 'EMP-000001');
  assert.equal(empDetailJson.data.employeeName, 'John Doe');
  assert.ok(Array.isArray(empDetailJson.data.applications));
  assert.ok(Array.isArray(empDetailJson.data.changeRequests));

  const missingEmpRes = await fetch(`${baseUrl}/api/v1/admin/employees/UNKNOWN-ID`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(missingEmpRes.status, 404);
  assert.equal((await missingEmpRes.json()).code, 'EMPLOYEE_NOT_FOUND');

  // 9. Immutable employeeId guard on edit + staff-only saveUser + Aadhaar lock on submitted app
  const renameEmpRes = await fetch(`${baseUrl}/api/v1/admin/employees`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${adminToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      id: 1,
      employeeId: 'EMP-CHANGED',
      employeeName: 'John Doe',
      mobileNumber: '9876543210',
    }),
  });
  assert.equal(renameEmpRes.status, 400);
  assert.equal((await renameEmpRes.json()).code, 'EMPLOYEE_ID_IMMUTABLE');

  const invalidStaffRes = await fetch(`${baseUrl}/api/v1/admin/users`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${adminToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      targetUserId: 0,
      fullName: 'Wrong Group User',
      mobileNo: '9876501111',
      userGroupId: 2,
    }),
  });
  assert.equal(invalidStaffRes.status, 400);
  assert.equal((await invalidStaffRes.json()).code, 'INVALID_STAFF_ROLE');

  const lockedQrRes = await fetch(`${baseUrl}/api/v1/aadhaar/qr/generate`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${userToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ applicationId: appNo }),
  });
  assert.equal(lockedQrRes.status, 409);
  assert.equal((await lockedQrRes.json()).code, 'APPLICATION_LOCKED');
});
