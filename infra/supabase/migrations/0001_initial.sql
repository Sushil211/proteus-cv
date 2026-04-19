create extension if not exists "pgcrypto";

create table if not exists profiles (
  id uuid primary key default gen_random_uuid(),
  user_id text not null,
  title text not null,
  headline text,
  email text,
  phone text,
  summary text,
  location text,
  professional_links jsonb not null default '{}'::jsonb,
  photo_metadata_json jsonb not null default '{}'::jsonb,
  target_roles jsonb not null default '[]'::jsonb,
  version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists profile_sources (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references profiles(id) on delete cascade,
  user_id text not null,
  source_type text not null,
  file_name text,
  raw_text text not null,
  metadata_json jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists profile_fragments (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references profiles(id) on delete cascade,
  source_id uuid references profile_sources(id) on delete set null,
  user_id text not null,
  fragment_type text not null,
  title text,
  organization text,
  content text not null,
  normalized_text text not null,
  skills jsonb not null default '[]'::jsonb,
  provenance jsonb not null default '{}'::jsonb,
  metadata_json jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists job_posts (
  id uuid primary key default gen_random_uuid(),
  user_id text not null,
  source_url text,
  source_name text,
  jd_text text,
  extracted_text text,
  title text,
  company_name text,
  fingerprint text not null,
  metadata_json jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists jd_requirements (
  id uuid primary key default gen_random_uuid(),
  job_post_id uuid not null references job_posts(id) on delete cascade,
  user_id text not null,
  category text not null,
  value text not null,
  priority text not null,
  evidence jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists tailoring_runs (
  id uuid primary key default gen_random_uuid(),
  user_id text not null,
  profile_id uuid not null references profiles(id) on delete cascade,
  job_post_id uuid not null references job_posts(id) on delete cascade,
  template_id text not null,
  cache_key text not null,
  status text not null,
  progress_percentage integer not null default 0,
  evidence_pack jsonb not null default '{}'::jsonb,
  coverage_score double precision,
  missing_skills jsonb not null default '[]'::jsonb,
  validation_findings jsonb not null default '[]'::jsonb,
  error_message text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists draft_documents (
  id uuid primary key default gen_random_uuid(),
  tailoring_run_id uuid not null references tailoring_runs(id) on delete cascade,
  user_id text not null,
  doc_type text not null,
  title text not null,
  body_markdown text not null,
  structured_json jsonb not null default '{}'::jsonb,
  citations jsonb not null default '[]'::jsonb,
  status text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists export_artifacts (
  id uuid primary key default gen_random_uuid(),
  tailoring_run_id uuid not null references tailoring_runs(id) on delete cascade,
  user_id text not null,
  status text not null,
  template_version text not null,
  document_types jsonb not null default '[]'::jsonb,
  html_content text,
  download_url text,
  error_message text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists usage_events (
  id uuid primary key default gen_random_uuid(),
  user_id text not null,
  event_type text not null,
  reference_id text,
  quantity integer not null default 1,
  metadata_json jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists credit_ledger (
  id uuid primary key default gen_random_uuid(),
  user_id text not null,
  delta integer not null,
  reason text not null,
  reference_id text,
  created_at timestamptz not null default now()
);

create index if not exists idx_profiles_user_id on profiles(user_id);
create index if not exists idx_job_posts_fingerprint on job_posts(fingerprint);
create index if not exists idx_tailoring_runs_cache_key on tailoring_runs(cache_key);
