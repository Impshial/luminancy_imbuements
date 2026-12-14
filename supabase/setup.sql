-- One private catalog per Supabase project. Reapplying preserves existing records.
begin;
create table if not exists public.luminancy_imbuements_v1 (
 id smallint primary key check (id = 1),
 revision bigint not null default 0 check (revision >= 0),
 payload jsonb not null default '{"ideas":[],"choices":{}}'::jsonb,
 updated_at timestamptz not null default now(),
 constraint payload_shape check (jsonb_typeof(payload)='object'
   and payload ?& array['ideas','choices']
   and jsonb_typeof(payload->'ideas')='array' and jsonb_typeof(payload->'choices')='object')
);
alter table public.luminancy_imbuements_v1 enable row level security;
revoke all on public.luminancy_imbuements_v1 from public, anon, authenticated, service_role;
grant select, update (revision,payload,updated_at) on public.luminancy_imbuements_v1 to service_role;
insert into public.luminancy_imbuements_v1(id) values (1) on conflict (id) do nothing;
commit;
select revision,updated_at from public.luminancy_imbuements_v1 where id=1;
