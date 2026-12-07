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

Demo logins (password `Password123!` for all):

| E-mail | Role | Organization |
|---|---|---|
| owner@example.com | Owner | Demo Corporation |
| admin@example.com | Admin | Demo Corporation |
| manager@example.com | Asset Manager | Demo Corporation |
| staff@example.com | Staff | Demo Corporation |
| other@example.com | Owner | Northwind Logistics |

## Useful scripts

| Script | What it does |
|---|---|
| `npm run dev` | Start the app in development mode |
| `npm run lint` / `npm run build` | Lint / production build |
| `npm run db:reset` | Rebuild the local database from migrations + `supabase/seed.sql` |
| `npm run db:test` | Run the pgTAP database tests (RLS security tests) |
| `npm run db:types` | Regenerate `lib/supabase/database.types.ts` from the local database |
| `npm run db:push` | Apply new migrations to the linked Supabase cloud project |

## Documentation

- `docs/DATABASE_DESIGN.md` — tables, roles, RLS policies
- `docs/ERD.md` / `docs/ERD.png` — entity relationship diagram
- `docs/phases/` — what each phase built and how the data flows
