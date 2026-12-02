import { useState, type FormEvent } from 'react'
import { KeyRound, Plus, UserRound, X } from 'lucide-react'
import { useAuth } from '../../auth/AuthProvider'
import { useStaffData } from '../../staff/StaffData'
import { changeOwnPassword } from '../../lib/adminApi'
import { updateMyProfile } from '../../lib/juryApi'
import { embedStaff } from '../../lib/nlpApi'
import { Avatar, Button, ErrorBox, Field, Panel, inputCls, useAsync } from '../../components/ui'
import { PageHeader } from '../../layouts/WindowFrame'

function ProfileForm() {
  const { user, refresh } = useAuth()
  const { data, reload, toast } = useStaffData()
  const me = data.staff.find((p) => p.id === user?.profileId)
  const [name, setName] = useState(me?.display_name ?? user?.displayName ?? '')
  const [email, setEmail] = useState(me?.contact_email ?? '')
  const [phone, setPhone] = useState(me?.phone ?? '')
  const [department, setDepartment] = useState(me?.department ?? '')
  const [expertise, setExpertise] = useState<string[]>(me?.expertise ?? [])
  const [newArea, setNewArea] = useState('')
  const { error, setError, busy, attempt } = useAsync()

  const addArea = () => {
    const v = newArea.trim()
    if (v.length < 2) return
    if (expertise.length >= 12) return setError('Add at most 12 expertise areas.')
    if (!expertise.some((x) => x.toLowerCase() === v.toLowerCase())) setExpertise([...expertise, v.slice(0, 60)])
    setNewArea('')
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const ok = await attempt(async () => (await updateMyProfile({ name, email, phone, department, expertise }), true))
    if (ok) {
      await Promise.all([reload(), refresh()])
      toast('Profile saved.')
      // Refresh the AI expertise profile used to recommend supervisors and jury (in the background).
      embedStaff().catch(() => {})
    }
  }

  return (
    <Panel title={<span className="flex items-center gap-2"><UserRound size={18} className="text-kiet-orange" />Profile</span>}>
      <form onSubmit={submit} className="flex flex-col gap-4">
        <div className="flex items-center gap-4 rounded-xl bg-surface p-4 border border-card-border">
          <Avatar name={name || '?'} size={52} />
          <div className="min-w-0">
            <div className="text-[16px] font-medium text-primary truncate">{name || '—'}</div>
            <div className="text-[12px] text-ink-3">Username <span className="font-mono">{me?.username}</span> · {me?.role === 'supervisor' ? 'Supervisor' : 'Jury member'}</div>
          </div>
        </div>
        <ErrorBox message={error} />
        <div className="grid sm:grid-cols-2 gap-4">
          <Field label="Full name"><input required minLength={3} maxLength={80} value={name} onChange={(e) => setName(e.target.value)} className={inputCls} /></Field>
          <Field label="University e-mail"><input type="email" maxLength={120} value={email} onChange={(e) => setEmail(e.target.value)} className={inputCls} /></Field>
          <Field label="Phone"><input type="tel" maxLength={30} value={phone} onChange={(e) => setPhone(e.target.value)} className={inputCls} /></Field>
          <Field label="Department"><input maxLength={120} value={department} onChange={(e) => setDepartment(e.target.value)} placeholder="e.g. Department of Software Engineering" className={inputCls} /></Field>
        </div>
        <div className="flex flex-col gap-2">
          <span className="text-[13px] font-medium text-ink-2">Expertise areas</span>
          <div className="flex flex-wrap gap-2">
            {expertise.map((x) => (
              <span key={x} className="inline-flex items-center gap-1.5 pl-3 pr-1.5 py-1 rounded-lg bg-kiet-cyan-soft text-primary text-[13px] font-medium border border-kiet-cyan/30">
                {x}
                <button type="button" aria-label={`Remove ${x}`} onClick={() => setExpertise(expertise.filter((y) => y !== x))} className="w-5 h-5 grid place-items-center rounded hover:bg-white/70 cursor-pointer"><X size={13} /></button>
              </span>
            ))}
            {expertise.length === 0 && <span className="text-[13px] text-ink-3">None yet.</span>}
          </div>
          <div className="flex gap-2 max-w-md">
            <input
              value={newArea}
              maxLength={60}
              onChange={(e) => setNewArea(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  addArea()
                }
              }}
              placeholder="e.g. Machine Learning"
              className={inputCls}
            />
            <Button variant="secondary" icon={Plus} onClick={addArea}>Add</Button>
          </div>
        </div>
        <div className="flex justify-end"><Button type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save profile'}</Button></div>
      </form>
    </Panel>
  )
}

function PasswordForm() {
  const { toast } = useStaffData()
  const [pw, setPw] = useState('')
  const [pw2, setPw2] = useState('')
  const { error, setError, busy, attempt } = useAsync()
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (pw.length < 8) return setError('Use at least 8 characters.')
    if (pw !== pw2) return setError('The two passwords do not match.')
    const ok = await attempt(async () => (await changeOwnPassword(pw), true))
    if (ok) {
      setPw('')
      setPw2('')
      toast('Password changed.')
    }
  }
  return (
    <Panel title={<span className="flex items-center gap-2"><KeyRound size={18} className="text-kiet-orange" />Change password</span>}>
      <form onSubmit={submit} className="flex flex-col gap-4">
        <ErrorBox message={error} />
        <Field label="New password" hint="At least 8 characters."><input type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} className={inputCls} /></Field>
        <Field label="Repeat new password"><input type="password" autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} className={inputCls} /></Field>
        <div className="flex justify-end"><Button type="submit" disabled={busy || !pw}>{busy ? 'Saving…' : 'Save password'}</Button></div>
      </form>
    </Panel>
  )
}

export default function StaffSettingsPage() {
  return (
    <>
      <PageHeader eyebrow="Account" title="Settings" subtitle="Your profile and password. Your username and role are set by the FYP coordinator." />
      <div className="grid xl:grid-cols-[1.5fr_1fr] gap-5 items-start">
        <ProfileForm />
        <PasswordForm />
      </div>
    </>
  )
}
