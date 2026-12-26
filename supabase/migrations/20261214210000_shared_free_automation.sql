begin;
-- Preserve the per-action ledger, including this month's pre-launch usage.
create or replace function public.plan_limit(p text,a text) returns integer
language sql immutable set search_path='' as $$
  select case when a='billing' then 20 else case p
    when 'starter' then case a when 'search' then 100 when 'audit' then 100 else 200 end
    when 'growth' then case a when 'search' then 500 when 'audit' then 500 else 1000 end
    when 'agency' then case a when 'search' then 2000 when 'audit' then 2000 else 4000 end
    else case when a in ('search','audit') then 5 else 20 end end end;
$$;

create function private.month_used(owner_id uuid, tier text, requested text)
returns integer language sql stable security invoker set search_path='' as $$
  select coalesce(sum(used),0)::integer from public.usage_counters
  where user_id=owner_id and period=to_char(now() at time zone 'UTC','YYYY-MM')
    and (action=requested or
      (tier='free' and requested in ('search','audit') and action in ('search','audit')));
$$;

-- Called by the owner-checked wrapper and by the service-only watch claim.
create function private.reserve_usage(uid uuid, requested_action text) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare p text; cap integer; total integer; burst integer;
  monthly text:=to_char(now() at time zone 'UTC','YYYY-MM');
  minute_key text:=to_char(now() at time zone 'UTC','YYYY-MM-DD-HH24-MI');
begin
  if uid is null then raise exception 'Authentication required'; end if;
  if requested_action is null or requested_action not in ('search','audit','outreach','billing') then raise exception 'Invalid action'; end if;
  insert into public.accounts(user_id) values(uid) on conflict do nothing;
  select case when subscription_status in ('active','trialing') and subscription_expires_at>now()
    then plan else 'free' end into strict p from public.accounts where user_id=uid for update;
  cap:=public.plan_limit(p,requested_action);
  total:=private.month_used(uid,p,requested_action);
  if total>=cap then
    return jsonb_build_object('allowed',false,'monthly',true,'reason',
      case when p='free' and requested_action in ('search','audit')
        then 'Monthly allowance reached. All 5 free searches and checks are used. View paid plans or wait until the first of next month (UTC).'
        else 'Monthly allowance reached. Limits reset on the first day of each month (UTC).' end);
  end if;
  select used into burst from public.usage_counters where user_id=uid and action=requested_action and period=minute_key;
  if coalesce(burst,0)>=5 then return jsonb_build_object('allowed',false,'reason','Please wait a minute before running more requests.'); end if;
  insert into public.usage_counters as c (user_id,action,period,used)
    values(uid,requested_action,monthly,1),(uid,requested_action,minute_key,1)
    on conflict(user_id,action,period) do update set used=c.used+1;
  return jsonb_build_object('allowed',true,'used',total+1,'allowance',cap);
end;
$$;
revoke all on function private.month_used(uuid,text,text), private.reserve_usage(uuid,text) from public,anon,authenticated;
grant execute on function private.month_used(uuid,text,text), private.reserve_usage(uuid,text) to service_role;

create or replace function private.consume_usage(requested_action text) returns jsonb
language sql security definer set search_path='' as $$
  select private.reserve_usage(auth.uid(),requested_action);
$$;

create or replace function private.get_account() returns jsonb
language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); p text; status text; usage jsonb;
begin
  if uid is null then raise exception 'Authentication required'; end if;
  insert into public.accounts(user_id) values(uid) on conflict do nothing;
  select case when subscription_status in ('active','trialing') and subscription_expires_at>now()
    then plan else 'free' end,subscription_status into p,status from public.accounts where user_id=uid;
  select jsonb_agg(jsonb_build_object('action',a,'used',private.month_used(uid,p,a),'allowance',public.plan_limit(p,a))) into usage
    from unnest(case when p='free' then array['audit','outreach'] else array['search','audit','outreach'] end) as a;
  return jsonb_build_object('plan',p,'subscriptionStatus',status,'usage',usage);
end;
$$;

-- Lock the due watch and reserve a credit together. A competing cron cannot
-- spend twice, and an exhausted watch sleeps until the next UTC month.
create function public.claim_due_watch(audit_id uuid, due_at timestamptz, lease_until timestamptz)
returns boolean language plpgsql security invoker set search_path='' as $$
declare owner_id uuid; result jsonb;
begin
  select user_id into owner_id from public.audits where id=audit_id
    and watch_next=due_at and watch_next<=now() for update skip locked;
  if not found then return false; end if;
  result:=private.reserve_usage(owner_id,'audit');
  update public.audits set watch_next=case
    when (result->>'allowed')::boolean then lease_until
    when (result->>'monthly')::boolean then
      (date_trunc('month',now() at time zone 'UTC')+interval '1 month') at time zone 'UTC'
    else now()+interval '1 minute' end where id=audit_id;
  return (result->>'allowed')::boolean;
end;
$$;
revoke all on function public.claim_due_watch(uuid,timestamptz,timestamptz) from public,anon,authenticated;
grant execute on function public.claim_due_watch(uuid,timestamptz,timestamptz) to service_role;

-- Anonymous visitors only receive a limited HTML preview. Retain hourly
-- host/global protection, but scope each anonymous visitor to the UTC month.
create or replace function public.allow_preview(visitor text, host_key text)
returns boolean language plpgsql security invoker set search_path='' as $$
declare h timestamptz:=date_trunc('hour',now() at time zone 'UTC') at time zone 'UTC';
  m timestamptz:=date_trunc('month',now() at time zone 'UTC') at time zone 'UTC';
  counter text; n int;
begin
  delete from public.preview_limits where bucket<m or (bucket<h and label not like 'guest:%');
  if visitor is not null then
    insert into public.preview_limits as p(bucket,label,used) values(m,'guest:'||visitor,1)
      on conflict(bucket,label) do update set used=p.used+1 returning used into n;
    if n>public.plan_limit('free','audit') then return false; end if;
  end if;
  foreach counter in array array['site:'||host_key,'total'] loop
    insert into public.preview_limits as p(bucket,label,used) values(h,counter,1)
      on conflict(bucket,label) do update set used=p.used+1 returning used into n;
    if n > (case when counter='total' then 200 else 20 end) then return false; end if;
  end loop;
  return true;
end;
$$;
commit;
