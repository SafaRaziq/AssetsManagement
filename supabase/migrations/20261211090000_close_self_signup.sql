-- =============================================================================
-- Close self sign-up again (2026-12-11, the student's decision).
--
-- From now on ONLY an Administrator brings people in:
--   * "Add user" on Users & members (sets e-mail, name, password and role), or
--   * an invitation link (the person creates their own password and gets the
--     role the Administrator chose).
-- The very first user still sets up the company on /setup.
--
-- So the "request access → approve" feature of 2026-12-09 is removed completely:
-- its two functions, its table and its status type. (The table was empty.)
-- The brand colour from that same migration stays.
-- =============================================================================

drop function if exists public.request_access();
drop function if exists public.decide_access_request(uuid, boolean, public.org_role);
drop table if exists public.access_requests;
drop type if exists public.access_request_status;
