# oneSEVEN My School

School management for Indian schools: admissions, fees and receipts, attendance, exams and report cards, and parent communication. A standalone oneSEVEN app with its own login, team and database.

## What it does

- **Setup:**
  - The academic year (April–March) is created automatically.
  - Classes with sections, a class teacher per section, and subjects.
- **Admissions:**
  - An enquiry register with source, follow-up date and status (New, Visited school, Closed with a reason).
  - A duplicate open enquiry for the same child and mobile is caught.
  - **Admit** pre-fills the student from the enquiry and gives an admission number (`ADM/2026/0001`).
- **Students:** profile with parents, class, roll number (unique per section), concession and status (current or left school).
  - The profile shows fees, this month's attendance and results.
- **Fees:**
  - Fee items per class with due dates, and a concession % per student (e.g. sibling).
  - Payments are applied to the oldest dues first, with item-wise status: Paid, Part paid, Due soon, Overdue or Upcoming.
  - **Collect fee:** cash, UPI, cheque, bank transfer or card. A reference is required for everything except cash, and overpayment is blocked.
  - **Printable receipts:** numbered per financial year (`RCPT/2026-27/0001`), with the amount in words and the balance remaining. Admins can cancel a receipt with a reason.
  - An overdue list with email reminders to all parents and a WhatsApp message to each.
- **Attendance:**
  - Each section's register: everyone starts present, then tap Absent, Late or Leave.
  - Class teachers see their own section; the office sees all.
  - Parents of absent students get an email, and there are WhatsApp links.
  - The dashboard shows which sections haven't been marked today.
- **Exams:**
  - Create an exam for chosen classes and subjects, with a maximum mark.
  - A marks grid per section and subject: half marks are allowed, and AB means absent.
  - Ranked class results, and CBSE-style grades (A1–E).
  - Printable report cards with percentage, rank and attendance.
  - **Publish** locks marks and can email each parent their child's marks.
- **Circulars:** email to the whole school, a class or a section, with a history of what was sent.
- **Accounts and roles:**
  - Owner/Admin: principal and school admin.
  - Manager: fee office and admissions.
  - Agent: teacher (attendance for their own section, marks entry and enquiries).
  - Viewer: read only.
  - Also: password or emailed-code sign-in, password reset, email invites and an activity log.

## Run it locally

Requires Node 22 and PostgreSQL 16.

```bash
cp .env.example .env          # set DATABASE_URL
npm install
npm run db:migrate
npm run db:seed               # optional demo school
npm run dev                   # http://localhost:3000
```

Demo logins (password `demo12345`):
- `demo@oneseven.local`: principal (owner)
- `priya@oneseven.local`: office (manager)
- `rahul@oneseven.local`: class teacher of Class 5-A (agent)

## Settings (`.env`)

| Variable | What it does |
| --- | --- |
| `DATABASE_URL` | PostgreSQL connection |
| `APP_URL` | Public address used in email links |
| `SMTP_URL`, `MAIL_FROM` | Email delivery. If `SMTP_URL` is empty, emails are logged and stored in the `OutboundEmail` table instead of being sent |

## Tests

```bash
npm run test:unit   # fee allocation and concessions, CBSE grades, attendance %, ranks, academic year and numbering
npm run test:e2e    # browser tests; app running on :3000 with demo data seeded
```

## Deploy

`render.yaml` deploys a Singapore web service and a PostgreSQL 16 database on Render (**New → Blueprint**). `npm run start:prod` applies migrations, loads the demo school once if `SEED_DEMO=1`, and starts the app. A `Dockerfile` is included for other hosts. See `docs/DEPLOY.md`.

## Not included yet

- Timetables.
- A parent app or login. Parents get email and WhatsApp for now.
- Online fee payment. The oneSEVEN Payments app or a payment gateway can be connected.
- Transport routes, library and hostel.
- SMS. This needs a DLT-registered provider.
- Moving students up to the next class at year end, and carrying fees over.
