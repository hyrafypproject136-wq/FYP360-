import { Link } from 'react-router-dom'
import { CalendarClock, CheckCircle2, ClipboardCheck, FolderOpen, Hourglass, Info, Megaphone, UsersRound } from 'lucide-react'
import { useAuth } from '../../auth/AuthProvider'
import { useStaffData } from '../../staff/StaffData'
import { evalStatus, juryGroups, leadOf, nextComponent, scheduleOf } from '../../staff/jury'
import { marksConfig, phaseLabel } from '../../lib/marksApi'
import { fmtWhen, juryComponentLabel, juryComponentsFor } from '../../lib/juryApi'
import { versionsOf } from '../../lib/workflowApi'
import { EmptyState, Panel, formatDate } from '../../components/ui'
import { ActionLink, InfoBanner, NavyCard, ProgressBar, StatText, StatTile, StatusPill, greeting } from '../../components/kiet'
import { ProposalStatusBadge } from '../../proposals/shared'
import { RiskBadge } from '../../components/nlp'
import { groupRisk } from '../../lib/risk'

export default function StaffDashboardPage() {
  const { user } = useAuth()
  const { data } = useStaffData()
  const me = user?.profileId
  const cfg = marksConfig(data.settings)
  const phase = cfg.currentPhase
  const meProfile = data.staff.find((p) => p.id === me)
  const firstName = (meProfile?.display_name || user?.displayName || '').trim()

  const supervised = data.groups.filter((g) => g.supervisor_id === me)
  const myJury = juryGroups(data, me)
  const comps = juryComponentsFor[phase]

  // Jury progress: one evaluation per group per component in the current phase.
  const slots = myJury.flatMap((g) => comps.map((c) => ({ g, c, s: evalStatus(data, g.id, c, me) })))
  const active = slots.filter((x) => x.s !== 'conflict')
  const evaluated = active.filter((x) => x.s === 'submitted').length
  const pending = active.length - evaluated
  const pct = active.length ? (evaluated / active.length) * 100 : 0
  const next = myJury
    .map((g) => ({ g, c: nextComponent(data, g.id, phase, me) }))
    .find(({ g, c }) => ['draft', 'not_started'].includes(evalStatus(data, g.id, c, me)))

  // Supervision work waiting.
  const proposalsWaiting = supervised.filter((g) => g.proposal_status === 'submitted').length
  const uploadsWaiting = supervised.reduce((n, g) => n + data.work.deliverables.filter((d) => versionsOf(data.work, d, g.id)[0]?.status === 'submitted').length, 0)

  // Nearest upcoming evaluation among my groups.
  const now = Date.now()
  const upcoming = [...supervised, ...myJury]
    .map((g) => ({ g, s: scheduleOf(data, g.id, phase) }))
    .filter((x) => x.s && new Date(x.s.starts_at).getTime() > now - 3 * 3600_000)
    .sort((a, b) => new Date(a.s!.starts_at).getTime() - new Date(b.s!.starts_at).getTime())
  const soon = upcoming[0]
  const sameDay = soon ? upcoming.filter((x) => new Date(x.s!.starts_at).toDateString() === new Date(soon.s!.starts_at).toDateString()) : []

  const subtitle = myJury.length
    ? pending
      ? `You have ${pending} evaluation${pending === 1 ? '' : 's'} pending for ${phaseLabel[phase]}.`
      : `All your ${phaseLabel[phase]} evaluations are submitted.`
    : supervised.length
      ? `${proposalsWaiting + uploadsWaiting} item${proposalsWaiting + uploadsWaiting === 1 ? '' : 's'} waiting for your review.`
      : 'The FYP coordinator has not assigned you any groups yet.'

  return (
    <div className="flex flex-col gap-6">
      {myJury.length > 0 && <InfoBanner tag="Confidential evaluation">Marking is confidential. Other jury members cannot see your marks.</InfoBanner>}

      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pt-1">
        <div className="flex flex-col gap-1 min-w-0">
          <span className="eyebrow text-kiet-orange">{data.settings.current_semester || phaseLabel[phase]} · KIET</span>
          <h1 className="text-[30px] sm:text-[36px] font-light text-primary tracking-tight leading-tight">{greeting()}{firstName ? `, ${firstName}` : ''}.</h1>
          <p className="text-[15px] text-ink-3">{subtitle}</p>
        </div>
        {next && <ActionLink to={`/staff/projects/${next.g.id}/evaluate/${next.c}`}>Start next evaluation</ActionLink>}
      </header>

      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {myJury.length > 0 ? (
          <>
            <StatTile label="Assigned projects" value={myJury.length} note="on your jury" icon={FolderOpen} to="/staff/projects" />
            <StatTile label="Evaluated" value={evaluated} note={`${Math.round(pct)}% complete`} valueTone={evaluated && evaluated === active.length ? 'good' : undefined} icon={CheckCircle2} tone="green" to="/staff/evaluations" />
            <StatTile label="Pending" value={pending} note={pending ? 'Action required' : 'Nothing left'} valueTone={pending ? 'warn' : undefined} icon={Hourglass} tone="amber" to="/staff/projects" />
          </>
        ) : (
          <>
            <StatTile label="Supervised groups" value={supervised.length} icon={UsersRound} to="/staff/groups" />
            <StatTile label="Proposals to review" value={proposalsWaiting} valueTone={proposalsWaiting ? 'warn' : undefined} icon={ClipboardCheck} tone="amber" to="/staff/reviews" />
            <StatTile label="Uploads to review" value={uploadsWaiting} valueTone={uploadsWaiting ? 'warn' : undefined} icon={FolderOpen} tone="green" to="/staff/submissions" />
          </>
        )}
        <StatText label="Next session" value={soon ? fmtWhen(soon.s!.starts_at) : 'Not scheduled'} icon={CalendarClock} />
      </section>

      {myJury.length > 0 && supervised.length > 0 && (
        <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <StatTile label="Supervised groups" value={supervised.length} icon={UsersRound} to="/staff/groups" />
          <StatTile label="Proposals to review" value={proposalsWaiting} valueTone={proposalsWaiting ? 'warn' : undefined} icon={ClipboardCheck} tone="amber" to="/staff/reviews" />
          <StatTile label="Uploads to review" value={uploadsWaiting} valueTone={uploadsWaiting ? 'warn' : undefined} icon={FolderOpen} tone="green" to="/staff/submissions" />
        </section>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <NavyCard className="lg:col-span-4">
          <div className="flex items-center justify-between gap-2">
            <span className="eyebrow text-kiet-cyan">Next session</span>
            {soon?.s?.venue && <span className="px-2.5 py-0.5 rounded-full bg-white/10 text-[11px] font-medium text-white/90 truncate max-w-[60%]">{soon.s.venue}</span>}
          </div>
          {soon ? (
            <>
              <div>
                <h2 className="text-[24px] font-semibold leading-tight mb-1.5">{phaseLabel[phase]} evaluation</h2>
                <p className="text-[14px] text-slate-200">{sameDay.length} group{sameDay.length === 1 ? '' : 's'} on this day</p>
              </div>
              <div className="flex flex-col gap-3">
                <div className="flex items-center gap-3">
                  <span className="w-8 h-8 rounded-lg bg-kiet-cyan/20 grid place-items-center shrink-0 text-kiet-cyan"><CalendarClock size={17} /></span>
                  <span className="text-[14px] font-medium">{fmtWhen(soon.s!.starts_at)}</span>
                </div>
                <ul className="bg-black/25 rounded-xl p-3.5 flex flex-col gap-1.5 text-[12px] text-white/90">
                  {sameDay.slice(0, 5).map(({ g, s }) => (
                    <li key={g.id} className="flex items-center justify-between gap-3">
                      <span className="truncate">{g.code} · {g.name}</span>
                      <span className="text-white/70 shrink-0">{new Date(s!.starts_at).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </>
          ) : (
            <p className="text-[14px] text-slate-200">The FYP coordinator has not set an evaluation date for your groups yet.</p>
          )}
          <div className="pt-4 flex items-center gap-2 border-t border-white/10 text-[12px] text-white/70">
            <Info size={15} className="shrink-0" /> Dates are set by the KIET FYP Coordinator.
          </div>
        </NavyCard>

        {myJury.length > 0 ? (
          <section className="lg:col-span-8 bg-card rounded-[20px] p-6 shadow-sm border border-card-border flex flex-col gap-5">
            <div className="flex flex-col gap-3">
              <div className="flex items-center justify-between gap-3">
                <span className="eyebrow text-kiet-orange">Evaluation progress</span>
                <span className="text-[14px] font-medium text-primary">{evaluated} of {active.length} evaluated</span>
              </div>
              <ProgressBar value={pct} label="Evaluation progress" />
            </div>
            <ul className="flex flex-col divide-y divide-card-border/70">
              {slots.map(({ g, c, s }) => (
                <li key={`${g.id}-${c}`} className="py-4 first:pt-1 last:pb-1 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <Link to={`/staff/projects/${g.id}`} className="min-w-0 group">
                    <h3 className="text-[15px] font-medium text-primary group-hover:text-kiet-orange transition-colors truncate">{data.proposals.find((p) => p.id === g.approved_proposal_id)?.title || g.name}</h3>
                    <span className="text-[12px] text-ink-3">{g.code} · {juryComponentLabel[c]} · Lead: {leadOf(data, g.id)}</span>
                  </Link>
                  <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                    {s === 'submitted' && <><StatusPill tone="submitted">Submitted</StatusPill><ActionLink variant="text" to={`/staff/projects/${g.id}/evaluate/${c}`}>View evaluation</ActionLink></>}
                    {s === 'draft' && <><StatusPill tone="draft">Draft</StatusPill><ActionLink variant="warn" to={`/staff/projects/${g.id}/evaluate/${c}`}>Continue draft</ActionLink></>}
                    {s === 'not_started' && <><StatusPill tone="not_started">Not started</StatusPill><ActionLink size="sm" to={`/staff/projects/${g.id}/evaluate/${c}`}>Start evaluation</ActionLink></>}
                    {s === 'conflict' && <><StatusPill tone="conflict">Conflict declared</StatusPill><span className="text-[13px] italic text-ink-3">Waiting for coordinator</span></>}
                  </div>
                </li>
              ))}
            </ul>
          </section>
        ) : (
          <Panel className="lg:col-span-8" title="Your groups" action={<ActionLink variant="text" to="/staff/groups">All groups</ActionLink>}>
            {supervised.length === 0 ? (
              <EmptyState icon={UsersRound} title="No groups assigned yet" />
            ) : (
              <ul className="flex flex-col divide-y divide-card-border/70 -my-2">
                {supervised.map((g) => (
                  <li key={g.id} className="py-3.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-[15px] font-medium text-primary truncate">{g.name}</div>
                      <div className="text-[12px] text-ink-3">{g.code} · Lead: {leadOf(data, g.id)}</div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <RiskBadge risk={groupRisk(g, data.members.filter((m) => m.group_id === g.id), data.marks, data.work, data.settings, data.panel.schedule)} />
                      <ProposalStatusBadge status={g.proposal_status} />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        )}
      </div>

      {myJury.length > 0 && supervised.length > 0 && (
        <Panel title="Your supervised groups">
          <ul className="flex flex-col divide-y divide-card-border/70 -my-2">
            {supervised.map((g) => {
              const r = groupRisk(g, data.members.filter((m) => m.group_id === g.id), data.marks, data.work, data.settings, data.panel.schedule)
              return (
                <li key={g.id} className="py-3.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-[15px] font-medium text-primary truncate">{g.name}</div>
                    <div className="text-[12px] text-ink-3 truncate">{g.code} · {r.reasons[0]?.text ?? 'No warning signs.'}</div>
                  </div>
                  <RiskBadge risk={r} />
                </li>
              )
            })}
          </ul>
        </Panel>
      )}

      {data.work.announcements.length > 0 && (
        <Panel title={<span className="flex items-center gap-2"><Megaphone size={17} className="text-kiet-orange" />From the FYP coordinator</span>}>
          <ul className="divide-y divide-card-border -my-1">
            {data.work.announcements.slice(0, 3).map((a) => (
              <li key={a.id} className="py-3">
                <div className="flex items-baseline justify-between gap-3"><h3 className="text-sm font-semibold text-primary">{a.title}</h3><span className="text-xs text-ink-3 whitespace-nowrap">{formatDate(a.created_at)}</span></div>
                <p className="text-[13px] text-ink-2 mt-1 whitespace-pre-line">{a.body}</p>
              </li>
            ))}
          </ul>
        </Panel>
      )}
    </div>
  )
}
