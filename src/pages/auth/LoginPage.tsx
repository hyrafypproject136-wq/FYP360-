import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useAuth, type Role } from '../../auth/AuthProvider'
import { errorMessage } from '../../lib/supabase'
import { ErrorBox, cx } from '../../components/ui'
import { AuthShell } from './AuthShell'

type Pick = 'student' | 'supervisor' | 'jury' | 'coordinator'

interface RoleCard {
  id: Pick
  letter: string
  title: string
  sub: string
  idLabel: string
  placeholder: string
  note: string
  button: string
  allowed: Role[]
}

const ROLES: RoleCard[] = [
  {
    id: 'student',
    letter: 'S',
    title: 'Student',
    sub: 'FYP group',
    idLabel: 'Group username',
    placeholder: 'e.g. fyp-2026-001',
    note: 'Your group shares one login. The FYP coordinator gives it to your group lead.',
    button: 'Sign in as Student',
    allowed: ['student'],
  },
  {
    id: 'supervisor',
    letter: 'S',
    title: 'Supervisor',
    sub: 'Project supervision',
    idLabel: 'Staff username',
    placeholder: 'Your staff username',
    note: 'Use the staff username and password from the FYP coordinator.',
    button: 'Sign in as Supervisor',
    allowed: ['supervisor', 'jury'],
  },
  {
    id: 'jury',
    letter: 'J',
    title: 'Jury Member',
    sub: 'Proposal evaluation',
    idLabel: 'Staff username',
    placeholder: 'Your staff username',
    note: 'Use the staff username and password from the FYP coordinator.',
    button: 'Sign in as Jury Member',
    allowed: ['supervisor', 'jury'],
  },
  {
    id: 'coordinator',
    letter: 'C',
    title: 'FYP Coordinator',
    sub: 'Program committee',
    idLabel: 'Admin username',
    placeholder: 'Admin username',
    note: 'Coordinator accounts manage groups, staff, deadlines and results.',
    button: 'Sign in as Coordinator',
    allowed: ['coordinator'],
  },
]

function GoogleMark() {
  return (
    <svg viewBox="0 0 48 48" width="18" height="18" aria-hidden>
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  )
}

const fieldCls =
  'w-full h-[52px] px-4 bg-surface rounded-xl text-[14px] text-ink border border-card-border placeholder:text-ink-3 focus:bg-white focus:outline-none focus:ring-2 focus:ring-kiet-orange/40 focus:border-kiet-orange transition-all'

export default function LoginPage() {
  const { signInWithUsername, signInWithGoogle, authError } = useAuth()
  const [pick, setPick] = useState<Pick>('student')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [remember, setRemember] = useState(true)
  const [show, setShow] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const role = ROLES.find((r) => r.id === pick)!

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await signInWithUsername(username.trim(), password, remember, role.allowed)
    } catch (err) {
      setError(errorMessage(err))
      setBusy(false)
    }
  }

  const google = async () => {
    setError(null)
    try {
      await signInWithGoogle()
    } catch (err) {
      setError(errorMessage(err))
    }
  }

  return (
    <AuthShell>
      <div className="mt-8 mb-5">
        <span className="eyebrow text-kiet-orange block mb-1">Welcome back</span>
        <h1 className="text-[30px] sm:text-[34px] font-light text-primary tracking-tight leading-tight">Sign in to FYP360</h1>
        <p className="text-[14px] text-ink-3 mt-1">Choose your role and enter your institutional credentials.</p>
      </div>

      <div role="radiogroup" aria-label="Role" className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mb-5">
        {ROLES.map((r) => {
          const on = pick === r.id
          return (
            <button
              key={r.id}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => {
                setPick(r.id)
                setError(null)
              }}
              className={cx(
                'rounded-2xl p-3 flex flex-col items-center justify-center text-center transition-all cursor-pointer min-h-[96px]',
                on ? 'border-2 border-kiet-navy bg-white shadow-sm ring-2 ring-kiet-cyan/20' : 'border border-card-border bg-white hover:bg-surface',
              )}
            >
              <span className={cx('w-7 h-7 rounded-full text-[12px] font-semibold grid place-items-center mb-2', on ? 'bg-kiet-navy text-white' : 'bg-surface text-ink-2')}>{r.letter}</span>
              <span className={cx('text-[13px] leading-tight block mb-0.5', on ? 'font-semibold text-primary' : 'font-medium text-ink')}>{r.title}</span>
              <span className="text-[10px] text-ink-3 leading-tight truncate w-full block">{r.sub}</span>
            </button>
          )
        })}
      </div>

      <div className="bg-surface rounded-xl p-3.5 mb-5 border border-card-border">
        <div className="flex items-center gap-1.5 mb-0.5">
          <span className="w-1.5 h-1.5 rounded-full bg-kiet-cyan" />
          <span className="eyebrow text-[10px] text-ink-3">KIET FYP · Secure sign-in</span>
        </div>
        <p className="text-[13px] text-ink-2">{role.note}</p>
      </div>

      <form onSubmit={submit} className="flex flex-col gap-4">
        <ErrorBox message={error ?? authError} />

        <div className="flex flex-col gap-1.5">
          <label htmlFor="login-id" className="text-[13px] font-medium text-ink">{role.idLabel}</label>
          <input
            id="login-id"
            required
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder={role.placeholder}
            className={fieldCls}
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="login-password" className="text-[13px] font-medium text-ink">Password</label>
          <div className="relative flex items-center">
            <input
              id="login-password"
              required
              type={show ? 'text' : 'password'}
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className={cx(fieldCls, 'pr-16 tracking-wide')}
            />
            <button type="button" onClick={() => setShow(!show)} aria-label={show ? 'Hide password' : 'Show password'} className="text-[13px] text-ink-3 hover:text-primary font-medium absolute right-4 cursor-pointer">
              {show ? 'Hide' : 'Show'}
            </button>
          </div>
          <div className="flex items-center justify-between mt-1">
            <label className="flex items-center gap-2 text-[12px] text-ink-2 cursor-pointer">
              <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} className="w-4 h-4 rounded accent-[#002D71]" />
              Keep me signed in
            </label>
            <Link to="/forgot-password" className="text-[12px] text-ink-3 hover:text-primary font-medium">Forgot password?</Link>
          </div>
        </div>

        <button
          type="submit"
          disabled={busy}
          className="w-full h-12 rounded-xl bg-kiet-navy hover:bg-kiet-navy-2 text-white text-[14px] font-medium transition-all shadow-sm flex items-center justify-center cursor-pointer active:scale-[0.99] mt-1 disabled:opacity-60 disabled:cursor-not-allowed"
        >
          {busy ? 'Signing in…' : role.button}
        </button>

        {pick === 'student' && (
          <>
            <div className="flex items-center gap-3 text-xs text-ink-3">
              <span className="h-px flex-1 bg-card-border" /> or <span className="h-px flex-1 bg-card-border" />
            </div>
            <button
              type="button"
              onClick={google}
              className="w-full h-12 rounded-xl bg-white border border-card-border hover:bg-surface text-primary text-[14px] font-medium transition-all flex items-center justify-center gap-2 cursor-pointer"
            >
              <GoogleMark /> Continue with Google
            </button>
            <p className="text-center text-[12px] text-ink-3 -mt-1">Works with the e-mail your coordinator saved for you.</p>
          </>
        )}
      </form>
    </AuthShell>
  )
}
