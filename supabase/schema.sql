-- FeedbackBoard tables. Names are prefixed so they do not collide with
-- People Remotely tables if both apps share one Supabase project.
-- Spec names: feedback, tags, themes, stories.

create table if not exists public.fb_feedback (
  id text primary key,
  text text not null,
  date date not null,
  rating smallint check (rating is null or (rating >= 1 and rating <= 5)),
  source text not null,
  user_type text,
  created_at timestamptz not null default now()
);

create index if not exists fb_feedback_date_idx on public.fb_feedback (date);
create index if not exists fb_feedback_created_at_idx on public.fb_feedback (created_at desc);

alter table public.fb_feedback enable row level security;

create table if not exists public.fb_themes (
  id bigint generated always as identity primary key,
  name text not null unique,
  description text
);

alter table public.fb_themes enable row level security;

create table if not exists public.fb_tags (
  feedback_id text not null references public.fb_feedback (id) on delete cascade,
  theme text not null,
  severity text not null check (severity in ('high', 'medium', 'low')),
  sentiment text not null check (sentiment in ('negative', 'neutral', 'positive')),
  quote text not null,
  quote_verified boolean not null default false,
  primary key (feedback_id, theme)
);

alter table public.fb_tags enable row level security;

create table if not exists public.fb_stories (
  theme_id bigint primary key references public.fb_themes (id) on delete cascade,
  markdown text not null,
  message_ids text[] not null,
  generated_at timestamptz not null default now()
);

alter table public.fb_stories enable row level security;

create table if not exists public.fb_jobs (
  id text primary key,
  status text not null,
  step text not null,
  processed int not null default 0,
  total int not null default 0,
  snapshot jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

alter table public.fb_jobs enable row level security;

grant all on table public.fb_feedback to service_role;
grant all on table public.fb_tags to service_role;
grant all on table public.fb_themes to service_role;
grant all on table public.fb_stories to service_role;
grant all on table public.fb_jobs to service_role;
