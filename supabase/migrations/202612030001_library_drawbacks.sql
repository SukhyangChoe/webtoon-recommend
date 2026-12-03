begin;
-- Keep negative reader impressions separate from previously selected positives.
alter table public.match_library_entries
  add column if not exists drawbacks jsonb not null default '[]'
    check(jsonb_typeof(drawbacks)='array');
commit;
