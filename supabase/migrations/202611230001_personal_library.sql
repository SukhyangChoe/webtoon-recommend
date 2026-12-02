begin;

create table if not exists public.match_library_entries (
  profile_id uuid not null references public.match_profiles(profile_id) on delete cascade,
  canonical_webtoon_id text not null references public.webtoons(canonical_webtoon_id) on delete restrict,
  reading_status text check(reading_status in ('reading','completed','caught_up','paused','dropped')),
  rating numeric(2,1) check(rating between 0.5 and 5 and mod(rating*2,1)=0),
  episode integer check(episode between 0 and 100000),
  private_memo text not null default '' check(char_length(private_memo)<=1000),
  enjoyment jsonb not null default '{}' check(jsonb_typeof(enjoyment)='object'),
  impressions jsonb not null default '{}' check(jsonb_typeof(impressions)='object'),
  highlights jsonb not null default '[]' check(jsonb_typeof(highlights)='array'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key(profile_id,canonical_webtoon_id)
);
create index if not exists match_library_entries_profile_updated_idx on public.match_library_entries(profile_id,updated_at desc);
alter table public.match_library_entries enable row level security;
revoke all on public.match_library_entries from public,anon,authenticated;
grant select,insert,update,delete on public.match_library_entries to webtoon_runtime;
drop policy if exists webtoon_runtime_server on public.match_library_entries;
create policy webtoon_runtime_server on public.match_library_entries for all to webtoon_runtime using(true) with check(true);

-- A reader's library and personal recommendations are distinct from automatic
-- engine eligibility. Preserve the adult/catalog access gate and row lock,
-- without requiring an engine vector or recommendation_eligible=true.
create or replace function public.lock_personal_recommendation_catalog(ids text[])
returns table(canonical_webtoon_id text,title text,platform text,official_url text,main_genre text,recommendation_registration_blocked boolean)
language sql volatile security definer set search_path=pg_catalog as $function$
  select w.canonical_webtoon_id,w.title,w.platform,w.official_url,w.main_genre,not public.webtoon_is_public_safe(w.raw_data)
  from public.webtoons w where cardinality(ids) between 1 and 10
    and w.canonical_webtoon_id=any(ids) and w.catalog_status='active'
  for share of w;
$function$;
revoke all on function public.lock_personal_recommendation_catalog(text[]) from public,anon,authenticated;
grant execute on function public.lock_personal_recommendation_catalog(text[]) to webtoon_runtime;

-- Preserve recommendations and independently retained comments. No invented
-- ratings, reading statuses or episodes. Public review remains in the existing
-- comment table; private notes can never enter the recommendation projection.
lock table public.match_profile_recommendations,public.match_recommendation_comments in share row exclusive mode;
insert into public.match_library_entries(profile_id,canonical_webtoon_id,created_at,updated_at)
select profile_id,canonical_webtoon_id,created_at,updated_at from public.match_profile_recommendations
on conflict do nothing;
insert into public.match_library_entries(profile_id,canonical_webtoon_id,created_at,updated_at)
select author_profile_id,canonical_webtoon_id,created_at,updated_at from public.match_recommendation_comments where deleted_at is null
on conflict do nothing;

-- Rolling deployment bridge for the previous server release. New single/bulk
-- APIs explicitly reject non-library works before writing. The old release can
-- continue to run during rollout without losing a user's existing registration.
create or replace function public.ensure_legacy_library_membership()
returns trigger language plpgsql set search_path=pg_catalog,public as $$
begin
  insert into public.match_library_entries(profile_id,canonical_webtoon_id)
  values(NEW.profile_id,NEW.canonical_webtoon_id) on conflict do nothing;
  return NEW;
end $$;
drop trigger if exists match_recommendation_library_bridge on public.match_profile_recommendations;
create trigger match_recommendation_library_bridge before insert on public.match_profile_recommendations
for each row execute function public.ensure_legacy_library_membership();
revoke all on function public.ensure_legacy_library_membership() from public,anon,authenticated;
grant execute on function public.ensure_legacy_library_membership() to webtoon_runtime;

commit;
