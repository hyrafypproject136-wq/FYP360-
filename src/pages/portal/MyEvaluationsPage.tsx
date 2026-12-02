import { Link } from 'react-router-dom'
import { CheckCircle2, FileCheck2, Lock, PencilLine, Send } from 'lucide-react'
import { useAuth } from '../../auth/AuthProvider'
import { useStaffData } from '../../staff/StaffData'
import { componentPhase, marksConfig, phaseLabel } from '../../lib/marksApi'
import { componentTotal, juryComponentLabel, memberTotal } from '../../lib/juryApi'
import { EmptyState, Panel, formatDate } from '../../components/ui'
import { StatTile, StatusPill } from '../../components/kiet'
import { PageHeader } from '../../layouts/WindowFrame'

const fmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1))

export default function MyEvaluationsPage() {
  const { user } = useAuth()
  const { data } = useStaffData()
  const me = user?.profileId
  const cfg = marksConfig(data.settings)
  const mine = data.panel.evaluations
    .filter((e) => e.jury_id === me && data.groups.some((g) => g.id === e.group_id))
    .sort((a, b) => (b.submitted_at ?? b.updated_at).localeCompare(a.submitted_at ?? a.updated_at))
  const submitted = mine.filter((e) => e.status === 'submitted')
  const published = submitted.filter((e) => cfg.published[componentPhase(e.component)])

  return (
    <div className="max-w-[1000px] mx-auto">
      <PageHeader eyebrow="My evaluations" title="My Evaluations" subtitle="Marks and feedback you have given as a jury member." />

      <div className="w-full bg-kiet-cyan-soft/60 rounded-[20px] p-4 flex items-center justify-between gap-3 mb-6 border border-kiet-cyan/30">
        <div className="flex items-center gap-3">
          <span className="w-9 h-9 rounded-lg bg-kiet-cyan/15 grid place-items-center text-accent shrink-0"><Lock size={18} /></span>
          <span className="text-[14px] text-primary font-medium">Students see marks only after the FYP coordinator publishes results.</span>
        </div>
        <span className="hidden sm:inline text-[12px] eyebrow bg-card text-kiet-orange border border-card-border px-3 py-1 rounded-full">Confidential</span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
        <StatTile label="Submitted" value={submitted.length} icon={Send} tone="navy" />
        <StatTile label="Drafts" value={mine.length - submitted.length} valueTone={mine.length - submitted.length ? 'warn' : undefined} icon={PencilLine} tone="amber" to="/staff/projects" />
        <StatTile label="Published" value={published.length} icon={CheckCircle2} tone="green" />
      </div>

      {mine.length === 0 ? (
        <Panel><EmptyState icon={FileCheck2} title="No evaluations yet">Open Assigned projects to start one.</EmptyState></Panel>
      ) : (
        <Panel padded={false}>
          <div className="overflow-x-auto custom-scroll">
            <table className="w-full text-[13px] min-w-[680px]">
              <thead>
                <tr className="text-left text-ink-3 border-b border-card-border">
                  <th className="font-medium px-6 py-3.5">Project</th>
                  <th className="font-medium px-3 py-3.5">Evaluation</th>
                  <th className="font-medium px-3 py-3.5">Average given</th>
                  <th className="font-medium px-3 py-3.5">Date</th>
                  <th className="font-medium px-3 py-3.5">Status</th>
                  <th className="px-6 py-3.5"><span className="sr-only">Open</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-card-border">
                {mine.map((e) => {
                  const g = data.groups.find((x) => x.id === e.group_id)!
                  const title = data.proposals.find((p) => p.id === g.approved_proposal_id)?.title || g.name
                  const totals = Object.values(e.scores).map(memberTotal).filter((t): t is number => t != null)
                  const avg = totals.length ? totals.reduce((a, b) => a + b, 0) / totals.length : null
                  const isPublished = cfg.published[componentPhase(e.component)]
                  return (
                    <tr key={`${e.group_id}-${e.component}`} className="hover:bg-surface/60">
                      <td className="px-6 py-4">
                        <div className="font-medium text-primary truncate max-w-[260px]">{title}</div>
                        <div className="text-[12px] text-ink-3">{g.code}</div>
                      </td>
                      <td className="px-3 py-4 text-ink-2">{juryComponentLabel[e.component]}<div className="text-[12px] text-ink-3">{phaseLabel[componentPhase(e.component)]}</div></td>
                      <td className="px-3 py-4 font-semibold text-primary whitespace-nowrap">{avg == null ? '—' : `${fmt(Math.round(avg * 10) / 10)} / ${fmt(componentTotal(e.component, data.settings))}`}</td>
                      <td className="px-3 py-4 text-ink-3 whitespace-nowrap">{formatDate(e.submitted_at ?? e.updated_at)}</td>
                      <td className="px-3 py-4">
                        {e.status === 'draft' ? <StatusPill tone="draft">Draft</StatusPill> : isPublished ? <StatusPill tone="submitted">Published</StatusPill> : <StatusPill tone="info">Submitted · not published</StatusPill>}
                      </td>
                      <td className="px-6 py-4 text-right">
                        <Link to={`/staff/projects/${e.group_id}/evaluate/${e.component}`} className="text-[13px] font-medium text-kiet-navy hover:text-kiet-orange">{e.status === 'draft' ? 'Continue' : 'View'}</Link>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </Panel>
      )}
    </div>
  )
}
