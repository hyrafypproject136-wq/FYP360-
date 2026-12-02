import { supabase } from './supabase'
import type { Settings } from './adminApi'
import type { Phase } from './marksApi'

// ---------- types

export type JuryComponent = 'proposal' | 'fyp1_internal' | 'fyp2_internal'
export type CriterionId = 'clarity' | 'scope' | 'technical' | 'questions'

/** One student's rubric scores from one jury member. */
export type MemberScores = Partial<Record<CriterionId, number>> & { absent?: boolean }

export interface JuryEvaluation {
  group_id: string
  component: JuryComponent
  jury_id: string
  status: 'draft' | 'submitted'
  scores: Record<string, MemberScores>
  comments: string
  updated_at: string
  submitted_at: string | null
}

export interface JuryConflict {
  id: string
  group_id: string
  jury_id: string
  reason: string
  remarks: string | null
  status: 'open' | 'replaced' | 'dismissed'
  resolution: string | null
  resolved_by: string | null
  resolved_at: string | null
  created_at: string
}

export interface ScheduleSlot {
  group_id: string
  phase: Phase
  starts_at: string
  venue: string
  updated_at: string
}

export interface JuryData {
  evaluations: JuryEvaluation[]
  conflicts: JuryConflict[]
  schedule: ScheduleSlot[]
}

const check = <T,>(res: { data: T | null; error: { message: string } | null }): T => {
  if (res.error) throw new Error(res.error.message)
  return res.data as T
}

/** Evaluations, conflicts and schedule the signed-in user may see (security rules filter them). */
export async function loadJuryData(): Promise<JuryData> {
  const [evaluations, conflicts, schedule] = await Promise.all([
    supabase.from('jury_evaluations').select('*'),
    supabase.from('jury_conflicts').select('*').order('created_at', { ascending: false }),
    supabase.from('evaluation_schedule').select('*').order('starts_at'),
  ])
  return { evaluations: check(evaluations), conflicts: check(conflicts), schedule: check(schedule) }
}

/** The signed-in group's evaluation dates only. */
export async function loadSchedule(): Promise<ScheduleSlot[]> {
  return check(await supabase.from('evaluation_schedule').select('*').order('starts_at'))
}

// ---------- rubric

export const CRITERIA: { id: CriterionId; title: string; share: number; description: string }[] = [
  { id: 'clarity', title: 'Clarity of presentation', share: 0.3, description: 'Structure and clarity of slides, confidence, timing and professional delivery.' },
  { id: 'scope', title: 'Problem and scope definition', share: 0.2, description: 'Clear statement of the problem, why it matters, and a realistic, bounded scope.' },
  { id: 'technical', title: 'Technical understanding', share: 0.3, description: 'Understanding of the design, technologies, data, feasibility and engineering trade-offs.' },
  { id: 'questions', title: 'Response to questions', share: 0.2, description: 'Defends the method clearly under questioning; every member takes part.' },
]

export const juryComponentLabel: Record<JuryComponent, string> = {
  proposal: 'Proposal defence',
  fyp1_internal: 'FYP-1 internal evaluation',
  fyp2_internal: 'FYP-2 internal evaluation',
}

export const juryComponentsFor: Record<Phase, JuryComponent[]> = { fyp1: ['proposal', 'fyp1_internal'], fyp2: ['fyp2_internal'] }

/** Total marks of a jury component, from the admin's weights. */
export function componentTotal(c: JuryComponent, s: Settings) {
  const n = (k: string, d: number) => {
    const v = Number(s[k])
    return Number.isFinite(v) && v > 0 ? v : d
  }
  return c === 'proposal' ? n('fyp1_weight_proposal', 10) : c === 'fyp1_internal' ? n('fyp1_weight_internal', 60) : n('fyp2_weight_internal', 30)
}

/** Criterion maximum, rounded like the database (one decimal). */
export const criterionMax = (c: JuryComponent, id: CriterionId, s: Settings) =>
  Math.round(componentTotal(c, s) * CRITERIA.find((x) => x.id === id)!.share * 10) / 10

export function memberTotal(sc: MemberScores | undefined) {
  if (!sc || sc.absent) return null
  const vals = CRITERIA.map((c) => sc[c.id])
  if (vals.every((v) => v == null)) return null
  return Math.round(vals.reduce<number>((a, v) => a + (v ?? 0), 0) * 10) / 10
}

export const isComplete = (sc: MemberScores | undefined) => !!sc && (!!sc.absent || CRITERIA.every((c) => sc[c.id] != null))

// ---------- actions

export async function saveJuryEvaluation(groupId: string, component: JuryComponent, scores: Record<string, MemberScores>, comments: string, submit: boolean) {
  check(await supabase.rpc('save_jury_evaluation', { p_group_id: groupId, p_component: component, p_scores: scores, p_comments: comments, p_submit: submit }))
}

export async function declareConflict(groupId: string, reason: string, remarks: string) {
  check(await supabase.rpc('declare_conflict', { p_group_id: groupId, p_reason: reason, p_remarks: remarks }))
}

export async function resolveConflict(id: string, action: 'replace' | 'dismiss', note: string) {
  check(await supabase.rpc('resolve_conflict', { p_id: id, p_action: action, p_note: note }))
}

export async function setSchedule(groupId: string, phase: Phase, startsAt: string | null, venue: string) {
  if (startsAt) check(await supabase.from('evaluation_schedule').upsert({ group_id: groupId, phase, starts_at: startsAt, venue: venue.trim(), updated_at: new Date().toISOString() }))
  else check(await supabase.from('evaluation_schedule').delete().eq('group_id', groupId).eq('phase', phase))
}

export async function updateMyProfile(p: { name: string; email: string; phone: string; department: string; expertise: string[] }) {
  check(await supabase.rpc('update_my_profile', { p_name: p.name, p_email: p.email, p_phone: p.phone, p_department: p.department, p_expertise: p.expertise }))
}

export const CONFLICT_REASONS = [
  'Supervisory relationship with a student or co-author',
  'Close relative or personal relationship',
  'Shared research grant, patent or publication',
  'Schedule clash on the evaluation date',
  'Other (explain below)',
]

export const fmtWhen = (iso: string) =>
  new Date(iso).toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
