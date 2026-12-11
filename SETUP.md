# Proactive Operations: setup and go-live guide

Next.js 15 (App Router) + TypeScript + Tailwind + Supabase (Auth, Postgres with RLS, Storage, Realtime). Four roles: `admin`, `estimator`, `project_manager`, `technician`.

## Status: already loaded into your Supabase project

The database part of this guide (step 2) has already been applied to the project `dvaaetmhhhjmqiziuwpk` (https://dvaaetmhhhjmqiziuwpk.supabase.co): 16 tables with RLS, the three private storage buckets, realtime on deals and tickets, and the function privileges hardening. Do not run `schema.sql` again on it. The project also contains another app's tables (`mp_*`); nothing of theirs was touched, and the two do not share any table or function names.

Done for you: the master admin user `proactivests@gmail.com` exists with role admin. Its temporary password was shown once in the chat; change it on the Account page after your first sign-in.

Still to do by hand:
1. `.env.local` already has the URL and anon key. Paste the **service_role** key into `SUPABASE_SERVICE_ROLE_KEY` (Project Settings > API). It is not available to me and must stay secret.
2. In Supabase Authentication: turn off "Allow new users to sign up" and turn off "Confirm email" (these settings cannot be changed from outside the dashboard). The admin user already exists, so skip creating it.
3. Step 5: deploy to Vercel with the same three variables.

Heads-up: the first user created in Authentication becomes the admin. Because the project is shared with another app, create your admin user before anyone signs up to the other app through Supabase Auth.

## 1. Project setup and folder structure

This repository is already scaffolded. To start from nothing instead, the equivalent commands are:

```bash
npx create-next-app@latest proactive-platform --ts --tailwind --app --src-dir --eslint --import-alias "@/*"
cd proactive-platform
npm i @supabase/supabase-js @supabase/ssr
npm i -D server-only          # optional; admin.ts imports it
npx shadcn@latest init        # optional: this repo uses plain Tailwind classes (.btn, .card, .input) instead
```

To run what is here:

```bash
npm install
cp .env.example .env.local     # fill in the three values (step 3)
npm run dev                    # http://localhost:3000
```

```
supabase/
  schema.sql          tables, enums, triggers, workflow functions, reporting RPCs, storage buckets, realtime
  rls_policies.sql    Row Level Security on every table + storage object policies
  seed_admin.sql      confirm / promote the master admin
src/
  middleware.ts       redirects visitors to /login, sends each role to its home, blocks other areas
  lib/
    roles.ts          role names, home page per role, page access rules
    session.ts        requireMe(): current user + role for server components
    types.ts          shared types, stage and status lists
    supabase/         client.ts (browser) server.ts (server) admin.ts (service role, server only)
  components/         Navbar (with Sign out), SubmitButton
  app/
    login/            Email + password only. No sign-up.
    (office)/         admin, estimator, project_manager
      dashboard/      win rate, estimator turnaround, technician SLA, pipeline value, project margin
      pipeline/       Fitout Kanban (drag or menu), realtime
      pipeline/[id]/boq/  BOQ editor: sections, lines, VAT 5%, internal cost and margin (admin and estimator only), Mark BOQ as sent, and documents (PDF, Excel, CSV) uploaded to the boq-documents bucket
      dispatch/       Maintenance Kanban (assign, status, SLA clock), realtime
      projects/       project list and detail: status, PM, dates, payment milestones, variations, costs, margin (admin)
      amc/            AMC contracts: terms, fee, properties covered, schedule preventive visits (become tickets), renewal flags
      ../account/     any signed-in user: change own password
      clients/        add clients and properties (owner is a dated link, not a column)
      admin/staff/    admin only: create staff accounts, change role, disable
    field/tickets/    technician mobile view: own tickets, checklist, status, photo upload
```

## 2. Database (run in this order)

Supabase dashboard > SQL Editor > New query. Paste and run each file:

1. `supabase/schema.sql` (on a plain Postgres test database, change `with schema extensions` to nothing on the btree_gist line)
2. `supabase/rls_policies.sql`

Check afterwards: Table Editor shows 16 tables, each marked "RLS enabled"; Storage shows `site-photos`, `boq-documents`, `floor-plans` (all private); Database > Replication shows `deals` and `maintenance_tickets` under `supabase_realtime`.

What the database enforces:

| Role | Can do |
|---|---|
| admin | Everything: money, costs, margins, staff. |
| estimator | Clients, properties, deals, BOQ with item costs. Read-only on projects. |
| project_manager | Projects, milestones, variations, project costs, AMCs, tickets and dispatch. Sees BOQ selling prices, not item costs. Cannot edit deals. |
| technician | Only tickets assigned to them, the property of those tickets, and photos for those tickets. No clients, deals, BOQ, projects or any money. They change a ticket only through `field_update_ticket()`. |

Moving a deal to **Won** creates the project automatically (contract value = BOQ selling total, or the estimated value if there is no BOQ) with deposit 30%, progress 60%, retention 10% milestones. A lost deal requires a reason. Ticket SLA targets are set from priority in `tickets_set_sla()` (emergency 1h on site and 8h to resolve, urgent 4h/24h, normal 24h/72h, low 72h/168h). Edit that function to match your contracts.

## 3. Environment variables

Supabase > Project Settings > API:

| Variable | Where |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | anon / publishable key |
| `SUPABASE_SERVICE_ROLE_KEY` | service role key. Server only. Needed for the Staff page. Never expose it. |

## 4. Create the master admin (no public sign-up)

1. Authentication > Sign In / Providers: turn **off** "Allow new users to sign up". Under Email, turn **off** "Confirm email".
2. Authentication > Users > Add user > Create new user: `admin@yourcompany.com`, a strong password, tick **Auto Confirm User**.
   The profile trigger makes the first user of an empty system an `admin`.
3. SQL Editor: run `supabase/seed_admin.sql` (edit the email first). The last query should list your user with role `admin`.
4. Open the site, go to `/login`, sign in. You land on `/dashboard`.
5. Admin > Staff: create estimators, project managers and technicians. Each gets a role the user cannot change. Give them the temporary password in person.

Roles are stored in `app_metadata` (settable only with the service key) and in `profiles.role` (changeable only by an admin, enforced by a trigger). A user cannot promote themselves.

## 5. Live deployment checklist

1. Push to GitHub: `git init && git add -A && git commit -m "Proactive operations" && git branch -M main && git remote add origin <your repo> && git push -u origin main` (`.env.local` is ignored).
2. vercel.com > Add New > Project > import the repo. Framework: Next.js. No build settings to change.
3. Add the three environment variables (Production, Preview, Development) before the first deploy.
4. Deploy. You get `https://<name>.vercel.app`.
5. Supabase > Authentication > URL Configuration: set Site URL to the Vercel URL.
6. Smoke test on the live URL:
   - Signed out, open `/dashboard`: you land on `/login`.
   - Sign in as admin, create a technician in Admin > Staff, log in as them in a private window: they land on `/field/tickets` and `/dashboard` bounces them back.
   - Add a client and property, add a deal, drag it to Won: a project appears (Supabase Table Editor > projects).
   - Log a ticket on Dispatch, assign it to the technician, upload a photo from their phone.
   - Open Pipeline in two windows: a move in one shows in the other within a second or two.
7. Optional: add your domain in Vercel > Settings > Domains.

## 6. Known limits (not built yet)

- The BOQ is locked once a deal is won or lost, enforced in the app (not by a database rule). Changes after that should be variations.
- Variation approval is admin only, enforced by a database trigger. If you ran an earlier `schema.sql`, also run `supabase/patches/001_variation_approval.sql`.
- AMC status is not changed automatically at the end date; the list flags it and you set Expired or create the renewal.
- Forgotten passwords: there is no self-service reset email. An admin resets it in Supabase > Authentication > Users. Changing a known password is on the Account page.
- shadcn/ui is not installed (plain Tailwind classes are used); add it with `npx shadcn@latest init` if you want its components.
- Tested: the SQL on PostgreSQL 16 (49 role and workflow checks) and on your live Supabase project (33 checks, rolled back, nothing left behind), TypeScript, production build, signed-out redirects. Not tested: the app screens signing in against Supabase, realtime, and photo and document upload, because the app could not reach Supabase from where it was built. Run the smoke test above after deploying.
