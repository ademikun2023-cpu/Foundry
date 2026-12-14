begin;
alter table public.agency_profiles add column industry text not null default '' check (length(industry)<=100);
alter table public.audits
 add column watch_next timestamptz,
 add column watch_history jsonb not null default '[]' check(jsonb_typeof(watch_history)='array' and jsonb_array_length(watch_history)<=12),
 add column watch_failed boolean not null default false;
create index audits_watch_due on public.audits(watch_next) where watch_next is not null;

-- Only the server can opt an audit into monitoring; serialize concurrent requests per owner.
create function public.set_watch(owner_id uuid, audit_id uuid, enabled boolean)
returns timestamptz language plpgsql security invoker set search_path='' as $$
declare target text; due timestamptz;
begin
 perform pg_advisory_xact_lock(hashtextextended(owner_id::text, 41));
 select payload#>>'{business,website}',watch_next into target,due from public.audits
 where id=audit_id and user_id=owner_id for update;
 if target is null then raise exception 'Website required'; end if;
 if enabled and due is not null then return due; end if;
 if enabled and (select count(*) from public.audits where user_id=owner_id and watch_next is not null)>=3
 then raise exception 'Watch limit'; end if;
 if enabled and exists(select 1 from public.audits where user_id=owner_id and watch_next is not null and payload#>>'{business,website}'=target)
 then raise exception 'Already watching'; end if;
 due:=case when enabled then now()+interval '7 days' end;
 update public.audits set watch_next=due,watch_failed=false where id=audit_id and user_id=owner_id;
 return due;
end; $$;

-- Public preview counters contain only hourly keyed digests, not addresses or URLs.
create table public.preview_limits (
 bucket timestamptz not null, label text not null, used int not null,
 primary key(bucket,label)
);
alter table public.preview_limits enable row level security;
revoke all on public.preview_limits from public,anon,authenticated;
grant select,insert,update,delete on public.preview_limits to service_role;
create function public.allow_preview(visitor text, host_key text)
returns boolean language plpgsql security invoker set search_path='' as $$
declare h timestamptz:=date_trunc('hour',now()); counter text; n int;
begin
 delete from public.preview_limits where bucket<h;
 foreach counter in array array['ip:'||visitor,'site:'||host_key,'total'] loop
   insert into public.preview_limits(bucket,label,used) values(h,counter,1)
   on conflict(bucket,label) do update set used=public.preview_limits.used+1 returning used into n;
   if n > (case when counter='total' then 200 when counter like 'ip:%' then 5 else 20 end) then return false; end if;
 end loop;
 return true;
end; $$;
revoke all on function public.set_watch(uuid,uuid,boolean),public.allow_preview(text,text) from public,anon,authenticated;
grant execute on function public.set_watch(uuid,uuid,boolean),public.allow_preview(text,text) to service_role;
commit;
