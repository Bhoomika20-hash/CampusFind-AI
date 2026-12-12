# CampusFind – Smart Item Recovery System

CampusFind is a full-stack college Lost & Found web application powered by **PostgreSQL**, **Express + TypeScript**, **React + Tailwind CSS**, **Chart.js**, **QRCode**, and **Web Speech API**, with bilingual **English & Tamil (தமிழ்)** support.

## Core & Advanced Features

1. **Smart Item Matching System**: Weighted deterministic matching across category, name tokens, color families, brand, campus location, date proximity, and item fingerprint markers.
2. **CampusFind Recovery Assistant**: Bilingual (English & Tamil) conversational assistant that extracts attributes and queries real PostgreSQL records.
3. **Smart Item Fingerprint + QR Digital Passport**: Every reported item receives a unique `CF-FP-YYYY-XXXXXX` fingerprint and scannable QR code linking to its passport.
4. **Voice-Based Item Reporting**: Browser Web Speech API (`en-IN` / `ta-IN`) dictation with smart field extraction and manual review before submission.
5. **Two-Sided Secure Recovery**: Staff claim verification, 48-hour hashed handover code generation, and dual confirmation by both owner and staff/finder.
6. **Campus Recovery Analytics Dashboard**: Chart.js visualizations backed strictly by live PostgreSQL aggregates with category, location, and date filters.
7. **Privacy Shield Image Masking**: Canvas region selector allowing users to blur or solidly redact sensitive regions (ID numbers, phones, addresses) before upload while keeping originals restricted to reporter and staff.
8. **Recovery Journey Timeline**: 11-stage status lifecycle (`Reported` -> `Under Review` -> `Matching` -> `Match Found` -> `Claim Submitted` -> `Verification Pending` -> `Verified` -> `Handover Pending` -> `Recovered` / `Rejected` / `Archived`).
9. **Duplicate Report Detection**: Pre-submission similarity check warning users about existing matching reports.
10. **Safe Handover Point Suggestion**: Admin-configured supervised campus handover desks.

## Local Development & Running

1. Install dependencies:
   ```bash
   npm install
   ```
2. Push PostgreSQL schema:
   ```bash
   npx drizzle-kit push --config=src/db/drizzle.config.ts --force
   ```
3. Start development server on port `3000`:
   ```bash
   npm run dev
   ```
4. Build for production:
   ```bash
   npm run build
   npm start
   ```
