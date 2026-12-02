import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, NavLink, matchPath, useLocation } from 'react-router-dom'
import { Bell, LogOut, Menu, X, type LucideIcon } from 'lucide-react'
import { Avatar, cx } from '../components/ui'
import { BrandLockup } from '../components/Brand'
import { brand } from '../config/brand'

export interface NavItem {
  to: string
  label: string
  icon: LucideIcon
  badge?: number
  end?: boolean
}

export interface NavSection {
  title: string
  items: NavItem[]
}

/** Something waiting for the user, shown under the bell in the header. */
export interface Alert {
  id: string
  title: string
  detail?: string
  to?: string
}

/** The nav item that matches the current address (longest match wins), with its section title. */
function activeItem(sections: NavSection[], path: string) {
  let best: NavItem | undefined
  let section = ''
  for (const s of sections)
    for (const i of s.items) {
      const hit = matchPath({ path: i.to, end: !!i.end }, path)
      if (hit && (!best || i.to.length > best.to.length)) {
        best = i
        section = s.title
      }
    }
  return best ? Object.assign({}, best, { section }) : undefined
}

/** Sidebar section of the current page; PageHeader shows it as the orange label. */
const SectionContext = createContext('')

function AlertsMenu({ alerts }: { alerts: Alert[] }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const location = useLocation()
  useEffect(() => setOpen(false), [location.pathname])
  useEffect(() => {
    if (!open) return
    const close = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false)
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', close)
    document.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('mousedown', close)
      document.removeEventListener('keydown', esc)
    }
  }, [open])

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-label={alerts.length ? `Notifications, ${alerts.length} waiting` : 'Notifications'}
        aria-expanded={open}
        className="relative w-10 h-10 grid place-items-center text-ink-3 hover:text-primary rounded-full hover:bg-surface transition-colors cursor-pointer"
      >
        <Bell size={20} />
        {alerts.length > 0 && <span className="absolute top-2 right-2 w-2 h-2 rounded-full bg-coral ring-2 ring-white" />}
      </button>
      {open && (
        <div className="absolute right-0 top-12 w-[min(320px,calc(100vw-24px))] bg-card rounded-2xl shadow-xl border border-card-border p-3 z-50 toast-in">
          <div className="px-1.5 pb-2.5 mb-1 border-b border-card-border text-[14px] font-semibold text-primary">Needs your attention</div>
          {alerts.length === 0 ? (
            <p className="px-1.5 py-6 text-center text-[13px] text-ink-3">You're all caught up.</p>
          ) : (
            <ul className="flex flex-col gap-0.5 max-h-80 overflow-y-auto custom-scroll">
              {alerts.map((a) => {
                const body = (
                  <>
                    <span className="block text-[13px] font-medium text-primary">{a.title}</span>
                    {a.detail && <span className="block text-[12px] text-ink-3 mt-0.5 leading-snug">{a.detail}</span>}
                  </>
                )
                return (
                  <li key={a.id}>
                    {a.to ? (
                      <Link to={a.to} className="block p-2.5 rounded-xl hover:bg-surface transition-colors">{body}</Link>
                    ) : (
                      <div className="p-2.5">{body}</div>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  )
}

/** KIET portal frame: navy sidebar on the left, white header with breadcrumb on top. */
export function WindowFrame({
  sections,
  portal,
  footer,
  userName,
  userRole,
  settingsTo,
  alerts = [],
  onSignOut,
  children,
}: {
  sections: NavSection[]
  /** e.g. "Admin Portal" — first part of the breadcrumb. */
  portal: string
  /** Small line at the bottom of the sidebar, e.g. the semester. */
  footer?: string
  userName: string
  userRole: string
  settingsTo?: string
  alerts?: Alert[]
  onSignOut: () => void
  children: ReactNode
}) {
  const [open, setOpen] = useState(false)
  const location = useLocation()
  useEffect(() => {
    setOpen(false)
    window.scrollTo({ top: 0 })
  }, [location.pathname])
  const current = activeItem(sections, location.pathname)
  const home = sections[0]?.items[0]?.to ?? '/'
  const isSubPage = current && location.pathname.replace(/\/$/, '') !== current.to

  const sidebar = (
    <nav aria-label="Main" className="h-full flex flex-col bg-gradient-to-b from-kiet-navy to-kiet-navy-2 text-white">
      <div className="h-[72px] px-6 flex items-center gap-3 border-b border-white/10 shrink-0">
        <Link to={home} className="flex-1 min-w-0 group" aria-label={`${brand.appName} home`}>
          <BrandLockup dark />
        </Link>
        <button type="button" aria-label="Close menu" onClick={() => setOpen(false)} className="lg:hidden text-white/70 hover:text-white cursor-pointer">
          <X size={20} />
        </button>
      </div>
      <div className="flex-1 overflow-y-auto custom-scroll px-4 pt-5 pb-4 space-y-6">
        {sections.map((s) => (
          <div key={s.title}>
            <div className="px-2 mb-2 eyebrow text-white/50">{s.title}</div>
            <ul className="flex flex-col gap-1">
              {s.items.map((item) => {
                const active = current?.to === item.to
                return (
                  <li key={item.to}>
                    <NavLink
                      to={item.to}
                      end={item.end}
                      aria-current={active ? 'page' : undefined}
                      className={cx(
                        'h-11 px-4 flex items-center gap-3 rounded-r-lg text-[14px] transition-all',
                        active ? 'bg-white/15 border-l-[3px] border-kiet-orange pl-[13px] text-white font-medium shadow-sm' : 'text-white/75 hover:text-white hover:bg-white/10',
                      )}
                    >
                      <item.icon size={19} strokeWidth={2} className="text-kiet-cyan shrink-0" aria-hidden />
                      <span className="flex-1 truncate">{item.label}</span>
                      {!!item.badge && (
                        <span className="min-w-5 h-5 px-1.5 rounded-full bg-coral text-white text-[11px] font-semibold grid place-items-center">{item.badge}</span>
                      )}
                    </NavLink>
                  </li>
                )
              })}
            </ul>
          </div>
        ))}
      </div>
      <div className="p-5 border-t border-white/10 bg-black/15 shrink-0">
        <div className="flex items-center gap-2 mb-1">
          <span className="w-2 h-2 rounded-full bg-kiet-cyan inline-block" />
          <span className="text-[12px] font-medium text-white/85 truncate">{footer || 'FYP portal'}</span>
        </div>
        <span className="eyebrow text-[10px] text-white/60 tracking-widest">{brand.university}</span>
      </div>
    </nav>
  )

  const chip = (
    <>
      <Avatar name={userName} size={36} />
      <span className="hidden sm:flex flex-col leading-tight min-w-0 text-left">
        <span className="text-[14px] font-medium text-primary truncate max-w-[180px]">{userName}</span>
        <span className="text-[11px] text-ink-3 truncate max-w-[180px]">{userRole}</span>
      </span>
    </>
  )

  return (
    <div className="min-h-screen bg-canvas">
      {/* Desktop sidebar */}
      <aside className="hidden lg:block fixed left-0 top-0 h-full w-[260px] z-40 shadow-xl">{sidebar}</aside>

      {/* Mobile drawer */}
      {open && (
        <div className="lg:hidden fixed inset-0 z-50 bg-kiet-navy/40" onClick={() => setOpen(false)}>
          <aside className="h-full w-[270px] max-w-[85vw] shadow-xl" onClick={(e) => e.stopPropagation()}>
            {sidebar}
          </aside>
        </div>
      )}

      <div className="lg:pl-[260px]">
        <header className="sticky top-0 z-30 h-[64px] lg:h-[72px] bg-card border-b border-card-border px-3 sm:px-6 lg:px-10 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <button type="button" aria-label="Open menu" onClick={() => setOpen(true)} className="lg:hidden w-10 h-10 grid place-items-center rounded-lg text-primary hover:bg-surface cursor-pointer">
              <Menu size={20} />
            </button>
            <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-[14px] min-w-0">
              <Link to={home} className="hidden sm:inline text-ink-3 hover:text-primary transition-colors whitespace-nowrap">{portal}</Link>
              {current && (
                <>
                  <span className="hidden sm:inline text-ink-3">/</span>
                  {isSubPage ? (
                    <Link to={current.to} className="text-ink-3 hover:text-primary transition-colors truncate">{current.label}</Link>
                  ) : (
                    <span className="text-[15px] font-semibold text-primary truncate">{current.label}</span>
                  )}
                </>
              )}
            </nav>
          </div>
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <AlertsMenu alerts={alerts} />
            <div className="h-6 w-px bg-card-border" />
            {settingsTo ? (
              <Link to={settingsTo} className="flex items-center gap-3 p-1.5 rounded-xl hover:bg-surface transition-colors" title="Settings">{chip}</Link>
            ) : (
              <div className="flex items-center gap-3 p-1.5">{chip}</div>
            )}
            <button type="button" onClick={onSignOut} aria-label="Sign out" title="Sign out" className="w-10 h-10 grid place-items-center rounded-full text-ink-3 hover:bg-surface hover:text-primary cursor-pointer">
              <LogOut size={18} />
            </button>
          </div>
        </header>
        <main className="px-4 sm:px-6 lg:px-10 py-6 lg:py-8">
          <SectionContext.Provider value={current?.section ?? ''}>
            <div className="max-w-[1200px] mx-auto">{children}</div>
          </SectionContext.Provider>
        </main>
      </div>
    </div>
  )
}

export function PageHeader({ title, subtitle, actions, eyebrow }: { title: string; subtitle?: ReactNode; actions?: ReactNode; eyebrow?: string }) {
  const section = useContext(SectionContext)
  eyebrow = eyebrow ?? (section || undefined)
  return (
    <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-7">
      <div className="min-w-0">
        {eyebrow && <div className="eyebrow text-kiet-orange mb-1">{eyebrow}</div>}
        <h1 className="text-[28px] sm:text-[32px] font-light tracking-tight leading-tight text-primary">{title}</h1>
        {subtitle && <div className="text-[14px] text-ink-3 mt-1.5 max-w-3xl">{subtitle}</div>}
      </div>
      {actions && <div className="flex items-center gap-2 flex-wrap">{actions}</div>}
    </div>
  )
}
