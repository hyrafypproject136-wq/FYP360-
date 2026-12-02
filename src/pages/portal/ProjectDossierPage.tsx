import { useState, type ReactNode } from 'react'
import { useParams } from 'react-router-dom'
import { CalendarClock, Crown, Eye, FileText, Flag, FolderOpen } from 'lucide-react'
import { useAuth } from '../../auth/AuthProvider'
import { useStaffData } from '../../staff/StaffData'
import { evalStatus, openConflict, scheduleOf } from '../../staff/jury'
import { isSigned, marksConfig, phaseLabel } from '../../lib/marksApi'
import { fmtWhen, juryComponentLabel, juryComponentsFor } from '../../lib/juryApi'
import { deliverableState, dueFor, versionsOf, type Submission } from '../../lib/workflowApi'
import { Avatar, Badge, Button, EmptyState, Panel, formatDate } from '../../components/ui'
import { ActionLink, BackLink, ProgressBar, StatusPill } from '../../components/kiet'
import { ConflictDialog } from '../../components/ConflictDialog'
import { FilePreview } from '../../components/FilePreview'
import { StateBadge } from '../../workflow/shared'
import { JuryFeedback } from '../../components/JuryFeedback'

function Section({ letter, title, sub, children, action }: { letter: string; title: string; sub: string; children: ReactNode; action?: ReactNode }) {
  return (
    <section className="bg-card rounded-[20px] p-6 shadow-sm border border-card-border">
      <div className="flex items-start justify-between gap-4 mb-5">
        <div className="flex items-start gap-4 min-w-0">
          <span className="w-10 h-10 rounded-xl bg-kiet-navy grid place-items-center text-white text-[18px] font-semibold shrink-0">{letter}</span>
          <div className="min-w-0">
            <h2 className="text-[18px] text-primary font-medium leading-tight">{title}</h2>
            <p className="text-[13px] text-ink-3 mt-0.5">{sub}</p>
          </div>
        </div>
        {action}
      </div>
      {children}
    </section>
  )
}

const Tile = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="bg-surface p-4 rounded-xl min-w-0">
    <span className="text-[12px] text-ink-3 block mb-1">{label}</span>
    <span className="text-[13px] text-primary font-semibold break-words">{children}</span>
  </div>
)

export default function ProjectDossierPage() {
  const { groupId } = useParams()
  const { user } = useAuth()
  const { data, reload, toast } = useStaffData()
  const me = user?.profileId
  const phase = marksConfig(data.settings).currentPhase
  const [conflictOpen, setConflictOpen] = useState(false)
  const [preview, setPreview] = useState<{ s: Submission; title: string } | null>(null)

  const group = data.groups.find((g) => g.id === groupId && (g.supervisor_id === me || data.jury.some((j) => j.group_id === g.id && j.jury_id === me)))
  if (!group) {
    return (
      <>
        <BackLink to="/staff/projects">Assigned projects</BackLink>
        <Panel><EmptyState icon={FolderOpen} title="Project not found">It may have been moved to another jury.</EmptyState></Panel>
      </>
    )
  }

  const isJury = data.jury.some((j) => j.group_id === group.id && j.jury_id === me)
  const members = data.members.filter((m) => m.group_id === group.id).sort((a, b) => Number(b.is_lead) - Number(a.is_lead))
  const official = data.proposals.find((p) => p.id === group.approved_proposal_id)
  const supervisor = data.staff.find((p) => p.id === group.supervisor_id)
  const slot = scheduleOf(data, group.id, phase)
  const conflict = openConflict(data, group.id, me)
  const deliverables = data.work.deliverables.filter((d) => d.phase === phase)
  const approved = deliverables.filter((d) => deliverableState(data.work, d, group.id) === 'approved').length
  const missed = deliverables.filter((d) => deliverableState(data.work, d, group.id) === 'missed').length
  const due = deliverables.filter((d) => new Date(dueFor(data.work, d, group.id)).getTime() < Date.now()).length
  const onTime = due ? Math.round(((due - missed) / due) * 100) : 100
  const comps = juryComponentsFor[phase]
  const statuses = comps.map((c) => evalStatus(data, group.id, c, me))
  const headline = conflict ? 'conflict' : statuses.every((s) => s === 'submitted') ? 'submitted' : statuses.some((s) => s !== 'not_started') ? 'draft' : 'not_started'

  return (
    <div className="max-w-[1000px] mx-auto">
      <BackLink to={isJury ? '/staff/projects' : '/staff/groups'}>{isJury ? 'Assigned projects' : 'My groups'}</BackLink>

      <header className="mb-8 flex flex-col gap-2">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="eyebrow text-kiet-orange tracking-widest">Project dossier</span>
          <span className="w-1.5 h-1.5 rounded-full bg-card-border" />
          <span className="text-[12px] text-ink-3">{group.code} · {group.name}</span>
        </div>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mt-1">
          <h1 className="text-[30px] sm:text-[34px] text-primary font-light tracking-tight leading-tight">{official?.title || group.name}</h1>
          {isJury && (
            <span className="shrink-0">
              {headline === 'conflict' && <StatusPill tone="conflict">Conflict declared</StatusPill>}
              {headline === 'submitted' && <StatusPill tone="submitted">Evaluation submitted</StatusPill>}
              {headline === 'draft' && <StatusPill tone="draft">Evaluation in progress</StatusPill>}
              {headline === 'not_started' && <StatusPill tone="draft">Awaiting evaluation</StatusPill>}
            </span>
          )}
        </div>
      </header>

      <div className="flex flex-col gap-6">
        <Section letter="A" title="Project overview" sub="Registration details from the FYP office.">
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
            <Tile label="Project ID">{group.code}</Tile>
            <Tile label="Project type">{official?.project_type || '—'}</Tile>
            <Tile label="Domain">{official?.domain || '—'}</Tile>
            <Tile label="Supervisor">{supervisor?.display_name || 'Not assigned'}</Tile>
            <Tile label="Phase"><span className="inline-flex px-2 py-0.5 rounded bg-kiet-cyan-soft text-primary text-[12px]">{phaseLabel[phase]}</span></Tile>
          </div>
          <div className="mt-4 flex items-center gap-2 text-[13px] text-ink-2">
            <CalendarClock size={16} className="text-accent" />
            {slot ? <>Evaluation: <strong className="text-primary font-semibold">{fmtWhen(slot.starts_at)}</strong>{slot.venue && <> · {slot.venue}</>}</> : 'Evaluation date not set yet.'}
          </div>
        </Section>

        <Section letter="B" title="Approved proposal" sub="The idea the FYP coordinator approved for this group.">
          {official ? (
            <>
              <div className="bg-surface rounded-xl p-5 mb-5">
                <p className="text-[15px] text-ink leading-relaxed whitespace-pre-line">{official.summary}</p>
              </div>
              <div className="grid md:grid-cols-2 gap-5 mb-5 text-[14px]">
                <div><div className="eyebrow text-[11px] text-ink-3 mb-2">Objectives</div><p className="text-ink-2 whitespace-pre-line">{official.objectives}</p></div>
                <div><div className="eyebrow text-[11px] text-ink-3 mb-2">Expected outcomes</div><p className="text-ink-2 whitespace-pre-line">{official.outcomes}</p></div>
              </div>
              <div className="eyebrow text-[11px] text-ink-3 mb-3">Technology stack</div>
              <div className="flex flex-wrap gap-2">
                {official.tech_stack.map((t) => <span key={t} className="inline-flex items-center px-3 py-1.5 rounded-lg bg-kiet-cyan-soft text-primary text-[13px] font-medium border border-kiet-cyan/30">{t}</span>)}
              </div>
              {official.apis && <p className="mt-4 text-[13px] text-ink-2"><span className="font-semibold text-primary">APIs used: </span>{official.apis}</p>}
            </>
          ) : (
            <p className="text-[14px] text-ink-3">No proposal has been approved for this group yet.</p>
          )}
        </Section>

        <Section letter="C" title="Project team" sub={`${members.length} student${members.length === 1 ? '' : 's'} registered in this group.`}>
          <ul className="grid sm:grid-cols-2 gap-3">
            {members.map((m) => (
              <li key={m.id} className="flex items-center gap-3 rounded-xl border border-card-border p-3">
                <Avatar name={m.full_name} size={40} />
                <div className="min-w-0 flex-1">
                  <div className="text-[14px] font-medium text-primary flex items-center gap-1.5 truncate">{m.full_name}{m.is_lead && <Crown size={14} className="text-kiet-orange" aria-label="Group lead" />}</div>
                  <div className="text-[12px] text-ink-3 font-mono">{m.student_id}</div>
                </div>
                {m.is_lead && <Badge tone="orange">Lead</Badge>}
              </li>
            ))}
          </ul>
        </Section>

        <Section letter="D" title="Progress & milestones" sub={`${phaseLabel[phase]} deliverables and how the group is keeping up.`}>
          <div className="grid sm:grid-cols-2 gap-5 mb-6">
            <div className="rounded-xl bg-surface p-4">
              <div className="flex items-center justify-between mb-2 text-[13px]"><span className="text-ink-3">Approved deliverables</span><span className="font-semibold text-primary">{deliverables.length ? Math.round((approved / deliverables.length) * 100) : 0}%</span></div>
              <ProgressBar value={deliverables.length ? (approved / deliverables.length) * 100 : 0} label="Approved deliverables" />
            </div>
            <div className="rounded-xl bg-surface p-4">
              <div className="flex items-center justify-between mb-2 text-[13px]"><span className="text-ink-3">On-time record</span><span className="font-semibold text-primary">{onTime}%</span></div>
              <ProgressBar value={onTime} tone="cyan" label="On-time record" />
            </div>
          </div>
          <div className="flex items-center justify-between text-[13px] mb-3">
            <span className="text-ink-3">Supervisor declaration ({phaseLabel[phase]})</span>
            {isSigned(data.marks, group.id, phase) ? <Badge tone="green">Signed</Badge> : <Badge tone="amber">Not signed yet</Badge>}
          </div>
          {deliverables.length === 0 ? (
            <p className="text-[14px] text-ink-3">No deliverables set for {phaseLabel[phase]} yet.</p>
          ) : (
            <ol className="flex flex-col divide-y divide-card-border">
              {deliverables.map((d, i) => (
                <li key={d.id} className="py-3 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-7 h-7 rounded-full bg-surface text-ink-2 text-[12px] font-semibold grid place-items-center shrink-0">{i + 1}</span>
                    <div className="min-w-0">
                      <div className="text-[14px] font-medium text-primary truncate">{d.title}</div>
                      <div className="text-[12px] text-ink-3">Due {formatDate(dueFor(data.work, d, group.id))}</div>
                    </div>
                  </div>
                  <StateBadge state={deliverableState(data.work, d, group.id)} />
                </li>
              ))}
            </ol>
          )}
        </Section>

        <Section letter="E" title="Project documents" sub="Latest uploaded version of each deliverable.">
          {data.work.deliverables.every((d) => versionsOf(data.work, d, group.id).length === 0) ? (
            <p className="text-[14px] text-ink-3">The group has not uploaded anything yet.</p>
          ) : (
            <ul className="grid sm:grid-cols-2 gap-3">
              {data.work.deliverables.map((d) => {
                const last = versionsOf(data.work, d, group.id)[0]
                if (!last) return null
                return (
                  <li key={d.id}>
                    <button type="button" onClick={() => setPreview({ s: last, title: d.title })} className="w-full text-left flex items-center gap-3 rounded-xl border border-card-border p-3.5 hover:border-kiet-cyan/50 hover:bg-surface transition-colors cursor-pointer">
                      <span className="w-10 h-10 rounded-lg bg-bad-soft text-bad grid place-items-center shrink-0"><FileText size={19} /></span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-[14px] font-medium text-primary truncate">{d.title}</span>
                        <span className="block text-[12px] text-ink-3 truncate">{last.file_name} · v{last.version} · {phaseLabel[d.phase]}</span>
                      </span>
                      <Eye size={17} className="text-ink-3 shrink-0" />
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </Section>

        {group.supervisor_id === me && (
          <JuryFeedback
            evaluations={data.panel.evaluations.filter((e) => e.group_id === group.id && e.status === 'submitted' && comps.includes(e.component))}
            members={members}
            staff={data.staff}
            settings={data.settings}
          />
        )}

        {isJury && (
          <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-3 pt-2 pb-6">
            {conflict ? (
              <span className="text-[13px] text-bad">You declared a conflict: {conflict.reason}. Waiting for the coordinator.</span>
            ) : (
              <Button variant="ghost" icon={Flag} onClick={() => setConflictOpen(true)} className="!text-bad hover:!bg-bad-soft">Declare conflict of interest</Button>
            )}
            {!conflict && (
              <div className="flex flex-wrap gap-3 justify-end">
                {comps.map((c, i) => (
                  <ActionLink key={c} to={`/staff/projects/${group.id}/evaluate/${c}`} size="sm" variant={i === comps.length - 1 || statuses[i] !== 'submitted' ? 'navy' : 'text'}>
                    {statuses[i] === 'submitted' ? `View ${juryComponentLabel[c]}` : `${statuses[i] === 'draft' ? 'Continue' : 'Start'}: ${juryComponentLabel[c]}`}
                  </ActionLink>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {conflictOpen && (
        <ConflictDialog
          groupId={group.id}
          groupLabel={`${group.code} · ${official?.title || group.name}`}
          onClose={() => setConflictOpen(false)}
          onDone={async () => {
            setConflictOpen(false)
            await reload()
            toast('Conflict declared. The FYP coordinator has been told.')
          }}
        />
      )}
      {preview && <FilePreview file={preview.s} title={preview.title} onClose={() => setPreview(null)} />}
    </div>
  )
}
