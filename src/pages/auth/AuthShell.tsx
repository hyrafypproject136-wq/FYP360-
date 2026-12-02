import type { ReactNode } from 'react'
import { BrandLockup } from '../../components/Brand'

/** Centered white login card on the light page, as in the KIET design. */
export function AuthShell({ children, footer = 'Faculty, staff and group accounts are created by the KIET FYP Coordination Committee.' }: { children: ReactNode; footer?: string }) {
  return (
    <div className="min-h-screen bg-canvas flex flex-col items-center justify-center px-4 py-8 sm:p-6">
      <div className="w-full max-w-[540px] bg-card rounded-[28px] p-6 sm:p-10 shadow-sm border border-card-border flex flex-col">
        <BrandLockup size={40} />
        {children}
      </div>
      <p className="text-[13px] text-ink-3 mt-6 text-center max-w-[540px]">{footer}</p>
    </div>
  )
}
