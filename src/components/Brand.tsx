import { brand } from '../config/brand'
import { cx } from './ui'

/** Orange "K" square used in the sidebar and on the login card. */
export function LogoMark({ size = 40, className }: { size?: number; className?: string }) {
  return (
    <span
      aria-hidden
      style={{ width: size, height: size, fontSize: size * 0.45 }}
      className={cx('shrink-0 rounded-xl bg-kiet-orange text-white grid place-items-center font-bold leading-none select-none shadow-sm', className)}
    >
      {brand.mark}
    </span>
  )
}

/** Logo + name. `dark` is for the navy sidebar. */
export function BrandLockup({ dark, sub, size = 36 }: { dark?: boolean; sub?: string; size?: number }) {
  return (
    <div className="flex items-center gap-3 min-w-0">
      <LogoMark size={size} />
      <div className="flex flex-col leading-tight min-w-0">
        <span className="flex items-center gap-1.5">
          <span className={cx('text-[18px] font-semibold tracking-tight truncate', dark ? 'text-white' : 'text-primary')}>{dark ? brand.shortName : brand.appName}</span>
          <span className="w-1.5 h-1.5 rounded-full bg-kiet-cyan shrink-0" />
        </span>
        <span className={cx('truncate', dark ? 'eyebrow text-[10px] text-white/70' : 'text-[11px] font-medium text-ink-3 tracking-wide')}>{sub ?? (dark ? 'Project portal' : brand.tagline)}</span>
      </div>
    </div>
  )
}
