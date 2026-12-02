import type { Group } from '../lib/adminApi'
import type { Phase } from '../lib/marksApi'
import { juryComponentsFor, type JuryComponent, type JuryEvaluation } from '../lib/juryApi'
import type { StaffData } from './StaffData'

export type EvalStatus = 'submitted' | 'draft' | 'not_started' | 'conflict'

/** Groups this staff member sits on the jury of. */
export const juryGroups = (d: StaffData, me: string | null | undefined): Group[] =>
  me ? d.groups.filter((g) => d.jury.some((j) => j.group_id === g.id && j.jury_id === me)) : []

export const myEvaluation = (d: StaffData, groupId: string, c: JuryComponent, me: string | null | undefined): JuryEvaluation | undefined =>
  d.panel.evaluations.find((e) => e.group_id === groupId && e.component === c && e.jury_id === me)

export const openConflict = (d: StaffData, groupId: string, me: string | null | undefined) =>
  d.panel.conflicts.find((c) => c.group_id === groupId && c.jury_id === me && c.status === 'open')

export function evalStatus(d: StaffData, groupId: string, c: JuryComponent, me: string | null | undefined): EvalStatus {
  if (openConflict(d, groupId, me)) return 'conflict'
  const e = myEvaluation(d, groupId, c, me)
  return e ? (e.status === 'submitted' ? 'submitted' : 'draft') : 'not_started'
}

/** The evaluation to do next for a group in a phase: the first one not submitted (or the last one when all are done). */
export function nextComponent(d: StaffData, groupId: string, phase: Phase, me: string | null | undefined): JuryComponent {
  const list = juryComponentsFor[phase]
  return list.find((c) => evalStatus(d, groupId, c, me) !== 'submitted') ?? list[list.length - 1]
}

/** Lead's name, or the first member. */
export const leadOf = (d: Pick<StaffData, 'members'>, groupId: string) => {
  const ms = d.members.filter((m) => m.group_id === groupId)
  return (ms.find((m) => m.is_lead) ?? ms[0])?.full_name ?? '—'
}

export const scheduleOf = (d: StaffData, groupId: string, phase: Phase) => d.panel.schedule.find((s) => s.group_id === groupId && s.phase === phase)
