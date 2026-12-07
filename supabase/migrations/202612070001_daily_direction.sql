begin;
create table if not exists public.match_daily_directions (
  profile_id uuid primary key references public.match_profiles(profile_id) on delete cascade,
  anchor_ids text[] not null default '{}' check(cardinality(anchor_ids)<=2),
  platform_keys text[] not null default '{}' check(cardinality(platform_keys)<=8),
  less_keys text[] not null default '{}' check(cardinality(less_keys)<=6),
  only_platforms boolean not null default false,
  remember boolean not null default true,
  expires_at timestamptz,
  revision bigint not null default 1,
  updated_at timestamptz not null default now(),
  check(not only_platforms or cardinality(platform_keys)>0)
);
alter table public.match_daily_directions enable row level security;
revoke all on public.match_daily_directions from public,anon,authenticated;
grant select,insert,update,delete on public.match_daily_directions to webtoon_runtime;
drop policy if exists webtoon_runtime_server on public.match_daily_directions;
create policy webtoon_runtime_server on public.match_daily_directions for all to webtoon_runtime using(true) with check(true);

-- Membership deletion is authoritative: re-adding a recommendation must not
-- resurrect an earlier selection, even if no daily-picks GET occurred in between.
create or replace function public.prune_daily_direction_anchor()
returns trigger language plpgsql security definer set search_path=pg_catalog,public as $$
begin
  update public.match_daily_directions set anchor_ids=array_remove(anchor_ids,OLD.canonical_webtoon_id),
    revision=revision+1,updated_at=clock_timestamp()
  where profile_id=OLD.profile_id and OLD.canonical_webtoon_id=any(anchor_ids);
  return OLD;
end $$;
revoke all on function public.prune_daily_direction_anchor() from public,anon,authenticated;
drop trigger if exists match_recommendation_prune_daily_direction on public.match_profile_recommendations;
create trigger match_recommendation_prune_daily_direction after delete on public.match_profile_recommendations
for each row execute function public.prune_daily_direction_anchor();
commit;
