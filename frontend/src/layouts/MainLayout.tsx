import { Suspense, useState } from 'react'
import {
  NavLink,
  Outlet,
  useLocation,
} from 'react-router'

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
} from 'lucide-react'

const navigation = [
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

  const currentPage =
    navigation.find(
      (item) =>
        item.path === location.pathname,
    )?.name ?? 'RetailShop'

  function renderNavigation() {
    return navigation.map((item) => {
      const Icon = item.icon

      return (
        <NavLink
          key={item.path}
          to={item.path}
          end={item.path === '/'}
          onClick={() => setMenuOpen(false)}
          className={({ isActive }) =>
            `flex items-center gap-3 rounded-lg
             px-4 py-3 text-sm font-medium
             transition-colors ${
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
      <aside
        className="fixed inset-y-0 left-0 z-30
                   hidden w-64 flex-col
                   bg-brand-950 text-white lg:flex"
      >
        <div className="flex items-center gap-3 p-6">
          <div
            className="rounded-xl bg-brand-700 p-3"
          >
            <Store size={24} />
          </div>

          <div>
            <h1 className="text-lg font-bold">
              RetailShop
            </h1>

            <p className="text-xs text-brand-200">
              Management System
            </p>
          </div>
        </div>

        <nav
          aria-label="Main navigation"
          className="flex-1 space-y-1
                     overflow-y-auto px-3 py-4"
        >
          {renderNavigation()}
        </nav>

        <div
          className="border-t border-brand-800
                     p-5 text-xs text-brand-200"
        >
          RetailShop v0.1.0
        </div>
      </aside>

      {/* Main application */}
      <div className="lg:pl-64">

        {/* Header */}
        <header
          className="sticky top-0 z-20
                     border-b border-slate-200
                     bg-white"
        >
          <div
            className="flex h-16 items-center
                       justify-between px-4 sm:px-6"
          >
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setMenuOpen(!menuOpen)}
                aria-label="Toggle navigation menu"
                aria-expanded={menuOpen}
                aria-controls="mobile-navigation"
                className="rounded-lg p-2
                           hover:bg-slate-100 lg:hidden"
              >
                {menuOpen ? (
                  <X size={24} />
                ) : (
                  <Menu size={24} />
                )}
              </button>

              <h2 className="text-lg font-semibold">
                {currentPage}
              </h2>
            </div>

            <div className="flex items-center gap-3">
              <div
                className="flex h-10 w-10 items-center
                           justify-center rounded-full
                           bg-brand-100 font-semibold
                           text-brand-800"
              >
                A
              </div>

              <div className="hidden sm:block">
                <p className="text-sm font-medium">
                  Administrator
                </p>

                <p className="text-xs text-slate-500">
                  Demo account
                </p>
              </div>
            </div>
          </div>

          {/* Mobile navigation */}
          {menuOpen && (
            <nav
              id="mobile-navigation"
              aria-label="Mobile navigation"
              className="max-h-[70vh] space-y-1
                         overflow-y-auto bg-brand-950
                         p-3 lg:hidden"
            >
              {renderNavigation()}
            </nav>
          )}
        </header>

        {/* Current page */}
        <main className="p-4 sm:p-6 lg:p-8">
  <Suspense
    fallback={
      <div className="flex min-h-64 items-center
                      justify-center">
        <div
          role="status"
          className="flex items-center gap-3
                     text-sm text-slate-500"
        >
          <div className="h-6 w-6 animate-spin
                          rounded-full border-2
                          border-brand-600
                          border-t-transparent" />

          Loading page...
        </div>
      </div>
    }
  >
    <Outlet />
  </Suspense>
</main>
      </div>
    </div>
  )
}