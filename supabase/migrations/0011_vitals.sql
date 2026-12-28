-- Daily vitals: steps, heart rate and blood oxygen. One row per user and day.
-- Filled in by hand (source = 'manual') or, later, by the watch bridge reading
-- Health Connect (source = 'watch'). Every measure is optional: a device may
-- only report some of them.

create table public.vitals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users (id) on delete cascade,
  date date not null,
  steps integer check (steps between 0 and 200000),
  resting_hr smallint check (resting_hr between 20 and 250),
  avg_hr smallint check (avg_hr between 20 and 250),
  max_hr smallint check (max_hr between 20 and 250),
  spo2_pct numeric(4, 1) check (spo2_pct between 50 and 100),
  source text not null default 'manual' check (source in ('manual', 'watch')),
  created_at timestamptz not null default now(),
  unique (user_id, date),
  check (num_nonnulls(steps, resting_hr, avg_hr, max_hr, spo2_pct) > 0)
);

alter table public.vitals enable row level security;

create policy "vitals owner all" on public.vitals for all
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
