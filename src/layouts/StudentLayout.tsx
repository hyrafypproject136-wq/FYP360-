import { Outlet } from 'react-router-dom'
import { Calculator, CalendarDays, FileText, FolderUp, GitPullRequestArrow, LayoutDashboard, Megaphone } from 'lucide-react'
import { useAuth } from '../auth/AuthProvider'
import { StudentDataProvider, useStudent } from '../student/StudentData'
import { Spinner } from '../components/ui'
import { WindowFrame, type Alert } from './WindowFrame'
import { deliverableState } from '../lib/workflowApi'

function Shell() {
  const { user, signOut } = useAuth()
  const { data, error } = useStudent()
  const unread = data?.notices.filter((n) => !n.read_at).length ?? 0
  const toUpload = data ? data.work.deliverables.filter((d) => d.phase === (data.settings.current_phase === 'fyp2' ? 'fyp2' : 'fyp1') && ['open', 'changes_requested'].includes(deliverableState(data.work, d, data.group.id))).length : 0
  const needsAction = data && ['not_started', 'draft', 'revision_requested'].includes(data.group.proposal_status) ? 1 : 0

  const alerts: Alert[] = []
  if (needsAction) alerts.push({ id: 'prop', title: 'Your proposals need work', detail: 'Write or fix your 3 ideas and submit them.', to: '/student/proposals' })
  if (toUpload) alerts.push({ id: 'up', title: `${toUpload} deliverable${toUpload === 1 ? '' : 's'} to upload`, to: '/student/submissions' })
  for (const n of data?.notices.filter((x) => !x.read_at).slice(0, 5) ?? []) alerts.push({ id: n.id, title: n.message, to: '/student/announcements' })

  return (
    <WindowFrame
      sections={[
        { title: 'Workspace', items: [{ to: '/student', label: 'Dashboard', icon: LayoutDashboard, end: true }] },
        {
          title: 'Project',
          items: [
            { to: '/student/proposals', label: 'Proposals', icon: FileText, badge: needsAction },
            { to: '/student/submissions', label: 'Submissions', icon: FolderUp, badge: toUpload },
            { to: '/student/meetings', label: 'Meetings', icon: CalendarDays },
            { to: '/student/changes', label: 'Change requests', icon: GitPullRequestArrow },
          ],
        },
        {
          title: 'Updates',
          items: [
            { to: '/student/results', label: 'Results', icon: Calculator },
            { to: '/student/announcements', label: 'Announcements', icon: Megaphone, badge: unread },
          ],
        },
      ]}
      portal="Student Portal"
      footer={data ? [data.settings.current_semester, data.settings.academic_year].filter(Boolean).join(" · ") : undefined}
      userName={user?.displayName || 'Group'}
      userRole={data ? `${data.group.code} · ${data.members.length} members` : 'Group'}
      alerts={alerts}
      onSignOut={signOut}
    >
      {error ? <p className="text-sm text-bad">Could not load your group: {error}</p> : !data ? <Spinner /> : <Outlet />}
    </WindowFrame>
  )
}

export default function StudentLayout() {
  return (
    <StudentDataProvider>
      <Shell />
    </StudentDataProvider>
  )
}
