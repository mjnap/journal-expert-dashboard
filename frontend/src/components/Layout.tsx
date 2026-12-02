import {
  BookOpenCheck,
  CalendarDays,
  ChevronDown,
  FlaskConical,
  LayoutDashboard,
  List,
  Settings,
} from 'lucide-react'
import { NavLink, Outlet } from 'react-router-dom'
import { useAccount } from '../context/AccountContext'

const links = [
  { to: '/', label: 'داشبورد', icon: LayoutDashboard },
  { to: '/trades', label: 'معاملات', icon: List },
  { to: '/daily', label: 'مرور روز', icon: CalendarDays },
  { to: '/backtest', label: 'بک‌تست', icon: FlaskConical },
  { to: '/settings', label: 'تنظیمات', icon: Settings },
]

export function Layout() {
  const { accounts, accountId, setAccountId, loading } = useAccount()

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-20 border-b border-line/70 bg-surface-900/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-4 gap-y-3 px-4 py-3">
          <div className="flex min-w-0 shrink-0 items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent/15 text-accent ring-1 ring-accent/20">
              <BookOpenCheck size={20} />
            </div>
            <div className="min-w-0 leading-tight">
              <div className="text-xs text-muted">ژورنال معاملات</div>
              <div className="truncate text-base font-semibold tracking-tight sm:text-lg">
                Trading Journal
              </div>
            </div>
          </div>

          <div className="order-3 flex w-full min-w-0 flex-1 justify-center lg:order-none lg:w-auto">
            <nav className="inline-flex max-w-full items-center gap-1 overflow-x-auto rounded-2xl bg-surface-850/80 p-1.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {links.map(({ to, label, icon: Icon }) => (
                <NavLink
                  key={to}
                  to={to}
                  end={to === '/'}
                  className={({ isActive }) =>
                    `flex shrink-0 items-center gap-2 rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${
                      isActive
                        ? 'bg-surface-700 text-text shadow-sm shadow-black/20'
                        : 'text-muted hover:bg-surface-800/80 hover:text-text'
                    }`
                  }
                >
                  <Icon size={18} className="opacity-90" />
                  <span>{label}</span>
                </NavLink>
              ))}
            </nav>
          </div>

          <div className="ms-auto flex shrink-0 items-center">
            <label className="relative block">
              <span className="sr-only">حساب معاملاتی</span>
              <select
                value={accountId}
                disabled={loading}
                onChange={(e) => setAccountId(e.target.value)}
                className="h-11 max-w-[min(100vw-8rem,18rem)] appearance-none truncate rounded-xl border border-line/80 bg-surface-850 py-2 pe-3 ps-9 text-sm text-text outline-none transition hover:border-accent/40 focus:border-accent/60 disabled:opacity-60"
                title="حساب معاملاتی"
              >
                <option value="">همه حساب‌ها</option>
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.account_name || a.account_number}
                    {a.broker ? ` · ${a.broker}` : ''}
                  </option>
                ))}
              </select>
              <ChevronDown
                size={16}
                className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-muted"
              />
            </label>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-4 py-6">
        <Outlet />
      </main>
    </div>
  )
}
