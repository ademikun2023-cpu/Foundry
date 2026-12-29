begin;
-- Provision via trusted SQL only. Recreating the same email cannot recover access.
create table private.founder_access (
  user_id uuid primary key references auth.users(id) on delete cascade,
  verified_email text not null
);
revoke all on private.founder_access from public,anon,authenticated;
alter table private.founder_access enable row level security;

create function private.is_founder() returns boolean
language sql stable security definer set search_path='' as $$
  select exists (
    select 1 from private.founder_access f
    join auth.users u on u.id=f.user_id
    where f.user_id=auth.uid() and u.email_confirmed_at is not null
      and lower(u.email)=f.verified_email and u.deleted_at is null
      and (u.banned_until is null or u.banned_until<=now())
  );
$$;
revoke all on function private.is_founder() from public,anon,authenticated;
grant execute on function private.is_founder() to authenticated;

create or replace function public.get_account() returns jsonb
language sql security invoker set search_path='' as $$
  select private.get_account() || jsonb_build_object('isFounder',private.is_founder());
$$;

create function private.founder_metrics(include_self boolean) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare
  today date := (now() at time zone 'Africa/Lagos')::date;
begin
  if not private.is_founder() then
    raise exception 'Founder access required' using errcode='42501';
  end if;
  return (
    with members as (
      select id, (created_at at time zone 'Africa/Lagos')::date as joined,
             email_confirmed_at is not null as verified,
             last_sign_in_at is not null as signed_in
      from auth.users where deleted_at is null and (include_self or id<>auth.uid())
    ), work as (
      select a.user_id, (a.created_at at time zone 'Africa/Lagos')::date as day
      from public.audits a join members m on m.id=a.user_id
    ), activity as (
      select user_id,count(distinct day) as days from work group by user_id
    ), timeline as (
      select today-i as day,coalesce(s.n,0) as signups,coalesce(w.n,0) as audits
      from generate_series(0,29) i
      left join (select joined,count(*) n from members group by joined) s on s.joined=today-i
      left join (select day,count(*) n from work group by day) w on w.day=today-i
    )
    select jsonb_build_object(
      'asOf', now(), 'includeSelf', coalesce(include_self,false),
      'registered',count(*),
      'verified',count(*) filter(where m.verified),
      'signedIn',count(*) filter(where m.signed_in),
      'google',(select count(distinct user_id) from auth.identities g join members u on u.id=g.user_id
                where provider='google' and last_sign_in_at is not null),
      'activated',count(a.user_id),
      'returning',count(*) filter(where a.days>=2),
      'awaitingAudit',count(*) filter(where m.verified and a.user_id is null),
      'paid',count(*) filter(where p.plan<>'free' and p.subscription_status='active'
                            and p.subscription_expires_at>now()),
      'audits',(select count(*) from work),
      'drafts',(select count(*) from public.prospect_events e join members u on u.id=e.user_id where kind='Draft saved'),
      'shares',(select count(*) from public.report_shares r join members u on u.id=r.user_id),
      'opens',(select coalesce(sum(opens),0) from public.report_shares r join members u on u.id=r.user_id),
      'timeline',(select jsonb_agg(t order by t.day) from timeline t)
    ) from members m
    left join activity a on a.user_id=m.id
    left join public.accounts p on p.user_id=m.id
  );
end $$;
create function public.founder_metrics(include_self boolean default false) returns jsonb
language sql stable security invoker set search_path='' as $$
  select private.founder_metrics(include_self);
$$;
revoke all on function private.founder_metrics(boolean),public.founder_metrics(boolean)
  from public,anon,authenticated;
grant execute on function private.founder_metrics(boolean),public.founder_metrics(boolean)
  to authenticated;
commit;
