-- ============================================================================================================
-- 0002_tables.sql
-- Purpose : every SRS §7 table with its checks, contact_messages (D14), the profile fields from sign-up
--           (preferred_name, brought_you, text_size, …), and the private tables stripe_events, audit_log and
--           rate_limits. RLS is switched on for every public table with no policy yet: everything is denied
--           until 0004 adds the policies.
-- Requires: 0000_migration_log.sql, 0001_enums.sql
-- Re-run  : safe (create table if not exists; constraints added only when missing).
-- Rollback: supabase/rollback/0002_tables.down.sql
-- Money is GBP in pence (integers). Lessons: unique (tier_id, slug) closes SECURITY-REVIEW.md R-01 in the database.
-- ============================================================================================================

-- ---------- People ------------------------------------------------------------------------------------------
create table if not exists public.profiles (
  id                 uuid primary key references auth.users (id) on delete cascade,
  email              extensions.citext,
  full_name          text check (char_length(full_name) <= 120),
  role               public.app_role not null default 'member',
  -- Sign-up answers (C4, C5). All optional.
  preferred_name     text check (char_length(preferred_name) <= 60),
  brought_you        text check (char_length(brought_you) <= 1000),
  country            text check (char_length(country) <= 80),
  age_range          text check (char_length(age_range) <= 32),
  practice           text check (char_length(practice) <= 64),
  heard_from         text check (char_length(heard_from) <= 64),
  notes              text check (char_length(notes) <= 500),
  marketing          boolean not null default false,
  text_size          text check (text_size in ('standard', 'large', 'xlarge')),
  avatar_url         text check (char_length(avatar_url) <= 2048),
  stripe_customer_id text unique,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);

-- ---------- Free audio --------------------------------------------------------------------------------------
create table if not exists public.audio_categories (
  id          uuid primary key default gen_random_uuid(),
  slug        text not null unique check (slug ~ '^[a-z0-9-]{1,64}$'),
  title       text not null check (char_length(title) between 1 and 300),
  description text not null default '' check (char_length(description) <= 5000),
  sort_order  int not null default 0,
  status      public.content_status not null default 'draft',
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table if not exists public.audio_tracks (
  id                     uuid primary key default gen_random_uuid(),
  category_id            uuid not null references public.audio_categories (id) on delete restrict,
  slug                   text not null unique check (slug ~ '^[a-z0-9-]{1,64}$'),
  title                  text not null check (char_length(title) between 1 and 300),
  description            text not null default '' check (char_length(description) <= 5000),
  transcript_md          text check (char_length(transcript_md) <= 200000),
  transcript_draft_md    text check (char_length(transcript_draft_md) <= 200000),
  transcript_status      public.transcript_status not null default 'none',
  transcript_approved_at timestamptz,
  transcript_approved_by uuid references public.profiles (id) on delete set null,
  r2_key                 text unique,
  mime                   text check (mime in ('audio/mpeg', 'audio/mp4')),
  size_bytes             bigint check (size_bytes > 0 and size_bytes <= 314572800),
  duration_seconds       int not null default 0 check (duration_seconds between 0 and 86400),
  cover_key              text,
  cover_alt              text check (char_length(cover_alt) <= 250),
  status                 public.content_status not null default 'draft',
  published_at           timestamptz,
  sort_order             int not null default 0,
  created_by             uuid references public.profiles (id) on delete set null,
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now()
);

-- ---------- Courses -----------------------------------------------------------------------------------------
create table if not exists public.tiers (
  id                uuid primary key default gen_random_uuid(),
  slug              text not null unique check (slug ~ '^[a-z0-9-]{1,64}$'),
  name              text not null check (char_length(name) between 1 and 300),
  tagline           text not null default '' check (char_length(tagline) <= 1000),
  description_md    text not null default '' check (char_length(description_md) <= 20000),
  theme_key         text not null check (theme_key in ('brown', 'white', 'blue')),
  sort_order        int not null default 0,
  status            public.content_status not null default 'draft',
  stripe_product_id text unique,
  active_price_id   uuid,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

create table if not exists public.tier_prices (
  id              uuid primary key default gen_random_uuid(),
  tier_id         uuid not null references public.tiers (id) on delete restrict,
  stripe_price_id text unique,
  currency        char(3) not null default 'gbp' check (currency = 'gbp'),
  unit_amount     int not null check (unit_amount > 0),
  is_active       boolean not null default false,
  created_by      uuid references public.profiles (id) on delete set null,
  created_at      timestamptz not null default now()
);
-- At most one active price per tier.
create unique index if not exists tier_prices_one_active on public.tier_prices (tier_id) where is_active;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'tiers_active_price_id_fkey') then
    alter table public.tiers add constraint tiers_active_price_id_fkey
      foreign key (active_price_id) references public.tier_prices (id) on delete set null;
  end if;
end
$$;

create table if not exists public.course_modules (
  id          uuid primary key default gen_random_uuid(),
  tier_id     uuid not null references public.tiers (id) on delete restrict,
  title       text not null check (char_length(title) between 1 and 300),
  description text not null default '' check (char_length(description) <= 5000),
  sort_order  int not null default 0,
  status      public.content_status not null default 'draft',
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table if not exists public.lessons (
  id                     uuid primary key default gen_random_uuid(),
  module_id              uuid not null references public.course_modules (id) on delete restrict,
  -- Denormalised from the module; the trigger in 0003 keeps it equal to the module's tier.
  tier_id                uuid not null references public.tiers (id) on delete restrict,
  slug                   text not null check (slug ~ '^[a-z0-9-]{1,64}$'),
  title                  text not null check (char_length(title) between 1 and 300),
  summary                text not null default '' check (char_length(summary) <= 5000),
  transcript_md          text check (char_length(transcript_md) <= 200000),
  transcript_draft_md    text check (char_length(transcript_draft_md) <= 200000),
  transcript_status      public.transcript_status not null default 'none',
  transcript_approved_at timestamptz,
  transcript_approved_by uuid references public.profiles (id) on delete set null,
  r2_key                 text unique,
  mime                   text check (mime in ('audio/mpeg', 'audio/mp4')),
  size_bytes             bigint check (size_bytes > 0 and size_bytes <= 314572800),
  duration_seconds       int not null default 0 check (duration_seconds between 0 and 86400),
  is_preview             boolean not null default false,
  sort_order             int not null default 0,
  status                 public.content_status not null default 'draft',
  published_at           timestamptz,
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now(),
  constraint lessons_tier_slug_key unique (tier_id, slug)
);

-- ---------- Purchases and access ----------------------------------------------------------------------------
create table if not exists public.purchases (
  id                         uuid primary key default gen_random_uuid(),
  user_id                    uuid not null references public.profiles (id) on delete restrict,
  tier_id                    uuid not null references public.tiers (id) on delete restrict,
  stripe_checkout_session_id text not null unique,
  stripe_payment_intent_id   text,
  amount_subtotal            int not null check (amount_subtotal >= 0),
  amount_tax                 int not null default 0 check (amount_tax >= 0),
  amount_total               int not null check (amount_total >= 0),
  currency                   char(3) not null default 'gbp' check (currency = 'gbp'),
  status                     public.purchase_status not null default 'pending',
  created_at                 timestamptz not null default now()
);

create table if not exists public.entitlements (
  user_id     uuid not null references public.profiles (id) on delete cascade,
  tier_id     uuid not null references public.tiers (id) on delete restrict,
  source      public.entitlement_src not null,
  purchase_id uuid references public.purchases (id) on delete restrict,
  granted_by  uuid references public.profiles (id) on delete set null,
  granted_at  timestamptz not null default now(),
  revoked_at  timestamptz,
  primary key (user_id, tier_id),
  constraint entitlements_purchase_needs_id check (source <> 'purchase' or purchase_id is not null)
);

create table if not exists public.lesson_progress (
  user_id          uuid not null references public.profiles (id) on delete cascade,
  lesson_id        uuid not null references public.lessons (id) on delete cascade,
  position_seconds int not null default 0 check (position_seconds between 0 and 86400),
  completed_at     timestamptz,
  updated_at       timestamptz not null default now(),
  primary key (user_id, lesson_id)
);

-- ---------- Site content ------------------------------------------------------------------------------------
create table if not exists public.pages (
  slug       text primary key check (slug in ('home', 'philosophy', 'about', 'privacy', 'terms', 'disclaimer', 'refunds')),
  title      text not null default '' check (char_length(title) <= 300),
  body_md    text not null default '' check (char_length(body_md) <= 50000),
  seo        jsonb not null default '{}'::jsonb,
  status     public.content_status not null default 'draft',
  updated_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.site_settings (
  key        text primary key check (key in ('contact', 'coaching', 'social', 'seo_defaults')),
  value      jsonb not null default '{}'::jsonb,
  updated_by uuid references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now()
);

-- D14 — contact form messages. Inserted only by the server action (service role); staff read them.
create table if not exists public.contact_messages (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (char_length(name) between 1 and 120),
  email      extensions.citext not null check (char_length(email) <= 254 and email::text ~ '^[A-Za-z0-9._%+''-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}$'),
  topic      text not null check (topic in ('General question', 'Feedback on the site or content', 'Help with a purchase or my account', 'Coaching')),
  message    text not null check (char_length(message) between 10 and 5000),
  status     public.message_status not null default 'new',
  created_at timestamptz not null default now(),
  read_by    uuid references public.profiles (id) on delete set null,
  read_at    timestamptz
);

-- ---------- Private (never reachable through the Data API) --------------------------------------------------
create table if not exists private.stripe_events (
  id           text primary key check (id ~ '^evt_'),
  type         text not null,
  received_at  timestamptz not null default now(),
  processed_at timestamptz,
  error        text
);

create table if not exists private.audit_log (
  id         bigint generated always as identity primary key,
  actor      uuid,
  action     text not null,
  table_name text not null,
  row_id     text,
  diff       jsonb,
  created_at timestamptz not null default now()
);

create table if not exists private.rate_limits (
  key          text not null,
  window_start timestamptz not null,
  count        int not null default 0,
  primary key (key, window_start)
);

revoke all on all tables in schema private from public, anon, authenticated;
grant all on all tables in schema private to service_role;

-- ---------- Row level security: on everywhere, deny by default (policies in 0004) ---------------------------
alter table public.profiles         enable row level security;
alter table public.audio_categories enable row level security;
alter table public.audio_tracks     enable row level security;
alter table public.tiers            enable row level security;
alter table public.tier_prices      enable row level security;
alter table public.course_modules   enable row level security;
alter table public.lessons          enable row level security;
alter table public.purchases        enable row level security;
alter table public.entitlements     enable row level security;
alter table public.lesson_progress  enable row level security;
alter table public.pages            enable row level security;
alter table public.site_settings    enable row level security;
alter table public.contact_messages enable row level security;

insert into private.schema_migrations (version) values ('0002') on conflict (version) do nothing;
