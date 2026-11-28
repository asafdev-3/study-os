alter table public.studyos_daily_activity
  add column if not exists last_pulse timestamptz,
  add column if not exists foreground_seconds integer not null default 0,
  add column if not exists js_errors integer not null default 0,
  add column if not exists ui_stalls integer not null default 0,
  add column if not exists last_fault timestamptz;

create index if not exists studyos_daily_activity_pulse_idx
  on public.studyos_daily_activity(last_pulse) where last_pulse is not null;

create or replace function public.studyos_pulse(p_signal text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  account_id uuid := auth.uid();
  observed_at timestamptz := clock_timestamp();
  today date := (observed_at at time zone 'America/Sao_Paulo')::date;
begin
  if account_id is null or p_signal is null or p_signal not in ('presence', 'resume', 'error', 'stall') then return; end if;

  perform 1 from public.studyos_tracking_consents c
  join auth.users u on u.id = c.user_id
  where c.user_id = account_id and c.analytics_consent
    and not coalesce(u.is_anonymous, false)
    and coalesce(u.raw_app_meta_data ->> 'studyos_demo', 'false') <> 'true'
  for share of c;
  if not found then return; end if;

  insert into public.studyos_daily_activity as activity
    (user_id, activity_date, last_pulse, js_errors, ui_stalls, last_fault)
  values (account_id, today, case when p_signal in ('presence', 'resume') then observed_at end,
    (p_signal = 'error')::integer, (p_signal = 'stall')::integer,
    case when p_signal in ('error', 'stall') then observed_at end)
  on conflict (user_id, activity_date) do update set
    foreground_seconds = activity.foreground_seconds + case
      when p_signal = 'presence' and observed_at - activity.last_pulse between interval '0 seconds' and interval '55 seconds'
      then floor(extract(epoch from observed_at - activity.last_pulse))::integer else 0 end,
    last_pulse = greatest(activity.last_pulse, excluded.last_pulse),
    js_errors = activity.js_errors + excluded.js_errors,
    ui_stalls = activity.ui_stalls + excluded.ui_stalls,
    last_fault = greatest(activity.last_fault, excluded.last_fault)
  where p_signal in ('presence', 'resume') or activity.last_fault is null
    or activity.last_fault <= observed_at - interval '30 seconds';
end;
$$;

create or replace function studyos_admin_private.require_owner()
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not exists (
    select 1 from studyos_admin_private.owner o
    join auth.users u on u.id = o.user_id
    join auth.sessions s on s.user_id = u.id
    where u.id = auth.uid() and s.id::text = auth.jwt() ->> 'session_id'
      and (s.not_after is null or s.not_after > now())
      and u.email_confirmed_at is not null and not coalesce(u.is_anonymous, false)
      and coalesce(u.raw_app_meta_data ->> 'studyos_demo', 'false') <> 'true'
  ) then
    raise exception 'not authorized' using errcode = '42501';
  end if;
end;
$$;
revoke all on function studyos_admin_private.require_owner() from public, anon, authenticated;

create or replace function public.studyos_admin_operations(p_users uuid[])
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  today date := (now() at time zone 'America/Sao_Paulo')::date;
begin
  perform studyos_admin_private.require_owner();

  return jsonb_build_object(
    'online', (select count(distinct a.user_id) from public.studyos_daily_activity a
      join public.studyos_tracking_consents c on c.user_id = a.user_id and c.analytics_consent
      where a.last_pulse >= now() - interval '75 seconds'),
    'incidents', (select coalesce(jsonb_agg(to_jsonb(d) order by d.activity_date desc), '[]'::jsonb)
      from (select a.activity_date, sum(a.js_errors) as errors, sum(a.ui_stalls) as stalls
        from public.studyos_daily_activity a where a.activity_date >= today - 6
        group by a.activity_date having sum(a.js_errors + a.ui_stalls) > 0) d),
    'usage', (select coalesce(jsonb_object_agg(d.user_id, d.avg_seconds), '{}'::jsonb)
      from (select a.user_id, round(avg(a.foreground_seconds)) as avg_seconds
        from public.studyos_daily_activity a
        join public.studyos_tracking_consents c on c.user_id = a.user_id and c.analytics_consent
        where a.activity_date >= today - 29 and a.last_pulse is not null
          and a.user_id = any(p_users[1:100])
        group by a.user_id) d)
  );
end;
$$;

revoke all on function public.studyos_pulse(text) from public, anon;
grant execute on function public.studyos_pulse(text) to authenticated;
revoke all on function public.studyos_admin_operations(uuid[]) from public, anon;
grant execute on function public.studyos_admin_operations(uuid[]) to authenticated;

create table if not exists studyos_admin_private.announcements (
  id uuid primary key,
  title text not null check (char_length(title) between 1 and 100),
  message text not null check (char_length(message) between 1 and 1000),
  published_at timestamptz not null default now()
);
alter table studyos_admin_private.announcements enable row level security;
revoke all on studyos_admin_private.announcements from public, anon, authenticated;

create or replace function public.studyos_publish_announcement(p_id uuid, p_title text, p_message text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform studyos_admin_private.require_owner();
  insert into studyos_admin_private.announcements(id, title, message)
    values (p_id, btrim(p_title), btrim(p_message))
    on conflict (id) do nothing;
end;
$$;

create or replace function public.studyos_latest_announcement()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', a.id, 'title', a.title, 'message', a.message, 'published_at', a.published_at)
  from studyos_admin_private.announcements a
  where a.published_at >= now() - interval '14 days'
    and exists (select 1 from public.studyos_tracking_consents c
      join auth.users u on u.id = c.user_id
      where c.user_id = auth.uid() and c.marketing_consent
        and not coalesce(u.is_anonymous, false)
        and coalesce(u.raw_app_meta_data ->> 'studyos_demo', 'false') <> 'true')
  order by a.published_at desc, a.id desc limit 1;
$$;

revoke all on function public.studyos_publish_announcement(uuid, text, text) from public, anon;
grant execute on function public.studyos_publish_announcement(uuid, text, text) to authenticated;
revoke all on function public.studyos_latest_announcement() from public, anon;
grant execute on function public.studyos_latest_announcement() to authenticated;
