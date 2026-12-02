import { useState, type FormEvent } from 'react'
import { ShieldAlert } from 'lucide-react'
import { CONFLICT_REASONS, declareConflict } from '../lib/juryApi'
import { Button, ErrorBox, Modal, ModalActions, cx, textareaCls, useAsync } from './ui'

/** Jury member excuses themselves from evaluating a group. */
export function ConflictDialog({ groupId, groupLabel, onClose, onDone }: { groupId: string; groupLabel: string; onClose: () => void; onDone: () => void }) {
  const [reason, setReason] = useState('')
  const [remarks, setRemarks] = useState('')
  const { error, setError, busy, attempt } = useAsync()
  const other = reason === CONFLICT_REASONS[CONFLICT_REASONS.length - 1]

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!reason) return setError('Choose a reason.')
    if (other && remarks.trim().length < 10) return setError('Explain the conflict in a few words.')
    const ok = await attempt(async () => (await declareConflict(groupId, other ? `Other: ${remarks.trim().slice(0, 180)}` : reason, remarks), true))
    if (ok) onDone()
  }

  return (
    <Modal title="Declare a conflict of interest" onClose={onClose}>
      <form onSubmit={submit} className="flex flex-col gap-4">
        <div className="flex items-start gap-3 rounded-xl bg-warn-soft text-warn px-4 py-3 text-[13px]">
          <ShieldAlert size={18} className="shrink-0 mt-0.5" />
          <span>You will stop evaluating <strong>{groupLabel}</strong>. The FYP coordinator is told and will assign another jury member or ask you to continue.</span>
        </div>
        <ErrorBox message={error} />
        <fieldset className="flex flex-col gap-2">
          <legend className="text-[13px] font-medium text-ink mb-1">Reason</legend>
          {CONFLICT_REASONS.map((r) => (
            <label key={r} className={cx('flex items-center gap-3 rounded-xl border px-3.5 py-2.5 text-[13px] cursor-pointer transition-colors', reason === r ? 'border-kiet-navy bg-accent-soft/40 text-primary font-medium' : 'border-card-border hover:bg-surface')}>
              <input type="radio" name="reason" value={r} checked={reason === r} onChange={() => setReason(r)} className="accent-[#002D71]" />
              {r}
            </label>
          ))}
        </fieldset>
        <label className="flex flex-col gap-1.5">
          <span className="text-[13px] font-medium text-ink">Remarks for the coordinator {other ? '' : '(optional)'}</span>
          <textarea rows={3} maxLength={1000} value={remarks} onChange={(e) => setRemarks(e.target.value)} className={textareaCls} />
        </label>
        <ModalActions>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="danger" disabled={busy}>{busy ? 'Sending…' : 'Declare conflict'}</Button>
        </ModalActions>
      </form>
    </Modal>
  )
}
