begin;

-- Server-confirmed outcomes, without company names, search text or pitch content.
create table private.product_events (
  owner_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in
    ('visit','setup','skip','search','empty','intro','draft','copy')),
  happened_at timestamptz not null default clock_timestamp(),
  day date generated always as ((happened_at at time zone 'Africa/Lagos')::date) stored
);
alter table private.product_events enable row level security;
revoke all on private.product_events from public,anon,authenticated;
create index product_history on private.product_events(owner_id,kind,happened_at);
create unique index product_daily on private.product_events(owner_id,day,kind)
  where kind in ('visit','setup','skip','copy');

create function public.record_product_event(owner uuid, event_kind text)
returns void language sql security definer set search_path='' as $$
  insert into private.product_events(owner_id,kind) values(owner,event_kind)
    on conflict do nothing;
$$;
revoke all on function public.record_product_event(uuid,text) from public,anon,authenticated;
grant execute on function public.record_product_event(uuid,text) to service_role;

create table private.reminders (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  enabled_at timestamptz not null default now(),
  token uuid not null unique default gen_random_uuid(),
  last_checked date,
  last_sent date,
  last_opportunity date,
  suggested_site text,
  last_follow_up date
);
alter table private.reminders enable row level security;
revoke all on private.reminders from public,anon,authenticated;

create function private.reminder_preference(enabled boolean default null)
returns boolean language plpgsql security definer set search_path='' as $$
declare member uuid := auth.uid();
begin
  if member is null then raise exception 'Sign in required' using errcode='42501'; end if;
  if enabled then
    insert into private.reminders(owner_id) values(member) on conflict do nothing;
  elsif enabled is false then
    delete from private.reminders where owner_id=member;
  end if;
  return exists (select 1 from private.reminders where owner_id=member);
end $$;
create function public.reminder_preference(enabled boolean default null)
returns boolean language sql security invoker set search_path='' as $$
  select private.reminder_preference(enabled);
$$;
revoke all on function private.reminder_preference(boolean),public.reminder_preference(boolean)
  from public,anon,authenticated;
grant execute on function private.reminder_preference(boolean),public.reminder_preference(boolean)
  to authenticated;

create function public.unsubscribe_reminder(subscription uuid)
returns void language sql security definer set search_path='' as $$
  delete from private.reminders where token=subscription;
$$;
revoke all on function public.unsubscribe_reminder(uuid) from public,anon,authenticated;
grant execute on function public.unsubscribe_reminder(uuid) to service_role;

-- Claim once per calendar day, including across overlapping scheduler retries.
-- A skipped day is preferable to duplicate mail after a delivery timeout.
create function public.claim_reminders(batch_size integer)
returns table(member uuid,subscription uuid,recipient text,today date,
              service text,industry text,market text,due jsonb,opportunity boolean)
language sql security definer set search_path='' as $$
  with today_in_lagos as (select (now() at time zone 'Africa/Lagos')::date d),
  eligible as (
    select r.owner_id, u.email, d
    from private.reminders r join auth.users u on u.id=r.owner_id cross join today_in_lagos
    where (r.last_checked is null or r.last_checked<d)
      and r.enabled_at < now() - interval '12 hours'
      and u.email_confirmed_at is not null and u.deleted_at is null and u.email is not null
      and (u.banned_until is null or u.banned_until<=now())
    order by r.last_checked nulls first,r.owner_id
    limit least(100,greatest(1,batch_size))
    for update of r skip locked
  ), claimed as (
    update private.reminders r set last_checked=e.d
    from eligible e where r.owner_id=e.owner_id
    returning r.*,e.email,e.d
  )
  select c.owner_id,c.token,c.email::text,c.d,p.service,p.industry,p.market,
    coalesce((select jsonb_agg(x) from (
      select a.payload->'business'->>'name' as name,a.follow_up_date as due
      from public.audits a where a.user_id=c.owner_id and a.follow_up_date<=c.d
      and (c.last_follow_up is null or a.follow_up_date>c.last_follow_up)
      and not a.won and a.stage<>'Closed'
      order by a.follow_up_date,a.id
    ) x),'[]'::jsonb),
    (c.last_opportunity is null or c.last_opportunity<=c.d-7)
  from claimed c left join public.agency_profiles p on p.user_id=c.owner_id;
$$;
revoke all on function public.claim_reminders(integer) from public,anon,authenticated;
grant execute on function public.claim_reminders(integer) to service_role;

create function public.check_reminder(subscription uuid, recipient text)
returns boolean language sql stable security definer set search_path='' as $$
  select exists(select 1 from private.reminders r join auth.users u on u.id=r.owner_id
    where token=subscription and u.email=recipient and u.email_confirmed_at is not null
      and u.deleted_at is null and (u.banned_until is null or u.banned_until<=now()));
$$;
create function public.finish_reminder(subscription uuid, sent_day date, follow_up boolean, site text default null)
returns void language sql security definer set search_path='' as $$
  update private.reminders set last_sent=sent_day,
    suggested_site=case when follow_up then suggested_site else site end,
    last_opportunity=case when follow_up then last_opportunity else sent_day end,
    last_follow_up=case when follow_up then sent_day else last_follow_up end
  where token=subscription and last_checked=sent_day;
$$;
revoke all on function public.check_reminder(uuid,text),public.finish_reminder(uuid,date,boolean,text) from public,anon,authenticated;
grant execute on function public.check_reminder(uuid,text),public.finish_reminder(uuid,date,boolean,text) to service_role;


-- Only the latest suggestion, and only for the user who opted in.
create function private.weekly_suggestion()
returns text language sql stable security definer set search_path='' as $$
  select suggested_site from private.reminders where owner_id=auth.uid()
    and last_opportunity > (now() at time zone 'Africa/Lagos')::date - 7;
$$;
create function public.weekly_suggestion()
returns text language sql stable security invoker set search_path='' as $$
  select private.weekly_suggestion();
$$;
revoke all on function private.weekly_suggestion(),public.weekly_suggestion()
  from public,anon,authenticated;
grant execute on function private.weekly_suggestion(),public.weekly_suggestion()
  to authenticated;

create function private.product_summary(include_self boolean)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
  if not private.is_founder() then
    raise exception 'Founder access required' using errcode='42501';
  end if;
  return (
    with members as (
      select id from auth.users where deleted_at is null and (include_self or id<>auth.uid())
    ), events as (
      select e.* from private.product_events e join members m on m.id=e.owner_id
    ), visits as (
      select owner_id,day from events
      union select a.user_id,(a.created_at at time zone 'Africa/Lagos')::date
      from public.audits a join members m on m.id=a.user_id
    ), started as (
      select owner_id,min(happened_at) shown from events where kind='setup' group by owner_id
    ), searched as (
      select s.*, min(e.happened_at) tried,
        min(e.happened_at) filter(where kind='search') matched_at
      from started s left join events e on e.owner_id=s.owner_id
        and e.happened_at>=s.shown and e.kind in ('search','empty')
      group by s.owner_id,s.shown
    ), pitched as (
      select s.*,min(e.happened_at) drafted
      from searched s left join events e on e.owner_id=s.owner_id
        and e.happened_at>=s.matched_at and e.kind in ('intro','draft')
      group by s.owner_id,s.shown,s.tried,s.matched_at
    )
    select jsonb_build_object(
      'returning',(select count(*) from (select owner_id from visits group by owner_id having count(*)>=2) repeat_visits),
      'searches',count(*) filter(where kind in ('search','empty')),
      'searchers',count(distinct owner_id) filter(where kind in ('search','empty')),
      'empty',count(*) filter(where kind='empty'),
      'pitches',count(*) filter(where kind in ('draft','intro')),
      'writers',count(distinct owner_id) filter(where kind in ('draft','intro')),
      'intros',count(*) filter(where kind='intro'),
      'optedIn',(select count(*) from private.reminders r join members m on m.id=r.owner_id),
      'onboarding',(select jsonb_build_object(
        'started',count(*),'searched',count(tried),'matched',count(matched_at),
        'withinMinute',count(*) filter(where matched_at<=shown+interval '60 seconds'),
        'drafted',count(drafted),
        'skipped',count(*) filter(where tried is null and exists(
          select 1 from events e where e.owner_id=p.owner_id and e.kind='skip' and e.happened_at>=p.shown)),
        'copied',count(*) filter(where exists(
          select 1 from events e where e.owner_id=p.owner_id and e.kind='copy' and e.happened_at>=p.drafted))
      ) from pitched p)
    ) from events
  );
end $$;
revoke all on function private.product_summary(boolean) from public,anon,authenticated;
grant execute on function private.product_summary(boolean) to authenticated;

create or replace function public.founder_metrics(include_self boolean default false)
returns jsonb language sql stable security invoker set search_path='' as $$
  select private.founder_metrics(include_self)
    || jsonb_build_object('imports',private.import_summary(include_self),
                          'product',private.product_summary(include_self));
$$;
commit;
