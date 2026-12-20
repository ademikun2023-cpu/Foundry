begin;
-- No file content, lead fields or error strings. At most one counter per
-- member, day and outcome, including failures before a save is attempted.
create table private.import_health (
  owner_id uuid not null references auth.users(id) on delete cascade,
  day date not null default (now() at time zone 'Africa/Lagos')::date,
  outcome text not null check (outcome in
    ('file','size','quotes','website','empty','limit','duplicates','validation','capacity','storage','saved')),
  attempts bigint not null default 1,
  added bigint not null default 0,
  skipped bigint not null default 0,
  primary key (owner_id,day,outcome)
);
alter table private.import_health enable row level security;
revoke all on private.import_health from public,anon,authenticated;
create function public.record_import(owner uuid, result text, added_count integer, skipped_count integer)
returns void language sql security definer set search_path='' as $$
  insert into private.import_health as h (owner_id,outcome,added,skipped)
    values (owner,result,added_count,skipped_count)
    on conflict (owner_id,day,outcome) do update set
      attempts=h.attempts+1,added=h.added+excluded.added,skipped=h.skipped+excluded.skipped;
$$;
revoke all on function public.record_import(uuid,text,integer,integer) from public,anon,authenticated;
grant execute on function public.record_import(uuid,text,integer,integer) to service_role;

create function private.import_summary(include_self boolean) returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
  if not private.is_founder() then
    raise exception 'Founder access required' using errcode='42501';
  end if;
  return (
    with totals as (
      select outcome,sum(attempts) as n,sum(added) as added,sum(skipped) as skipped
      from private.import_health h join auth.users u on h.owner_id=u.id
      where u.deleted_at is null and (include_self or h.owner_id<>auth.uid())
        and day >= (now() at time zone 'Africa/Lagos')::date-29
      group by outcome
    )
    select jsonb_build_object(
      'saved',coalesce(sum(n) filter(where outcome='saved'),0),
      'added',coalesce(sum(added),0),
      'skipped',coalesce(sum(skipped),0),
      'warnings',coalesce(sum(n) filter(where outcome='duplicates'),0),
      'failed',coalesce(sum(n) filter(where outcome not in ('saved','duplicates')),0),
      'reasons',coalesce(jsonb_object_agg(outcome,n) filter(where outcome not in ('saved','duplicates')),'{}'::jsonb)
    ) from totals
  );
end $$;
revoke all on function private.import_summary(boolean) from public,anon,authenticated;
grant execute on function private.import_summary(boolean) to authenticated;
create or replace function public.founder_metrics(include_self boolean default false) returns jsonb
language sql stable security invoker set search_path='' as $$
  select private.founder_metrics(include_self)
    || jsonb_build_object('imports',private.import_summary(include_self));
$$;
commit;
