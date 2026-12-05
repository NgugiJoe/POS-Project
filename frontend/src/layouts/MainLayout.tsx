import { Suspense, useState } from 'react'

import {
  NavLink,
  Outlet,
  useLocation,
} from 'react-router'

import type { LucideIcon } from 'lucide-react'

import {
  LayoutDashboard,
  ShoppingCart,
  Package,
  Warehouse,
  Truck,
  ReceiptText,
  Wallet,
  ChartNoAxesCombined,
  Users,
  Settings,
  Store,
  Menu,
  X,
  LogOut,
} from 'lucide-react'

import useAccess from '../hooks/useAccess'
import { refreshData } from '../hooks/useResource'
import { useWriteState } from '../services/writeService'
import RecoveryPanel from '../components/RecoveryPanel'
import PasswordChange from '../components/PasswordChange'

import type { AppPath } from '../types/access'

import {
  canAccess,
  roleLabels,
} from '../types/access'

interface NavigationItem {
  name: string
  path: AppPath
  icon: LucideIcon
}

const navigation: NavigationItem[] = [
  {
    name: 'Dashboard',
    path: '/',
    icon: LayoutDashboard,
  },
  {
    name: 'Point of Sale',
    path: '/pos',
    icon: ShoppingCart,
  },
  {
    name: 'Products',
    path: '/products',
    icon: Package,
  },
  {
    name: 'Inventory',
    path: '/inventory',
    icon: Warehouse,
  },
  {
    name: 'Purchases',
    path: '/purchases',
    icon: Truck,
  },
  {
    name: 'Sales History',
    path: '/sales',
    icon: ReceiptText,
  },
  {
    name: 'Expenses',
    path: '/expenses',
    icon: Wallet,
  },
  {
    name: 'Reports',
    path: '/reports',
    icon: ChartNoAxesCombined,
  },
  {
    name: 'Employees',
    path: '/employees',
    icon: Users,
  },
  {
    name: 'Settings',
    path: '/settings',
    icon: Settings,
  },
]

export default function MainLayout() {
  const [menuOpen, setMenuOpen] = useState(false)

  const location = useLocation()

  const {
    employee,
    settings,
    signOut,
    busy: authBusy,
    storageError: sessionError,
    refreshSession,
  } = useAccess()

  const { busy, pending, storageError, recoveryVersion } = useWriteState()
  const [passwordOpen, setPasswordOpen] = useState(false)
  const [logoutError, setLogoutError] = useState('')
  async function logout() { if (busy || authBusy) return; if (pending.length && !window.confirm('A transaction is unresolved. Sign out anyway? Its recovery key remains in this browser.')) return; try { await signOut() } catch (e) { setLogoutError(String(e)) } }

  if (!employee) {
    return null
  }

  const visibleNavigation = navigation.filter(
    (item) => canAccess(employee.role, item.path),
  )

  const currentPage =
    visibleNavigation.find(
      (item) => item.path === location.pathname,
    )?.name ?? settings.businessName

  const initials = employee.name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0])
    .join('')
    .toUpperCase()

  function renderNavigation() {
    return visibleNavigation.map((item) => {
      const Icon = item.icon

      return (
        <NavLink
          key={item.path}
          to={item.path}
          end={item.path === '/'}
          onClick={() => setMenuOpen(false)}
          className={({ isActive }) =>
            `flex items-center gap-3 rounded-lg px-4 py-3
             text-sm font-medium transition-colors ${
               isActive
                 ? 'bg-brand-700 text-white'
                 : 'text-brand-100 hover:bg-brand-800'
             }`
          }
        >
          <Icon size={19} />

          <span>{item.name}</span>
        </NavLink>
      )
    })
  }

  return (
    <div className="min-h-screen bg-slate-50">

      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col bg-brand-950 text-white lg:flex">

        <div className="flex items-center gap-3 p-6">
          <div className="shrink-0 rounded-xl bg-brand-700 p-3">
            <Store size={24} />
          </div>

          <div className="min-w-0">
            <h1 className="wrap-break-word text-lg font-bold">
              {settings.businessName}
            </h1>

            <p className="text-xs text-brand-200">
              {roleLabels[employee.role]}
            </p>
          </div>
        </div>

        <nav
          aria-label="Main navigation"
          className="flex-1 space-y-1 overflow-y-auto px-3 py-4"
        >
          {renderNavigation()}
        </nav>

        <div className="space-y-3 border-t border-brand-800 p-4">
          <button
            type="button"
            onClick={() => void logout()}
            disabled={busy || authBusy}
            className="flex w-full items-center gap-3 rounded-lg px-4 py-3 text-sm font-medium text-brand-100 hover:bg-brand-800"
          >
            <LogOut size={19} />
            Sign Out
          </button>

          <p className="px-4 text-xs text-brand-200">
            Connected to Django
          </p>
        </div>
      </aside>

      {/* Main application */}
      <div className="min-w-0 lg:pl-64">

        <header className="sticky top-0 z-20 border-b border-slate-200 bg-white">
          <div className="flex min-h-16 items-center justify-between gap-3 px-4 py-2 sm:px-6">

            <div className="flex min-w-0 items-center gap-3">
              <button
                type="button"
                onClick={() => setMenuOpen(!menuOpen)}
                aria-label="Toggle navigation menu"
                aria-expanded={menuOpen}
                className="shrink-0 rounded-lg p-2 hover:bg-slate-100 lg:hidden"
              >
                {menuOpen
                  ? <X size={24} />
                  : <Menu size={24} />}
              </button>

              <h2 className="truncate text-lg font-semibold">
                {currentPage}
              </h2>
            </div>

            {/* Current employee */}
            <div className="flex shrink-0 items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-brand-100 text-sm font-semibold text-brand-800">
                {initials}
              </div>

              <div className="hidden sm:block">
                <p className="max-w-40 truncate text-sm font-medium">
                  {employee.name}
                </p>

                <p className="text-xs text-slate-500">
                  {roleLabels[employee.role]}
                </p>
              </div>

              <button
                type="button"
                onClick={() => void logout()}
            disabled={busy || authBusy}
                aria-label="Sign out"
                title="Sign out"
                className="rounded-lg p-2 text-slate-500 hover:bg-red-50 hover:text-red-600 lg:hidden"
              >
                <LogOut size={20} />
              </button>
            </div>
          </div>

          {/* Mobile navigation */}
          {menuOpen && (
            <nav
              aria-label="Mobile navigation"
              className="max-h-[70vh] space-y-1 overflow-y-auto bg-brand-950 p-3 lg:hidden"
            >
              {renderNavigation()}

              <div className="border-t border-brand-800 px-4 py-3 text-xs text-brand-200">
                {employee.name} · {roleLabels[employee.role]}
              </div>
            </nav>
          )}
        </header>

        <main className="p-4 sm:p-6 lg:p-8">
          <div className="mb-3 flex flex-wrap justify-end gap-3 text-sm"><button className="text-brand-700 underline" onClick={() => { void refreshSession(); refreshData() }}>Refresh records</button><button className="text-brand-700 underline" disabled={busy || pending.length > 0 || Boolean(sessionError)} onClick={() => setPasswordOpen(!passwordOpen)}>Change my password</button></div>
          {sessionError && <p role="alert" className="mb-3 rounded bg-red-50 p-3 text-red-700">{sessionError}</p>}
          {logoutError && <p role="alert" className="text-red-700">{logoutError}</p>}
          <RecoveryPanel />
          {passwordOpen && <PasswordChange onClose={() => setPasswordOpen(false)}/>}
          <fieldset disabled={busy || pending.length > 0 || Boolean(storageError) || Boolean(sessionError)} className="min-w-0">
          <Suspense
            fallback={
              <div className="flex min-h-64 items-center justify-center">
                <div
                  role="status"
                  className="flex items-center gap-3 text-sm text-slate-500"
                >
                  <div className="h-6 w-6 animate-spin rounded-full border-2 border-brand-600 border-t-transparent" />

                  Loading page...
                </div>
              </div>
            }
          >
            <Outlet key={recoveryVersion} />
          </Suspense>
          </fieldset>
        </main>
      </div>
    </div>
  )
}