-- 0007 — Jury portal (KIET design): rubric evaluations with drafts, conflict of interest,
-- evaluation (defence) schedule, and staff profile details.

-- ---------------------------------------------------------------- staff profile details

alter table public.profiles add column if not exists phone text check (phone is null or length(phone) <= 30);
alter table public.profiles add column if not exists department text check (department is null or length(department) <= 120);
alter table public.profiles add column if not exists expertise text[] not null default '{}';

-- Staff edit their own name, e-mail, phone, department and expertise. Username and role never change here.
create or replace function public.update_my_profile(p_name text, p_email text, p_phone text, p_department text, p_expertise text[])
returns void language plpgsql security definer set search_path = public as $$
declare me uuid := my_profile_id(); r text := my_role();
begin
  if me is null or r = 'group' then raise exception 'Only staff accounts can edit a profile'; end if;
  if length(trim(coalesce(p_name, ''))) < 3 then raise exception 'Enter your full name'; end if;
  if nullif(trim(p_email), '') is not null and trim(p_email) !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'Enter a valid e-mail address';
  end if;
  if coalesce(array_length(p_expertise, 1), 0) > 12 then raise exception 'Add at most 12 expertise areas'; end if;
  begin
    update profiles set
      display_name  = trim(p_name),
      contact_email = nullif(lower(trim(p_email)), ''),
      phone         = nullif(trim(p_phone), ''),
      department    = nullif(trim(p_department), ''),
      expertise     = coalesce((select array_agg(distinct trim(x)) from unnest(p_expertise) x where length(trim(x)) between 2 and 60), '{}')
    where id = me;
  exception when unique_violation then
    raise exception 'Another account already uses this e-mail address';
  end;
  insert into audit_log (actor_id, action, target, details) values (me, 'profile.updated', null, null);
end $$;

-- ---------------------------------------------------------------- evaluation schedule

create table if not exists public.evaluation_schedule (
  group_id   uuid not null references public.groups (id) on delete cascade,
  phase      text not null check (phase in ('fyp1', 'fyp2')),
  starts_at  timestamptz not null,
  venue      text not null default '' check (length(venue) <= 120),
  updated_at timestamptz not null default now(),
  primary key (group_id, phase)
);
alter table public.evaluation_schedule enable row level security;
create policy schedule_read on public.evaluation_schedule for select to authenticated using (can_see_group(group_id));
create policy schedule_admin on public.evaluation_schedule for all to authenticated
  using (is_coordinator()) with check (is_coordinator());
create trigger audit_evaluation_schedule after insert or update or delete on public.evaluation_schedule
  for each row execute function public.audit_row();

-- ---------------------------------------------------------------- conflict of interest

create table if not exists public.jury_conflicts (
  id          uuid primary key default gen_random_uuid(),
  group_id    uuid not null references public.groups (id) on delete cascade,
  jury_id     uuid not null references public.profiles (id) on delete cascade,
  reason      text not null check (length(reason) between 3 and 200),
  remarks     text check (remarks is null or length(remarks) <= 1000),
  status      text not null default 'open' check (status in ('open', 'replaced', 'dismissed')),
  resolution  text check (resolution is null or length(resolution) <= 1000),
  resolved_by uuid references public.profiles (id) on delete set null,
  resolved_at timestamptz,
  created_at  timestamptz not null default now()
);
create unique index if not exists jury_conflicts_one_open on public.jury_conflicts (group_id, jury_id) where status = 'open';
alter table public.jury_conflicts enable row level security;
create policy conflicts_read on public.jury_conflicts for select to authenticated
  using (is_coordinator() or jury_id = my_profile_id());

create or replace function public.has_open_conflict(p_group_id uuid, p_jury_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from jury_conflicts where group_id = p_group_id and jury_id = p_jury_id and status = 'open')
$$;

create or replace function public.declare_conflict(p_group_id uuid, p_reason text, p_remarks text)
returns void language plpgsql security definer set search_path = public as $$
declare g record;
begin
  select * into g from groups where id = p_group_id;
  if g.id is null then raise exception 'Group not found'; end if;
  if not is_group_jury(p_group_id) then raise exception 'You are not on this group''s jury'; end if;
  if has_open_conflict(p_group_id, my_profile_id()) then raise exception 'You have already declared a conflict for this group'; end if;
  if length(trim(coalesce(p_reason, ''))) < 3 then raise exception 'Choose a reason'; end if;
  insert into jury_conflicts (group_id, jury_id, reason, remarks)
    values (p_group_id, my_profile_id(), trim(p_reason), nullif(trim(p_remarks), ''));
  insert into audit_log (actor_id, action, target, details)
    values (my_profile_id(), 'jury.conflict_declared', g.code, jsonb_build_object('reason', trim(p_reason)));
end $$;

-- Coordinator: 'replace' removes the jury member from the group (assign someone else on the group page);
-- 'dismiss' keeps them on the jury.
create or replace function public.resolve_conflict(p_id uuid, p_action text, p_note text)
returns void language plpgsql security definer set search_path = public as $$
declare c record; g record;
begin
  if not is_coordinator() then raise exception 'Only the FYP coordinator can decide conflicts'; end if;
  select * into c from jury_conflicts where id = p_id;
  if c.id is null then raise exception 'Conflict not found'; end if;
  if c.status <> 'open' then raise exception 'This conflict has already been decided'; end if;
  if p_action not in ('replace', 'dismiss') then raise exception 'Unknown action'; end if;
  if p_action = 'dismiss' and length(trim(coalesce(p_note, ''))) < 3 then raise exception 'Write why the jury member should stay'; end if;
  select * into g from groups where id = c.group_id;
  update jury_conflicts set status = case p_action when 'replace' then 'replaced' else 'dismissed' end,
    resolution = nullif(trim(p_note), ''), resolved_by = my_profile_id(), resolved_at = now()
    where id = p_id;
  if p_action = 'replace' then
    delete from group_jury where group_id = c.group_id and jury_id = c.jury_id;
    delete from jury_evaluations where group_id = c.group_id and jury_id = c.jury_id and status = 'draft';
  end if;
  insert into audit_log (actor_id, action, target, details)
    values (my_profile_id(), 'jury.conflict_' || case p_action when 'replace' then 'replaced' else 'dismissed' end, g.code,
            jsonb_build_object('jury_id', c.jury_id));
end $$;

-- ---------------------------------------------------------------- rubric evaluations

-- The four KIET rubric criteria; their marks are 30% / 20% / 30% / 20% of the component's weight.
create or replace function public.jury_criteria(p_component text) returns jsonb
language sql stable set search_path = public as $$
  with w as (
    select case p_component
             when 'proposal'      then setting_num('fyp1_weight_proposal', 10)
             when 'fyp1_internal' then setting_num('fyp1_weight_internal', 60)
             when 'fyp2_internal' then setting_num('fyp2_weight_internal', 30)
           end as total
  )
  select jsonb_build_array(
    jsonb_build_object('id', 'clarity',   'max', round(total * 0.3, 1)),
    jsonb_build_object('id', 'scope',     'max', round(total * 0.2, 1)),
    jsonb_build_object('id', 'technical', 'max', round(total * 0.3, 1)),
    jsonb_build_object('id', 'questions', 'max', round(total * 0.2, 1)))
  from w where total is not null
$$;

create table if not exists public.jury_evaluations (
  group_id     uuid not null references public.groups (id) on delete cascade,
  component    text not null check (component in ('proposal', 'fyp1_internal', 'fyp2_internal')),
  jury_id      uuid not null references public.profiles (id) on delete cascade,
  status       text not null default 'draft' check (status in ('draft', 'submitted')),
  -- { "<member_id>": { "absent": bool, "clarity": n, "scope": n, "technical": n, "questions": n } }
  scores       jsonb not null default '{}'::jsonb,
  comments     text not null default '' check (length(comments) <= 4000),
  updated_at   timestamptz not null default now(),
  submitted_at timestamptz,
  primary key (group_id, component, jury_id)
);
alter table public.jury_evaluations enable row level security;
-- A jury member sees their own; the coordinator and the group's supervisor see all of them.
create policy jury_evaluations_read on public.jury_evaluations for select to authenticated
  using (is_coordinator() or jury_id = my_profile_id() or is_group_supervisor(group_id));

-- Rewrites evaluation_marks for one group + component from the submitted jury evaluations:
-- each student gets the average of the jury totals; absent only when every jury member marked them absent.
create or replace function public.apply_jury_evaluations(p_group_id uuid, p_component text)
returns void language plpgsql security definer set search_path = public as $$
declare m record; tot numeric; n int; absn int; s jsonb; e record;
begin
  for m in select id from group_members where group_id = p_group_id loop
    tot := 0; n := 0; absn := 0;
    for e in select scores from jury_evaluations where group_id = p_group_id and component = p_component and status = 'submitted' loop
      s := e.scores -> m.id::text;
      if s is null then continue; end if;
      if coalesce((s ->> 'absent')::boolean, false) then absn := absn + 1;
      else
        tot := tot + coalesce((s ->> 'clarity')::numeric, 0) + coalesce((s ->> 'scope')::numeric, 0)
                   + coalesce((s ->> 'technical')::numeric, 0) + coalesce((s ->> 'questions')::numeric, 0);
        n := n + 1;
      end if;
    end loop;
    if n > 0 then
      insert into evaluation_marks (member_id, component, marks, absent, entered_by, updated_at)
        values (m.id, p_component, round(tot / n, 2), false, my_profile_id(), now())
        on conflict (member_id, component) do update set marks = excluded.marks, absent = false, entered_by = excluded.entered_by, updated_at = now();
    elsif absn > 0 then
      insert into evaluation_marks (member_id, component, marks, absent, entered_by, updated_at)
        values (m.id, p_component, null, true, my_profile_id(), now())
        on conflict (member_id, component) do update set marks = null, absent = true, entered_by = excluded.entered_by, updated_at = now();
    end if;
  end loop;
end $$;

create or replace function public.save_jury_evaluation(p_group_id uuid, p_component text, p_scores jsonb, p_comments text, p_submit boolean)
returns void language plpgsql security definer set search_path = public as $$
declare g record; crit jsonb; c jsonb; mem record; s jsonb; v numeric; ph text := component_phase(p_component);
        clean jsonb := '{}'::jsonb; mrow jsonb;
begin
  select * into g from groups where id = p_group_id;
  if g.id is null then raise exception 'Group not found'; end if;
  if p_component not in ('proposal', 'fyp1_internal', 'fyp2_internal') then raise exception 'Unknown evaluation'; end if;
  if not is_group_jury(p_group_id) then raise exception 'Only this group''s jury can evaluate it'; end if;
  if has_open_conflict(p_group_id, my_profile_id()) then
    raise exception 'You declared a conflict of interest for this group. Wait for the FYP coordinator''s decision.';
  end if;
  if g.status <> 'active' then raise exception 'Group % is %', g.code, g.status; end if;
  if phase_locked(ph) then raise exception '%', locked_message(ph); end if;
  if jsonb_typeof(p_scores) is distinct from 'object' then raise exception 'Nothing to save'; end if;
  if length(coalesce(p_comments, '')) > 4000 then raise exception 'Comments are too long (4000 characters at most)'; end if;

  crit := jury_criteria(p_component);
  for mem in select id, full_name from group_members where group_id = p_group_id order by full_name loop
    s := p_scores -> mem.id::text;
    mrow := jsonb_build_object('absent', coalesce((s ->> 'absent')::boolean, false));
    for c in select value from jsonb_array_elements(crit) loop
      v := nullif(s ->> (c ->> 'id'), '')::numeric;
      if v is not null and (v < 0 or v > (c ->> 'max')::numeric) then
        raise exception 'A mark for % is out of range (0 to %)', mem.full_name, c ->> 'max';
      end if;
      if p_submit and v is null and not (mrow ->> 'absent')::boolean then
        raise exception 'Give every criterion a mark for %, or mark them absent', mem.full_name;
      end if;
      if v is not null and not (mrow ->> 'absent')::boolean then mrow := mrow || jsonb_build_object(c ->> 'id', round(v, 1)); end if;
    end loop;
    clean := clean || jsonb_build_object(mem.id::text, mrow);
  end loop;
  if p_submit and length(trim(coalesce(p_comments, ''))) < 10 then
    raise exception 'Write your comments for the group before submitting (at least 10 characters)';
  end if;

  insert into jury_evaluations (group_id, component, jury_id, status, scores, comments, updated_at, submitted_at)
    values (p_group_id, p_component, my_profile_id(), case when p_submit then 'submitted' else 'draft' end, clean,
            coalesce(p_comments, ''), now(), case when p_submit then now() end)
    on conflict (group_id, component, jury_id) do update set
      status = case when p_submit then 'submitted' else jury_evaluations.status end,
      scores = excluded.scores, comments = excluded.comments, updated_at = now(),
      submitted_at = case when p_submit then now() else jury_evaluations.submitted_at end;

  if p_submit or exists (select 1 from jury_evaluations where group_id = p_group_id and component = p_component
                                                         and jury_id = my_profile_id() and status = 'submitted') then
    perform apply_jury_evaluations(p_group_id, p_component);
  end if;

  insert into audit_log (actor_id, action, target, details)
    values (my_profile_id(), case when p_submit then 'jury.evaluation_submitted' else 'jury.evaluation_draft' end, g.code,
            jsonb_build_object('component', p_component));
end $$;

-- ---------------------------------------------------------------- grants

revoke all on function public.update_my_profile(text, text, text, text, text[]),
                       public.declare_conflict(uuid, text, text),
                       public.resolve_conflict(uuid, text, text),
                       public.save_jury_evaluation(uuid, text, jsonb, text, boolean),
                       public.apply_jury_evaluations(uuid, text),
                       public.has_open_conflict(uuid, uuid),
                       public.jury_criteria(text) from public, anon;
grant execute on function public.update_my_profile(text, text, text, text, text[]),
                          public.declare_conflict(uuid, text, text),
                          public.resolve_conflict(uuid, text, text),
                          public.save_jury_evaluation(uuid, text, jsonb, text, boolean),
                          public.has_open_conflict(uuid, uuid),
                          public.jury_criteria(text) to authenticated;
