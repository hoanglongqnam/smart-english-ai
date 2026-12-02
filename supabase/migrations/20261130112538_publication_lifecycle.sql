-- Phase 02B2a: withdrawal and rights lifecycle. Keep published snapshots immutable.
begin;
create table public.content_active_publications (
 revision_id uuid primary key references public.content_publications(revision_id)
);
alter table public.content_active_publications enable row level security;
revoke all on public.content_active_publications from public,anon,authenticated,service_role;
grant select on public.content_active_publications to authenticated;
create policy active_publications_read on public.content_active_publications for select to authenticated using(true);
create table private.content_withdrawals (
 revision_id uuid primary key references public.content_publications(revision_id),
 actor_id uuid references auth.users(id),
 reason text not null check(reason in ('manual','source_changed','preexisting_source_mismatch')),
 note text not null check(char_length(btrim(note)) between 1 and 1000),
 withdrawn_at timestamptz not null default now(),
 check((reason='manual')=(actor_id is not null))
);
alter table private.content_withdrawals enable row level security;
revoke all on private.content_withdrawals from public,anon,authenticated,service_role;
create trigger content_withdrawal_immutable before update or delete on private.content_withdrawals
for each row execute function private.studio_immutable();
-- Existing snapshots become active only if their rights evidence still matches.
insert into public.content_active_publications(revision_id)
select p.revision_id from public.content_publications p
join private.content_revisions r on r.id=p.revision_id
join private.content_sources s on s.id=r.source_id
where s.rights_status='approved' and to_jsonb(s)=r.source_snapshot;
insert into private.content_withdrawals(revision_id,reason,note)
select p.revision_id,'preexisting_source_mismatch','Source is no longer approved or snapshot changed.'
from public.content_publications p where not exists
 (select 1 from public.content_active_publications a where a.revision_id=p.revision_id);
drop policy content_publications_read on public.content_publications;
create policy content_publications_read on public.content_publications for select to authenticated using
 (exists(select 1 from public.content_active_publications a where a.revision_id=content_publications.revision_id));
-- Only the operator publication path can write snapshots. Rights are checked again
-- under a row lock before activation; a concurrent source update must wait.
create function private.studio_activate_publication() returns trigger
language plpgsql security invoker set search_path=pg_catalog as $$
declare r private.content_revisions%rowtype; s private.content_sources%rowtype;
begin
 select * into strict r from private.content_revisions where id=new.revision_id;
 select * into strict s from private.content_sources where id=r.source_id for share;
 if s.rights_status<>'approved' or to_jsonb(s)<>r.source_snapshot then
  raise exception 'source approval changed' using errcode='55000';
 end if;
 insert into public.content_active_publications(revision_id) values(new.revision_id);
 return new;
end
$$;
create trigger activate_publication after insert on public.content_publications
for each row execute function private.studio_activate_publication();
-- Fail closed on ANY changed source snapshot, not only rights status. Restoring
-- source rights never resurrects a withdrawn revision; a new review is required.
create function private.studio_withdraw_changed_source() returns trigger
language plpgsql security invoker set search_path=pg_catalog as $$
begin
 if to_jsonb(old)=to_jsonb(new) then return new; end if;
 with removed as (
  delete from public.content_active_publications a using private.content_revisions r
  where a.revision_id=r.id and r.source_id=new.id returning a.revision_id
 )
 insert into private.content_withdrawals(revision_id,reason,note)
 select revision_id,'source_changed','Source snapshot changed; review a new revision.' from removed
 on conflict(revision_id) do nothing;
 return new;
end
$$;
create trigger withdraw_changed_source after update on private.content_sources
for each row execute function private.studio_withdraw_changed_source();
create function private.studio_withdraw(p_actor uuid,p_revision uuid,p_note text)
returns uuid language plpgsql security invoker set search_path=pg_catalog as $$
begin
 perform 1 from private.user_roles where user_id=p_actor and role='admin' for share;
 if not found then raise exception 'admin required' using errcode='42501'; end if;
 perform 1 from private.content_revisions where id=p_revision for update;
 if not found or not exists(select 1 from public.content_publications where revision_id=p_revision) then
  raise exception 'published revision required' using errcode='55000';
 end if;
 delete from public.content_active_publications where revision_id=p_revision;
 if found then
  insert into private.content_withdrawals(revision_id,actor_id,reason,note)
  values(p_revision,p_actor,'manual',p_note);
 end if;
 return p_revision;
end
$$;
create or replace function private.studio_publish(p_actor uuid,p_revision uuid)
returns uuid language plpgsql security invoker set search_path=pg_catalog as $$
declare r private.content_revisions%rowtype; s private.content_sources%rowtype; code text;
begin
 perform 1 from private.user_roles where user_id=p_actor and role='admin' for share;
 if not found then
  raise exception 'publisher required' using errcode='42501';
 end if;
 select * into strict r from private.content_revisions where id=p_revision for update;
 if r.author_id=p_actor then raise exception 'self publication denied' using errcode='42501'; end if;
 if exists(select 1 from public.content_publications where revision_id=p_revision) then
  if exists(select 1 from public.content_active_publications where revision_id=p_revision) then return p_revision; end if;
  raise exception 'publication withdrawn' using errcode='55000';
 end if;
 select * into strict s from private.content_sources where id=r.source_id for share;
 if s.rights_status<>'approved' or to_jsonb(s)<>r.source_snapshot then
  raise exception 'rights not approved or changed' using errcode='55000';
 end if;
 if (select count(*) from private.content_reviews where revision_id=p_revision and decision='approve' and reviewer_id<>r.author_id)<>2 then
  raise exception 'two independent review dimensions required' using errcode='55000';
 end if;
 select i.code into strict code from private.content_items i where i.id=r.item_id;
 insert into public.content_publications(revision_id,item_code,version,title,body,grade,cefr_code,skill,objective_statement,attribution,source_uri,fingerprint)
 values(r.id,code,r.version,r.title,r.body,(r.objective_snapshot->>'grade')::smallint,r.objective_snapshot->>'cefr',r.objective_snapshot->>'skill',r.objective_snapshot->>'statement',s.title,s.source_uri,r.fingerprint);
 return p_revision;
end
$$;

revoke all on function private.studio_activate_publication() from public,anon,authenticated,service_role;
revoke all on function private.studio_withdraw_changed_source() from public,anon,authenticated,service_role;
revoke all on function private.studio_withdraw(uuid,uuid,text) from public,anon,authenticated,service_role;
revoke all on function private.studio_publish(uuid,uuid) from public,anon,authenticated,service_role;
commit;
