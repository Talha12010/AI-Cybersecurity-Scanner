import * as DropdownMenu from '@radix-ui/react-dropdown-menu'
import {
  Activity,
  Bell,
  Blocks,
  Bot,
  CalendarClock,
  ChevronDown,
  CreditCard,
  FileText,
  Globe,
  LayoutDashboard,
  LogOut,
  Menu,
  PlusCircle,
  ScanLine,
  Settings,
  ShieldAlert,
  ShieldCheck,
  ScrollText,
  SlidersHorizontal,
  UserCog,
  Users,
  X,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { notificationApi } from '../api'
import { useAuth } from '../contexts/AuthContext'
import { cn } from '../lib/utils'
import { Button } from './ui/Button'

const mainNav = [
  { to: '/dashboard', label: 'Overview', icon: LayoutDashboard },
  { to: '/websites', label: 'My websites', icon: Globe },
  { to: '/scans/new', label: 'Start new scan', icon: PlusCircle },
  { to: '/scans', label: 'Scan history', icon: ScanLine, end: true },
  { to: '/vulnerabilities', label: 'Vulnerabilities', icon: ShieldAlert },
  { to: '/reports', label: 'Security reports', icon: FileText },
  { to: '/scheduled-scans', label: 'Scheduled scans', icon: CalendarClock },
  { to: '/ai-assistant', label: 'AI security assistant', icon: Bot },
]

const secondaryNav = [
  { to: '/team', label: 'Team', icon: Users },
  { to: '/subscription', label: 'Subscription', icon: CreditCard },
  { to: '/notifications', label: 'Notifications', icon: Bell },
  { to: '/settings', label: 'Settings', icon: Settings },
]

const adminNav = [
  { to: '/admin', label: 'Admin dashboard', icon: ShieldCheck, end: true },
  { to: '/admin/users', label: 'Users', icon: UserCog },
  { to: '/admin/websites', label: 'Websites', icon: Globe },
  { to: '/admin/scans', label: 'Scanning activity', icon: Activity },
  { to: '/admin/plans', label: 'Subscription plans', icon: CreditCard },
  { to: '/admin/modules', label: 'Security modules', icon: Blocks },
  { to: '/admin/audit-logs', label: 'System logs', icon: ScrollText },
  { to: '/admin/settings', label: 'Platform settings', icon: SlidersHorizontal },
]

function NavItem({
  to,
  label,
  icon: Icon,
  end,
  onClick,
}: {
  to: string
  label: string
  icon: typeof LayoutDashboard
  end?: boolean
  onClick?: () => void
}) {
  return (
    <NavLink
      to={to}
      end={end}
      onClick={onClick}
      className={({ isActive }) =>
        cn(
          'group flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition',
          isActive ? 'bg-brand-600 text-white shadow-sm' : 'text-slate-300 hover:bg-white/10 hover:text-white',
        )
      }
    >
      <Icon className="h-4 w-4 shrink-0" />
      {label}
    </NavLink>
  )
}

export function AppLayout() {
  const { user, isAdmin, logout } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [unread, setUnread] = useState(0)

  useEffect(() => {
    setSidebarOpen(false)
  }, [location.pathname])

  useEffect(() => {
    let active = true

    function refreshUnread() {
      notificationApi
        .unreadCount()
        .then((count) => {
          if (active) setUnread(count)
        })
        .catch(() => undefined)
    }

    void refreshUnread()
    window.addEventListener('notifications:changed', refreshUnread)
    return () => {
      active = false
      window.removeEventListener('notifications:changed', refreshUnread)
    }
  }, [location.pathname])

  async function handleLogout() {
    await logout()
    navigate('/login')
  }

  return (
    <div className="min-h-screen bg-slate-50">
      {sidebarOpen ? (
        <button
          type="button"
          aria-label="Close navigation"
          className="fixed inset-0 z-40 bg-slate-950/50 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      ) : null}

      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-50 flex w-64 flex-col bg-ink-950 text-white transition-transform duration-200 lg:translate-x-0',
          sidebarOpen ? 'translate-x-0' : '-translate-x-full',
        )}
      >
        <div className="flex h-16 items-center justify-between border-b border-white/10 px-5">
          <Link to="/dashboard" className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-600">
              <ShieldCheck className="h-5 w-5" />
            </span>
            <span>
              <span className="block text-sm font-bold leading-tight">Sentinel AI</span>
              <span className="block text-[10px] uppercase tracking-widest text-slate-400">Security platform</span>
            </span>
          </Link>
          <button
            type="button"
            className="rounded-md p-1 text-slate-400 hover:bg-white/10 hover:text-white lg:hidden"
            onClick={() => setSidebarOpen(false)}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 space-y-6 overflow-y-auto px-3 py-5">
          <div className="space-y-1">
            {mainNav.map((item) => (
              <NavItem key={item.to} {...item} />
            ))}
          </div>
          <div className="space-y-1">
            <p className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-widest text-slate-500">Account</p>
            {secondaryNav.map((item) => (
              <NavItem key={item.to} {...item} />
            ))}
          </div>
          {isAdmin ? (
            <div className="space-y-1">
              <p className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-widest text-slate-500">Administration</p>
              {adminNav.map((item) => (
                <NavItem key={item.to} {...item} />
              ))}
            </div>
          ) : null}
        </nav>

        <div className="border-t border-white/10 p-4">
          <div className="rounded-lg bg-white/5 p-3">
            <p className="text-xs font-semibold text-white">Continuous monitoring</p>
            <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
              Schedule scans and keep your security score up to date.
            </p>
            <Link to="/scheduled-scans" className="mt-2 inline-block text-[11px] font-semibold text-brand-300 hover:text-brand-200">
              Manage schedules →
            </Link>
          </div>
        </div>
      </aside>

      <div className="lg:pl-64">
        <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-slate-200 bg-white/90 px-4 backdrop-blur lg:px-8">
          <button
            type="button"
            className="rounded-md p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
            onClick={() => setSidebarOpen(true)}
          >
            <Menu className="h-5 w-5" />
          </button>
          <div className="hidden sm:block">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Security operations</p>
            <p className="text-sm font-medium text-slate-700">Welcome back, {user?.name.split(' ')[0] ?? 'there'}</p>
          </div>
          <div className="ml-auto flex items-center gap-2">
            <Button size="sm" onClick={() => navigate('/scans/new')} className="hidden sm:inline-flex">
              <ScanLine className="h-4 w-4" /> New scan
            </Button>
            <Link
              to="/notifications"
              className="relative rounded-md p-2 text-slate-500 transition hover:bg-slate-100 hover:text-slate-800"
              aria-label="Notifications"
            >
              <Bell className="h-5 w-5" />
              {unread > 0 ? (
                <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold text-white">
                  {unread > 9 ? '9+' : unread}
                </span>
              ) : null}
            </Link>
            <DropdownMenu.Root>
              <DropdownMenu.Trigger asChild>
                <button
                  type="button"
                  className="flex items-center gap-2 rounded-full border border-slate-200 bg-white py-1 pl-1 pr-2 text-sm transition hover:bg-slate-50"
                >
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-brand-100 text-xs font-bold text-brand-700">
                    {user?.initials ?? 'SA'}
                  </span>
                  <span className="hidden max-w-32 truncate text-xs font-medium text-slate-700 sm:block">{user?.name}</span>
                  <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
                </button>
              </DropdownMenu.Trigger>
              <DropdownMenu.Portal>
                <DropdownMenu.Content
                  align="end"
                  sideOffset={8}
                  className="z-50 w-56 rounded-lg border border-slate-200 bg-white p-1 shadow-lg"
                >
                  <div className="border-b border-slate-100 px-3 py-2">
                    <p className="truncate text-sm font-semibold text-slate-900">{user?.name}</p>
                    <p className="truncate text-xs text-slate-500">{user?.email}</p>
                  </div>
                  <DropdownMenu.Item
                    className="cursor-pointer rounded-md px-3 py-2 text-sm text-slate-700 outline-none hover:bg-slate-50"
                    onSelect={() => navigate('/settings')}
                  >
                    Profile & security
                  </DropdownMenu.Item>
                  <DropdownMenu.Item
                    className="cursor-pointer rounded-md px-3 py-2 text-sm text-slate-700 outline-none hover:bg-slate-50"
                    onSelect={() => navigate('/subscription')}
                  >
                    Billing & plan
                  </DropdownMenu.Item>
                  <DropdownMenu.Separator className="my-1 h-px bg-slate-100" />
                  <DropdownMenu.Item
                    className="flex cursor-pointer items-center gap-2 rounded-md px-3 py-2 text-sm text-red-600 outline-none hover:bg-red-50"
                    onSelect={() => void handleLogout()}
                  >
                    <LogOut className="h-4 w-4" /> Sign out
                  </DropdownMenu.Item>
                </DropdownMenu.Content>
              </DropdownMenu.Portal>
            </DropdownMenu.Root>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl px-4 py-6 lg:px-8 lg:py-8">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
