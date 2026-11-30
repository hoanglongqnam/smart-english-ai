-- Garden candidate: isolated migration replay only; no hosted writes or approved content.
begin;
create schema garden_api;
revoke all on schema garden_api from public,anon,authenticated,service_role;
grant usage on schema garden_api to authenticated;
alter default privileges in schema garden_api revoke execute on functions from public,anon,authenticated,service_role;

create table private.garden_words(
 id uuid primary key default gen_random_uuid(),
 headword text not null check(char_length(btrim(headword)) between 1 and 80),
 meaning_vi text not null check(char_length(btrim(meaning_vi)) between 1 and 160),
 part_of_speech text not null check(part_of_speech in ('noun','verb','adjective','adverb','phrase')),
 cefr_code text not null references public.cefr_levels(code) check(cefr_code<>'C2'),
 example_en text not null check(char_length(btrim(example_en)) between 1 and 400),
 source_label text not null check(char_length(btrim(source_label)) between 1 and 240),
 source_uri text check(source_uri is null or source_uri ~ '^https://[^[:space:]]+$'),
 version integer not null default 1 check(version>0),
 review_status text not null default 'draft' check(review_status in ('draft','approved','retired')),
 language_reviewer uuid references auth.users(id),
 rights_reviewer uuid references auth.users(id),
 review_note text,
 check(review_status<>'approved' or (language_reviewer is not null and rights_reviewer is not null and language_reviewer<>rights_reviewer and coalesce(char_length(btrim(review_note)),0)>0)),
 unique(headword,part_of_speech,meaning_vi,version)
);
create index garden_words_level_idx on private.garden_words(cefr_code,review_status);
create table private.garden_progress(
 user_id uuid primary key references public.profiles(user_id) on delete cascade,
 watered_days integer not null default 0 check(watered_days>=0),
 dew integer not null default 0 check(dew>=0),
 checkin_streak smallint not null default 0 check(checkin_streak between 0 and 7),
 last_checkin date
);
create table private.garden_cards(
 user_id uuid not null references public.profiles(user_id) on delete cascade,
 word_id uuid not null references private.garden_words(id),
 due_on date not null,
 correct_streak integer not null default 0 check(correct_streak between 0 and 6),
 reviews integer not null default 0 check(reviews>=0),
 last_review_on date not null,
 primary key(user_id,word_id)
);
create index garden_cards_due_idx on private.garden_cards(user_id,due_on);
create table private.garden_days(
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references public.profiles(user_id) on delete cascade,
 local_day date not null,
 cefr_cap text not null references public.cefr_levels(code) check(cefr_cap<>'C2'),
 completed_at timestamptz,
 unique(user_id,local_day)
);
create table private.garden_items(
 day_id uuid not null references private.garden_days(id) on delete cascade,
 position smallint not null check(position between 1 and 5),
 word_id uuid not null references private.garden_words(id),
 prompt text not null,
 choices text[] not null check(cardinality(choices)=4),
 correct_choice smallint not null check(correct_choice between 1 and 4),
 example_en text not null,
 is_new boolean not null,
 chosen smallint check(chosen between 1 and 4),
 answered_at timestamptz,
 check((chosen is null)=(answered_at is null)),
 primary key(day_id,position),unique(day_id,word_id)
);
create table private.garden_checkins(
 user_id uuid not null references public.profiles(user_id) on delete cascade,
 local_day date not null,
 streak smallint not null check(streak between 1 and 7),
 dew integer not null check(dew in (20,200)),
 primary key(user_id,local_day)
);
do $acl$ declare t text; begin
 foreach t in array array['garden_words','garden_progress','garden_cards','garden_days','garden_items','garden_checkins'] loop
  execute format('alter table private.%I enable row level security',t);
  execute format('revoke all on private.%I from public,anon,authenticated,service_role',t);
 end loop;
end $acl$;

-- Only these narrow, non-exposed-schema operations elevate privileges.
-- Actor always comes from the signed Supabase JWT; never accepts a user ID.
create function garden_api.actor() returns uuid language plpgsql security invoker set search_path=pg_catalog as $$
declare u uuid:=auth.uid();
begin
 if u is null or not exists(select 1 from public.profiles p where p.user_id=u) then
  raise exception 'garden authentication required' using errcode='42501';
 end if;
 return u;
end $$;
create function garden_api.local_day() returns date language sql stable security invoker set search_path=pg_catalog as $$
 select (now() at time zone 'Asia/Ho_Chi_Minh')::date
$$;
create function garden_api.snapshot(u uuid,d date) returns jsonb language sql stable security invoker set search_path=pg_catalog as $$
 select jsonb_build_object(
  'day',d,'available',(select count(*)>=5 and count(distinct lower(btrim(meaning_vi)))>=4 from private.garden_words where review_status='approved'),
  'wateredDays',coalesce(p.watered_days,0),'dew',coalesce(p.dew,0),
  'streak',case when p.last_checkin=d or p.last_checkin=d-1 then coalesce(p.checkin_streak,0) else 0 end,
  'checkedIn',coalesce(p.last_checkin=d,false),
  'session',case when s.id is null then null else jsonb_build_object(
   'id',s.id,'level',s.cefr_cap,'completed',s.completed_at is not null,
   'answered',(select count(*) from private.garden_items i where i.day_id=s.id and i.chosen is not null),
   'correct',(select count(*) from private.garden_items i where i.day_id=s.id and i.chosen=i.correct_choice),
   'newCount',(select count(*) from private.garden_items i where i.day_id=s.id and i.chosen is not null and i.is_new),
   'reviewCount',(select count(*) from private.garden_items i where i.day_id=s.id and i.chosen is not null and not i.is_new),
   'question',(select jsonb_build_object('position',i.position,'word',i.prompt,'choices',i.choices) from private.garden_items i where i.day_id=s.id and i.chosen is null order by i.position limit 1)
  ) end
 ) from (select 1) anchor
 left join private.garden_progress p on p.user_id=u
 left join private.garden_days s on s.user_id=u and s.local_day=d
$$;
create function garden_api.status() returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
declare u uuid:=garden_api.actor();d date:=garden_api.local_day();
begin return garden_api.snapshot(u,d);end $$;
create function garden_api.start(p_level text) returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
declare u uuid:=garden_api.actor();d date:=garden_api.local_day();sid uuid; cap smallint;
 chosen_ids uuid[]; r record; distractors text[]; opts text[]; n int:=0;
begin
 select ordinal into cap from public.cefr_levels where code=p_level and code<>'C2';
 if cap is null then raise exception 'invalid garden level' using errcode='22023';end if;
 perform pg_advisory_xact_lock(hashtextextended(u::text,9341));
 if exists(select 1 from private.garden_days where user_id=u and local_day=d) then return garden_api.snapshot(u,d);end if;
 -- Due reviews first, then unseen vocabulary; never rehearse not-yet-due cards.
 select array_agg(q.id order by q.priority,q.due_on nulls last,q.ordinal,q.id) into chosen_ids from (
  select w.id,case when c.word_id is not null then 0 else 1 end priority,c.due_on,l.ordinal
  from private.garden_words w join public.cefr_levels l on l.code=w.cefr_code
  left join private.garden_cards c on c.user_id=u and c.word_id=w.id
  where w.review_status='approved' and (c.due_on<=d or (c.word_id is null and l.ordinal<=cap))
   and (select count(distinct lower(btrim(w2.meaning_vi))) from private.garden_words w2
    join public.cefr_levels l2 on l2.code=w2.cefr_code
    where w2.review_status='approved' and l2.ordinal<=greatest(cap,l.ordinal)
     and lower(btrim(w2.meaning_vi))<>lower(btrim(w.meaning_vi)))>=3
  order by priority,c.due_on nulls last,l.ordinal,w.id limit 5
 ) q;
 if coalesce(cardinality(chosen_ids),0)<>5 then
  return garden_api.snapshot(u,d)||jsonb_build_object('reason','insufficient_due_or_reviewed_words');
 end if;
 insert into private.garden_days(user_id,local_day,cefr_cap) values(u,d,p_level) returning id into sid;
 for r in select w.*,l.ordinal,not exists(select 1 from private.garden_cards c where c.user_id=u and c.word_id=w.id) as is_new
    from unnest(chosen_ids) with ordinality k(id,ord) join private.garden_words w on w.id=k.id
    join public.cefr_levels l on l.code=w.cefr_code order by k.ord
  loop
   n:=n+1;
   select array_agg(x.meaning_vi) into distractors from (
    select z.meaning_vi from (
     select distinct on(lower(btrim(w2.meaning_vi))) w2.meaning_vi,(w2.part_of_speech=r.part_of_speech) as same_pos
     from private.garden_words w2 join public.cefr_levels l2 on l2.code=w2.cefr_code
     where w2.review_status='approved' and l2.ordinal<=greatest(cap,r.ordinal)
      and lower(btrim(w2.meaning_vi))<>lower(btrim(r.meaning_vi))
     order by lower(btrim(w2.meaning_vi)),(w2.part_of_speech=r.part_of_speech) desc,w2.id
    ) z order by same_pos desc,random() limit 3
   ) x;
   select array_agg(choice order by random()) into opts from unnest(distractors||array[r.meaning_vi]) as a(choice);
   insert into private.garden_items(day_id,position,word_id,prompt,choices,correct_choice,example_en,is_new)
    values(sid,n,r.id,r.headword,opts,array_position(opts,r.meaning_vi),r.example_en,r.is_new);
 end loop;
 return garden_api.snapshot(u,d);
end $$;
create function garden_api.answer(p_day_id uuid,p_position integer,p_choice integer) returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
declare u uuid:=garden_api.actor();d date:=garden_api.local_day();s private.garden_days%rowtype;
 i private.garden_items%rowtype; success boolean; streak integer; delay integer;
begin
 if p_position is null or p_position not between 1 and 5 or p_choice is null or p_choice not between 1 and 4 then
  raise exception 'invalid garden answer' using errcode='22023';end if;
 perform pg_advisory_xact_lock(hashtextextended(u::text,9341));
 select * into s from private.garden_days where id=p_day_id and user_id=u and local_day=d for update;
 if not found then raise exception 'garden session not owned or expired' using errcode='42501';end if;
 select * into i from private.garden_items where day_id=s.id and position=p_position for update;
 if not found then raise exception 'unknown garden item' using errcode='22023';end if;
 success:=p_choice=i.correct_choice;
 if i.chosen is not null then
  if i.chosen<>p_choice then raise exception 'answer already recorded' using errcode='22023';end if;
 else
  if p_position<>(select min(position) from private.garden_items where day_id=s.id and chosen is null) then raise exception 'answer in sequence' using errcode='22023';end if;
  update private.garden_items set chosen=p_choice,answered_at=now() where day_id=s.id and position=p_position;
  select correct_streak into streak from private.garden_cards where user_id=u and word_id=i.word_id;
  streak:=case when success then least(coalesce(streak,0)+1,6) else 0 end;
  delay:=(array[1,1,3,7,14,30,60])[streak+1];
  insert into private.garden_cards(user_id,word_id,due_on,correct_streak,reviews,last_review_on)
   values(u,i.word_id,d+delay,streak,1,d)
   on conflict(user_id,word_id) do update set due_on=excluded.due_on,correct_streak=excluded.correct_streak,reviews=garden_cards.reviews+1,last_review_on=excluded.last_review_on;
  if not exists(select 1 from private.garden_items where day_id=s.id and chosen is null) then
   update private.garden_days set completed_at=now() where id=s.id and completed_at is null;
   if found then
    insert into private.garden_progress(user_id,watered_days) values(u,1)
     on conflict(user_id) do update set watered_days=garden_progress.watered_days+1;
   end if;
  end if;
 end if;
 return garden_api.snapshot(u,d)||jsonb_build_object('feedback',jsonb_build_object('correct',success,'meaning',i.choices[i.correct_choice],'example',i.example_en));
end $$;
create function garden_api.checkin() returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
declare u uuid:=garden_api.actor();d date:=garden_api.local_day();p private.garden_progress%rowtype;next_streak int; reward int;
begin
 perform pg_advisory_xact_lock(hashtextextended(u::text,9341));
 select * into p from private.garden_progress where user_id=u;
 if p.last_checkin=d then return garden_api.snapshot(u,d);end if;
 next_streak:=case when p.last_checkin=d-1 then (p.checkin_streak%7)+1 else 1 end;
 reward:=case when next_streak=7 then 200 else 20 end;
 insert into private.garden_checkins(user_id,local_day,streak,dew) values(u,d,next_streak,reward) on conflict do nothing;
 if found then
  insert into private.garden_progress(user_id,dew,checkin_streak,last_checkin) values(u,reward,next_streak,d)
   on conflict(user_id) do update set dew=garden_progress.dew+excluded.dew,checkin_streak=excluded.checkin_streak,last_checkin=excluded.last_checkin;
 end if;
 return garden_api.snapshot(u,d);
end $$;
-- Public API wrappers are invoker-only. Helpers and answer keys are not exposed.
create function public.garden_status() returns jsonb language sql security invoker set search_path=pg_catalog as $$ select garden_api.status() $$;
create function public.garden_start(p_level text) returns jsonb language sql security invoker set search_path=pg_catalog as $$ select garden_api.start(p_level) $$;
create function public.garden_answer(p_day_id uuid,p_position integer,p_choice integer) returns jsonb language sql security invoker set search_path=pg_catalog as $$ select garden_api.answer(p_day_id,p_position,p_choice) $$;
create function public.garden_checkin() returns jsonb language sql security invoker set search_path=pg_catalog as $$ select garden_api.checkin() $$;
revoke all on all functions in schema garden_api from public,anon,authenticated,service_role;
grant execute on function garden_api.status(),garden_api.start(text),garden_api.answer(uuid,integer,integer),garden_api.checkin() to authenticated;
revoke all on function public.garden_status(),public.garden_start(text),public.garden_answer(uuid,integer,integer),public.garden_checkin() from public,anon,authenticated,service_role;
grant execute on function public.garden_status(),public.garden_start(text),public.garden_answer(uuid,integer,integer),public.garden_checkin() to authenticated;
commit;
