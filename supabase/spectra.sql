-- Run once in the same project as luminancy_imbuements_v1.
begin;
create table if not exists public.luminancy_spectra_meta_v1 (
  id smallint primary key check (id = 1),
  revision bigint not null default 0 check(revision >= 0),
  seed_version integer not null default 0
);
alter table public.luminancy_spectra_meta_v1 add column if not exists removed text[] not null default '{}';
create table if not exists public.luminancy_spectra_v1 (
  kind text not null check(kind in ('items','blocks','tags','meta')),
  registry_id text not null,
  body jsonb not null check(jsonb_typeof(body)='object'),
  primary key(kind,registry_id)
);
create table if not exists public.luminancy_spectra_receipts_v1 (
  operation uuid primary key,
  revision bigint not null
);
alter table public.luminancy_spectra_receipts_v1 enable row level security;
revoke all on public.luminancy_spectra_receipts_v1 from public,anon,authenticated,service_role;
grant select on public.luminancy_spectra_receipts_v1 to service_role;
insert into public.luminancy_spectra_meta_v1(id) values(1) on conflict do nothing;
alter table public.luminancy_spectra_v1 enable row level security;
alter table public.luminancy_spectra_meta_v1 enable row level security;
revoke all on public.luminancy_spectra_v1, public.luminancy_spectra_meta_v1 from public,anon,authenticated,service_role;
grant select on public.luminancy_spectra_v1, public.luminancy_spectra_meta_v1 to service_role;

create or replace function public.luminancy_spectra_commit(expected bigint, records jsonb, seed integer, request_id uuid default null)
returns bigint language plpgsql security definer set search_path = '' as $$
declare next_revision bigint;
begin
  if jsonb_typeof(records) is distinct from 'array' or jsonb_array_length(records)>12000 or seed not in (0,1) then
    raise exception 'Invalid catalog update';
  end if;
  perform 1 from public.luminancy_spectra_meta_v1 where id=1 for update;
  if request_id is not null and exists(select 1 from public.luminancy_spectra_receipts_v1 where operation=request_id) then
    return -2;
  end if;
  update public.luminancy_spectra_meta_v1 set revision=revision+1, seed_version=greatest(seed,seed_version)
    where id=1 and revision=expected returning revision into next_revision;
  if not found then return -1; end if;
  update public.luminancy_spectra_meta_v1 m set removed=array(
    select key from (
      select unnest(m.removed) as key
      union select r.kind||'/'||r.registry_id from jsonb_to_recordset(records) as r(kind text,registry_id text,body jsonb) where r.body is null
      except select r.kind||'/'||r.registry_id from jsonb_to_recordset(records) as r(kind text,registry_id text,body jsonb) where r.body is not null
    ) retained order by key
  ) where id=1;
  delete from public.luminancy_spectra_v1 t using jsonb_to_recordset(records) as r(kind text,registry_id text,body jsonb)
    where r.body is null and t.kind=r.kind and t.registry_id=r.registry_id;
  insert into public.luminancy_spectra_v1(kind,registry_id,body)
    select r.kind,r.registry_id,r.body from jsonb_to_recordset(records) as r(kind text,registry_id text,body jsonb)
    where r.body is not null
    on conflict(kind,registry_id) do update set body=excluded.body;
  if request_id is not null then
    insert into public.luminancy_spectra_receipts_v1(operation,revision) values(request_id,next_revision);
  end if;
  return next_revision;
end $$;
revoke all on function public.luminancy_spectra_commit(bigint,jsonb,integer,uuid) from public,anon,authenticated;
grant execute on function public.luminancy_spectra_commit(bigint,jsonb,integer,uuid) to service_role;
commit;
