create table if not exists public.college_timetables (
  user_email text primary key,
  user_name text,
  college_name text,
  state_json jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.college_timetables enable row level security;
