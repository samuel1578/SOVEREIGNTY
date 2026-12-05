-- ============================================================================================================
-- rollback/0008_cms.down.sql — undoes 0008_cms.sql.
-- Re-run: safe. No data is lost: prices, settings, transcripts and messages written through these functions stay.
-- Warning: with mocks off, the admin's reorder, price, settings, approval, team-removal and activity actions call
-- these functions, so after this rollback they fail ("Something went wrong") until 0008 is applied again or the
-- app is rolled back. Contact messages are no longer stamped with who read them.
-- ============================================================================================================

drop trigger if exists trg_20_message_read on public.contact_messages;
drop function if exists private.stamp_message_read();
drop function if exists public.admin_activity(int, bigint);
drop function if exists public.remove_staff(uuid);
drop function if exists public.end_sessions(uuid);
drop function if exists public.approve_transcript(text, uuid, timestamptz);
drop function if exists public.merge_site_setting(text, jsonb);
drop function if exists public.set_tier_price(uuid, int);
drop function if exists public.reorder_content(text, uuid, uuid);

delete from private.schema_migrations where version = '0008';
