import type { ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import { BrandLockup } from './Brand'
import { Button } from './ui'

/** Full-screen message card (disqualified, dissolved, not configured). */
export function NoticeScreen({ icon: Icon, title, children, onSignOut, tone = 'bad' }: { icon?: LucideIcon; title: string; children?: ReactNode; onSignOut?: () => void; tone?: 'bad' | 'neutral' }) {
  return (
    <div className="min-h-screen bg-canvas flex items-center justify-center p-4">
      <div className="bg-card border border-card-border shadow-sm rounded-[28px] max-w-md w-full p-8 flex flex-col gap-5">
        <BrandLockup />
        <div className="flex flex-col items-center text-center gap-3 pt-2">
          {Icon && (
            <span className={tone === 'bad' ? 'w-14 h-14 rounded-2xl bg-bad-soft text-bad grid place-items-center' : 'w-14 h-14 rounded-2xl bg-surface text-ink-2 grid place-items-center'}>
              <Icon size={26} />
            </span>
          )}
          <h1 className="text-xl font-semibold tracking-tight text-primary">{title}</h1>
          {children && <div className="text-sm text-ink-2">{children}</div>}
          {onSignOut && <Button onClick={onSignOut} className="mt-2">Sign out</Button>}
        </div>
      </div>
    </div>
  )
}
