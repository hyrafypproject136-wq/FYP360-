import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ShieldAlert, ShieldCheck, ShieldQuestion, Siren } from 'lucide-react'
import { membersOf, profileName, useAdminData } from '../../admin/AdminData'
import { groupRisk, type RiskLevel } from '../../lib/risk'
import { EmptyState, Panel, cx } from '../../components/ui'
import { StatTile } from '../../components/kiet'
import { RiskBadge } from '../../components/nlp'
import { PageHeader } from '../../layouts/WindowFrame'
import { PhaseTabs } from '../../marks/shared'

export default function RiskMonitorPage() {
  const { data } = useAdminData()
  const [tab, setTab] = useState<RiskLevel | 'all'>('all')
  const rows = useMemo(
    () =>
      data.groups
        .filter((g) => g.status === 'active')
        .map((g) => ({ g, r: groupRisk(g, membersOf(data, g.id), data.marks, data.work, data.settings, data.panel.schedule) }))
        .sort((a, b) => b.r.score - a.r.score),
    [data],
  )
  const count = (l: RiskLevel) => rows.filter((x) => x.r.level === l).length
  const shown = tab === 'all' ? rows : rows.filter((x) => x.r.level === tab)

  return (
    <>
      <PageHeader title="Risk monitor" subtitle="Early warning for groups that may fail, worked out every time you open the page from real signals: absences, missed or late uploads, proposal delays, no recent meetings and unsigned declarations." />
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
        <StatTile label="High risk" value={count('high')} valueTone={count('high') ? 'bad' : undefined} icon={Siren} tone="red" />
        <StatTile label="Medium risk" value={count('medium')} valueTone={count('medium') ? 'warn' : undefined} icon={ShieldQuestion} tone="amber" />
        <StatTile label="Low risk" value={count('low')} valueTone="good" icon={ShieldCheck} tone="green" />
      </section>
      <div className="mb-4">
        <PhaseTabs value={tab} onChange={setTab} tabs={[{ id: 'all', label: `All ${rows.length}` }, { id: 'high', label: `High ${count('high')}` }, { id: 'medium', label: `Medium ${count('medium')}` }, { id: 'low', label: `Low ${count('low')}` }]} />
      </div>
      {shown.length === 0 ? (
        <Panel><EmptyState icon={ShieldAlert} title="No groups here" /></Panel>
      ) : (
        <ul className="flex flex-col gap-4">
          {shown.map(({ g, r }) => (
            <li key={g.id} className={cx('bg-card rounded-[20px] p-5 lg:p-6 border shadow-sm', r.level === 'high' ? 'border-bad/40' : r.level === 'medium' ? 'border-kiet-orange/40' : 'border-card-border')}>
              <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                <div className="min-w-0">
                  <div className="eyebrow text-[11px] text-ink-3 mb-1">{g.code} · Supervisor: {profileName(data, g.supervisor_id) ?? '—'}</div>
                  <Link to={`/admin/groups/${g.id}`} className="text-[18px] font-semibold text-primary hover:text-kiet-orange">{g.name}</Link>
                  {r.reasons.length === 0 ? (
                    <p className="text-[13px] text-good mt-2">No warning signs.</p>
                  ) : (
                    <ul className="mt-2 flex flex-col gap-1">
                      {r.reasons.map((x, i) => (
                        <li key={i} className="text-[13px] text-ink-2 flex items-start gap-2">
                          <span className={cx('w-1.5 h-1.5 rounded-full mt-1.5 shrink-0', x.points >= 20 ? 'bg-bad' : x.points >= 10 ? 'bg-kiet-orange' : 'bg-ink-3/50')} />
                          {x.text}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
                <div className="shrink-0 flex md:flex-col items-center md:items-end gap-3">
                  <RiskBadge risk={r} />
                  <div className="w-32 h-2 rounded-full bg-surface-2 overflow-hidden">
                    <div className={cx('h-full rounded-full', r.level === 'high' ? 'bg-bad' : r.level === 'medium' ? 'bg-kiet-orange' : 'bg-good')} style={{ width: `${Math.max(4, r.score)}%` }} />
                  </div>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  )
}
