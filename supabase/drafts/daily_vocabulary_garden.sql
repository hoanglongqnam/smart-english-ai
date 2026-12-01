-- Shared Vocabulary, FSRS and Reward cores + Garden adapter. Isolated candidate only.
begin;
create schema garden_api;
revoke all on schema garden_api from public,anon,authenticated,service_role;
grant usage on schema garden_api to authenticated;
alter default privileges in schema garden_api revoke execute on functions from public,anon,authenticated,service_role;

create table private.vocabulary_entries(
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
create index vocabulary_entries_level_idx on private.vocabulary_entries(cefr_code,review_status);
create table private.reward_ledger(
 user_id uuid not null references public.profiles(user_id) on delete cascade,
 source_kind text not null check(source_kind in ('daily_checkin','vocabulary_daily')),
 source_key text not null check(char_length(source_key) between 1 and 120),
 reward_kind text not null check(reward_kind in ('dew','garden_growth')),
 amount integer not null check(amount>0),
 earned_at timestamptz not null default now(),
 primary key(user_id,source_kind,source_key,reward_kind),
 check((source_kind='daily_checkin' and reward_kind='dew' and amount in (20,200))
    or (source_kind='vocabulary_daily' and reward_kind='garden_growth' and amount=1))
);
create table private.fsrs_cards(
 user_id uuid not null references public.profiles(user_id) on delete cascade,
 word_id uuid not null references private.vocabulary_entries(id),
 due_on date not null,
 stability double precision not null check(stability between 0.001 and 36500),
 difficulty double precision not null check(difficulty between 1 and 10),
 reviews integer not null check(reviews>0),
 last_review_on date not null,
 model_version text not null default 'fsrs6-daily-v1' check(model_version='fsrs6-daily-v1'),
 primary key(user_id,word_id)
);
create index fsrs_cards_due_idx on private.fsrs_cards(user_id,due_on);
create table private.vocabulary_sessions(
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references public.profiles(user_id) on delete cascade,
 local_day date not null,
 purpose text not null default 'daily_vocabulary' check(purpose='daily_vocabulary'),
 cefr_cap text not null references public.cefr_levels(code) check(cefr_cap<>'C2'),
 completed_at timestamptz,
 unique(user_id,local_day)
);
create table private.vocabulary_session_items(
 day_id uuid not null references private.vocabulary_sessions(id) on delete cascade,
 position smallint not null check(position between 1 and 5),
 word_id uuid not null references private.vocabulary_entries(id),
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
create table private.fsrs_review_logs(
 user_id uuid not null references public.profiles(user_id) on delete cascade,
 word_id uuid not null references private.vocabulary_entries(id),
 source_session uuid not null references private.vocabulary_sessions(id) on delete cascade,
 source_position smallint not null,
 rating smallint not null check(rating between 1 and 4),
 reviewed_on date not null,
 due_on date not null check(due_on>reviewed_on),
 stability double precision not null check(stability between 0.001 and 36500),
 difficulty double precision not null check(difficulty between 1 and 10),
 model_version text not null check(model_version='fsrs6-daily-v1'),
 primary key(user_id,source_session,source_position),
 foreign key(source_session,source_position) references private.vocabulary_session_items(day_id,position) on delete cascade
);
create index fsrs_review_logs_word_idx on private.fsrs_review_logs(user_id,word_id,reviewed_on);
create table private.reward_checkins(
 user_id uuid not null references public.profiles(user_id) on delete cascade,
 local_day date not null,
 streak smallint not null check(streak between 1 and 7),
 dew integer not null check(dew in (20,200)),
 primary key(user_id,local_day)
);
do $acl$ declare t text; begin
 foreach t in array array['vocabulary_entries','reward_ledger','fsrs_cards','vocabulary_sessions','vocabulary_session_items','fsrs_review_logs','reward_checkins'] loop
  execute format('alter table private.%I enable row level security',t);
  execute format('revoke all on private.%I from public,anon,authenticated,service_role',t);
 end loop;
end $acl$;

-- Shared FSRS-6 memory transition with default parameters from
-- https://github.com/open-spaced-repetition/awesome-fsrs/wiki/The-Algorithm
-- Daily policy: desired retention 0.9, round to whole days, no fuzz or intraday learning steps.
-- This is a candidate implementation, not a claim of upstream parity.
create function private.fsrs_transition(p_s double precision,p_d double precision,p_elapsed integer,p_rating integer)
returns table(stability double precision,difficulty double precision,interval_days integer)
language plpgsql immutable security invoker set search_path=pg_catalog as $$
declare w double precision[]:=array[0.212,1.2931,2.3065,8.2956,6.4133,0.8334,3.0194,0.001,1.8722,0.1666,0.796,1.4835,0.0614,0.2629,1.6483,0.6014,1.8729,0.5425,0.0912,0.0658,0.1542]::double precision[];
 r double precision; factor double precision; gain double precision;
begin
 if p_rating is null or p_rating not between 1 and 4 or p_elapsed is null or p_elapsed<0
  or (p_s is null)<>(p_d is null) or (p_s is not null and (p_s not between 0.001 and 36500 or p_d not between 1 and 10)) then
  raise exception 'invalid FSRS input' using errcode='22023';
 end if;
 if p_s is null then
  stability:=w[p_rating];
  difficulty:=w[5]-exp(w[6]*(p_rating-1))+1;
 else
  factor:=power(0.9::double precision,-1/w[21])-1;
  r:=power(1+factor*p_elapsed/p_s,-w[21]);
  if p_elapsed=0 then
   gain:=exp(w[18]*(p_rating-3+w[19]))*power(p_s,-w[20]);
   stability:=p_s*case when p_rating>=2 then greatest(1,gain) else gain end;
  elsif p_rating=1 then
   stability:=least(w[12]*power(p_d,-w[13])*(power(p_s+1,w[14])-1)*exp((1-r)*w[15]),p_s/exp(w[18]*w[19]));
  else
   stability:=p_s*(1+exp(w[9])*(11-p_d)*power(p_s,-w[10])*(exp((1-r)*w[11])-1)
      *case when p_rating=2 then w[16] else 1 end *case when p_rating=4 then w[17] else 1 end);
  end if;
  difficulty:=w[8]*(w[5]-exp(w[6]*3)+1)+(1-w[8])*(p_d-(10-p_d)*w[7]*(p_rating-3)/9);
 end if;
 stability:=greatest(0.001,least(36500,stability));
 difficulty:=greatest(1,least(10,difficulty));
 interval_days:=greatest(1,least(36500,round(stability)::integer));
 return next;
end $$;
-- Called only by verified server-owned vocabulary session scoring. The caller holds the per-user lock.
create function private.fsrs_record_review(p_user uuid,p_word uuid,p_session uuid,p_position smallint,p_day date,p_rating integer)
returns void language plpgsql security invoker set search_path=pg_catalog as $$
declare old private.fsrs_cards%rowtype; next_state record;
begin
 if exists(select 1 from private.fsrs_review_logs where user_id=p_user and source_session=p_session and source_position=p_position) then return;end if;
 select * into old from private.fsrs_cards where user_id=p_user and word_id=p_word for update;
 select * into next_state from private.fsrs_transition(old.stability,old.difficulty,coalesce(p_day-old.last_review_on,0),p_rating);
 insert into private.fsrs_review_logs(user_id,word_id,source_session,source_position,rating,reviewed_on,due_on,stability,difficulty,model_version)
 values(p_user,p_word,p_session,p_position,p_rating,p_day,p_day+next_state.interval_days,next_state.stability,next_state.difficulty,'fsrs6-daily-v1');
 insert into private.fsrs_cards(user_id,word_id,due_on,stability,difficulty,reviews,last_review_on)
 values(p_user,p_word,p_day+next_state.interval_days,next_state.stability,next_state.difficulty,1,p_day)
 on conflict(user_id,word_id) do update set due_on=excluded.due_on,stability=excluded.stability,difficulty=excluded.difficulty,reviews=fsrs_cards.reviews+1,last_review_on=excluded.last_review_on;
end $$;
-- Central idempotent reward write. No user-facing RPC accepts an arbitrary amount.
create function private.reward_grant(p_user uuid,p_source text,p_key text,p_kind text,p_amount integer)
returns void language sql security invoker set search_path=pg_catalog as $$
 insert into private.reward_ledger(user_id,source_kind,source_key,reward_kind,amount)
 values(p_user,p_source,p_key,p_kind,p_amount)
 on conflict(user_id,source_kind,source_key,reward_kind) do nothing
$$;
revoke all on function private.fsrs_transition(double precision,double precision,integer,integer),private.fsrs_record_review(uuid,uuid,uuid,smallint,date,integer),private.reward_grant(uuid,text,text,text,integer) from public,anon,authenticated,service_role;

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
  'day',d,'available',(select count(*)>=5 and count(distinct lower(btrim(meaning_vi)))>=4 from private.vocabulary_entries where review_status='approved'),
  'wateredDays',coalesce((select sum(amount) from private.reward_ledger where user_id=u and reward_kind='garden_growth'),0),
  'dew',coalesce((select sum(amount) from private.reward_ledger where user_id=u and reward_kind='dew'),0),
  'streak',case when p.local_day=d or p.local_day=d-1 then coalesce(p.streak,0) else 0 end,
  'checkedIn',coalesce(p.local_day=d,false),
  'session',case when s.id is null then null else jsonb_build_object(
   'id',s.id,'level',s.cefr_cap,'completed',s.completed_at is not null,
   'answered',(select count(*) from private.vocabulary_session_items i where i.day_id=s.id and i.chosen is not null),
   'correct',(select count(*) from private.vocabulary_session_items i where i.day_id=s.id and i.chosen=i.correct_choice),
   'newCount',(select count(*) from private.vocabulary_session_items i where i.day_id=s.id and i.chosen is not null and i.is_new),
   'reviewCount',(select count(*) from private.vocabulary_session_items i where i.day_id=s.id and i.chosen is not null and not i.is_new),
   'question',(select jsonb_build_object('position',i.position,'word',i.prompt,'choices',i.choices) from private.vocabulary_session_items i where i.day_id=s.id and i.chosen is null order by i.position limit 1)
  ) end
 ) from (select 1) anchor
 left join lateral (select c.local_day,c.streak from private.reward_checkins c where c.user_id=u order by c.local_day desc limit 1) p on true
 left join private.vocabulary_sessions s on s.user_id=u and s.local_day=d
$$;
create function garden_api.status() returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
declare u uuid:=garden_api.actor();d date:=garden_api.local_day();
begin return garden_api.snapshot(u,d);end $$;
create function private.vocabulary_pick(u uuid,d date,cap smallint,p_limit integer) returns uuid[]
language plpgsql stable security invoker set search_path=pg_catalog as $$
declare chosen_ids uuid[];
begin
 if p_limit is null or p_limit not between 1 and 50 then raise exception 'invalid vocabulary limit' using errcode='22023';end if;
 -- Due reviews first, then unseen vocabulary; never rehearse not-yet-due cards.
 select array_agg(q.id order by q.priority,q.due_on nulls last,q.ordinal,q.id) into chosen_ids from (
  select w.id,case when c.word_id is not null then 0 else 1 end priority,c.due_on,l.ordinal
  from private.vocabulary_entries w join public.cefr_levels l on l.code=w.cefr_code
  left join private.fsrs_cards c on c.user_id=u and c.word_id=w.id
  where w.review_status='approved' and (c.due_on<=d or (c.word_id is null and l.ordinal<=cap))
   and (select count(distinct lower(btrim(w2.meaning_vi))) from private.vocabulary_entries w2
    join public.cefr_levels l2 on l2.code=w2.cefr_code
    where w2.review_status='approved' and l2.ordinal<=greatest(cap,l.ordinal)
     and lower(btrim(w2.meaning_vi))<>lower(btrim(w.meaning_vi)))>=3
  order by priority,c.due_on nulls last,l.ordinal,w.id limit p_limit
 ) q;
 return coalesce(chosen_ids,array[]::uuid[]);
end $$;
revoke all on function private.vocabulary_pick(uuid,date,smallint,integer) from public,anon,authenticated,service_role;
create function garden_api.start(p_level text) returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
declare u uuid:=garden_api.actor();d date:=garden_api.local_day();sid uuid; cap smallint;
 chosen_ids uuid[]; r record; distractors text[]; opts text[]; n int:=0;
begin
 select ordinal into cap from public.cefr_levels where code=p_level and code<>'C2';
 if cap is null then raise exception 'invalid garden level' using errcode='22023';end if;
 perform pg_advisory_xact_lock(hashtextextended(u::text,9341));
 if exists(select 1 from private.vocabulary_sessions where user_id=u and local_day=d) then return garden_api.snapshot(u,d);end if;
 chosen_ids:=private.vocabulary_pick(u,d,cap,5);
 if coalesce(cardinality(chosen_ids),0)<>5 then
  return garden_api.snapshot(u,d)||jsonb_build_object('reason','insufficient_due_or_reviewed_words');
 end if;
 insert into private.vocabulary_sessions(user_id,local_day,cefr_cap) values(u,d,p_level) returning id into sid;
 for r in select w.*,l.ordinal,not exists(select 1 from private.fsrs_cards c where c.user_id=u and c.word_id=w.id) as is_new
    from unnest(chosen_ids) with ordinality k(id,ord) join private.vocabulary_entries w on w.id=k.id
    join public.cefr_levels l on l.code=w.cefr_code order by k.ord
  loop
   n:=n+1;
   select array_agg(x.meaning_vi) into distractors from (
    select z.meaning_vi from (
     select distinct on(lower(btrim(w2.meaning_vi))) w2.meaning_vi,(w2.part_of_speech=r.part_of_speech) as same_pos
     from private.vocabulary_entries w2 join public.cefr_levels l2 on l2.code=w2.cefr_code
     where w2.review_status='approved' and l2.ordinal<=greatest(cap,r.ordinal)
      and lower(btrim(w2.meaning_vi))<>lower(btrim(r.meaning_vi))
     order by lower(btrim(w2.meaning_vi)),(w2.part_of_speech=r.part_of_speech) desc,w2.id
    ) z order by same_pos desc,random() limit 3
   ) x;
   select array_agg(choice order by random()) into opts from unnest(distractors||array[r.meaning_vi]) as a(choice);
   insert into private.vocabulary_session_items(day_id,position,word_id,prompt,choices,correct_choice,example_en,is_new)
    values(sid,n,r.id,r.headword,opts,array_position(opts,r.meaning_vi),r.example_en,r.is_new);
 end loop;
 return garden_api.snapshot(u,d);
end $$;
create function garden_api.answer(p_day_id uuid,p_position integer,p_choice integer) returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
declare u uuid:=garden_api.actor();d date:=garden_api.local_day();s private.vocabulary_sessions%rowtype;
 i private.vocabulary_session_items%rowtype; success boolean;
begin
 if p_position is null or p_position not between 1 and 5 or p_choice is null or p_choice not between 1 and 4 then
  raise exception 'invalid garden answer' using errcode='22023';end if;
 perform pg_advisory_xact_lock(hashtextextended(u::text,9341));
 select * into s from private.vocabulary_sessions where id=p_day_id and user_id=u and local_day=d for update;
 if not found then raise exception 'garden session not owned or expired' using errcode='42501';end if;
 select * into i from private.vocabulary_session_items where day_id=s.id and position=p_position for update;
 if not found then raise exception 'unknown garden item' using errcode='22023';end if;
 success:=p_choice=i.correct_choice;
 if i.chosen is not null then
  if i.chosen<>p_choice then raise exception 'answer already recorded' using errcode='22023';end if;
 else
  if p_position<>(select min(position) from private.vocabulary_session_items where day_id=s.id and chosen is null) then raise exception 'answer in sequence' using errcode='22023';end if;
  update private.vocabulary_session_items set chosen=p_choice,answered_at=now() where day_id=s.id and position=p_position;
  perform private.fsrs_record_review(u,i.word_id,s.id,i.position,d,case when success then 3 else 1 end);
  if not exists(select 1 from private.vocabulary_session_items where day_id=s.id and chosen is null) then
   update private.vocabulary_sessions set completed_at=now() where id=s.id and completed_at is null;
   if found then
    perform private.reward_grant(u,'vocabulary_daily',s.id::text,'garden_growth',1);
   end if;
  end if;
 end if;
 return garden_api.snapshot(u,d)||jsonb_build_object('feedback',jsonb_build_object('correct',success,'meaning',i.choices[i.correct_choice],'example',i.example_en));
end $$;
create function garden_api.checkin() returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
declare u uuid:=garden_api.actor();d date:=garden_api.local_day();p private.reward_checkins%rowtype;next_streak int; reward int;
begin
 perform pg_advisory_xact_lock(hashtextextended(u::text,9341));
 select * into p from private.reward_checkins where user_id=u order by local_day desc limit 1;
 if p.local_day=d then return garden_api.snapshot(u,d);end if;
 next_streak:=case when p.local_day=d-1 then (p.streak%7)+1 else 1 end;
 reward:=case when next_streak=7 then 200 else 20 end;
 insert into private.reward_checkins(user_id,local_day,streak,dew) values(u,d,next_streak,reward) on conflict do nothing;
 if found then
  perform private.reward_grant(u,'daily_checkin',d::text,'dew',reward);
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
