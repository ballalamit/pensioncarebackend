# PensionCare Backend — Pending / To-Do Items

1. **Nominee Module (Completed)**
   - Implemented `009_nominees.sql`, `/api/v1/pensioner/nominee`, `/api/v1/admin/employees/:employeeId/transfer-nominee`, and corresponding Pensioner & Admin CRM UI.

2. **Live Aadhaar QR + Face Auth Provider Integration (Deferred)**
   - Replace/register live vendor driver in `src/modules/aadhaar/providers/aadhaarProvider.factory.js` implementing `AadhaarProviderInterface` once the official API spec and webhook signature details are provided.

3. **Dedicated Pension Care SMS DLT Template & Production Cutover (Pending)**
   - Currently wired to Tata Teleservices SMS Gateway (`tatatel`) with shared template (`Template_ID=1607100000000350609`) and `SMS_OVERRIDE_RECIPIENT=9168277239` for UAT.
   - Before go-live: update `SMS_TATATEL_SENDER`, `SMS_TATATEL_TEMPLATE_ID`, `SMS_OTP_TEMPLATE_TEXT` with Pension Care's approved DLT values, clear `SMS_OVERRIDE_RECIPIENT`, and set `TEST_MODE=false`.

4. **Frontend English / Marathi Language Switcher (Deferred)**
   - Tracked in `c:\Users\user\Desktop\mmrda\pensioncarefrontend\TODO.md`.

5. **Versioning & Pending Policy Decisions**
   - **Profile updates:** Confirm whether Pensioners can self-update `name`, `dob`, `department`, `designation` directly or require Admin approval.
   - **Mobile number change:** Confirm whether `change_request` requires Admin approval or updates immediately after OTP verification.
   - **Resubmission after rejection:** Confirm whether a `REJECTED` application requires re-running Aadhaar QR Face Verification before resubmitting.
   - **Production window:** Set `FORCE_WINDOW_OPEN=false` in `.env` and `dbo.system_config` before production release (enforcing Nov 1–30 IST).
