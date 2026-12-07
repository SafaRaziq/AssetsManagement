# AssetHub

Multi-tenant company asset management system (final-year capstone).
Any company can sign up, create its own private organization and manage its assets.
The product name is set in `lib/config.ts`.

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

| E-mail | Role | Organization |
|---|---|---|
| owner@example.com | Owner | Demo Corporation |
| **admin@example.com** | **Admin** | Demo Corporation |
| manager@example.com | Asset Manager | Demo Corporation |
| staff@example.com | Staff | Demo Corporation |
| other@example.com | Owner | Northwind Logistics |

1. Start the app (`npm run dev`) and open http://localhost:3000.
2. Click **Log in** (top right of the landing page).
3. Enter `admin@example.com` / `Password123!` (or `owner@example.com` for full control).
4. You land on the dashboard. Admin tools are under **Settings → Users & members** and
   **Settings → Organization**.

> These demo accounts exist only where the seed file was loaded (your local database).
> They are not created on Supabase cloud by `npm run db:push`. Never use them in production.

### Option B: create an admin with one command (cloud or local)

```bash
npm run admin:create -- <email> <password> "Your Company Name"
```

This creates the user with the e-mail already confirmed (no confirmation e-mail needed) and
an organization where that user is the **Owner** (the highest admin role). If the user
already exists, its password is reset. It needs `SUPABASE_SECRET_KEY` in `.env.local`.
The password is typed only in your terminal, never stored in the repository.

### Option C: sign up in the app (cloud or local)

There is no single "super admin" for the whole system: every company manages itself.

1. Open the app and click **Get started** to sign up with your own e-mail and password.
2. Confirm your e-mail if Supabase asks you to.
3. Create your organization. You automatically become its **Owner** (highest role).
4. To add another admin: **Settings → Users & members → Add a user** (you set their first
   password) or **Invite by link**, enter their e-mail and choose
   the role **Admin**. They open the invite link, sign up or log in, and join as Admin.

| Role | Can do |
|---|---|
| Owner | Full control, including deleting the organization and managing owners |
| Admin | Manage settings, members (invite Admins, Asset Managers, Staff) and all assets |
| Asset Manager | Manage master data, assets, assignments and maintenance |
| Staff | View assets assigned to them and submit requests |

## Managing users and your own account

- **Every user:** *Settings → My profile* (or the menu under your name, top right) to change
  your name and password. Changing the password asks for the current one first.
- **Owner / Admin:** *Settings → Users & members*
  - **Add a user:** creates their login straight away with a first password you choose.
  - **Edit:** change name, job title or set a new password. Name and password can only be
    changed for users who belong to no other organization (their account is shared by all
    their organizations); role, job title, suspend and remove always work.
  - **Remove:** takes the user out of your organization (they lose access immediately).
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

## Documentation

- `docs/DATABASE_DESIGN.md` — tables, roles, RLS policies
- `docs/ERD.md` / `docs/ERD.png` — entity relationship diagram
- `docs/phases/` — what each phase built and how the data flows
