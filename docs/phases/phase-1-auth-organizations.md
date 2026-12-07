# Phase 1 — Authentication, organizations, invitations and roles

## What was built
| Feature | Where |
|---|---|
| Sign up / log in / log out | `app/(auth)/login`, `app/(auth)/signup`, `app/(auth)/actions.ts` |
| E-mail confirmation callback | `app/auth/confirm/route.ts` |
| Create an organization (onboarding) | `app/onboarding/` → database function `create_organization` |
| App layout: sidebar, org switcher, user menu | `app/(app)/layout.tsx`, `components/app/` |
| Organization settings (Owner/Admin) | `app/(app)/settings/organization/` |
| Members: invite, change role, suspend, remove, leave | `app/(app)/settings/members/`, `components/members/` |
| Accept an invitation | `app/invite/[token]/` → database function `accept_invitation` |
| Database tables, RLS, functions | `supabase/migrations/20261207022352_phase1_tenancy_auth.sql` |
| Security tests (35 checks) | `supabase/tests/database/01_tenancy_rls.test.sql` |
| Demo data | `supabase/seed.sql` |

## Key files to explain in the presentation
- **`lib/supabase/server.ts`** — creates a Supabase client per request using the login cookie.
- **`proxy.ts` + `lib/supabase/proxy.ts`** — runs before every request; refreshes the session and
  sends logged-out users to `/login`.
- **`lib/auth.ts`** — `getCurrentUser()` / `requireUser()`.
- **`lib/org.ts`** — `getMemberships()`, `getCurrentOrg()`, `requireOrg()`. The current organization
  is remembered in a cookie, but always checked against the real memberships.
- **`lib/permissions.ts`** — role → permission table used to show/hide UI. Not the security layer.
- **The migration** — the security layer: RLS policies + helper functions `is_org_member()` and
  `has_org_role()`.

## Data flow examples

### Sign up → create organization
1. The sign-up form (`components/auth/signup-form.tsx`) posts to the Server Action `signUp`.
2. `signUp` validates with Zod (`lib/validations/auth.ts`) and calls `supabase.auth.signUp`.
3. Supabase creates a row in `auth.users`; our trigger `handle_new_user` creates `public.profiles`.
4. The user is redirected to `/dashboard`; `requireOrg()` finds no membership → `/onboarding`.
5. The onboarding form calls `createOrganization`, which calls the database function
   `create_organization(...)`. It inserts the organization **and** the Owner membership in one
   transaction, then the app stores the organization id in a cookie and opens the dashboard.

### Invite a colleague
1. Owner/Admin submits the invite form → Server Action `inviteMember`.
2. It inserts into `invitations`. RLS checks the caller is Owner/Admin of that organization
   (and only Owners may invite Owners). The database generates a random 48-character token.
3. The admin copies the link `/invite/<token>` and sends it to the colleague.
4. The colleague opens the link (public page, uses `get_invitation(token)` to show details), signs
   up or logs in with the invited e-mail, and clicks **Accept** → `accept_invitation(token)`.
5. The function checks the token is pending, not expired, and the e-mail matches, then creates the
   membership with the invited role.

### Why can't company A see company B's data?
Every query goes through PostgreSQL Row Level Security. For example the policy on `organizations`:

```sql
using (public.is_org_member(id))
```

`is_org_member` looks up `organization_members` for the logged-in user (`auth.uid()`). If there is
no active membership, the row is simply invisible — even if someone calls the API directly with a
valid login. The pgTAP tests prove this for every table.

## Two layers of protection
1. **Table privileges** (GRANT): e.g. clients may only update `name`, `currency` and
   `asset_tag_prefix` of an organization — never the asset counter.
2. **RLS policies**: which **rows** a user may read/write, based on membership and role.

## Notes
- Invitation e-mails are not sent automatically yet: the admin copies the link. (Automatic e-mail
  needs an SMTP provider such as Resend; this can be added later without changing the database.)
- Next.js 16 `cacheComponents` mode is turned off in `next.config.ts` (see comment there).
