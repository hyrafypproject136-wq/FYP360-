import type { Group, Member, Settings } from './adminApi'
import { absencesIn, isSigned, marksConfig, type MarksData } from './marksApi'
import { deliverableState, dueFor, versionsOf, type WorkflowData } from './workflowApi'
import type { ScheduleSlot } from './juryApi'

export type RiskLevel = 'low' | 'medium' | 'high'

export interface Risk {
  score: number
  level: RiskLevel
  /** Plain-English reasons, worst first. */
  reasons: { text: string; points: number }[]
}

const DAY = 86_400_000

/**
 * Early-warning score for a group from real signals (absences, missed or late work,
 * proposal delays, no recent meetings, unsigned declaration before the evaluation).
 * 0–24 low, 25–49 medium, 50+ high.
 */
export function groupRisk(
  g: Group,
  members: Member[],
  marks: MarksData,
  work: WorkflowData,
  settings: Settings,
  schedule: ScheduleSlot[],
  now = Date.now(),
): Risk {
  const cfg = marksConfig(settings)
  const phase = cfg.currentPhase
  const reasons: Risk['reasons'] = []
  const add = (points: number, text: string) => reasons.push({ points, text })

  // 1. Absences
  for (const m of members) {
    const n = absencesIn(marks, m.id, phase)
    if (n > cfg.absenceLimit) add(35, `${m.full_name} has missed ${n} meetings (limit ${cfg.absenceLimit}).`)
    else if (n === cfg.absenceLimit && n > 0) add(20, `${m.full_name} has used all ${n} allowed absences.`)
    else if (n === cfg.absenceLimit - 1 && n > 0) add(8, `${m.full_name} has missed ${n} meeting${n === 1 ? '' : 's'}.`)
  }
  const sessions = marks.sessions.filter((s) => s.group_id === g.id && s.phase === phase)
  const wholeAbsent = sessions.filter((s) => {
    const rows = marks.attendance.filter((a) => a.session_id === s.id)
    return rows.length > 0 && rows.every((a) => a.status === 'absent')
  }).length
  if (wholeAbsent) add(20, `The whole group missed ${wholeAbsent} meeting${wholeAbsent === 1 ? '' : 's'}.`)

  // 2. Meetings stopped
  const last = sessions.map((s) => new Date(s.held_on).getTime()).sort((a, b) => b - a)[0]
  const age = (now - new Date(g.created_at).getTime()) / DAY
  if (g.supervisor_id && age > 21) {
    if (!last) add(15, 'No meeting has been recorded yet.')
    else if ((now - last) / DAY > 21) add(15, `No meeting for ${Math.floor((now - last) / DAY)} days.`)
  }

  // 3. Deliverables
  let missed = 0, soon = 0
  for (const d of work.deliverables.filter((x) => x.phase === phase)) {
    const st = deliverableState(work, d, g.id)
    const due = new Date(dueFor(work, d, g.id)).getTime()
    if (st === 'missed') {
      missed++
      if (missed <= 2) add(25, `Missed the deadline for “${d.title}”.`)
    } else if (st === 'open' && due > now && due - now < 3 * DAY) {
      soon++
      if (soon <= 2) add(8, `“${d.title}” is due in ${Math.max(1, Math.ceil((due - now) / DAY))} day(s) and not uploaded.`)
    } else if (st === 'changes_requested') {
      const reviewed = versionsOf(work, d, g.id)[0]?.reviewed_at
      if (reviewed && (now - new Date(reviewed).getTime()) / DAY > 7) add(10, `Requested changes to “${d.title}” not uploaded for over a week.`)
    }
  }

  // 4. Proposal delay
  if (g.proposal_status !== 'approved' && age > 21) add(g.proposal_status === 'revision_requested' ? 25 : 18, `Proposal not approved after ${Math.floor(age)} days (${g.proposal_status.replace(/_/g, ' ')}).`)

  // 5. Evaluation soon without a signed declaration
  const slot = schedule.find((s) => s.group_id === g.id && s.phase === phase)
  if (slot) {
    const until = (new Date(slot.starts_at).getTime() - now) / DAY
    if (until >= 0 && until <= 7 && !isSigned(marks, g.id, phase)) add(10, `Evaluation in ${Math.ceil(until)} day(s) but the supervisor has not signed the declaration.`)
  }

  reasons.sort((a, b) => b.points - a.points)
  const score = Math.min(100, reasons.reduce((s, r) => s + r.points, 0))
  return { score, level: score >= 50 ? 'high' : score >= 25 ? 'medium' : 'low', reasons }
}

export const riskLabel: Record<RiskLevel, string> = { low: 'Low risk', medium: 'Medium risk', high: 'High risk' }
