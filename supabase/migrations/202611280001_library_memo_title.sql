begin;
-- Private library metadata only. Existing note bodies and public reviews stay intact.
alter table public.match_library_entries
  add column if not exists private_memo_title text not null default ''
    check(char_length(private_memo_title)<=60);
commit;
