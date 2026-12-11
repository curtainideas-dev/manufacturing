-- A dated record of every stage a job moves through, and the pickup date that
-- revenue is counted in.
--
-- Decided 2026-12-11:
--   * Every change of mfg_jobs.status is logged with when it happened, so a
--     job's page can show each time the order moved.
--   * Revenue belongs to the month the job was PICKED UP (status 'completed'),
--     not the month the PO came in. mfg_jobs.picked_up_at holds that moment.
--
-- Done with triggers rather than in the app, like deleted_records: every path
-- that changes a status (stage buttons, the unfreeze modal, the SQL editor, a
-- future screen) is logged without having to remember to.
--
--   picked_up_at  set when a job moves to Picked up; cleared if it is moved
--                 back, and set afresh if it is picked up again.
--   estimated     true on rows filled in by this migration for jobs that moved
--                 before anything was recorded. Their times are a best guess.
--
-- Run once, in the Supabase SQL editor.

begin;

create table if not exists mfg_job_stage_events (
  id          uuid primary key default gen_random_uuid(),
  job_id      uuid not null references mfg_jobs(id) on delete cascade,
  from_status text,
  to_status   text not null,
  moved_at    timestamptz not null default now(),
  estimated   boolean not null default false
);

create index if not exists mfg_job_stage_events_job_idx
  on mfg_job_stage_events(job_id, moved_at);

alter table mfg_jobs add column if not exists picked_up_at timestamptz;


-- Keeps picked_up_at in step with the status. BEFORE, so it is part of the
-- same write. On insert an existing value is kept, so restoring a deleted job
-- from the recycle bin doesn't re-date its pickup to today.
create or replace function mfg_jobs_set_picked_up_at() returns trigger
language plpgsql as $$
begin
  if tg_op = 'INSERT' then
    if new.status = 'completed' and new.picked_up_at is null then
      new.picked_up_at := now();
    end if;
  elsif new.status is distinct from old.status then
    new.picked_up_at := case when new.status = 'completed' then now() end;
  end if;
  return new;
end $$;

drop trigger if exists mfg_jobs_picked_up_at on mfg_jobs;
create trigger mfg_jobs_picked_up_at
  before insert or update of status on mfg_jobs
  for each row execute function mfg_jobs_set_picked_up_at();


-- Logs the move. AFTER, because the event points at the job row, which has to
-- exist first on insert.
create or replace function mfg_jobs_log_stage() returns trigger
language plpgsql security definer as $$
begin
  if tg_op = 'INSERT' then
    insert into mfg_job_stage_events (job_id, from_status, to_status)
    values (new.id, null, new.status);
  elsif new.status is distinct from old.status then
    insert into mfg_job_stage_events (job_id, from_status, to_status)
    values (new.id, old.status, new.status);
  end if;
  return null;
end $$;

drop trigger if exists mfg_jobs_stage_log on mfg_jobs;
create trigger mfg_jobs_stage_log
  after insert or update of status on mfg_jobs
  for each row execute function mfg_jobs_log_stage();


-- ---------------------------------------------------------------- backfill --
-- Jobs that already exist get what can be known about their past. Only for
-- jobs with no events yet, so running this twice adds nothing.
--
--   Received        created_at: real.
--   In production   date_manufacture, which was stamped on that move: the day
--                   is real, the time isn't, so it is marked estimated.
--   Picked up       never recorded. The manufacture date (else the date the job
--                   came in) is the nearest known date, so it stands in, marked
--                   estimated. Every job picked up before today was in this
--                   state when this ran (52 of 52).

with fresh as (
  select j.* from mfg_jobs j
  where not exists (select 1 from mfg_job_stage_events e where e.job_id = j.id)
)
insert into mfg_job_stage_events (job_id, from_status, to_status, moved_at, estimated)
select id, null, 'received', created_at, false from fresh
union all
select id, 'ready', 'in_progress', date_manufacture::timestamptz, true from fresh
 where date_manufacture is not null
   and status in ('in_progress', 'made', 'completed')
union all
select id, 'made', 'completed',
       coalesce(date_manufacture::timestamptz, created_at), true from fresh
 where status = 'completed';

update mfg_jobs
   set picked_up_at = coalesce(date_manufacture::timestamptz, created_at)
 where status = 'completed' and picked_up_at is null;

commit;
