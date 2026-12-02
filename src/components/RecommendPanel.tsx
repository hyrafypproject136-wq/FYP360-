import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Flag, RefreshCw, Sparkles, UserPlus, UserRoundCheck } from 'lucide-react'
import { embedStaff, recommendStaff, staffMatchPercent, type StaffMatch } from '../lib/nlpApi'
import { errorMessage } from '../lib/supabase'
import { Avatar, Button, Panel, cx } from './ui'

/**
 * Coordinator: staff ranked by how well their expertise matches the group's idea (AI),
 * with workload and conflicts. One click assigns the supervisor or adds a jury member.
 */
export function RecommendPanel({
  groupId,
  hasIdea,
  active,
  onSupervisor,
  onJury,
}: {
  groupId: string
  hasIdea: boolean
  active: boolean
  onSupervisor: (id: string) => void
  onJury: (id: string) => void
}) {
  const [rows, setRows] = useState<StaffMatch[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const load = useCallback(() => {
    recommendStaff(groupId).then(setRows, (e) => setError(errorMessage(e)))
  }, [groupId])
  useEffect(() => {
    load()
  }, [load])

  const refresh = async () => {
    setBusy(true)
    setError(null)
    try {
      await embedStaff()
      load()
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  const ranked = (rows ?? []).filter((r) => r.similarity != null)
  const noProfile = (rows ?? []).filter((r) => r.similarity == null).length

  return (
    <Panel
      title={<span className="flex items-center gap-2"><Sparkles size={18} className="text-kiet-orange" />AI recommendation</span>}
      action={<Button variant="ghost" size="sm" icon={RefreshCw} disabled={busy} onClick={refresh}>{busy ? 'Updating…' : 'Update staff profiles'}</Button>}
    >
      <p className="text-[13px] text-ink-3 mb-3">Staff whose expertise best matches this group's idea, with their current workload.</p>
      {error && <p className="text-[13px] text-bad mb-2">{error}</p>}
      {!hasIdea ? (
        <p className="text-[13px] text-ink-3">Run the originality check on the group's proposals first (Proposals page); the match uses the approved or recommended idea.</p>
      ) : !rows ? (
        <p className="text-[13px] text-ink-3">Loading…</p>
      ) : ranked.length === 0 ? (
        <p className="text-[13px] text-ink-3">No staff expertise yet. Staff add their expertise in Settings, then press “Update staff profiles”.</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {ranked.slice(0, 6).map((r) => {
            const pct = staffMatchPercent(r.similarity) ?? 0
            return (
              <li key={r.profile_id} className="rounded-xl border border-card-border p-3">
                <div className="flex items-center gap-3">
                  <Avatar name={r.display_name} size={32} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-[13px] font-medium text-primary truncate">{r.display_name}</span>
                      <span className="text-[11px] text-ink-3 capitalize">{r.role}</span>
                      {r.is_supervisor && <span className="text-[11px] font-semibold text-good">Supervisor</span>}
                      {r.on_jury && <span className="text-[11px] font-semibold text-accent">On jury</span>}
                      {r.conflict && <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-bad"><Flag size={11} />Conflict</span>}
                    </div>
                    <div className="text-[11px] text-ink-3">Supervises {r.supervises} · jury on {r.jury_on}</div>
                  </div>
                  <span className={cx('text-[15px] font-semibold', pct >= 70 ? 'text-good' : pct >= 40 ? 'text-warn' : 'text-ink-3')}>{pct}%</span>
                </div>
                <div className="mt-2 h-1.5 rounded-full bg-surface-2 overflow-hidden"><div className={cx('h-full rounded-full', pct >= 70 ? 'bg-good' : pct >= 40 ? 'bg-kiet-orange' : 'bg-ink-3/40')} style={{ width: `${Math.max(3, pct)}%` }} /></div>
                {r.keywords.length > 0 && <div className="flex flex-wrap gap-1 mt-2">{r.keywords.slice(0, 5).map((k) => <span key={k} className="px-1.5 py-0.5 rounded bg-kiet-cyan-soft text-primary text-[11px]">{k}</span>)}</div>}
                {active && !r.conflict && (
                  <div className="flex gap-2 mt-2.5">
                    {r.role === 'supervisor' && !r.is_supervisor && !r.on_jury && <Button size="sm" variant="secondary" icon={UserRoundCheck} onClick={() => onSupervisor(r.profile_id)}>Make supervisor</Button>}
                    {!r.is_supervisor && !r.on_jury && <Button size="sm" variant="secondary" icon={UserPlus} onClick={() => onJury(r.profile_id)}>Add to jury</Button>}
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}
      {noProfile > 0 && rows && <p className="text-[12px] text-ink-3 mt-3">{noProfile} staff member{noProfile === 1 ? ' has' : 's have'} no expertise yet (<Link to="/admin/staff" className="text-accent">Staff accounts</Link>).</p>}
    </Panel>
  )
}
