-- Student Command Center schema. Run once in Supabase SQL editor.
create extension if not exists vector;

-- ── Task tickets (the orchestration backbone) ──
create table if not exists tickets (
  id uuid primary key default gen_random_uuid(),
  parent_id uuid references tickets(id),
  intent text not null,
  created_by text not null default 'user',
  assigned_to text not null,               -- dispatch|ops|scout|chalk|redpen|wrench|stacks
  payload jsonb not null default '{}',
  context_refs jsonb not null default '[]',
  budget jsonb not null default '{"max_tokens": 30000, "max_tool_calls": 8}',
  status text not null default 'queued',   -- queued|running|needs_approval|blocked|done|failed
  result jsonb,
  error text,
  attempts int not null default 0,
  approvals jsonb not null default '[]',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists tickets_status_idx on tickets (status, created_at);

-- ── Memory: documents & chunks (RAG) ──
create table if not exists documents (
  id uuid primary key default gen_random_uuid(),
  source text not null,                    -- upload|drive-notes|obsidian|scout-brief|canvas
  source_id text,                          -- e.g. Drive file id
  source_hash text,                        -- md5 for change detection
  title text not null,
  course_tag text,
  ingested_at timestamptz not null default now(),
  unique (source, source_id)
);

create table if not exists chunks (
  id bigserial primary key,
  doc_id uuid not null references documents(id) on delete cascade,
  seq int not null,
  text text not null,
  embedding vector(1024),
  tsv tsvector generated always as (to_tsvector('english', text)) stored,
  tags text[] not null default '{}'
);
create index if not exists chunks_tsv_idx on chunks using gin (tsv);
create index if not exists chunks_vec_idx on chunks using hnsw (embedding vector_cosine_ops);

-- ── Canvas sync (read-only mirror) ──
create table if not exists canvas_courses (
  id bigint primary key,
  name text,
  course_code text,
  syllabus_body text,
  retake_threshold double precision,  -- fraction (0-1) parsed from the syllabus; null = none stated
  raw jsonb,
  synced_at timestamptz not null default now()
);
alter table canvas_courses add column if not exists syllabus_body text;
alter table canvas_courses add column if not exists retake_threshold double precision;
create table if not exists canvas_assignments (
  id bigint primary key,
  course_id bigint,
  name text,
  due_at timestamptz,
  points_possible double precision,
  html_url text,
  submitted boolean default false,
  score double precision,
  grade text,
  graded boolean default false,
  raw jsonb,
  synced_at timestamptz not null default now()
);
alter table canvas_assignments add column if not exists grade text;
alter table canvas_assignments add column if not exists graded boolean default false;
create index if not exists canvas_assignments_due_idx on canvas_assignments (due_at);
create table if not exists canvas_announcements (
  id bigint primary key,
  course_id bigint,
  title text,
  message text,
  posted_at timestamptz,
  raw jsonb,
  synced_at timestamptz not null default now()
);

-- ── Planner ──
create table if not exists tasks (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  due_at timestamptz,
  course_tag text,
  source_ticket uuid references tickets(id),
  status text not null default 'todo',     -- todo|doing|done
  created_at timestamptz not null default now()
);

-- ── Tutor ──
create table if not exists flashcards (
  id uuid primary key default gen_random_uuid(),
  front text not null,
  back text not null,
  course_tag text,
  due_at timestamptz not null default now(),
  interval_days double precision not null default 1,
  created_at timestamptz not null default now()
);

-- ── Profile & budget ──
create table if not exists profile_facts (
  id uuid primary key default gen_random_uuid(),
  fact text not null,
  confirmed_at timestamptz not null default now()
);
create table if not exists usage_log (
  day date primary key,
  tokens bigint not null default 0
);
