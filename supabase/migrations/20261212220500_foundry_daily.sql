begin;
alter table public.agency_profiles
  add column market text not null default '' check(length(market)<=100),
  add column daily_goal integer not null default 3 check(daily_goal between 1 and 100),
  add column monthly_goal integer not null default 2 check(monthly_goal between 1 and 1000);

alter table public.audits
  add column deal_amount numeric(13,2) check(deal_amount between 0 and 99999999999.99),
  add column currency text not null default 'USD' check(currency in ('USD','NGN')),
  add column won boolean not null default false,
  add column replied boolean not null default false,
  add column meeting boolean not null default false,
  add column won_at timestamptz;
grant update(deal_amount,currency,won,meeting,replied) on public.audits to authenticated;

create table public.prospect_events (
  id uuid primary key default gen_random_uuid(),
  audit_id uuid not null references public.audits(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null,
  at timestamptz not null default clock_timestamp()
);
create index prospect_events_recent on public.prospect_events(user_id,at desc);
create index prospect_events_parent on public.prospect_events(audit_id);
alter table public.prospect_events enable row level security;
revoke all on public.prospect_events from public,anon,authenticated;
grant select on public.prospect_events to authenticated;
grant select,insert on public.prospect_events to service_role;
create policy events_owner on public.prospect_events for select to authenticated using(user_id=(select auth.uid()));

create function private.capture_progress() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if new.stage <> 'Closed' then new.won := false; end if;
  if not new.won then new.won_at := null;
  elsif not old.won then new.won_at := now(); end if;
  insert into public.prospect_events(user_id,audit_id,kind)
    select new.user_id,new.id,event from (values
      (case when new.stage <> old.stage then new.stage end),
      (case when new.replied and not old.replied then 'Reply received' end),
      (case when new.meeting and not old.meeting then 'Meeting booked' end),
      (case when new.won and not old.won then 'Deal won' end),
      (case when new.outreach is distinct from old.outreach and new.outreach is not null then 'Draft saved' end),
      (case when new.follow_up_date is distinct from old.follow_up_date and new.follow_up_date is not null then 'Follow-up scheduled' end)
    ) e(event) where event is not null;
  return new;
end $$;
revoke all on function private.capture_progress() from public,anon,authenticated;
create trigger progress before update of stage,won,meeting,replied,outreach,follow_up_date
on public.audits for each row execute function private.capture_progress();

alter table public.report_shares add column opens integer not null default 0, add column last_opened timestamptz;
create function public.record_report_open(link text) returns void
language sql security invoker set search_path='' as $$
  with opened as (
    update public.report_shares set opens=opens+1,last_opened=now()
    where token=link and expires_at>now() and (last_opened is null or last_opened < now()-interval '30 seconds')
    returning user_id,audit_id
  )
  insert into public.prospect_events(user_id,audit_id,kind) select user_id,audit_id,'Report opened' from opened;
$$;
revoke all on function public.record_report_open(text) from public,anon,authenticated;
grant execute on function public.record_report_open(text) to service_role;

create table public.lead_inbox (
  user_id uuid not null references auth.users(id) on delete cascade,
  website text not null check(length(website) between 8 and 2048),
  name text not null check(length(name) between 2 and 180),
  imported_at timestamptz not null default clock_timestamp(),
  primary key(user_id,website)
);
alter table public.lead_inbox enable row level security;
revoke all on public.lead_inbox from public,anon,authenticated;
grant select,delete on public.lead_inbox to authenticated;
grant all on public.lead_inbox to service_role;
create policy inbox_owner on public.lead_inbox to authenticated using(user_id=(select auth.uid()));

create function public.save_leads(owner_id uuid, items jsonb) returns integer
language plpgsql security invoker set search_path='' as $$
declare added integer;
begin
  perform pg_advisory_xact_lock(hashtextextended(owner_id::text,0));
  insert into public.lead_inbox(user_id,name,website)
    select owner_id,item->>'name',item->>'website' from jsonb_array_elements(items) item
    where not exists(select 1 from public.audits a where a.user_id=owner_id and a.payload->'business'->>'website'=item->>'website')
    on conflict do nothing;
  get diagnostics added = row_count;
  if (select count(*) from public.lead_inbox where user_id=owner_id)>500 then
    raise exception 'Inbox limit reached';
  end if;
  return added;
end $$;
revoke all on function public.save_leads(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.save_leads(uuid,jsonb) to service_role;
create function private.complete_lead() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  delete from public.lead_inbox where user_id=new.user_id and website=new.payload->'business'->>'website';
  return new;
end $$;
revoke all on function private.complete_lead() from public,anon,authenticated;
create trigger complete_inbox after insert on public.audits for each row execute function private.complete_lead();
commit;
