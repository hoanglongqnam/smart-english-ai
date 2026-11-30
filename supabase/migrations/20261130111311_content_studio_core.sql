-- Phase 02B1: operator-only authoring workflow. No exposed RPC or new client write grants.
begin;
create table private.content_items (
 id uuid primary key default gen_random_uuid(),
 code text not null unique check(code ~ '^[a-z0-9][a-z0-9-]{1,79}$')
);
create table private.content_revisions (
 id uuid primary key default gen_random_uuid(),
 item_id uuid not null references private.content_items(id),
 version integer not null check(version>0),
 author_id uuid not null references auth.users(id),
 source_id uuid not null references private.content_sources(id),
 objective_id uuid not null references private.learning_objectives(id),
 title text not null check(char_length(btrim(title)) between 1 and 200),
 body text not null check(char_length(btrim(body)) between 1 and 4000),
 source_snapshot jsonb not null,
 objective_snapshot jsonb not null,
 created_at timestamptz not null default now(),
 fingerprint text generated always as (md5(lower(regexp_replace(btrim(body),'[[:space:]]+',' ','g')))) stored,
 unique(item_id,version)
);
create index content_revisions_author_idx on private.content_revisions(author_id);
create index content_revisions_source_idx on private.content_revisions(source_id);
create index content_revisions_objective_idx on private.content_revisions(objective_id);
create table private.content_reviews (
 revision_id uuid not null references private.content_revisions(id),
 dimension text not null check(dimension in ('pedagogy','rights')),
 reviewer_id uuid not null references auth.users(id),
 decision text not null check(decision in ('approve','reject')),
 note text not null check(char_length(btrim(note)) between 1 and 1000),
 reviewed_at timestamptz not null default now(),
 primary key(revision_id,dimension)
);
create index content_reviews_reviewer_idx on private.content_reviews(reviewer_id);
-- Public means API schema, not unauthenticated access. Only approved plain-text learning passages.
create table public.content_publications (
 revision_id uuid primary key references private.content_revisions(id),
 item_code text not null,
 version integer not null check(version>0),
 title text not null,
 body text not null,
 grade smallint not null check(grade between 6 and 9),
 cefr_code text not null references public.cefr_levels(code),
 skill text not null check(skill in ('listening','reading','speaking','writing','interaction','mediation')),
 objective_statement text not null,
 attribution text not null,
 source_uri text,
 fingerprint text not null unique,
 published_at timestamptz not null default now(),
 unique(item_code,version)
);
create index content_publications_cefr_idx on public.content_publications(cefr_code);
do $acl$
declare t text;
begin
 foreach t in array array['content_items','content_revisions','content_reviews']
 loop
  execute format('alter table private.%I enable row level security',t);
  execute format('revoke all on private.%I from public,anon,authenticated,service_role',t);
 end loop;
end
$acl$;
alter table public.content_publications enable row level security;
revoke all on public.content_publications from public,anon,authenticated,service_role;
grant select(revision_id,item_code,version,title,body,grade,cefr_code,skill,objective_statement,attribution,source_uri,published_at) on public.content_publications to authenticated;
create policy content_publications_read on public.content_publications for select to authenticated using(true);

create function private.studio_immutable() returns trigger
language plpgsql security invoker set search_path=pg_catalog as $$
begin
 raise exception 'immutable content record' using errcode='55000';
end
$$;
create trigger content_revision_immutable before update or delete on private.content_revisions
for each row execute function private.studio_immutable();
create trigger content_review_immutable before update or delete on private.content_reviews
for each row execute function private.studio_immutable();
create trigger content_publication_immutable before update or delete on public.content_publications
for each row execute function private.studio_immutable();
-- Operator-only trusted actor binding. These functions are NOT exposed to end users.
-- Future server adapter must bind actor to verified session, not request payload.
create function private.studio_submit(p_actor uuid,p_item_code text,p_version integer,p_source uuid,p_objective uuid,p_title text,p_body text)
returns uuid language plpgsql security invoker set search_path=pg_catalog as $$
declare item uuid; rev uuid; src jsonb; obj jsonb;
begin
 if not exists(select 1 from private.user_roles where user_id=p_actor and role in ('editor','admin')) then
  raise exception 'editor required' using errcode='42501';
 end if;
 select to_jsonb(s) into strict src from private.content_sources s where id=p_source;
 select jsonb_build_object('id',o.id,'statement',o.statement,'cefr',o.target_cefr,'skill',o.skill,'grade',c.grade)
 into strict obj from private.learning_objectives o join private.units u on u.id=o.unit_id join private.curricula c on c.id=u.curriculum_id where o.id=p_objective;
 insert into private.content_items(code) values(p_item_code) on conflict(code) do nothing;
 select id into strict item from private.content_items where code=p_item_code;
 insert into private.content_revisions(item_id,version,author_id,source_id,objective_id,title,body,source_snapshot,objective_snapshot)
 values(item,p_version,p_actor,p_source,p_objective,p_title,p_body,src,obj) returning id into rev;
 return rev;
end
$$;
create function private.studio_review(p_actor uuid,p_revision uuid,p_dimension text,p_decision text,p_note text)
returns void language plpgsql security invoker set search_path=pg_catalog as $$
declare r private.content_revisions%rowtype; s private.content_sources%rowtype;
begin
 if not exists(select 1 from private.user_roles where user_id=p_actor and role='admin') then
  raise exception 'reviewer required' using errcode='42501';
 end if;
 select * into strict r from private.content_revisions where id=p_revision for update;
 if r.author_id=p_actor then raise exception 'self review denied' using errcode='42501'; end if;
 if exists(select 1 from public.content_publications where revision_id=p_revision) then
  raise exception 'already published' using errcode='55000';
 end if;
 if p_dimension='rights' and p_decision='approve' then
  select * into strict s from private.content_sources where id=r.source_id for share;
  if s.rights_status<>'approved' or to_jsonb(s)<>r.source_snapshot then
   raise exception 'rights not approved or changed; submit new revision' using errcode='55000';
  end if;
 end if;
 insert into private.content_reviews(revision_id,dimension,reviewer_id,decision,note) values(p_revision,p_dimension,p_actor,p_decision,p_note);
end
$$;
create function private.studio_publish(p_actor uuid,p_revision uuid)
returns uuid language plpgsql security invoker set search_path=pg_catalog as $$
declare r private.content_revisions%rowtype; s private.content_sources%rowtype; code text;
begin
 if not exists(select 1 from private.user_roles where user_id=p_actor and role='admin') then
  raise exception 'publisher required' using errcode='42501';
 end if;
 select * into strict r from private.content_revisions where id=p_revision for update;
 if r.author_id=p_actor then raise exception 'self publication denied' using errcode='42501'; end if;
 if exists(select 1 from public.content_publications where revision_id=p_revision) then return p_revision; end if;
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
revoke all on function private.studio_immutable() from public,anon,authenticated,service_role;
revoke all on function private.studio_submit(uuid,text,integer,uuid,uuid,text,text) from public,anon,authenticated,service_role;
revoke all on function private.studio_review(uuid,uuid,text,text,text) from public,anon,authenticated,service_role;
revoke all on function private.studio_publish(uuid,uuid) from public,anon,authenticated,service_role;
commit;
