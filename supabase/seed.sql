-- ============================================================================================================
-- seed.sql — sample catalogue for the DEV project. Mirrors lib/mocks/catalog.ts: placeholder copy only, no client
-- media, no people, and NO prices (tier_prices stays empty, so tiers show "price coming soon").
-- Requires: migrations 0000–0004.
-- Re-run  : safe. Fixed ids; existing rows are left as they are (on conflict do nothing).
-- Never run on production.
-- Ids: the mock id is kept readable in the last group, e.g. tier-1 → …-7e7100000001, l3 → …-1e5500000003.
-- ============================================================================================================

-- Free audio: two published categories; 'trial-audio' published, the other five drafts with varied transcripts.
insert into public.audio_categories (id, slug, title, description, sort_order, status) values
  ('5eed0000-0000-4000-8000-ca7000000001', 'category-1', '[Category 1]', '[Category description — client writes in admin]', 1, 'published'),
  ('5eed0000-0000-4000-8000-ca7000000002', 'category-2', '[Category 2]', '[Category description — client writes in admin]', 2, 'published')
on conflict (id) do nothing;

insert into public.audio_tracks (id, category_id, slug, title, description, duration_seconds, transcript_status, transcript_md, status, sort_order) values
  ('5eed0000-0000-4000-8000-a0d100000001', '5eed0000-0000-4000-8000-ca7000000001', 'trial-audio', '[Audio title]',   '[Short description — client]', 60,   'approved',   '[Transcript]', 'published', 0),
  ('5eed0000-0000-4000-8000-a0d100000002', '5eed0000-0000-4000-8000-ca7000000002', 'audio-2',     '[Audio title 2]', '[Short description — client]', 720,  'draft',      null,           'draft',     1),
  ('5eed0000-0000-4000-8000-a0d100000003', '5eed0000-0000-4000-8000-ca7000000001', 'audio-3',     '[Audio title 3]', '[Short description — client]', 540,  'processing', null,           'draft',     2),
  ('5eed0000-0000-4000-8000-a0d100000004', '5eed0000-0000-4000-8000-ca7000000002', 'audio-4',     '[Audio title 4]', '[Short description — client]', 1260, 'failed',     null,           'draft',     3),
  ('5eed0000-0000-4000-8000-a0d100000005', '5eed0000-0000-4000-8000-ca7000000001', 'audio-5',     '[Audio title 5]', '[Short description — client]', 300,  'none',       null,           'draft',     4),
  ('5eed0000-0000-4000-8000-a0d100000006', '5eed0000-0000-4000-8000-ca7000000002', 'audio-6',     '[Audio title 6]', '[Short description — client]', 900,  'draft',      null,           'draft',     5)
on conflict (id) do nothing;
-- Drafts in progress keep their text as a draft, never as approved text (D24).
update public.audio_tracks set transcript_draft_md = '[Transcript]'
where id in ('5eed0000-0000-4000-8000-a0d100000002', '5eed0000-0000-4000-8000-a0d100000006') and transcript_draft_md is null;

-- Courses: three published tiers, no prices.
insert into public.tiers (id, slug, name, tagline, description_md, theme_key, sort_order, status) values
  ('5eed0000-0000-4000-8000-7e7100000001', 'tier-1', '[TIER 1 NAME]', '[TIER 1 ONE-LINER]', '[TIER 1 DESCRIPTION]', 'brown', 1, 'published'),
  ('5eed0000-0000-4000-8000-7e7100000002', 'tier-2', '[TIER 2 NAME]', '[TIER 2 ONE-LINER]', '[TIER 2 DESCRIPTION]', 'white', 2, 'published'),
  ('5eed0000-0000-4000-8000-7e7100000003', 'tier-3', '[TIER 3 NAME]', '[TIER 3 ONE-LINER]', '[TIER 3 DESCRIPTION]', 'blue',  3, 'published')
on conflict (id) do nothing;

insert into public.course_modules (id, tier_id, title, sort_order, status) values
  ('5eed0000-0000-4000-8000-30d000000001', '5eed0000-0000-4000-8000-7e7100000001', '[Module 1 title]', 1, 'published'),
  ('5eed0000-0000-4000-8000-30d000000002', '5eed0000-0000-4000-8000-7e7100000001', '[Module 2 title]', 2, 'published')
on conflict (id) do nothing;

-- D28: each module has one published sample lesson (l1, l3); the rest are drafts. l1 is the free preview.
insert into public.lessons (id, module_id, tier_id, slug, title, summary, duration_seconds, is_preview, status, transcript_status, transcript_md, sort_order) values
  ('5eed0000-0000-4000-8000-1e5500000001', '5eed0000-0000-4000-8000-30d000000001', '5eed0000-0000-4000-8000-7e7100000001', 'trial-lesson', '[Lesson title]', '[Summary]', 60,   true,  'published', 'approved', '[Transcript]', 0),
  ('5eed0000-0000-4000-8000-1e5500000002', '5eed0000-0000-4000-8000-30d000000001', '5eed0000-0000-4000-8000-7e7100000001', 'lesson-2',     'Coming soon',    '[Summary]', 900,  false, 'draft',     'none',     null,           1),
  ('5eed0000-0000-4000-8000-1e5500000003', '5eed0000-0000-4000-8000-30d000000002', '5eed0000-0000-4000-8000-7e7100000001', 'lesson-3',     'Coming soon',    '[Summary]', 1200, false, 'published', 'none',     null,           2),
  ('5eed0000-0000-4000-8000-1e5500000004', '5eed0000-0000-4000-8000-30d000000002', '5eed0000-0000-4000-8000-7e7100000001', 'lesson-4',     'Coming soon',    '[Summary]', 780,  false, 'draft',     'none',     null,           3)
on conflict (id) do nothing;

-- D47: approved text carries its approval stamp; approved text with no stamp means "audio replaced since approval".
-- Only the seed's own rows (fixed ids), only where the stamp is missing; re-running changes nothing further.
update public.audio_tracks set transcript_approved_at = created_at
 where id::text like '5eed0000-%' and transcript_md is not null and transcript_approved_at is null;
update public.lessons set transcript_approved_at = created_at
 where id::text like '5eed0000-%' and transcript_md is not null and transcript_approved_at is null;
