import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowRight, Ban, CalendarClock, Plus, Scale, Search, UserRound, UsersRound } from 'lucide-react'
import { groupGaps, membersOf, profileName, useAdminData } from '../../admin/AdminData'
import { GroupDialog } from '../../admin/dialogs'
import type { GroupStatus } from '../../lib/adminApi'
import { Badge, Button, EmptyState, Panel, StatusBadge, cx, inputCls } from '../../components/ui'
import { ProposalStatusBadge } from '../../proposals/shared'
import { marksConfig } from '../../lib/marksApi'
import { fmtWhen } from '../../lib/juryApi'
import { PageHeader } from '../../layouts/WindowFrame'

const filters: { id: GroupStatus | 'all' | 'incomplete'; label: string }[] = [
  { id: 'active', label: 'Active' },
  { id: 'incomplete', label: 'Needs setup' },
  { id: 'disqualified', label: 'Disqualified' },
  { id: 'dissolved', label: 'Dissolved' },
  { id: 'all', label: 'All' },
]

export default function GroupsPage() {
  const { data } = useAdminData()
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<(typeof filters)[number]['id']>('active')
  const [creating, setCreating] = useState(false)
  const phase = marksConfig(data.settings).currentPhase

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase()
    return data.groups.filter((g) => {
      if (filter === 'incomplete' ? groupGaps(data, g).length === 0 : filter !== 'all' && g.status !== filter) return false
      if (!q) return true
      const text = membersOf(data, g.id).map((m) => `${m.full_name} ${m.student_id} ${m.email}`).join(' ')
      return `${g.code} ${g.name} ${g.section ?? ''} ${text}`.toLowerCase().includes(q)
    })
  }, [data, query, filter])

  const countFor = (id: (typeof filters)[number]['id']) =>
    id === 'all' ? data.groups.length : id === 'incomplete' ? data.groups.filter((g) => groupGaps(data, g).length > 0).length : data.groups.filter((g) => g.status === id).length

  return (
    <>
      <PageHeader
        title="Groups"
        subtitle="Create groups from the names students send, then add members, a lead, supervisor, jury and a login."
        actions={<Button icon={Plus} onClick={() => setCreating(true)}>New group</Button>}
      />

      <div className="flex flex-col md:flex-row gap-3 mb-4">
        <div className="relative flex-1">
          <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-3" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search group, student name, ID or e-mail" aria-label="Search groups" className={cx(inputCls, 'pl-10 h-11 bg-card')} />
        </div>
        <div role="tablist" aria-label="Filter" className="flex gap-1 p-1 rounded-xl bg-card border border-card-border shadow-xs overflow-x-auto">
          {filters.map((f) => (
            <button
              key={f.id}
              type="button"
              role="tab"
              aria-selected={filter === f.id}
              onClick={() => setFilter(f.id)}
              className={cx('h-8 px-3 rounded-lg text-[13px] whitespace-nowrap cursor-pointer transition', filter === f.id ? 'bg-kiet-navy text-white shadow-sm font-medium' : 'text-ink-2 hover:bg-surface hover:text-ink')}
            >
              {f.label} <span className="text-ink-3">{countFor(f.id)}</span>
            </button>
          ))}
        </div>
      </div>

      {rows.length === 0 ? (
        <Panel>
          <EmptyState icon={UsersRound} title={data.groups.length ? 'No groups match' : 'No groups yet'}>
            {data.groups.length ? 'Try another search or filter.' : 'Create the first group, then add the students the department received by e-mail.'}
          </EmptyState>
        </Panel>
      ) : (
        <ul className="flex flex-col gap-4">
          {rows.map((g, i) => {
            const members = membersOf(data, g.id)
            const lead = members.find((m) => m.is_lead)
            const gaps = groupGaps(data, g)
            const project = data.proposals.find((p) => p.id === g.approved_proposal_id)
            const juryCount = data.jury.filter((j) => j.group_id === g.id).length
            const slot = data.panel.schedule.find((x) => x.group_id === g.id && x.phase === phase)
            const inactive = g.status !== 'active'
            return (
              <li key={g.id}>
                <Link
                  to={`/admin/groups/${g.id}`}
                  className={cx(
                    'group block rounded-[20px] p-5 lg:p-6 border transition-all',
                    inactive ? 'bg-surface border-card-border' : 'bg-card border-card-border shadow-sm hover:shadow-md hover:border-kiet-cyan/40',
                  )}
                >
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
                    <div className="flex items-start gap-4 min-w-0">
                      <span className={cx('w-12 h-12 rounded-2xl grid place-items-center text-[17px] font-semibold shrink-0', inactive ? 'bg-surface-2 text-ink-3' : 'bg-kiet-navy text-white shadow-xs')}>
                        {inactive ? <Ban size={20} /> : i + 1}
                      </span>
                      <div className="min-w-0">
                        <div className="eyebrow text-[11px] text-ink-3 mb-1">{[g.code, g.section && `Section ${g.section}`, g.batch].filter(Boolean).join(' · ')}</div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <h2 className={cx('text-[18px] font-semibold truncate transition-colors', inactive ? 'text-ink-3' : 'text-primary group-hover:text-kiet-orange')}>{g.name}</h2>
                          {inactive && <StatusBadge status={g.status} />}
                        </div>
                        <p className="text-[13px] text-ink-3 truncate mt-0.5">{project ? project.title : 'No approved project yet'}</p>
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 mt-3 text-[12px] text-ink-2">
                          <span className="inline-flex items-center gap-1.5"><UsersRound size={14} className="text-accent" />{members.length}/{g.max_members} · Lead: {lead?.full_name ?? '—'}</span>
                          <span className="inline-flex items-center gap-1.5"><UserRound size={14} className="text-accent" />{profileName(data, g.supervisor_id) ?? <span className="text-warn">No supervisor</span>}</span>
                          <span className="inline-flex items-center gap-1.5"><Scale size={14} className="text-accent" />{juryCount ? `${juryCount} jury` : <span className="text-warn">No jury</span>}</span>
                          <span className="inline-flex items-center gap-1.5"><CalendarClock size={14} className="text-accent" />{slot ? fmtWhen(slot.starts_at) : 'No date'}</span>
                        </div>
                      </div>
                    </div>
                    <div className="flex flex-col items-start lg:items-end gap-2.5 shrink-0">
                      <ProposalStatusBadge status={g.proposal_status} />
                      {!inactive && gaps.length > 0 && (
                        <div className="flex gap-1 flex-wrap lg:justify-end max-w-[340px]">
                          {gaps.slice(0, 3).map((x) => <Badge key={x} tone="amber">{x}</Badge>)}
                          {gaps.length > 3 && <Badge tone="grey">+{gaps.length - 3}</Badge>}
                        </div>
                      )}
                      <span className="inline-flex items-center gap-1 text-[13px] font-medium text-kiet-navy group-hover:text-kiet-orange">Manage group <ArrowRight size={15} /></span>
                    </div>
                  </div>
                </Link>
              </li>
            )
          })}
        </ul>
      )}

      {creating && <GroupDialog onClose={() => setCreating(false)} onSaved={(g) => navigate(`/admin/groups/${g.id}`)} />}
    </>
  )
}
