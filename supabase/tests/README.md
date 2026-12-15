# Database tests (pgTAP)

Run by hand in the **DEV** project's SQL Editor (Supabase dashboard → SQL Editor). No Docker, no CLI, no CI job
(docs/DECISIONS.md D34). Never run them on production.

## Run order

1. Migrations, once each, in order. Each is safe to run again.
   1. `supabase/migrations/0000_migration_log.sql`
   2. `supabase/migrations/0001_enums.sql`
   3. `supabase/migrations/0002_tables.sql`
   4. `supabase/migrations/0003_indexes_triggers.sql`
   5. `supabase/migrations/0004_rls.sql`
   6. `supabase/migrations/0005_followups.sql`
   7. `supabase/migrations/0007_staff_sessions.sql` (Sprint 5.4).
   8. `supabase/migrations/0008_cms.sql` (Sprint 5.5a): reorder, prices, settings merge, approval by version, ending
      sessions, team removal, the activity log.
   9. `supabase/migrations/0006_site_copy.sql` (Sprint 5.5b): site copy drafts, publishing and history; drops
      `public.pages`. It needs only 0000–0005 and is independent of 0007 and 0008; it runs last because it was written
      last. It stops with an error, changing nothing, if `public.pages` holds any row.
   10. `supabase/migrations/0009_catalog_reads.sql` (Sprint 5.5c): the transcript flag of the public lesson outline and
      `public.tier_addresses()`. It needs only 0000–0005.
   11. `supabase/migrations/0010_audio_uploads.sql` (Sprint 5.8): single-use audio upload tickets and
      `public.claim_upload_ticket(uuid)`, and the `trg_20_r2_key` guard that lets a content row take only a key its
      editor claimed. It needs only 0000–0005.
   12. `supabase/migrations/0011_manual_transcripts.sql` (Sprint 5.9a): `public.discard_transcript(kind, item,
      version)`, the owner-only discard of a pending transcript draft. It needs 0000–0005 and 0008.
   13. `supabase/migrations/0012_playback_progress.sql` (Sprint 5.10): `private.can_play_audio(uuid)`,
      `public.playback_key(kind, item)` (the permission and the key in one call) and `public.audio_progress` with own-row RLS. It needs 0000–0005 (and
      0005's `private.user_role`, which 0004's helpers call after the rename).
   14. `supabase/migrations/0013_cache_invalidation.sql` (cache invalidation, D50): `pg_net`,
      `private.notify_revalidate()` and the statement-level `trg_95_revalidate` triggers that ask the app to expire
      its cache after any write on a cached table. It needs 0000–0006. Then the one-off Vault secrets in its header
      (production; leave DEV's unset and use `pnpm cache:refresh`).
   15. `supabase/migrations/0014_images.sql` (Sprints 5.6/5.7, D53): `media_assets` (the pending row is the upload
      ticket; `claim_image_upload`), `image_slots` with draft and published values, `image_slot_revisions`,
      `publish_page` now publishing a page's images too, `trg_20_avatar` on profiles (only `/img/a/<id>/<width>.webp`
      of the member's own finished photo), `trg_10_limit` (through the Data API: 5 open uploads per person, and 20 new
      ones an hour for a member or 60 for staff) and `media_assets.cleaned_at` (the server's sweep). It needs 0000–0006 and 0013.
   16. `supabase/migrations/0015_activity_keyset.sql` (Admin → Activity): `audit_log_created_id_idx` on
      `private.audit_log (created_at desc, id desc)`, replacing 0003's `audit_log_created_idx`, and
      `public.admin_activity_page(max_rows, before_at, before_id)`, keyset pages newest first, owner only. 0008's
      `admin_activity` stays. It needs 0000–0008.
   17. `supabase/migrations/0016_audio_files.sql` (Courses rework, D54): `public.audio_files` (the library of verified
      audio objects; staff read, the server writes), `audio_file_id` on `lessons` and `audio_tracks` (not unique: one
      file, many items) with the backfill, `trg_20_audio_file` (replaces 0010's `trg_20_r2_key`; `r2_key` follows the
      file until 0018), `guard_content` with `audio_file_id` owner-only on live rows, playback through the file,
      `public.admin_audio_files(search, before_at, before_id, max_rows)` and `public.record_audio_file(ticket, …)`.
      It needs 0000–0005, 0010, 0012 and 0013.
   18. `supabase/migrations/0017_audio_file_delete.sql` (D54): `public.delete_audio_file(file)`, owner only; refuses a
      file a lesson or a track uses, deletes the row and returns its R2 key for the app to delete the object. It needs
      0000–0005 and 0016.

   Since 5.5b, 0002–0004 no longer create `public.pages`. On a database built before 5.5b, run 0006 to remove it;
   re-running 0002–0004 afterwards does not bring it back.
2. Seed (optional, DEV only): `supabase/seed.sql`. The tests don't need it and ignore its rows.
3. Tests, in any order. Paste each whole file and run it:
   1. `0001_schema.test.sql`: 18 tests
   2. `0002_visibility.test.sql`: 26 tests
   3. `0003_members.test.sql`: 16 tests
   4. `0004_staff.test.sql`: 32 tests
   5. `0005_followups.test.sql`: 20 tests
   6. `0007_staff_sessions.test.sql`: 18 tests (needs 0007)
   7. `0008_cms.test.sql`: 50 tests (needs 0007 and 0008)
   8. `0006_site_copy.test.sql`: 53 tests (needs 0006)
   9. `0009_catalog_reads.test.sql`: 14 tests (needs 0009)
   10. `0010_audio_uploads.test.sql`: 30 tests (needs 0010)
   11. `0011_manual_transcripts.test.sql`: 21 tests (needs 0011)
   12. `0012_playback_progress.test.sql`: 33 tests (needs 0012)
   13. `0013_cache_invalidation.test.sql`: 15 tests (needs 0013; after 0014 it expects `image_slots` among the watched tables)
   14. `0014_images.test.sql`: 130 tests (needs 0013 and 0014). Case 30 (a deleted image goes back only into a slot whose
       history holds it) fails on the first version of 0014, whose `slot_asset_usable` read `media_assets.slot_key`
       instead of its parameter.
   15. `0015_activity_keyset.test.sql`: 16 tests (needs 0015)
   16. `0016_audio_files.test.sql`: 67 tests (needs 0016). 0016 drops the `r2_key` unique indexes so one file can serve
       several items (D54); case 29 of `0010_audio_uploads.test.sql` checks them only while `public.audio_files` doesn't
       exist, so 0010's file passes before and after 0016 (a key written directly keeps 0010's rule).
   17. `0017_audio_file_delete.test.sql`: 13 tests (needs 0016 and 0017).

## What "all pass" looks like

Each file runs inside `begin … rollback`, so it leaves nothing behind. That includes its test users in `auth.users`
and the pgtap extension, if the file had to create it.

- **Pass:** the run finishes with no error. The last result is an empty `finish` row ("Success. No rows returned").
- **Fail:** the run stops with an error such as `ERROR: 2 tests failed of 26` or `planned 26 tests but ran 25`.
  To see which test failed, change the last `select * from finish(true);` to `select * from finish();`, run again
  and read the `ok` / `not ok` lines. The SQL Editor shows only the last statement's result, so for the full TAP
  output run the file with psql against DEV instead: `psql "<DEV connection string>" -f file.sql`.
- **Error before any test:** a migration is missing. Files 0001–0005 expect 0000–0005; 0007's file also expects 0007; 0008's expects 0007 and 0008;
  0006's expects 0006; 0009's expects 0009; 0010's expects 0010; 0011's expects 0011; 0012's expects 0012; 0013's expects 0013; 0014's expects 0013 and 0014; 0016's expects 0016; 0017's expects 0016 and 0017. Check `select * from private.schema_migrations`.

## How the tests act as a user

The SQL Editor connects as the database owner, which bypasses RLS. Each block switches to a Data API role:

```sql
reset role;
select set_config('request.jwt.claims', '{"sub":"<user uuid>","role":"authenticated"}', true);
set local role authenticated;   -- or: '{"role":"anon"}' and set local role anon
```

`auth.uid()` then returns that user, and RLS, column grants and the guard triggers apply as they do for the app.
The fixture users have fixed ids: owner `…a000-000000000001`, assistant `…02`, member `…03`, second member `…04`.
Their roles come from `public.profiles.role` only (D33). The files contain no MFA or `aal` checks.

To check a test can fail, change one policy in a scratch transaction (or flip a rule in `private.can`), run the
file, and see it go red. Then run the migration again.
