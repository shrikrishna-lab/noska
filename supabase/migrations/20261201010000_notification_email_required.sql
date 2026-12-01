begin;

-- 1. Allow 'email' channel in notification_deliveries
alter table public.notification_deliveries
  drop constraint if exists notification_deliveries_channel_check;

alter table public.notification_deliveries
  add constraint notification_deliveries_channel_check
  check (channel in ('push', 'broadcast', 'email'));

create unique index if not exists notification_delivery_email_unique
  on public.notification_deliveries(notification_id)
  where channel = 'email';

-- 2. Enqueue 'email' only for Notion-style required notifications
--    (mention, reply, comment, invite, assignment) when enabled & unmuted.
create or replace function notification_private.enqueue_notification()
returns trigger language plpgsql security definer set search_path = '' as $$
declare payload jsonb; delivery_id uuid;
begin
  payload := jsonb_build_object(
    'record', to_jsonb(new),
    'old_record', case when tg_op = 'UPDATE' then jsonb_build_object('id', old.id, 'is_read', old.is_read, 'is_archived', old.is_archived) else null end,
    'operation', tg_op
  );
  insert into public.notification_deliveries(notification_id, user_id, channel, operation, payload)
  values(new.id, new.user_id, 'broadcast', tg_op, payload) returning id into delivery_id;

  if new.page_id is null or notification_private.can_access_page(new.user_id, new.page_id) then
    begin
      perform realtime.send(payload, 'notification', 'notifications:user:' || new.user_id::text, true);
      update public.notification_deliveries set status = 'sent', delivered_at = now(), updated_at = now()
      where id = delivery_id;
    exception when others then
      update public.notification_deliveries set last_error = 'BROADCAST_ENQUEUE_FAILED', updated_at = now()
      where id = delivery_id;
    end;
  else
    update public.notification_deliveries set status = 'suppressed', last_error = 'ACCESS_REVOKED' where id = delivery_id;
  end if;

  if tg_op = 'INSERT' then
    insert into public.notification_deliveries(notification_id, user_id, subscription_id, channel, available_at)
    select new.id, new.user_id, s.id, 'push', notification_private.next_delivery_at(new.user_id)
    from public.push_subscriptions s
    join public.notification_preferences p on p.user_id = s.user_id
    where s.user_id = new.user_id
      and s.disabled_at is null
      and (s.expiration_time is null or s.expiration_time > now())
      and p.enabled
      and p.push_enabled;

    if new.type in ('mention', 'reply', 'comment', 'invite', 'assignment') then
      insert into public.notification_deliveries(notification_id, user_id, channel, available_at)
      select new.id, new.user_id, 'email', notification_private.next_delivery_at(new.user_id)
      from public.notification_preferences p
      where p.user_id = new.user_id
        and p.enabled
        and p.email_enabled
        and coalesce(p.category_settings->new.category, 'true'::jsonb) <> 'false'::jsonb
      on conflict do nothing;
    end if;
  end if;

  return new;
end;
$$;
revoke all on function notification_private.enqueue_notification() from public, anon, authenticated;

-- 3. Check channel eligibility (push + email) in delivery_allowed
create or replace function notification_private.delivery_allowed_for_channel(p_notification uuid, p_channel text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.notifications n
    left join public.notification_preferences p on p.user_id = n.user_id
    left join public.notification_page_preferences pp on pp.user_id = n.user_id and pp.page_id = n.page_id
    where n.id = p_notification
      and (n.page_id is null or notification_private.can_access_page(n.user_id, n.page_id))
      and (
        p_channel = 'broadcast'
        or (
          not n.is_read
          and not n.is_archived
          and coalesce(p.enabled, true)
          and (
            (p_channel = 'push' and coalesce(p.push_enabled, false))
            or (
              p_channel = 'email'
              and coalesce(p.email_enabled, false)
              and n.type in ('mention', 'reply', 'comment', 'invite', 'assignment')
            )
          )
          and coalesce(p.category_settings->n.category, 'true'::jsonb) <> 'false'::jsonb
          and coalesce(pp.mode, 'all') <> 'muted'
          and (coalesce(pp.mode, 'all') <> 'mentions' or n.type in ('mention', 'reply', 'assignment', 'reminder'))
        )
      )
  );
$$;
revoke all on function notification_private.delivery_allowed_for_channel(uuid, text) from public, anon, authenticated;

-- 4. Update notification_claim_deliveries to claim 'push', 'broadcast', and 'email'
create or replace function public.notification_claim_deliveries(p_limit integer default 50)
returns setof public.notification_deliveries language plpgsql security definer set search_path = '' as $$
declare d public.notification_deliveries%rowtype; next_time timestamptz;
begin
  for d in select * from public.notification_deliveries where
    (status = 'pending' and available_at <= now()) or (status = 'processing' and locked_until < now())
    order by available_at, id limit least(greatest(p_limit, 1), 200) for update skip locked loop
    if d.attempts >= 8 then
      update public.notification_deliveries set status = 'failed', last_error = 'ATTEMPTS_EXHAUSTED', updated_at = now() where id = d.id;
      continue;
    end if;
    if not notification_private.delivery_allowed_for_channel(d.notification_id, d.channel) or
      (d.channel = 'push' and not exists (
        select 1 from public.push_subscriptions s
        where s.id = d.subscription_id
          and s.user_id = d.user_id
          and s.disabled_at is null
          and (s.expiration_time is null or s.expiration_time > now())
      )) then
      update public.notification_deliveries set status = 'suppressed', updated_at = now() where id = d.id;
      continue;
    end if;
    if d.channel in ('push', 'email') then
      next_time := notification_private.next_delivery_at(d.user_id);
      if next_time > now() then
        update public.notification_deliveries set status = 'pending', available_at = next_time, locked_until = null, claim_token = null, updated_at = now() where id = d.id;
        continue;
      end if;
    end if;
    update public.notification_deliveries set status = 'processing', attempts = attempts + 1,
      locked_until = now() + interval '5 minutes', claim_token = gen_random_uuid(), updated_at = now()
      where id = d.id returning * into d;
    return next d;
  end loop;
end;
$$;

commit;
