# AssetHub

Company asset management system for ONE company (final-year capstone): register every
asset, assign and relocate it, record maintenance, dispose of it with an approval step, print
QR / serial-number labels, and see it all on a dashboard and in reports (Excel / CSV / PDF). The product name is set in `lib/config.ts`; the company name comes
from the database (set up once on `/setup`).

**New to the code?** Read [docs/MAINTENANCE.md](docs/MAINTENANCE.md): where everything is
and step-by-step recipes for the most common changes.

**Stack:** Next.js 16 (App Router, TypeScript) · Tailwind CSS + shadcn/ui · Supabase
(PostgreSQL, Auth, Storage, Row Level Security) · Zod.

## Run it locally

Prerequisites: Node.js 20+, Docker Desktop (for the local Supabase stack).

```bash
npm install
npx supabase start          # starts local Postgres/Auth/Storage in Docker
cp .env.example .env.local  # then paste the URL + publishable key printed by `supabase status`
npm run db:reset            # applies migrations + loads demo seed data
npm run dev                 # http://localhost:3000
```

## Run it with Supabase cloud (no Docker needed)

1. Create a free project at https://supabase.com/dashboard (choose a region near you and
   save the database password).
2. Copy `.env.example` to `.env.local` and fill in, from **Project Settings → API Keys**
   and **Data API**: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` and
   `SUPABASE_SECRET_KEY`.
3. Apply the database schema:
   ```bash
   npx supabase login
   npx supabase link --project-ref <your-project-ref>   # asks for the database password
   npx supabase db push --remote                        # CLI v3: --remote = your cloud project
   ```
4. In **Authentication → URL Configuration** set *Site URL* to `http://localhost:3000` and
   add `http://localhost:3000/**` to *Redirect URLs*.
5. Create an admin login (see below), then `npm run dev`.

## How to log in as an admin

### Option A: demo accounts (local development)

`npm run db:reset` loads demo users from `supabase/seed.sql`. Password for all: `Password123!`

| E-mail | Role |
|---|---|
| owner@example.com | Administrator (Owner) |
| **admin@example.com** | **Administrator** |
| manager@example.com | ICT Officer |
| staff@example.com | Staff |

On the **cloud** database, `npm run db:demo` loads a demo company of 30 employees at HQ Shah Alam
(137 assets: computers, servers, network and Wi-Fi, vehicles, desks, chairs, air conditioners …,
plus maintenance jobs and disposal requests) and the logins ict.officer@, management@, auditor@,
staff@ and staff2@example.com (same password).

1. Start the app (`npm run dev`) and open http://localhost:3000.
2. Click **Log in** (top right of the landing page).
3. Enter `admin@example.com` / `Password123!` (or `owner@example.com` for full control).
4. You land on the dashboard. Admin tools are under **Settings → Users & members** and
   **Settings → Company**.

> These demo accounts exist only where the seed file was loaded (your local database).
> They are not created on Supabase cloud by `npm run db:push`. Never use them in production.

### Option B: create an admin with one command (cloud or local)

```bash
npm run admin:create -- <email> <password> "Your Company Name"
```

This creates the user with the e-mail already confirmed (no confirmation e-mail needed) and
sets up the company with that user as **Owner** (the highest admin role). This only works
while the company is not set up yet; afterwards add people under Users & members. If the
user already exists, its password is reset. It needs `SUPABASE_SECRET_KEY` in `.env.local`.
The password is typed only in your terminal, never stored in the repository.

### Option C: sign up in the app (cloud or local)

1. Open the app and click **Set up your company** (only shown on a brand-new installation).
2. Create your account (no e-mail confirmation needed) and set up the company.
   You automatically become its **Owner** (highest role).
3. After that, colleagues get in one of three ways:
   - **Sign up** on the login page: no e-mail step; they wait until an Administrator approves them
     (the bell 🔔 in the top bar tells the Administrators) and chooses their role in Settings → Users & members.
   - **Add user** (Settings → Users & members): you create their login and first password.
   - **Invite by link**: they open the link, create their own password, and get the role you chose.

| Role (shown as) | Can do |
|---|---|
| Administrator (Owner) | Everything, including managing other Owners |
| Administrator | Company settings, users, all assets and master data, approve disposals |
| ICT Officer | Master data, assets, relocation, maintenance, request / complete disposals, label printing |
| Staff | See their own staff record and the assets assigned to them |
| Management / Viewer | Read-only: dashboard, all assets, disposals, reports |
| Auditor | Read-only, plus relocation history and disposals |

## Managing users and your own account

- **Every user:** *My profile* in the menu under your name (top right) to change
  your name and password. Changing the password asks for the current one first.
- **Notifications:** the bell 🔔 in the top bar shows important messages only (new users waiting
  for approval, disposals waiting / approved / rejected). Click one to open it; on *See all
  notifications* you can archive, restore or delete them. Handled requests archive themselves.
- **Owner / Admin:** *Settings → Users & members* (sidebar)
  - **Waiting for approval:** people who signed up themselves; choose a role and Approve, or Reject.
  - **Add a user:** creates their login straight away with a first password you choose.
  - **Edit:** change name, job title, role or set a new password; suspend or remove.
  - **Remove:** takes the user out of the company (they lose access immediately).
- **Owner / Admin:** *Company settings* in the menu under your name: company name, currency, asset tag prefix and the
  **colour** of the login / landing page design (also used for buttons inside the app).
- **Look & feel:** the sun/moon button (top right) switches light/dark mode; the ☰ button
  (top left) minimizes or expands the sidebar (on phones it opens the menu).

## Useful scripts

| Script | What it does |
|---|---|
| `npm run dev` | Start the app in development mode |
| `npm run lint` / `npm run build` | Lint / production build |
| `npm run db:reset` | Rebuild the local database from migrations + `supabase/seed.sql` |
| `npm run db:test` | Run the pgTAP database tests (RLS security tests), local Docker stack |
| `npm run db:test:remote` | Same tests against the cloud database, **no Docker needed** (uses `SUPABASE_DB_URL`) |
| `npm run db:types` | Regenerate `lib/supabase/database.types.ts` from the local database |
| `npm run db:types:linked` | Regenerate the types from the cloud database (uses `SUPABASE_DB_URL`) |
| `npm run db:push` | Apply new migrations to the linked Supabase cloud project |

## Live website (Vercel)

- Address: **https://nexus-asset-management.vercel.app** (Vercel project `nexus-asset-management`).
- Every `git push` to `main` deploys automatically (the project is connected to the GitHub repository).
- Settings → Environment Variables on Vercel: `NEXT_PUBLIC_SUPABASE_URL`,
  `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `NEXT_PUBLIC_SITE_URL` (the address above; QR labels and
  invitation links use it) and `SUPABASE_SECRET_KEY` (sensitive, server only).
- Supabase → Authentication → URL Configuration: Site URL = the address above, Redirect URLs = `<address>/**`.
- Changing the address later? Update `NEXT_PUBLIC_SITE_URL` and Supabase, redeploy, and re-print QR labels.
- Vercel accepts at most 4.5 MB per request, so asset photos are limited to 4 MB.
- `vercel.json` runs the server code in Tokyo (`hnd1`), next to the Supabase database (ap-northeast-1).
  Every page makes several database calls; from Vercel's default US region pages took 4–8 seconds.

## Documentation

- `docs/MAINTENANCE.md` — **start here**: project map, how a page works, recipes for changes
- `docs/DATABASE_DESIGN.md` — tables, roles, RLS policies
- `docs/ERD.md` / `docs/ERD.png` — entity relationship diagram
- `docs/phases/` — what each phase built and how the data flows
