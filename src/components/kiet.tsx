/* eslint-disable react-refresh/only-export-components */
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Check, Circle, Flag, PencilLine, ShieldCheck, type LucideIcon } from 'lucide-react'
import { cx } from './ui'

/** KIET design building blocks shared by every portal. */

type Tone = 'cyan' | 'green' | 'amber' | 'navy' | 'red' | 'orange'
const iconTone: Record<Tone, string> = {
  cyan: 'bg-kiet-cyan-soft text-accent',
  green: 'bg-good-soft text-good',
  amber: 'bg-warn-soft text-warn',
  navy: 'bg-accent-soft text-kiet-navy',
  red: 'bg-bad-soft text-bad',
  orange: 'bg-kiet-orange-soft text-[#B45309]',
}

export function StatTile({ label, value, note, icon: Icon, tone = 'cyan', to, valueTone }: { label: string; value: ReactNode; note?: ReactNode; icon: LucideIcon; tone?: Tone; to?: string; valueTone?: 'warn' | 'bad' | 'good' }) {
  const body = (
    <>
      <div className="flex items-center justify-between gap-3">
        <span className="text-[13px] font-medium text-ink-3">{label}</span>
        <span className={cx('w-10 h-10 rounded-xl grid place-items-center shrink-0', iconTone[tone])}>
          <Icon size={20} />
        </span>
      </div>
      <div className="flex items-baseline gap-2 min-w-0">
        <span className={cx('text-[30px] font-semibold leading-none', valueTone === 'warn' ? 'text-warn' : valueTone === 'bad' ? 'text-bad' : valueTone === 'good' ? 'text-good' : 'text-primary')}>{value}</span>
        {note && <span className={cx('text-[12px] font-medium truncate', valueTone === 'warn' ? 'text-warn' : valueTone === 'good' ? 'text-good' : 'text-ink-3')}>{note}</span>}
      </div>
    </>
  )
  const cls = 'bg-card rounded-[20px] p-5 shadow-sm border border-card-border flex flex-col gap-3 transition-all'
  return to ? (
    <Link to={to} className={cx(cls, 'hover:shadow-md hover:border-kiet-cyan/40')}>{body}</Link>
  ) : (
    <div className={cls}>{body}</div>
  )
}

/** Small-text value tile, for dates. */
export function StatText({ label, value, icon: Icon, tone = 'navy' }: { label: string; value: ReactNode; icon: LucideIcon; tone?: Tone }) {
  return (
    <div className="bg-card rounded-[20px] p-5 shadow-sm border border-card-border flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <span className="text-[13px] font-medium text-ink-3">{label}</span>
        <span className={cx('w-10 h-10 rounded-xl grid place-items-center shrink-0', iconTone[tone])}>
          <Icon size={20} />
        </span>
      </div>
      <span className="text-[17px] font-semibold text-primary leading-snug">{value}</span>
    </div>
  )
}

export function ProgressBar({ value, tone = 'orange', label }: { value: number; tone?: 'orange' | 'cyan' | 'green'; label?: string }) {
  const v = Math.max(0, Math.min(100, Math.round(value)))
  return (
    <div className="w-full h-2 rounded-full bg-surface-2 overflow-hidden" role="progressbar" aria-valuenow={v} aria-valuemin={0} aria-valuemax={100} aria-label={label}>
      <div className={cx('h-full rounded-full transition-all duration-500', tone === 'orange' ? 'bg-kiet-orange' : tone === 'cyan' ? 'bg-kiet-cyan' : 'bg-good')} style={{ width: `${v}%` }} />
    </div>
  )
}

/** Light-blue notice strip (as on the jury dashboard). */
export function InfoBanner({ children, tag, icon: Icon = ShieldCheck }: { children: ReactNode; tag?: string; icon?: LucideIcon }) {
  return (
    <section className="bg-kiet-cyan-soft/60 rounded-2xl p-4 sm:px-5 flex items-center justify-between gap-3 border border-kiet-cyan/30">
      <div className="flex items-center gap-3 min-w-0">
        <span className="w-8 h-8 rounded-full bg-kiet-cyan/15 grid place-items-center shrink-0 text-accent">
          <Icon size={18} />
        </span>
        <p className="text-[14px] text-ink font-medium">{children}</p>
      </div>
      {tag && (
        <span className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/90 shadow-xs shrink-0">
          <span className="w-1.5 h-1.5 rounded-full bg-kiet-orange" />
          <span className="eyebrow text-[11px] text-primary">{tag}</span>
        </span>
      )}
    </section>
  )
}

/** Navy gradient feature card. */
export function NavyCard({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <aside className={cx('rounded-[24px] bg-gradient-to-b from-kiet-navy to-kiet-navy-2 p-6 text-white shadow-md flex flex-col gap-5 relative overflow-hidden', className)}>
      <div aria-hidden className="absolute -right-8 -top-8 w-44 h-44 rounded-full bg-kiet-cyan/15 blur-2xl pointer-events-none" />
      <div className="relative flex flex-col gap-5">{children}</div>
    </aside>
  )
}

export type PillTone = 'submitted' | 'draft' | 'not_started' | 'conflict' | 'info'
export function StatusPill({ tone, children }: { tone: PillTone; children: ReactNode }) {
  const map: Record<PillTone, [string, LucideIcon]> = {
    submitted: ['bg-good-soft text-good', Check],
    draft: ['bg-warn-soft text-warn', PencilLine],
    not_started: ['bg-surface text-ink-3', Circle],
    conflict: ['bg-bad-soft text-bad', Flag],
    info: ['bg-kiet-cyan-soft text-accent', Circle],
  }
  const [cls, Icon] = map[tone]
  return (
    <span className={cx('inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[12px] font-medium whitespace-nowrap', cls)}>
      <Icon size={14} aria-hidden /> {children}
    </span>
  )
}

/** Navy "action" link-button with a cyan arrow. */
export function ActionLink({ to, children, size = 'md', variant = 'navy' }: { to: string; children: ReactNode; size?: 'sm' | 'md'; variant?: 'navy' | 'text' | 'warn' }) {
  if (variant !== 'navy')
    return (
      <Link to={to} className={cx('text-[13px] font-medium inline-flex items-center gap-1 transition-colors whitespace-nowrap', variant === 'warn' ? 'text-warn hover:underline' : 'text-kiet-navy hover:text-kiet-orange')}>
        {children} <ArrowRight size={15} />
      </Link>
    )
  return (
    <Link
      to={to}
      className={cx(
        'rounded-lg bg-kiet-navy text-white font-medium inline-flex items-center justify-center gap-1.5 hover:bg-kiet-navy-2 transition-colors shadow-xs whitespace-nowrap group',
        size === 'sm' ? 'h-9 px-3.5 text-[12px]' : 'h-12 px-6 rounded-xl text-[13px]',
      )}
    >
      {children} <ArrowRight size={size === 'sm' ? 15 : 17} className="text-kiet-cyan group-hover:translate-x-0.5 transition-transform" />
    </Link>
  )
}

/** "Back to …" link above page titles. */
export function BackLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link to={to} className="inline-flex items-center gap-2 text-[13px] font-medium text-ink-3 hover:text-kiet-orange transition-colors mb-4 group">
      <ArrowRight size={15} className="rotate-180 group-hover:-translate-x-0.5 transition-transform" /> {children}
    </Link>
  )
}

/** Small grey label + value pair. */
export function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <div className="eyebrow text-[10px] text-ink-3 mb-1">{label}</div>
      <div className="text-[14px] font-medium text-primary break-words">{children}</div>
    </div>
  )
}

export const greeting = () => {
  const h = new Date().getHours()
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'
}
