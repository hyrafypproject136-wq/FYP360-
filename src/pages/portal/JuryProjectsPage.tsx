import { Link } from 'react-router-dom'
import { Ban, CalendarClock, FolderOpen, Info, Lock, ShieldAlert } from 'lucide-react'
import { useAuth } from '../../auth/AuthProvider'
import { useStaffData } from '../../staff/StaffData'
import { evalStatus, juryGroups, leadOf, nextComponent, openConflict, scheduleOf } from '../../staff/jury'
import { marksConfig, phaseLabel } from '../../lib/marksApi'
import { fmtWhen, juryComponentLabel } from '../../lib/juryApi'
import { EmptyState, Panel } from '../../components/ui'
import { ActionLink } from '../../components/kiet'
import { PageHeader } from '../../layouts/WindowFrame'

export default function JuryProjectsPage() {
  const { user } = useAuth()
  const { data } = useStaffData()
  const me = user?.profileId
  const phase = marksConfig(data.settings).currentPhase
  const groups = juryGroups(data, me)
  const excused = groups.filter((g) => openConflict(data, g.id, me)).length

  return (
    <div className="flex flex-col">
      <PageHeader
        eyebrow="Assigned projects"
        title="Assigned Projects"
        subtitle="Projects allocated to you by the KIET FYP Coordinator."
        actions={
          <div className="flex items-center gap-2 bg-card px-4 py-2.5 rounded-xl shadow-xs border border-card-border text-[12px] text-ink-3">
            <span className="w-2 h-2 rounded-full bg-kiet-orange" /> Active: <span className="font-semibold text-primary">{groups.length - excused}</span>
            <span className="w-px h-4 bg-card-border mx-2" />
            <span className="w-2 h-2 rounded-full bg-ink-3/40" /> Excused: <span className="font-semibold text-primary">{excused}</span>
          </div>
        }
      />

      <div className="bg-kiet-cyan-soft/60 rounded-2xl p-4 mb-6 flex items-center gap-3.5 border border-kiet-cyan/30">
        <span className="w-9 h-9 rounded-lg bg-kiet-cyan/15 grid place-items-center text-accent shrink-0"><CalendarClock size={19} /></span>
        <div className="min-w-0">
          <div className="text-[13px] font-semibold text-kiet-navy">{phaseLabel[phase]} evaluations</div>
          <p className="text-[13px] text-ink-2">Each student gets the rubric marks you give. When several jury members evaluate a group, each student gets the average of their marks.</p>
        </div>
      </div>

      {groups.length === 0 ? (
        <Panel><EmptyState icon={FolderOpen} title="No projects assigned yet">The FYP coordinator adds you to a group's jury from the Groups page.</EmptyState></Panel>
      ) : (
        <div className="flex flex-col gap-5">
          {groups.map((g, i) => {
            const c = nextComponent(data, g.id, phase, me)
            const s = evalStatus(data, g.id, c, me)
            const official = data.proposals.find((p) => p.id === g.approved_proposal_id)
            const slot = scheduleOf(data, g.id, phase)
            const title = official?.title || g.name
            if (s === 'conflict') {
              const conflict = openConflict(data, g.id, me)
              return (
                <article key={g.id} className="bg-surface rounded-[20px] p-6 lg:p-7 border border-card-border">
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
                    <div className="flex items-start gap-5 min-w-0">
                      <span className="w-12 h-12 rounded-2xl bg-surface-2 text-ink-3 grid place-items-center shrink-0"><Lock size={22} /></span>
                      <div className="min-w-0">
                        <div className="eyebrow text-[11px] text-ink-3 mb-1">{g.code} · {juryComponentLabel[c]}</div>
                        <h2 className="text-[18px] font-semibold text-ink-3 truncate mb-3">{title}</h2>
                        <div className="inline-flex items-center gap-2 text-bad bg-bad-soft px-3 py-1.5 rounded-lg border border-bad/20 text-[12px] font-medium">
                          <ShieldAlert size={15} /> Conflict declared ({conflict?.reason}). Coordinator notified.
                        </div>
                      </div>
                    </div>
                    <span className="h-11 px-5 rounded-[14px] bg-surface-2 text-ink-3 text-[13px] font-medium inline-flex items-center gap-2 self-end lg:self-center shrink-0">
                      <Ban size={17} /> Excused from jury
                    </span>
                  </div>
                </article>
              )
            }
            return (
              <article key={g.id} className="bg-card rounded-[20px] p-6 lg:p-7 shadow-sm hover:shadow-md transition-shadow border border-card-border">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
                  <div className="flex items-start gap-5 min-w-0">
                    <span className="w-12 h-12 rounded-2xl bg-kiet-navy text-white grid place-items-center text-[18px] font-semibold shrink-0 shadow-xs">{i + 1}</span>
                    <div className="min-w-0">
                      <div className="eyebrow text-[11px] text-ink-3 mb-1">{g.code} · {juryComponentLabel[c]}</div>
                      <Link to={`/staff/projects/${g.id}`} className="block text-[18px] font-semibold text-primary hover:text-kiet-orange transition-colors truncate mb-3">{title}</Link>
                      <div className="flex flex-wrap items-center gap-2.5 text-[12px]">
                        {official?.domain && <span className="inline-flex items-center px-3 py-1 rounded-lg bg-kiet-cyan-soft text-primary font-medium">{official.domain}</span>}
                        {s === 'submitted' && <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-good-soft text-good font-medium"><span className="w-1.5 h-1.5 rounded-full bg-good" />Submitted</span>}
                        {s === 'draft' && <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-warn-soft text-warn font-medium"><span className="w-1.5 h-1.5 rounded-full bg-warn" />Draft saved</span>}
                        {s === 'not_started' && <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-surface text-ink-2 font-medium"><span className="w-1.5 h-1.5 rounded-full bg-ink-3/50" />Pending evaluation</span>}
                        <span className="text-ink-3">Lead: {leadOf(data, g.id)}</span>
                        <span className="inline-flex items-center gap-1.5 text-ink-3"><CalendarClock size={15} />{slot ? `${fmtWhen(slot.starts_at)}${slot.venue ? ` · ${slot.venue}` : ''}` : 'Date not set'}</span>
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 self-end lg:self-center shrink-0">
                    <Link to={`/staff/projects/${g.id}`} className="h-11 px-5 rounded-[14px] bg-white hover:bg-surface text-primary text-[13px] font-medium transition-colors shadow-xs border border-card-border inline-flex items-center">View project</Link>
                    <ActionLink to={`/staff/projects/${g.id}/evaluate/${c}`} size="sm">{s === 'submitted' ? 'View evaluation' : s === 'draft' ? 'Continue' : 'Evaluate'}</ActionLink>
                  </div>
                </div>
              </article>
            )
          })}
        </div>
      )}

      <div className="mt-8 pt-4 flex flex-col sm:flex-row sm:items-center justify-between text-ink-3 text-[12px] gap-2 border-t border-card-border">
        <span className="flex items-center gap-2"><Info size={16} className="text-accent" />You can change a submitted evaluation until the coordinator publishes {phaseLabel[phase]} results.</span>
        <span>{data.settings.department_name || 'KIET'}</span>
      </div>
    </div>
  )
}
