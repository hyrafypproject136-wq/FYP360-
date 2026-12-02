-- 0008 — A submitted jury evaluation changes only through "Submit changes" (never by saving a draft),
-- so the official marks always match what the jury member last submitted.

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
  if not p_submit and exists (select 1 from jury_evaluations where group_id = p_group_id and component = p_component
                                                            and jury_id = my_profile_id() and status = 'submitted') then
    raise exception 'This evaluation is already submitted. Use "Submit changes" to change it.';
  end if;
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

  if p_submit then perform apply_jury_evaluations(p_group_id, p_component); end if;

  insert into audit_log (actor_id, action, target, details)
    values (my_profile_id(), case when p_submit then 'jury.evaluation_submitted' else 'jury.evaluation_draft' end, g.code,
            jsonb_build_object('component', p_component));
end $$;
