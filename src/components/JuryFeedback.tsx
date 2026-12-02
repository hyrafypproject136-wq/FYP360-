import { MessageSquareText } from 'lucide-react'
import type { Member, Profile } from '../lib/adminApi'
import { componentTotal, juryComponentLabel, memberTotal, type JuryEvaluation } from '../lib/juryApi'
import type { Settings } from '../lib/adminApi'
import { Panel, formatDate } from './ui'
import { StatusPill } from './kiet'

const fmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1))

/** Each jury member's rubric totals and written comments for one group (coordinator and supervisor). */
export function JuryFeedback({ evaluations, members, staff, settings }: { evaluations: JuryEvaluation[]; members: Member[]; staff: Profile[]; settings: Settings }) {
  const name = (id: string) => staff.find((p) => p.id === id)?.display_name ?? 'Jury member'
  return (
    <Panel title={<span className="flex items-center gap-2"><MessageSquareText size={18} className="text-kiet-orange" />Jury feedback</span>}>
      {evaluations.length === 0 ? (
        <p className="text-[13px] text-ink-3">No jury evaluations yet.</p>
      ) : (
        <ul className="flex flex-col gap-4">
          {evaluations.map((e) => (
            <li key={`${e.component}-${e.jury_id}`} className="rounded-xl border border-card-border p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                <div className="text-[14px] font-medium text-primary">{name(e.jury_id)} · <span className="text-ink-2 font-normal">{juryComponentLabel[e.component]}</span></div>
                {e.status === 'submitted' ? <StatusPill tone="submitted">Submitted {e.submitted_at ? formatDate(e.submitted_at) : ''}</StatusPill> : <StatusPill tone="draft">Draft</StatusPill>}
              </div>
              <div className="flex flex-wrap gap-2 mb-2">
                {members.map((m) => {
                  const sc = e.scores[m.id]
                  const t = memberTotal(sc)
                  return (
                    <span key={m.id} className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-surface text-[12px]">
                      <span className="text-ink-2">{m.full_name}</span>
                      <span className="font-semibold text-primary">{sc?.absent ? 'Absent' : t == null ? '—' : `${fmt(t)} / ${fmt(componentTotal(e.component, settings))}`}</span>
                    </span>
                  )
                })}
              </div>
              {e.comments ? <p className="text-[13px] text-ink-2 whitespace-pre-line">“{e.comments}”</p> : <p className="text-[13px] text-ink-3">No comments.</p>}
            </li>
          ))}
        </ul>
      )}
    </Panel>
  )
}
