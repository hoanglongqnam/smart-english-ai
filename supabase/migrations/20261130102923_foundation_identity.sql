-- Candidate only. CLI creates the migration in isolated CI; never apply to hosted DB from PR.
begin;
create schema private;
revoke all on schema private from public, anon, authenticated, service_role;
alter default privileges in schema private revoke all on tables from public, anon, authenticated, service_role;
alter default privileges in schema private revoke execute on functions from public, anon, authenticated, service_role;

create table public.profiles (
 user_id uuid primary key references auth.users(id) on delete cascade,
 display_name text check (display_name is null or (char_length(btrim(display_name)) between 1 and 80)),
 locale text not null default 'vi' check (locale in ('vi','en')),
 created_at timestamptz not null default now()
);
alter table public.profiles enable row level security;
revoke all on public.profiles from public, anon, authenticated, service_role;
grant select on public.profiles to authenticated;
grant insert(user_id,display_name,locale), update(display_name,locale) on public.profiles to authenticated;
create policy profile_read_own on public.profiles for select to authenticated using ((select auth.uid())=user_id);
create policy profile_insert_own on public.profiles for insert to authenticated with check ((select auth.uid())=user_id);
create policy profile_update_own on public.profiles for update to authenticated using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);

create table private.user_roles(
 user_id uuid references auth.users(id) on delete cascade,
 role text check (role in ('student','editor','admin')),
 granted_at timestamptz not null default now(),
 primary key(user_id,role)
);
create table private.entitlements(
 user_id uuid references auth.users(id) on delete cascade,
 feature text check (char_length(btrim(feature)) between 1 and 80),
 expires_at timestamptz,
 primary key(user_id,feature)
);
alter table private.user_roles enable row level security;
alter table private.entitlements enable row level security;
revoke all on private.user_roles,private.entitlements from public,anon,authenticated,service_role;
-- No client/server write role is added until admin/entitlement workflow is specified.
commit;
