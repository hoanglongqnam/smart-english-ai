-- Managed Supabase platform configuration, not application schema migration.
-- Apply only after local regression and explicit target verification.
-- One atomic DO statement. No changes to function body or event trigger.
do $platform$
declare
  handler regprocedure := to_regprocedure('public.rls_auto_enable()');
begin
  if handler is null then
    raise exception 'Expected managed RLS event trigger handler not found';
  end if;
  if not exists (
    select 1 from pg_catalog.pg_proc
    where oid=handler and prorettype='pg_catalog.event_trigger'::regtype
      and prosecdef and pg_get_userbyid(proowner)='postgres'
  ) then
    raise exception 'Unexpected handler type or owner';
  end if;
  if not exists (
    select 1 from pg_catalog.pg_event_trigger
    where evtname='ensure_rls' and evtfoid=handler and evtevent='ddl_command_end'
      and evtenabled in ('O','A')
  ) then
    raise exception 'Expected enabled ensure_rls trigger not found';
  end if;
  revoke execute on function public.rls_auto_enable() from public, anon, authenticated, service_role;
  if has_function_privilege('anon',handler,'EXECUTE')
     or has_function_privilege('authenticated',handler,'EXECUTE')
     or has_function_privilege('service_role',handler,'EXECUTE') then
    raise exception 'Unexpected inherited EXECUTE grant';
  end if;
end
$platform$;
