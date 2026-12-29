# Worklyra — actual app (live build)

Real email-login app wired to Supabase. Frontend: static PWA (`index.html`,
`app.js`, `config.js`). Backend: `schema.sql` + Edge Function
`../supabase/functions/file-download/index.ts`.

## Features
- Email signup/login; first admin creates company (invite code generated);
  workers join with invite code → **pending until admin approves role**.
- Employee/member ID optional to join, prominent for identification.
- Roles admin/supervisor/worker/viewer; multi-company isolation via RLS
  (`company_id` on all tables).
- Attendance calendar slide pages (green present / orange half / red absent),
  daily entry (materials, machines, area, requirements), approvals,
  stock deducts only on admin approval, working status, reports.
- **Files temporary**: admin uploads for target users; each downloads once to
  phone; download tracking with name+ID, pending list for admin; cloud object
  **auto-erases after all targets downloaded** (metadata+log remain), manual
  erase, 7-day default expiry, re-upload for missed users.
- Admin **Backup download (JSON)** in Reports — do weekly, keep in Drive.
  Free Supabase: 500 MB database, 1 GB file storage, no automatic backup,
  project pauses after ~1 week inactivity.

## Go-live checklist
1. Approve Supabase reconnect with write scopes (projects/database/storage/auth).
2. Create separate free Supabase project (Duo project untouched), run
   `schema.sql`, deploy `file-download` Edge Function, put project URL +
   anon/publishable key in `config.js`.
3. Host this folder publicly (GitHub Pages — repo rename to Worklyra pending — or Vercel).
4. Sasu: open live link → Create account with own email → confirm email →
   login → Create company (becomes admin) → add sites/materials →
   share invite code; workers join, admin approves.
