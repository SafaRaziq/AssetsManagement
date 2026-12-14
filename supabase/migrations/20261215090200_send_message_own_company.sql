-- =============================================================================
-- send_message(): find the company through the SENDER's membership (like
-- request_role / register_my_employee) instead of "the first company".
-- Same result in this single-company system, and correct in the pgTAP tests
-- that create two companies.
-- =============================================================================
create or replace function public.send_message(
  p_title   text,
  p_body    text,
  p_to_user uuid default null,
  p_to_role public.org_role default null
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_org_id  uuid;
  v_title   text := btrim(coalesce(p_title, ''));
  v_body    text := btrim(coalesce(p_body, ''));
  v_count   integer;
begin
  if v_user_id is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;
  select m.organization_id into v_org_id
  from public.organization_members m
  where m.user_id = v_user_id and m.status = 'active' and m.role in ('owner', 'admin')
  limit 1;
  if v_org_id is null then
    raise exception 'Only Administrators can send messages' using errcode = '42501';
  end if;
  if char_length(v_title) not between 1 and 120 then
    raise exception 'The subject must be 1 to 120 characters';
  end if;
  if char_length(v_body) not between 1 and 2000 then
    raise exception 'The message must be 1 to 2000 characters';
  end if;

  insert into public.notifications (organization_id, user_id, kind, title, body, link)
  select m.organization_id, m.user_id, 'message', v_title,
         v_body || E'\n\nFrom ' || coalesce(public.display_name(v_user_id), 'an Administrator'),
         '/notifications'
  from public.organization_members m
  where m.organization_id = v_org_id
    and m.status = 'active'
    and m.user_id <> v_user_id
    and (p_to_user is null or m.user_id = p_to_user)
    and (p_to_role is null or m.role = p_to_role);
  get diagnostics v_count = row_count;

  if v_count = 0 then
    raise exception 'Nobody matches these recipients';
  end if;
  return v_count;
end;
$$;
