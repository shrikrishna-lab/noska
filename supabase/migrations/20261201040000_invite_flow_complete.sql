begin;

-- 1. Extend page_invites for email-based invites, unguessable tokens, and expiry
alter table public.page_invites
  add column if not exists invitee_email text,
  add column if not exists invite_token text,
  add column if not exists expires_at timestamptz not null default (now() + interval '7 days');

alter table public.page_invites
  alter column invitee_user_id drop not null,
  alter column invitee_username drop not null;

update public.page_invites
set invite_token = encode(gen_random_bytes(24), 'hex')
where invite_token is null;

alter table public.page_invites
  alter column invite_token set default encode(gen_random_bytes(24), 'hex'),
  alter column invite_token set not null;

create unique index if not exists page_invites_token_idx on public.page_invites(invite_token);
create unique index if not exists page_invites_pending_email_idx
  on public.page_invites(page_id, lower(invitee_email))
  where status = 'pending' and invitee_email is not null;

-- 2. Extend organization_invitations with unguessable invite_token
alter table public.organization_invitations
  add column if not exists invite_token text;

update public.organization_invitations
set invite_token = encode(gen_random_bytes(24), 'hex')
where invite_token is null;

alter table public.organization_invitations
  alter column invite_token set default encode(gen_random_bytes(24), 'hex'),
  alter column invite_token set not null;

create unique index if not exists org_invitations_token_idx on public.organization_invitations(invite_token);

-- 3. Send or resend page invite by email (no duplicates while pending)
create or replace function public.invite_to_page_by_email(
  p_page_id uuid,
  p_email text,
  p_role text default 'editor'
)
returns jsonb
language plpgsql security definer set search_path = 'public' as $$
declare
  v_uid text := nullif(auth.jwt()->>'sub', '');
  v_caller_email text := lower(nullif(auth.jwt()->>'email', ''));
  v_email text := lower(trim(coalesce(p_email, '')));
  v_page record;
  v_existing public.page_invites%rowtype;
  v_row public.page_invites%rowtype;
  v_inviter_username text;
begin
  if v_uid is null then
    raise exception 'NOT_AUTHENTICATED' using errcode = '42501';
  end if;
  if v_email = '' or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'INVALID_EMAIL' using errcode = '22023';
  end if;
  if v_caller_email is not null and v_email = v_caller_email then
    raise exception 'SELF_INVITE_NOT_ALLOWED' using errcode = '22023';
  end if;
  if p_role not in ('editor', 'commenter', 'viewer', 'co-owner') then
    raise exception 'INVALID_ROLE' using errcode = '22023';
  end if;

  select id, title, user_id into v_page from public.pages where id = p_page_id;
  if not found then
    raise exception 'PAGE_NOT_FOUND' using errcode = 'P0002';
  end if;
  if v_page.user_id <> v_uid and not exists (
    select 1 from public.page_permissions
    where page_id = p_page_id and user_id = v_uid and (role in ('owner', 'admin', 'co-owner') or can_share = true)
  ) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;

  select username into v_inviter_username from public.user_profiles where user_id = v_uid limit 1;

  select * into v_existing
  from public.page_invites
  where page_id = p_page_id and lower(invitee_email) = v_email and status = 'pending'
  for update;

  if found then
    update public.page_invites
    set role = p_role,
        expires_at = now() + interval '7 days',
        invite_token = encode(gen_random_bytes(24), 'hex')
    where id = v_existing.id
    returning * into v_row;
    return jsonb_build_object(
      'id', v_row.id,
      'invite_token', v_row.invite_token,
      'expires_at', v_row.expires_at,
      'page_title', coalesce(v_page.title, 'Untitled'),
      'resent', true
    );
  end if;

  insert into public.page_invites (
    page_id, page_title, inviter_user_id, inviter_username,
    invitee_email, role, status, expires_at
  )
  values (
    p_page_id, coalesce(v_page.title, 'Untitled'), v_uid, v_inviter_username,
    v_email, p_role, 'pending', now() + interval '7 days'
  )
  returning * into v_row;

  return jsonb_build_object(
    'id', v_row.id,
    'invite_token', v_row.invite_token,
    'expires_at', v_row.expires_at,
    'page_title', coalesce(v_page.title, 'Untitled'),
    'resent', false
  );
end;
$$;

-- 4. Resend & revoke RPCs for page_invites and organization_invitations
create or replace function public.resend_page_invite(p_invite_id uuid)
returns jsonb
language plpgsql security definer set search_path = 'public' as $$
declare
  v_uid text := nullif(auth.jwt()->>'sub', '');
  v_row public.page_invites%rowtype;
begin
  if v_uid is null then raise exception 'NOT_AUTHENTICATED' using errcode = '42501'; end if;
  update public.page_invites
  set expires_at = now() + interval '7 days',
      status = 'pending',
      invite_token = encode(gen_random_bytes(24), 'hex')
  where id = p_invite_id and inviter_user_id = v_uid
  returning * into v_row;
  if not found then raise exception 'INVITE_NOT_FOUND' using errcode = 'P0002'; end if;
  return jsonb_build_object('id', v_row.id, 'invite_token', v_row.invite_token, 'expires_at', v_row.expires_at, 'email', v_row.invitee_email, 'page_title', v_row.page_title);
end;
$$;

create or replace function public.revoke_page_invite(p_invite_id uuid)
returns boolean
language plpgsql security definer set search_path = 'public' as $$
declare v_uid text := nullif(auth.jwt()->>'sub', '');
begin
  if v_uid is null then raise exception 'NOT_AUTHENTICATED' using errcode = '42501'; end if;
  update public.page_invites
  set status = 'revoked', responded_at = now()
  where id = p_invite_id and inviter_user_id = v_uid and status = 'pending';
  return found;
end;
$$;

create or replace function public.resend_organization_invitation(p_invite_id uuid)
returns jsonb
language plpgsql security definer set search_path = 'public' as $$
declare
  v_uid text := nullif(auth.jwt()->>'sub', '');
  v_row public.organization_invitations%rowtype;
begin
  if v_uid is null then raise exception 'NOT_AUTHENTICATED' using errcode = '42501'; end if;
  update public.organization_invitations
  set expires_at = now() + interval '7 days',
      status = 'pending',
      invite_token = encode(gen_random_bytes(24), 'hex')
  where id = p_invite_id and invited_by = v_uid
  returning * into v_row;
  if not found then raise exception 'INVITE_NOT_FOUND' using errcode = 'P0002'; end if;
  return jsonb_build_object('id', v_row.id, 'invite_token', v_row.invite_token, 'expires_at', v_row.expires_at, 'email', v_row.email);
end;
$$;

-- 5. Safe preview for signed-out or signed-in invite recipients
create or replace function public.get_invite_preview(p_token text, p_kind text default 'page')
returns jsonb
language plpgsql security definer set search_path = 'public' as $$
declare
  v_pi public.page_invites%rowtype;
  v_oi public.organization_invitations%rowtype;
  v_org_name text;
begin
  if p_kind = 'org' then
    select * into v_oi from public.organization_invitations where invite_token = p_token;
    if not found then return jsonb_build_object('valid', false, 'status', 'not_found'); end if;
    select name into v_org_name from public.organizations where id = v_oi.organization_id;
    return jsonb_build_object(
      'valid', true,
      'kind', 'org',
      'status', v_oi.status,
      'expired', v_oi.expires_at < now(),
      'expires_at', v_oi.expires_at,
      'target_id', v_oi.organization_id,
      'target_name', coalesce(v_org_name, 'Workspace'),
      'role', coalesce(v_oi.job_title, 'Team Member'),
      'email', v_oi.email
    );
  end if;

  select * into v_pi from public.page_invites where invite_token = p_token;
  if not found then return jsonb_build_object('valid', false, 'status', 'not_found'); end if;
  return jsonb_build_object(
    'valid', true,
    'kind', 'page',
    'status', v_pi.status,
    'expired', v_pi.expires_at < now(),
    'expires_at', v_pi.expires_at,
    'target_id', v_pi.page_id,
    'target_name', coalesce(v_pi.page_title, 'Untitled'),
    'role', v_pi.role,
    'inviter_name', coalesce(v_pi.inviter_username, 'A teammate'),
    'email', v_pi.invitee_email
  );
end;
$$;

-- 6. Single-use, email-verified token acceptance
create or replace function public.accept_invite_by_token(p_token text, p_kind text default 'page')
returns jsonb
language plpgsql security definer set search_path = 'public' as $$
declare
  v_uid text := nullif(auth.jwt()->>'sub', '');
  v_email text := lower(nullif(auth.jwt()->>'email', ''));
  v_pi public.page_invites%rowtype;
  v_oi public.organization_invitations%rowtype;
  v_org_id uuid;
begin
  if v_uid is null then raise exception 'NOT_AUTHENTICATED' using errcode = '42501'; end if;

  if p_kind = 'org' then
    select * into v_oi from public.organization_invitations where invite_token = p_token for update;
    if not found then raise exception 'INVITE_NOT_FOUND' using errcode = 'P0002'; end if;
    if v_oi.status <> 'pending' then raise exception 'INVITE_NOT_PENDING' using errcode = 'P0001'; end if;
    if v_oi.expires_at < now() then raise exception 'INVITE_EXPIRED' using errcode = 'P0001'; end if;
    if v_email is null or lower(v_oi.email) <> v_email then
      raise exception 'WRONG_ACCOUNT' using errcode = '42501';
    end if;
    v_org_id := public.accept_organization_invitation(v_oi.id);
    return jsonb_build_object('ok', true, 'kind', 'org', 'target_id', v_org_id);
  end if;

  select * into v_pi from public.page_invites where invite_token = p_token for update;
  if not found then raise exception 'INVITE_NOT_FOUND' using errcode = 'P0002'; end if;
  if v_pi.status <> 'pending' then raise exception 'INVITE_NOT_PENDING' using errcode = 'P0001'; end if;
  if v_pi.expires_at < now() then raise exception 'INVITE_EXPIRED' using errcode = 'P0001'; end if;
  if v_pi.invitee_email is not null and (v_email is null or lower(v_pi.invitee_email) <> v_email) then
    raise exception 'WRONG_ACCOUNT' using errcode = '42501';
  end if;
  if v_pi.invitee_user_id is not null and v_pi.invitee_user_id <> v_uid then
    raise exception 'WRONG_ACCOUNT' using errcode = '42501';
  end if;

  insert into public.page_permissions (page_id, user_id, role, can_view, can_edit, can_comment, can_share, can_manage_collaborators, can_delete)
  values (
    v_pi.page_id, v_uid, v_pi.role,
    true,
    v_pi.role in ('editor', 'co-owner'),
    v_pi.role in ('editor', 'commenter', 'co-owner'),
    v_pi.role = 'co-owner',
    v_pi.role = 'co-owner',
    false
  )
  on conflict (page_id, user_id) do update set
    role = excluded.role,
    can_view = excluded.can_view,
    can_edit = excluded.can_edit,
    can_comment = excluded.can_comment,
    can_share = excluded.can_share,
    can_manage_collaborators = excluded.can_manage_collaborators;

  update public.page_invites
  set status = 'accepted',
      invitee_user_id = v_uid,
      responded_at = now()
  where id = v_pi.id;

  return jsonb_build_object('ok', true, 'kind', 'page', 'target_id', v_pi.page_id, 'role', v_pi.role);
end;
$$;

-- 7. Auto-accept pending invites matching signed-in user's verified email
create or replace function public.auto_accept_pending_invites()
returns integer
language plpgsql security definer set search_path = 'public' as $$
declare
  v_uid text := nullif(auth.jwt()->>'sub', '');
  v_email text := lower(nullif(auth.jwt()->>'email', ''));
  v_count integer := 0;
  r record;
begin
  if v_uid is null or v_email is null then return 0; end if;

  for r in
    select invite_token from public.page_invites
    where status = 'pending' and expires_at > now() and lower(invitee_email) = v_email
  loop
    perform public.accept_invite_by_token(r.invite_token, 'page');
    v_count := v_count + 1;
  end loop;

  for r in
    select invite_token from public.organization_invitations
    where status = 'pending' and expires_at > now() and lower(email) = v_email
  loop
    perform public.accept_invite_by_token(r.invite_token, 'org');
    v_count := v_count + 1;
  end loop;

  return v_count;
end;
$$;

grant execute on function public.invite_to_page_by_email(uuid, text, text) to authenticated;
grant execute on function public.resend_page_invite(uuid) to authenticated;
grant execute on function public.revoke_page_invite(uuid) to authenticated;
grant execute on function public.resend_organization_invitation(uuid) to authenticated;
grant execute on function public.get_invite_preview(text, text) to anon, authenticated;
grant execute on function public.accept_invite_by_token(text, text) to authenticated;
grant execute on function public.auto_accept_pending_invites() to authenticated;

commit;
