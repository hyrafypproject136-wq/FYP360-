import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { CalendarClock, Pencil } from 'lucide-react'
import { useAdminData } from '../../admin/AdminData'
import { marksConfig, phaseLabel, type Phase } from '../../lib/marksApi'
import { fmtWhen, setSchedule } from '../../lib/juryApi'
import type { Group } from '../../lib/adminApi'
import { Button, EmptyState, ErrorBox, Field, Modal, ModalActions, Panel, inputCls, useAsync } from '../../components/ui'
import { PageHeader } from '../../layouts/WindowFrame'
import { PhaseTabs } from '../../marks/shared'

/** yyyy-mm-ddThh:mm in local time, for <input type="datetime-local">. */
const toLocalInput = (iso: string) => {
  const d = new Date(iso)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`
}

function SlotDialog({ g, phase, current, onClose, onDone }: { g: Group; phase: Phase; current?: { starts_at: string; venue: string }; onClose: () => void; onDone: (m: string) => void }) {
  const [when, setWhen] = useState(current ? toLocalInput(current.starts_at) : '')
  const [venue, setVenue] = useState(current?.venue ?? '')
  const { error, setError, busy, attempt } = useAsync()
  const save = async (e: FormEvent) => {
    e.preventDefault()
    if (!when) return setError('Choose a date and time.')
    const ok = await attempt(async () => (await setSchedule(g.id, phase, new Date(when).toISOString(), venue), true))
    if (ok) onDone(`${g.code}: ${phaseLabel[phase]} evaluation set.`)
  }
  const clear = async () => {
    const ok = await attempt(async () => (await setSchedule(g.id, phase, null, ''), true))
    if (ok) onDone(`${g.code}: date removed.`)
  }
  return (
    <Modal title={`${g.code} · ${phaseLabel[phase]} evaluation`} onClose={onClose}>
      <form onSubmit={save} className="flex flex-col gap-4">
        <ErrorBox message={error} />
        <Field label="Date and time"><input type="datetime-local" required value={when} onChange={(e) => setWhen(e.target.value)} className={inputCls} /></Field>
        <Field label="Venue" hint="e.g. Hall C-2"><input maxLength={120} value={venue} onChange={(e) => setVenue(e.target.value)} className={inputCls} /></Field>
        <ModalActions>
          {current && <Button variant="danger" onClick={clear} disabled={busy} className="mr-auto">Remove date</Button>}
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save'}</Button>
        </ModalActions>
      </form>
    </Modal>
  )
}

export default function SchedulePage() {
  const { data, reload, toast } = useAdminData()
  const [phase, setPhase] = useState<Phase>(marksConfig(data.settings).currentPhase)
  const [editing, setEditing] = useState<Group | null>(null)
  const names = Object.fromEntries(data.profiles.map((p) => [p.id, p.display_name]))
  const groups = data.groups.filter((g) => g.status === 'active')
  const slotOf = (id: string) => data.panel.schedule.find((s) => s.group_id === id && s.phase === phase)
  const sorted = [...groups].sort((a, b) => (slotOf(a.id)?.starts_at ?? '9999').localeCompare(slotOf(b.id)?.starts_at ?? '9999') || a.code.localeCompare(b.code))
  const unset = groups.filter((g) => !slotOf(g.id)).length

  return (
    <>
      <PageHeader
        eyebrow="Workflow"
        title="Evaluation schedule"
        subtitle="Set when and where each group is evaluated. Students, supervisors and jury members see it on their dashboard."
        actions={<PhaseTabs value={phase} onChange={setPhase} tabs={(['fyp1', 'fyp2'] as const).map((p) => ({ id: p, label: phaseLabel[p] }))} />}
      />
      {unset > 0 && groups.length > 0 && <p className="mb-4 text-[13px] text-warn">{unset} active group{unset === 1 ? ' has' : 's have'} no {phaseLabel[phase]} date yet.</p>}
      {groups.length === 0 ? (
        <Panel><EmptyState icon={CalendarClock} title="No active groups" /></Panel>
      ) : (
        <Panel padded={false}>
          <div className="overflow-x-auto custom-scroll">
            <table className="w-full text-[13px] min-w-[720px]">
              <thead>
                <tr className="text-left text-ink-3 border-b border-card-border">
                  <th className="font-medium px-6 py-3.5">Group</th>
                  <th className="font-medium px-3 py-3.5">Supervisor</th>
                  <th className="font-medium px-3 py-3.5">Jury</th>
                  <th className="font-medium px-3 py-3.5">Date & venue</th>
                  <th className="px-6 py-3.5"><span className="sr-only">Edit</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-card-border">
                {sorted.map((g) => {
                  const s = slotOf(g.id)
                  const jury = data.jury.filter((j) => j.group_id === g.id).map((j) => names[j.jury_id]).filter(Boolean)
                  return (
                    <tr key={g.id} className="hover:bg-surface/60">
                      <td className="px-6 py-3.5"><Link to={`/admin/groups/${g.id}`} className="font-medium text-primary hover:text-kiet-orange">{g.name}</Link><div className="text-[12px] text-ink-3 font-mono">{g.code}</div></td>
                      <td className="px-3 py-3.5 text-ink-2">{g.supervisor_id ? names[g.supervisor_id] : <span className="text-warn">Not assigned</span>}</td>
                      <td className="px-3 py-3.5 text-ink-2">{jury.length ? jury.join(', ') : <span className="text-warn">No jury</span>}</td>
                      <td className="px-3 py-3.5">{s ? <><div className="font-medium text-primary">{fmtWhen(s.starts_at)}</div>{s.venue && <div className="text-[12px] text-ink-3">{s.venue}</div>}</> : <span className="text-ink-3">Not set</span>}</td>
                      <td className="px-6 py-3.5 text-right"><Button size="sm" variant="secondary" icon={Pencil} onClick={() => setEditing(g)}>{s ? 'Change' : 'Set date'}</Button></td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </Panel>
      )}
      {editing && (
        <SlotDialog
          g={editing}
          phase={phase}
          current={slotOf(editing.id)}
          onClose={() => setEditing(null)}
          onDone={async (m) => {
            setEditing(null)
            await reload()
            toast(m)
          }}
        />
      )}
    </>
  )
}
