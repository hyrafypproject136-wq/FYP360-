import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Check, ClipboardList, Copy, Info, Lock, Minus, Plus, Save, Send, UserX } from 'lucide-react'
import { useAuth } from '../../auth/AuthProvider'
import { useStaffData } from '../../staff/StaffData'
import { myEvaluation, openConflict } from '../../staff/jury'
import { componentPhase, marksConfig, phaseLabel } from '../../lib/marksApi'
import { CRITERIA, componentTotal, criterionMax, isComplete, juryComponentLabel, memberTotal, saveJuryEvaluation, type JuryComponent, type MemberScores } from '../../lib/juryApi'
import { Avatar, Button, EmptyState, ErrorBox, Panel, cx, formatDate, textareaCls, useAsync } from '../../components/ui'
import { BackLink, ProgressBar, StatusPill } from '../../components/kiet'

const COMPONENTS: JuryComponent[] = ['proposal', 'fyp1_internal', 'fyp2_internal']
const fmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1))

function EvaluationForm() {
  const { groupId, component } = useParams()
  const navigate = useNavigate()
  const { user } = useAuth()
  const { data, reload, toast } = useStaffData()
  const me = user?.profileId
  const comp = COMPONENTS.includes(component as JuryComponent) ? (component as JuryComponent) : null
  const group = data.groups.find((g) => g.id === groupId && data.jury.some((j) => j.group_id === g.id && j.jury_id === me))
  const members = useMemo(() => data.members.filter((m) => m.group_id === groupId).sort((a, b) => Number(b.is_lead) - Number(a.is_lead) || a.full_name.localeCompare(b.full_name)), [data.members, groupId])
  const existing = comp && group ? myEvaluation(data, group.id, comp, me) : undefined

  const [scores, setScores] = useState<Record<string, MemberScores>>(() => existing?.scores ?? {})
  const [comments, setComments] = useState(existing?.comments ?? '')
  const [active, setActive] = useState(members[0]?.id ?? '')
  const [dirty, setDirty] = useState(false)
  const { error, setError, busy, attempt } = useAsync()

  useEffect(() => {
    if (!dirty) return
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  if (!group || !comp) {
    return (
      <>
        <BackLink to="/staff/projects">Assigned projects</BackLink>
        <Panel><EmptyState icon={ClipboardList} title="Evaluation not found">You can only evaluate groups on your jury.</EmptyState></Panel>
      </>
    )
  }

  const cfg = marksConfig(data.settings)
  const phase = componentPhase(comp)
  const locked = cfg.published[phase]
  const conflict = openConflict(data, group.id, me)
  const readOnly = locked || !!conflict || group.status !== 'active'
  const total = componentTotal(comp, data.settings)
  const official = data.proposals.find((p) => p.id === group.approved_proposal_id)
  const current = scores[active] ?? {}
  const done = members.filter((m) => isComplete(scores[m.id])).length
  const submitted = existing?.status === 'submitted'

  const update = (memberId: string, patch: MemberScores) => {
    setScores((s) => ({ ...s, [memberId]: { ...s[memberId], ...patch } }))
    setDirty(true)
  }
  const setCrit = (id: (typeof CRITERIA)[number]['id'], raw: number | null) => {
    const max = criterionMax(comp, id, data.settings)
    const v = raw == null || Number.isNaN(raw) ? undefined : Math.max(0, Math.min(max, Math.round(raw * 10) / 10))
    update(active, { [id]: v })
  }
  const copyToAll = () => {
    const src = scores[active]
    if (!src || src.absent) return
    setScores((s) => Object.fromEntries(members.map((m) => [m.id, s[m.id]?.absent ? s[m.id] : { ...src, absent: false }])))
    setDirty(true)
    toast('Marks copied to every student who is present.')
  }

  const save = async (submit: boolean) => {
    if (submit) {
      const missing = members.find((m) => !isComplete(scores[m.id]))
      if (missing) {
        setActive(missing.id)
        return setError(`Give every criterion a mark for ${missing.full_name}, or mark them absent.`)
      }
      if (comments.trim().length < 10) return setError('Write your comments for the group before submitting (at least 10 characters).')
    }
    const ok = await attempt(async () => (await saveJuryEvaluation(group.id, comp, scores, comments, submit), true))
    if (!ok) return
    setDirty(false)
    await reload()
    toast(submit ? 'Evaluation submitted.' : 'Draft saved.')
    if (submit) navigate('/staff/evaluations')
  }

  return (
    <div className="max-w-[960px] mx-auto pb-4">
      <BackLink to={`/staff/projects/${group.id}`}>Back to project</BackLink>

      <header className="mb-6">
        <div className="flex items-center gap-2 flex-wrap mb-1">
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-kiet-cyan-soft eyebrow text-[11px] text-primary border border-kiet-cyan/30">{juryComponentLabel[comp]}</span>
          <span className="text-[12px] text-ink-3 font-medium">{group.code} · {phaseLabel[phase]}</span>
          {submitted && <StatusPill tone="submitted">Submitted {existing?.submitted_at ? formatDate(existing.submitted_at) : ''}</StatusPill>}
          {existing?.status === 'draft' && <StatusPill tone="draft">Draft saved</StatusPill>}
        </div>
        <h1 className="text-[30px] sm:text-[34px] text-primary font-light tracking-tight leading-tight mt-1">{official?.title || group.name}</h1>
      </header>

      {readOnly ? (
        <div className="bg-surface rounded-xl p-4 mb-6 flex items-center gap-3 border border-card-border text-[13px] text-ink-2">
          <Lock size={18} className="text-ink-3 shrink-0" />
          {locked ? `${phaseLabel[phase]} results are published, so marks are locked.` : conflict ? 'You declared a conflict of interest for this group. Wait for the coordinator.' : `This group is ${group.status}.`}
        </div>
      ) : (
        <div className="bg-kiet-cyan-soft/60 rounded-xl p-4 mb-6 flex items-center gap-3 border border-kiet-cyan/30 text-[13px]">
          <Info size={18} className="text-accent shrink-0" />
          <span className="text-ink-2"><span className="font-semibold text-primary">Marks are given to each student.</span> Score one student, then use "Copy to all" if the whole group did equally well. {submitted && 'You can change and submit again until results are published.'}</span>
        </div>
      )}

      {/* Score summary */}
      <div className="sticky top-[72px] lg:top-[80px] z-20 mb-6 bg-card/95 backdrop-blur-md rounded-2xl p-5 shadow-sm border border-card-border">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-5 min-w-0">
            <div className="flex items-baseline gap-1.5">
              <span className="text-[34px] font-semibold text-primary leading-none">{fmt(memberTotal(current) ?? 0)}</span>
              <span className="text-[18px] text-ink-3">/ {fmt(total)}</span>
            </div>
            <div className="min-w-0 flex-1 sm:w-56">
              <div className="flex items-center justify-between text-[12px] mb-1.5">
                <span className="text-ink-3 font-medium truncate">{members.find((m) => m.id === active)?.full_name ?? '—'}</span>
                <span className="text-kiet-orange font-semibold whitespace-nowrap">{done} of {members.length} students ready</span>
              </div>
              <ProgressBar value={members.length ? (done / members.length) * 100 : 0} label="Students ready" />
            </div>
          </div>
          {!readOnly && (
            <div className="flex items-center gap-2 shrink-0">
              <span className={cx('hidden sm:inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[12px]', dirty ? 'bg-warn-soft text-warn' : 'bg-good-soft text-good')}>
                {dirty ? (submitted ? 'Changes not submitted' : 'Unsaved changes') : <><Check size={14} /> {submitted ? 'Submitted' : 'All changes saved'}</>}
              </span>
              {!submitted && <Button variant="secondary" icon={Save} disabled={busy || !dirty} onClick={() => save(false)}>Save draft</Button>}
            </div>
          )}
        </div>
      </div>

      <ErrorBox message={error} />

      {/* Students */}
      <section className="bg-card rounded-[20px] p-5 sm:p-6 mb-6 mt-4 shadow-sm border border-card-border">
        <div className="flex items-center justify-between gap-3 mb-4">
          <h2 className="text-[20px] font-medium text-primary tracking-tight">Students</h2>
          {!readOnly && <Button variant="ghost" size="sm" icon={Copy} disabled={!scores[active] || !!current.absent || memberTotal(current) == null} onClick={copyToAll}>Copy to all</Button>}
        </div>
        <div role="tablist" aria-label="Students" className="grid sm:grid-cols-2 gap-2.5">
          {members.map((m) => {
            const sc = scores[m.id]
            const t = memberTotal(sc)
            const on = m.id === active
            return (
              <button
                key={m.id}
                type="button"
                role="tab"
                aria-selected={on}
                onClick={() => setActive(m.id)}
                className={cx('flex items-center gap-3 rounded-xl p-3 text-left border transition-all cursor-pointer', on ? 'border-2 border-kiet-navy bg-white shadow-sm ring-2 ring-kiet-cyan/20' : 'border-card-border hover:bg-surface')}
              >
                <Avatar name={m.full_name} size={34} />
                <span className="min-w-0 flex-1">
                  <span className="block text-[14px] font-medium text-primary truncate">{m.full_name}{m.is_lead ? ' · Lead' : ''}</span>
                  <span className="block text-[12px] text-ink-3 font-mono">{m.student_id}</span>
                </span>
                <span className={cx('text-[13px] font-semibold whitespace-nowrap', sc?.absent ? 'text-bad' : isComplete(sc) ? 'text-good' : 'text-ink-3')}>
                  {sc?.absent ? 'Absent' : t == null ? '—' : `${fmt(t)} / ${fmt(total)}`}
                </span>
              </button>
            )
          })}
        </div>
      </section>

      {/* Rubric */}
      <section className="bg-card rounded-[20px] p-5 sm:p-7 mb-6 shadow-sm border border-card-border">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
          <div>
            <h2 className="text-[22px] font-medium text-primary tracking-tight">Assessment rubric</h2>
            <p className="text-[13px] text-ink-3 mt-0.5">Scoring {members.find((m) => m.id === active)?.full_name ?? '—'}</p>
          </div>
          <label className={cx('inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-[13px] font-medium border', current.absent ? 'bg-bad-soft text-bad border-bad/30' : 'bg-surface text-ink-2 border-card-border', readOnly ? 'opacity-70' : 'cursor-pointer')}>
            <input type="checkbox" disabled={readOnly} checked={!!current.absent} onChange={(e) => update(active, { absent: e.target.checked })} className="accent-[#C2392F]" />
            <UserX size={15} /> Absent from evaluation
          </label>
        </div>
        <div className="flex flex-col gap-4">
          {CRITERIA.map((c, i) => {
            const max = criterionMax(comp, c.id, data.settings)
            const step = max <= 5 ? 0.5 : 1
            const v = current[c.id]
            const off = readOnly || !!current.absent
            return (
              <div key={c.id} className={cx('rounded-2xl border p-4 sm:p-5 transition-colors', v == null && !current.absent ? 'border-warn/30 bg-warn-soft/40' : 'border-card-border bg-white', current.absent && 'opacity-50')}>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="w-6 h-6 rounded-full bg-kiet-navy text-white text-[12px] font-semibold grid place-items-center">{i + 1}</span>
                      <h3 className="text-[16px] font-semibold text-primary">{c.title}</h3>
                      <span className="px-2.5 py-0.5 rounded-full bg-surface-2 text-ink-3 text-[12px] font-medium">/ {fmt(max)} marks</span>
                    </div>
                    <p className="text-[13px] text-ink-3 mt-1.5 sm:pl-8">{c.description}</p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                    <button type="button" aria-label={`Lower ${c.title}`} disabled={off || (v ?? 0) <= 0} onClick={() => setCrit(c.id, (v ?? 0) - step)} className="w-10 h-10 rounded-xl border border-card-border grid place-items-center text-primary hover:bg-surface disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"><Minus size={16} /></button>
                    <input
                      type="number"
                      inputMode="decimal"
                      aria-label={`${c.title} marks`}
                      min={0}
                      max={max}
                      step={0.5}
                      disabled={off}
                      value={v ?? ''}
                      placeholder="—"
                      onChange={(e) => setCrit(c.id, e.target.value === '' ? null : Number(e.target.value))}
                      className="w-20 h-10 rounded-xl bg-surface border border-card-border text-center text-[16px] font-semibold text-primary focus:outline-none focus:bg-white focus:ring-2 focus:ring-kiet-orange/30 focus:border-kiet-orange disabled:opacity-60"
                    />
                    <button type="button" aria-label={`Raise ${c.title}`} disabled={off || (v ?? 0) >= max} onClick={() => setCrit(c.id, (v ?? 0) + step)} className="w-10 h-10 rounded-xl border border-card-border grid place-items-center text-primary hover:bg-surface disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"><Plus size={16} /></button>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      </section>

      {/* Comments */}
      <section className="bg-card rounded-[20px] p-5 sm:p-7 mb-6 shadow-sm border border-card-border">
        <div className="flex items-center justify-between gap-3 mb-4">
          <h2 className="text-[22px] font-medium text-primary tracking-tight">Comments for the group</h2>
          <span className="px-3 py-1 bg-surface text-ink-3 rounded-full text-[12px]">{comments.length} / 4000</span>
        </div>
        <textarea
          rows={6}
          maxLength={4000}
          disabled={readOnly}
          value={comments}
          onChange={(e) => {
            setComments(e.target.value)
            setDirty(true)
          }}
          placeholder="Strengths, weaknesses and what the group must fix before the next evaluation…"
          className={cx(textareaCls, 'min-h-[140px] p-4 text-[14px]')}
        />
        <p className="text-[12px] text-ink-3 mt-2">The FYP coordinator and the group's supervisor can read your comments.</p>
      </section>

      {!readOnly && (
        <div className="sticky bottom-0 z-20 -mx-4 sm:-mx-6 lg:-mx-10 px-4 sm:px-6 lg:px-10 py-4 bg-card/95 backdrop-blur-xl border-t border-card-border shadow-[0_-4px_20px_rgba(0,0,0,0.04)]">
          <div className="max-w-[960px] mx-auto flex items-center justify-between gap-3">
            <span className="hidden sm:block text-[12px] text-ink-3">{done === members.length ? 'Every student is scored.' : `${members.length - done} student${members.length - done === 1 ? '' : 's'} still need marks.`}</span>
            <div className="flex items-center gap-2 ml-auto">
              {!submitted && <Button variant="secondary" icon={Save} disabled={busy || !dirty} onClick={() => save(false)}>Save draft</Button>}
              <Button icon={Send} disabled={busy || (submitted && !dirty)} onClick={() => save(true)}>{busy ? 'Saving…' : submitted ? 'Submit changes' : 'Submit evaluation'}</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

/** New form state whenever the group or evaluation in the address changes. */
export default function EvaluationFormPage() {
  const { groupId, component } = useParams()
  return <EvaluationForm key={`${groupId}-${component}`} />
}
