import { Outlet } from 'react-router-dom'
import { CalendarDays, ClipboardCheck, FileCheck2, FolderOpen, FolderUp, GitPullRequestArrow, LayoutDashboard, Settings, UsersRound } from 'lucide-react'
import { versionsOf } from '../lib/workflowApi'
import { marksConfig } from '../lib/marksApi'
import { juryComponentLabel } from '../lib/juryApi'
import { useAuth } from '../auth/AuthProvider'
import { StaffDataProvider, useStaff } from '../staff/StaffData'
import { evalStatus, juryGroups, nextComponent } from '../staff/jury'
import { Spinner } from '../components/ui'
import { groupRisk } from '../lib/risk'
import { WindowFrame, type Alert, type NavItem, type NavSection } from './WindowFrame'

function Shell() {
  const { user, signOut } = useAuth()
  const { data, error } = useStaff()
  const me = user?.profileId
  const supervised = data?.groups.filter((g) => g.supervisor_id === me) ?? []
  const isSupervisor = user?.role === 'supervisor' || supervised.length > 0
  const myJury = data ? juryGroups(data, me) : []
  const isJury = user?.role === 'jury' || myJury.length > 0
  const phase = data ? marksConfig(data.settings).currentPhase : 'fyp1'

  const proposalsWaiting = supervised.filter((g) => g.proposal_status === 'submitted')
  const toReview = data ? supervised.reduce((n, g) => n + data.work.deliverables.filter((d) => versionsOf(data.work, d, g.id)[0]?.status === 'submitted').length, 0) : 0
  const pendingEvals = data ? myJury.filter((g) => ['draft', 'not_started'].includes(evalStatus(data, g.id, nextComponent(data, g.id, phase, me), me))) : []
  const juryIds = new Set(myJury.map((g) => g.id))
  const changes = data?.work.changes.filter((c) => juryIds.has(c.group_id) && c.status === 'pending_jury').length ?? 0

  const sections: NavSection[] = [
    {
      title: 'Workspace',
      items: [
        { to: '/staff', label: 'Dashboard', icon: LayoutDashboard, end: true },
        { to: '/staff/groups', label: 'My groups', icon: UsersRound },
      ],
    },
  ]
  if (isSupervisor) {
    const items: NavItem[] = [
      { to: '/staff/reviews', label: 'Proposal reviews', icon: ClipboardCheck, badge: proposalsWaiting.length },
      { to: '/staff/meetings', label: 'Class meetings', icon: CalendarDays },
      { to: '/staff/submissions', label: 'Submission reviews', icon: FolderUp, badge: toReview },
    ]
    sections.push({ title: 'Supervision', items })
  }
  if (isJury) {
    sections.push({
      title: 'Jury',
      items: [
        { to: '/staff/projects', label: 'Assigned projects', icon: FolderOpen, badge: pendingEvals.length },
        { to: '/staff/evaluations', label: 'My evaluations', icon: FileCheck2 },
        { to: '/staff/changes', label: 'Change requests', icon: GitPullRequestArrow, badge: changes },
      ],
    })
  }
  sections.push({ title: 'Account', items: [{ to: '/staff/settings', label: 'Settings', icon: Settings }] })

  const alerts: Alert[] = []
  for (const g of proposalsWaiting) alerts.push({ id: `p-${g.id}`, title: `${g.code} submitted proposals`, detail: 'Recommend one idea or ask for changes.', to: `/staff/reviews/${g.id}` })
  if (toReview) alerts.push({ id: 'subs', title: `${toReview} upload${toReview === 1 ? '' : 's'} to review`, detail: 'Approve or ask for changes.', to: '/staff/submissions' })
  if (data)
    for (const g of pendingEvals) {
      const c = nextComponent(data, g.id, phase, me)
      alerts.push({ id: `e-${g.id}`, title: `${g.code}: ${juryComponentLabel[c]}`, detail: evalStatus(data, g.id, c, me) === 'draft' ? 'Draft saved — finish and submit.' : 'Not started yet.', to: `/staff/projects/${g.id}/evaluate/${c}` })
    }
  if (data)
    for (const g of supervised) {
      const r = groupRisk(g, data.members.filter((m) => m.group_id === g.id), data.marks, data.work, data.settings, data.panel.schedule)
      if (r.level === 'high') alerts.push({ id: `r-${g.id}`, title: `${g.code} is at high risk`, detail: r.reasons[0]?.text, to: `/staff/projects/${g.id}` })
    }
  if (changes) alerts.push({ id: 'changes', title: `${changes} change request${changes === 1 ? '' : 's'} waiting for you`, to: '/staff/changes' })

  const roleName = isSupervisor && isJury ? 'Supervisor · Jury member' : isSupervisor ? 'Supervisor' : 'Jury member'
  const me2 = data?.staff.find((p) => p.id === me)
  return (
    <WindowFrame
      sections={sections}
      portal={isSupervisor && !isJury ? 'Supervisor Portal' : isJury && !isSupervisor ? 'Jury Portal' : 'Faculty Portal'}
      footer={data ? [data.settings.current_semester, data.settings.academic_year].filter(Boolean).join(" · ") : undefined}
      userName={me2?.display_name || user?.displayName || roleName}
      userRole={me2?.department || roleName}
      settingsTo="/staff/settings"
      alerts={alerts}
      onSignOut={signOut}
    >
      {error ? <p className="text-sm text-bad">{error}</p> : !data ? <Spinner /> : <Outlet />}
    </WindowFrame>
  )
}

export default function StaffLayout() {
  return (
    <StaffDataProvider>
      <Shell />
    </StaffDataProvider>
  )
}
