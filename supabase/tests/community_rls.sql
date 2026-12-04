-- Two-user RLS verification for community publications.
--
-- Run against a LOCAL Supabase stack (never the deployed project):
--   psql "$(supabase status -o env | grep DB_URL | cut -d= -f2- | tr -d '\"')" -f supabase/tests/community_rls.sql
--
-- It creates two throwaway users, has each of them act through the `authenticated`
-- role with a JWT claim, and asserts the policies by observation rather than by
-- reading them. Everything runs in one transaction and is rolled back, so it leaves
-- no rows behind.
--
-- What it proves:
--   1. B does not see A's private publication (and not A's private draft either).
--   2. B does see A's community publication.
--   3. B cannot update or delete A's publication.
--   4. B can copy A's community publication into B's own library, and the copy
--      belongs to B while A's publication is unchanged.
--   5. B cannot copy A's private publication.
--   6. Copying the same publication twice is idempotent.

begin;

insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at)
values
  ('00000000-0000-0000-0000-000000000000', '00000000-0000-4000-8000-00000000000a', 'authenticated', 'authenticated', 'rls-a@example.test', '', now(), now(), now()),
  ('00000000-0000-0000-0000-000000000000', '00000000-0000-4000-8000-00000000000b', 'authenticated', 'authenticated', 'rls-b@example.test', '', now(), now(), now());

-- ── A publishes one routine publicly and one privately ───────────────────────
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-00000000000a","role":"authenticated"}';

insert into public.workouts (user_id, title, intervals)
values ('00000000-0000-4000-8000-00000000000a', 'A private draft', '[]'::jsonb);

insert into public.publications (owner_id, kind, title, author_name, visibility, snapshot, source_workout_id)
values
  ('00000000-0000-4000-8000-00000000000a', 'workout', 'A public plan', 'Author A', 'community',
   '{"title":"A public plan","intervals":[{"id":"i1","type":"work","title":"Bench","duration":30}]}'::jsonb,
   '00000000-0000-4000-9000-000000000001'),
  ('00000000-0000-4000-8000-00000000000a', 'workout', 'A secret plan', 'Author A', 'private',
   '{"title":"A secret plan","intervals":[]}'::jsonb,
   '00000000-0000-4000-9000-000000000002');

-- Capture the private publication id in a temp table so user B can attempt to copy it
-- by id: the realistic attack knows the id, it does not rely on listing the row.
-- (A psql variable cannot be used inside a DO block: the block body is a literal.)
create temporary table _rls_secret on commit drop as
  select id from public.publications where title = 'A secret plan';

reset role;

-- ── B acts ───────────────────────────────────────────────────────────────────
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-00000000000b","role":"authenticated"}';

do $$
declare
  visible integer;
  draft_visible integer;
  affected integer;
  copied_id uuid;
  copied_again uuid;
  owner_after uuid;
begin
  -- 1 and 2: B sees the community publication, not the private one, not A's draft.
  select count(*) into visible from public.publications where title like 'A %';
  if visible <> 1 then
    raise exception 'expected B to see exactly 1 of A publications, saw %', visible;
  end if;

  select count(*) into draft_visible from public.workouts where title = 'A private draft';
  if draft_visible <> 0 then
    raise exception 'expected B to see none of A drafts, saw %', draft_visible;
  end if;

  -- 3: B cannot update or delete A's publication.
  update public.publications set title = 'hijacked' where title = 'A public plan';
  get diagnostics affected = row_count;
  if affected <> 0 then
    raise exception 'B updated % rows of A publication', affected;
  end if;

  delete from public.publications where title = 'A public plan';
  get diagnostics affected = row_count;
  if affected <> 0 then
    raise exception 'B deleted % rows of A publication', affected;
  end if;

  -- 4 and 6: B copies it, twice, and the copy is B's while A's row is untouched.
  select public.copy_publication_to_library(id) into copied_id
    from public.publications where title = 'A public plan';
  select public.copy_publication_to_library(id) into copied_again
    from public.publications where title = 'A public plan';

  if copied_id is null then
    raise exception 'copy returned no id';
  end if;
  if copied_again is distinct from copied_id then
    raise exception 'copy is not idempotent: % then %', copied_id, copied_again;
  end if;

  select user_id into owner_after from public.workouts where id = copied_id;
  if owner_after <> '00000000-0000-4000-8000-00000000000b'::uuid then
    raise exception 'copy landed under % instead of B', owner_after;
  end if;

  select count(*) into visible from public.publications where title = 'A public plan' and visibility = 'community';
  if visible <> 1 then
    raise exception 'copying changed the original publication';
  end if;

end $$;

-- 5: B cannot copy a private publication even though it knows the id.
do $$
begin
  begin
    perform public.copy_publication_to_library((select id from _rls_secret));
    raise exception 'B copied a private publication by id';
  exception
    when no_data_found then null;  -- expected: the private row is not visible to B
  end;

  if exists (select 1 from public.workouts where title = 'A secret plan') then
    raise exception 'a copy of the private publication landed in B library';
  end if;
end $$;

reset role;

rollback;
