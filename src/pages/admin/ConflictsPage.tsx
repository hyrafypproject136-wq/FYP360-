import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { Flag } from 'lucide-react'
import { useAdminData } from '../../admin/AdminData'
import { resolveConflict, type JuryConflict } from '../../lib/juryApi'
import { Badge, Button, EmptyState, ErrorBox, Modal, ModalActions, Panel, formatDate, textareaCls, useAsync } from '../../components/ui'
import { PageHeader } from '../../layouts/WindowFrame'
import { PhaseTabs } from '../../marks/shared'

function DecideDialog({ c, action, label, onClose, onDone }: { c: JuryConflict; action: 'replace' | 'dismiss'; label: string; onClose: () => void; onDone: (m: string) => void }) {
  const [note, setNote] = useState('')
  const { error, busy, attempt } = useAsync()
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const ok = await attempt(async () => (await resolveConflict(c.id, action, note), true))
    if (ok) onDone(action === 'replace' ? 'Jury member removed from the group. Assign someone else on the group page.' : 'Jury member stays on the group.')
  }
  return (
    <Modal title={action === 'replace' ? 'Remove from this jury' : 'Keep on this jury'} onClose={onClose}>
      <form onSubmit={submit} className="flex flex-col gap-4">
        <p className="text-[13px] text-ink-2">
          {action === 'replace'
            ? <>{label} is removed from the group's jury and their unfinished draft is deleted. Then assign a new jury member on the group page.</>
            : <>{label} stays on the jury and can evaluate again. Tell them why.</>}
        </p>
        <ErrorBox message={error} />
        <label className="flex flex-col gap-1.5">
          <span className="text-[13px] font-medium text-ink-2">Note {action === 'replace' ? '(optional)' : ''}</span>
          <textarea rows={3} maxLength={1000} required={action === 'dismiss'} minLength={action === 'dismiss' ? 3 : undefined} value={note} onChange={(e) => setNote(e.target.value)} className={textareaCls} />
        </label>
        <ModalActions>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" variant={action === 'replace' ? 'danger' : 'primary'} disabled={busy}>{busy ? 'Saving…' : action === 'replace' ? 'Remove from jury' : 'Keep on jury'}</Button>
        </ModalActions>
      </form>
    </Modal>
  )
}

export default function ConflictsPage() {
  const { data, reload, toast } = useAdminData()
  const [tab, setTab] = useState<'open' | 'done'>('open')
  const [deciding, setDeciding] = useState<{ c: JuryConflict; action: 'replace' | 'dismiss' } | null>(null)
  const names = Object.fromEntries(data.profiles.map((p) => [p.id, p.display_name]))
  const all = data.panel.conflicts
  const list = all.filter((c) => (tab === 'open' ? c.status === 'open' : c.status !== 'open'))

  return (
    <>
      <PageHeader eyebrow="Inbox" title="Jury conflicts" subtitle="Jury members who said they cannot fairly evaluate a group. Remove them and assign someone else, or keep them." />
      <div className="mb-4">
        <PhaseTabs value={tab} onChange={setTab} tabs={[{ id: 'open', label: `Waiting ${all.filter((c) => c.status === 'open').length}` }, { id: 'done', label: 'Decided' }]} />
      </div>
      {list.length === 0 ? (
        <Panel><EmptyState icon={Flag} title={tab === 'open' ? 'No conflicts waiting' : 'Nothing decided yet'} /></Panel>
      ) : (
        <div className="flex flex-col gap-4">
          {list.map((c) => {
            const g = data.groups.find((x) => x.id === c.group_id)
            const who = names[c.jury_id] ?? 'Jury member'
            return (
              <Panel key={c.id}>
                <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                  <div className="min-w-0">
                    <div className="eyebrow text-[11px] text-ink-3 mb-1">{g?.code} · {formatDate(c.created_at)}</div>
                    <h3 className="text-[16px] font-semibold text-primary"><Link to={`/admin/groups/${c.group_id}`} className="hover:text-kiet-orange">{g?.name ?? 'Group'}</Link></h3>
                    <p className="text-[14px] text-ink-2 mt-1"><span className="font-medium text-primary">{who}</span> — {c.reason}</p>
                    {c.remarks && <p className="text-[13px] text-ink-3 mt-1 whitespace-pre-line">"{c.remarks}"</p>}
                    {c.status !== 'open' && (
                      <p className="text-[13px] mt-2 flex items-center gap-2 flex-wrap">
                        <Badge tone={c.status === 'replaced' ? 'red' : 'green'}>{c.status === 'replaced' ? 'Removed from jury' : 'Kept on jury'}</Badge>
                        <span className="text-ink-3">{c.resolved_by ? `by ${names[c.resolved_by] ?? 'coordinator'}` : ''} {c.resolved_at ? formatDate(c.resolved_at) : ''}</span>
                        {c.resolution && <span className="text-ink-2">· {c.resolution}</span>}
                      </p>
                    )}
                  </div>
                  {c.status === 'open' && (
                    <div className="flex gap-2 shrink-0">
                      <Button variant="secondary" onClick={() => setDeciding({ c, action: 'dismiss' })}>Keep on jury</Button>
                      <Button variant="danger" onClick={() => setDeciding({ c, action: 'replace' })}>Remove from jury</Button>
                    </div>
                  )}
                </div>
              </Panel>
            )
          })}
        </div>
      )}
      {deciding && (
        <DecideDialog
          c={deciding.c}
          action={deciding.action}
          label={names[deciding.c.jury_id] ?? 'The jury member'}
          onClose={() => setDeciding(null)}
          onDone={async (m) => {
            setDeciding(null)
            await reload()
            toast(m)
          }}
        />
      )}
    </>
  )
}
