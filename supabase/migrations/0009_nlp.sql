-- 0009 — NLP: proposal similarity (meaning vectors from Supabase's built-in gte-small model),
-- past projects archive, staff expertise matching, and the high-similarity approval rule.
-- Vectors are written only by the nlp-analyze Edge Function (service role).

create extension if not exists vector with schema extensions;

-- ---------------------------------------------------------------- settings

insert into app_settings (key, value) values
  ('similarity_medium', '50'),
  ('similarity_high', '70')
on conflict (key) do nothing;

-- ---------------------------------------------------------------- past projects archive

create table if not exists public.project_archive (
  id          uuid primary key default gen_random_uuid(),
  title       text not null check (length(title) between 3 and 250),
  summary     text not null default '' check (length(summary) <= 2000),
  domain      text not null default '' check (length(domain) <= 80),
  tech        text[] not null default '{}',
  year        int check (year is null or year between 1990 and 2100),
  institution text not null default '' check (length(institution) <= 120),
  source_url  text check (source_url is null or length(source_url) <= 500),
  keywords    text[] not null default '{}',
  embedding   extensions.vector(384),
  has_vector  boolean generated always as (embedding is not null) stored,
  created_at  timestamptz not null default now()
);
create unique index if not exists project_archive_title_uq on public.project_archive (lower(title));
alter table public.project_archive enable row level security;
-- Staff browse the archive; students only see matched titles inside their analysis.
create policy archive_read on public.project_archive for select to authenticated using (coalesce(my_role(), '') <> 'group');
create policy archive_admin_delete on public.project_archive for delete to authenticated using (is_coordinator());
create policy archive_admin_update on public.project_archive for update to authenticated using (is_coordinator()) with check (is_coordinator());
create policy archive_admin_insert on public.project_archive for insert to authenticated with check (is_coordinator());

-- ---------------------------------------------------------------- proposal analysis

create table if not exists public.proposal_analysis (
  proposal_id uuid primary key references public.proposals (id) on delete cascade,
  group_id    uuid not null references public.groups (id) on delete cascade,
  text_hash   text not null,                       -- which version of the text was analysed
  embedding   extensions.vector(384),
  keywords    text[] not null default '{}',
  -- [{kind: 'proposal'|'archive', ref_id, score, shared: [terms]}] best first
  matches     jsonb not null default '[]'::jsonb,
  max_score   numeric not null default 0 check (max_score between 0 and 100),
  -- [{level: 'good'|'warn', text}]
  feedback    jsonb not null default '[]'::jsonb,
  analyzed_at timestamptz not null default now()
);
create index if not exists proposal_analysis_group on public.proposal_analysis (group_id);
alter table public.proposal_analysis enable row level security;
create policy analysis_read on public.proposal_analysis for select to authenticated using (can_see_group(group_id));

-- ---------------------------------------------------------------- staff expertise vectors

create table if not exists public.staff_embeddings (
  profile_id uuid primary key references public.profiles (id) on delete cascade,
  text_hash  text not null,
  keywords   text[] not null default '{}',
  embedding  extensions.vector(384) not null,
  updated_at timestamptz not null default now()
);
alter table public.staff_embeddings enable row level security;
create policy staff_embeddings_read on public.staff_embeddings for select to authenticated using (is_coordinator() or profile_id = my_profile_id());

-- ---------------------------------------------------------------- matching (called by the Edge Function)

-- Raw cosine similarity (0..1) of a vector against other groups' analysed proposals and the archive.
create or replace function public.nlp_neighbours(p_embedding extensions.vector, p_exclude_group uuid, p_k int)
returns table (kind text, ref_id uuid, similarity double precision)
language sql stable security definer set search_path = public, extensions as $$
  (select 'proposal'::text, a.proposal_id, 1 - (a.embedding <=> p_embedding)
     from proposal_analysis a join groups g on g.id = a.group_id
    where a.group_id <> p_exclude_group and a.embedding is not null and g.status <> 'dissolved'
    order by a.embedding <=> p_embedding limit p_k)
  union all
  (select 'archive'::text, r.id, 1 - (r.embedding <=> p_embedding)
     from project_archive r
    where r.embedding is not null
    order by r.embedding <=> p_embedding limit p_k)
$$;
revoke all on function public.nlp_neighbours(extensions.vector, uuid, int) from public, anon, authenticated;

-- ---------------------------------------------------------------- supervisor / jury recommendation

-- Coordinator: staff ranked for a group by expertise match with its approved (or recommended) idea,
-- with workload and conflicts. Raw similarity is 0..1; the app turns it into a percentage.
create or replace function public.recommend_staff(p_group_id uuid)
returns table (profile_id uuid, display_name text, role text, similarity double precision, supervises int, jury_on int,
               is_supervisor boolean, on_jury boolean, conflict boolean, keywords text[])
language plpgsql stable security definer set search_path = public, extensions as $$
declare g record; v extensions.vector;
begin
  if not is_coordinator() then raise exception 'Only the FYP coordinator can see recommendations'; end if;
  select * into g from groups where id = p_group_id;
  if g.id is null then raise exception 'Group not found'; end if;
  select a.embedding into v from proposal_analysis a
    where a.proposal_id = coalesce(g.approved_proposal_id,
      (select id from proposals where group_id = g.id and recommended limit 1),
      (select id from proposals where group_id = g.id order by slot limit 1));
  return query
    select p.id, p.display_name, p.role,
           case when v is null or s.embedding is null then null else 1 - (s.embedding <=> v) end,
           (select count(*)::int from groups x where x.supervisor_id = p.id and x.status = 'active'),
           (select count(*)::int from group_jury j join groups x on x.id = j.group_id where j.jury_id = p.id and x.status = 'active'),
           g.supervisor_id = p.id,
           exists (select 1 from group_jury j where j.group_id = g.id and j.jury_id = p.id),
           exists (select 1 from jury_conflicts c where c.group_id = g.id and c.jury_id = p.id and c.status in ('open', 'replaced')),
           coalesce(s.keywords, '{}')
      from profiles p left join staff_embeddings s on s.profile_id = p.id
     where p.role in ('supervisor', 'jury')
     order by 4 desc nulls last;
end $$;
revoke all on function public.recommend_staff(uuid) from public, anon;
grant execute on function public.recommend_staff(uuid) to authenticated;

-- ---------------------------------------------------------------- approval rule

-- Approving an idea whose similarity is at or above the "high" limit needs a written reason.
create or replace function public.coordinator_decide_proposals(
  p_group_id uuid, p_decision text, p_proposal_id uuid, p_comment text
) returns void language plpgsql security definer set search_path = public as $$
declare g record; p record; sim numeric;
begin
  if not is_coordinator() then raise exception 'Only the FYP coordinator can approve proposals'; end if;
  select * into g from groups where id = p_group_id for update;
  if g.id is null then raise exception 'Group not found'; end if;
  if g.status <> 'active' then raise exception 'Group % is %', g.code, g.status; end if;
  if g.proposal_status not in ('supervisor_endorsed', 'submitted') then
    raise exception 'Proposals of % are % and cannot be decided now', g.code, replace(g.proposal_status, '_', ' ');
  end if;

  if p_decision = 'approve' then
    select * into p from proposals where id = p_proposal_id and group_id = p_group_id;
    if p.id is null then raise exception 'Choose one of this group''s proposals'; end if;
    select max_score into sim from proposal_analysis where proposal_id = p.id;
    if coalesce(sim, 0) >= setting_num('similarity_high', 70) and length(trim(coalesce(p_comment, ''))) < 10 then
      raise exception 'This idea is % similar to existing work. Write why you approve it (at least 10 characters).', round(sim)::text || '%';
    end if;
    update groups set proposal_status = 'approved', approved_proposal_id = p.id where id = p_group_id;
    perform log_proposal_step(p_group_id, 'coordinator', 'approved', p_comment,
      format('Proposal %s "%s" is approved. It is now your official FYP.', p.slot, p.title));
  elsif p_decision = 'revision' then
    if coalesce(trim(p_comment), '') = '' then raise exception 'Tell the group what to change'; end if;
    update groups set proposal_status = 'revision_requested' where id = p_group_id;
    update proposals set recommended = false where group_id = p_group_id;
    perform log_proposal_step(p_group_id, 'coordinator', 'revision_requested', p_comment,
      'The FYP coordinator asked for changes to your proposals: ' || trim(p_comment));
  else
    raise exception 'Decision must be approve or revision';
  end if;
end $$;
