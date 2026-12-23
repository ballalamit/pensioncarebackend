# PensionCare Backend (`pensioncarebackend`)

Modular Node.js + Express + Microsoft SQL Server backend for the **MMRDA Annual Life Verification Certificate Portal**.

## Setup

1. Copy `.env.example` to `.env` and fill in your SQL Server credentials.
2. Run [001_schema_fixes_and_extensions.sql](./migrations/001_schema_fixes_and_extensions.sql) against the `MMRDA_Life_Certificate` database after `script.sql`.
3. Install dependencies and start:
   ```bash
   npm install
   npm run dev
   ```

## Module Layout

- `src/modules/auth` — Mobile OTP sign-in, session management (`UserSession`), logout
- `src/modules/config` — Annual verification window (Nov 1–30), announcements, support info, state/city lookups
- `src/modules/pensioner` — Dashboard, profile, update profile, change mobile OTP + request
- `src/modules/applications` — Annual life verification draft/confirm/submit, history, details, certificate
- `src/modules/aadhaar` — Aadhaar QR + Face Verification adapter (`providers/aadhaarProvider.factory.js`)
- `src/modules/admin` — Application review, change request review, employee/user CRUD, window & announcement config
- `src/modules/accountant` — Pension clearance summary, verified applications list, CSV export

## Swapping the Aadhaar QR Provider

Implement `AadhaarProviderInterface` in `src/modules/aadhaar/providers/`, register it in `aadhaarProvider.factory.js`, and set `AADHAAR_PROVIDER=<your-provider>` in `.env`.
