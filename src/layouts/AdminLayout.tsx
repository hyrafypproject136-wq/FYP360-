import { Outlet } from 'react-router-dom'
import { BookOpen, BriefcaseBusiness, Calculator, CalendarClock, FileCheck2, Flag, FolderUp, ShieldAlert, GitPullRequestArrow, Megaphone, GraduationCap, History, KeyRound, LayoutDashboard, Settings, UsersRound, X } from 'lucide-react'
import { useAuth } from '../auth/AuthProvider'
import { AdminDataProvider, membersOf, useAdmin } from '../admin/AdminData'
import { groupRisk } from '../lib/risk'
import { Button, Spinner } from '../components/ui'
import { WindowFrame, type Alert, type NavSection } from './WindowFrame'

function AdminShell() {
  const { user, signOut } = useAuth()
  const { data, loading, loadError, reload, actionError, clearActionError } = useAdmin()

  const openRequests = data?.requests.filter((r) => r.status === 'open').length ?? 0
  const noGroup = data?.members.filter((m) => !m.group_id).length ?? 0
  const changes = data?.work.changes.filter((c) => c.status === 'pending_coordinator').length ?? 0
  const toApprove = data?.groups.filter((g) => g.status === 'active' && g.proposal_status === 'supervisor_endorsed').length ?? 0
  const conflicts = data?.panel.conflicts.filter((c) => c.status === 'open').length ?? 0
  const highRisk = data ? data.groups.filter((g) => g.status === 'active' && groupRisk(g, membersOf(data, g.id), data.marks, data.work, data.settings, data.panel.schedule).level === 'high').length : 0

  const sections: NavSection[] = [
    { title: 'Overview', items: [{ to: '/admin', label: 'Dashboard', icon: LayoutDashboard, end: true }] },
    {
      title: 'Manage',
      items: [
        { to: '/admin/groups', label: 'Groups', icon: UsersRound },
        { to: '/admin/students', label: 'Students', icon: GraduationCap, badge: noGroup },
        { to: '/admin/staff', label: 'Staff accounts', icon: BriefcaseBusiness },
      ],
    },
    {
      title: 'Workflow',
      items: [
        { to: '/admin/proposals', label: 'Proposals', icon: FileCheck2, badge: toApprove },
        { to: '/admin/submissions', label: 'Submissions', icon: FolderUp },
        { to: '/admin/schedule', label: 'Evaluation schedule', icon: CalendarClock },
        { to: '/admin/results', label: 'Results', icon: Calculator },
      ],
    },
    {
      title: 'AI insights',
      items: [
        { to: '/admin/risk', label: 'Risk monitor', icon: ShieldAlert, badge: highRisk },
        { to: '/admin/archive', label: 'Past projects', icon: BookOpen },
      ],
    },
    {
      title: 'Inbox',
      items: [
        { to: '/admin/changes', label: 'Change requests', icon: GitPullRequestArrow, badge: changes },
        { to: '/admin/conflicts', label: 'Jury conflicts', icon: Flag, badge: conflicts },
        { to: '/admin/requests', label: 'Password requests', icon: KeyRound, badge: openRequests },
        { to: '/admin/announcements', label: 'Announcements', icon: Megaphone },
      ],
    },
    {
      title: 'System',
      items: [
        { to: '/admin/activity', label: 'Activity log', icon: History },
        { to: '/admin/settings', label: 'Settings', icon: Settings },
      ],
    },
  ]

  const alerts: Alert[] = []
  if (toApprove) alerts.push({ id: 'prop', title: `${toApprove} proposal${toApprove === 1 ? '' : 's'} to approve`, detail: 'Supervisors recommended an idea.', to: '/admin/proposals' })
  if (conflicts) alerts.push({ id: 'conf', title: `${conflicts} jury conflict${conflicts === 1 ? '' : 's'} declared`, detail: 'Replace the jury member or keep them.', to: '/admin/conflicts' })
  if (changes) alerts.push({ id: 'chg', title: `${changes} change request${changes === 1 ? '' : 's'} need your decision`, to: '/admin/changes' })
  if (openRequests) alerts.push({ id: 'pw', title: `${openRequests} password request${openRequests === 1 ? '' : 's'}`, to: '/admin/requests' })
  if (highRisk) alerts.push({ id: 'risk', title: `${highRisk} group${highRisk === 1 ? ' is' : 's are'} at high risk`, detail: 'See why on the Risk monitor.', to: '/admin/risk' })
  if (noGroup) alerts.push({ id: 'ng', title: `${noGroup} student${noGroup === 1 ? '' : 's'} not in a group`, to: '/admin/students' })

  const footer = data ? [data.settings.current_semester, data.settings.academic_year].filter(Boolean).join(" · ") : undefined

  return (
    <WindowFrame sections={sections} portal="Coordinator Portal" footer={footer} userName={user?.displayName || 'Coordinator'} userRole="FYP Coordinator" settingsTo="/admin/settings" alerts={alerts} onSignOut={signOut}>
      {actionError && (
        <div role="alert" className="mb-5 flex items-start gap-3 rounded-xl bg-bad-soft text-bad px-4 py-3 text-[13px]">
          <span className="flex-1">{actionError}</span>
          <button type="button" aria-label="Dismiss" onClick={clearActionError} className="cursor-pointer"><X size={16} /></button>
        </div>
      )}
      {loading ? (
        <Spinner />
      ) : loadError || !data ? (
        <div className="py-16 text-center">
          <p className="text-sm text-bad mb-4">Could not load data: {loadError}</p>
          <Button variant="secondary" onClick={reload}>Try again</Button>
        </div>
      ) : (
        <Outlet />
      )}
    </WindowFrame>
  )
}

export default function AdminLayout() {
  return (
    <AdminDataProvider>
      <AdminShell />
    </AdminDataProvider>
  )
}
