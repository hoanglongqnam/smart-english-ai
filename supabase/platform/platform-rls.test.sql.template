begin;
create extension if not exists pgtap with schema extensions;
set local search_path=public,extensions;
select plan(7);
-- Fresh local stacks may not have the cloud dashboard's managed trigger.
-- Install a minimal equivalent fixture only when absent, inside this rollback.
do $fixture$
begin
 if to_regprocedure('public.rls_auto_enable()') is null then
   execute $fn$
     create function public.rls_auto_enable() returns event_trigger
     language plpgsql security definer set search_path=pg_catalog as $body$
     declare cmd record;
     begin
       for cmd in select * from pg_event_trigger_ddl_commands()
         where command_tag='CREATE TABLE' and schema_name='public' and object_type='table'
       loop
         execute format('alter table %s enable row level security',cmd.object_identity);
       end loop;
     end
     $body$
   $fn$;
   create event trigger ensure_rls on ddl_command_end execute function public.rls_auto_enable();
 end if;
end
$fixture$;
grant execute on function public.rls_auto_enable() to public,anon,authenticated,service_role;
create temporary table before_definition as
select pg_get_functiondef('public.rls_auto_enable()'::regprocedure) as definition;
\ir ../platform/rls-auto-enable-acl.sql
select ok(not has_function_privilege('anon','public.rls_auto_enable()','EXECUTE'),'anon direct execute denied');
select ok(not has_function_privilege('authenticated','public.rls_auto_enable()','EXECUTE'),'authenticated direct execute denied');
select ok(not has_function_privilege('service_role','public.rls_auto_enable()','EXECUTE'),'service role direct execute denied');
select is(pg_get_functiondef('public.rls_auto_enable()'::regprocedure),(select definition from before_definition),'function body unchanged');
select ok(exists(select 1 from pg_event_trigger where evtname='ensure_rls' and evtenabled in ('O','A')),'managed trigger remains enabled');
create table public.foundation_rls_probe(id integer);
select ok((select relrowsecurity from pg_class where oid='public.foundation_rls_probe'::regclass),'new public table automatically protected');
\ir ../platform/rls-auto-enable-acl.sql
select ok(not has_function_privilege('authenticated','public.rls_auto_enable()','EXECUTE'),'hardening idempotent');
select * from finish();
rollback;
