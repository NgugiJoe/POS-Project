import { lazy, useEffect } from 'react'

import {
  Routes,
  Route,
  Navigate,
} from 'react-router'

import MainLayout from './layouts/MainLayout'

import Login from './pages/Login'

import useAccess from './hooks/useAccess'
import { startSessionMonitoring } from './services/accessService'

import {
  RequireSession,
  RequireAccess,
} from './components/auth/RouteGuard'

// Lazy-loaded application pages
const Dashboard = lazy(
  () => import('./pages/Dashboard'),
)

const Products = lazy(
  () => import('./pages/Products'),
)

const Inventory = lazy(
  () => import('./pages/Inventory'),
)

const POS = lazy(
  () => import('./pages/POS'),
)

const Sales = lazy(
  () => import('./pages/Sales'),
)

const Purchases = lazy(
  () => import('./pages/Purchases'),
)

const Expenses = lazy(
  () => import('./pages/Expenses'),
)

const Reports = lazy(
  () => import('./pages/Reports'),
)

const Employees = lazy(
  () => import('./pages/Employees'),
)

const Settings = lazy(
  () => import('./pages/Settings'),
)

export default function App() {
  const { settings, loading, epoch } = useAccess()

  useEffect(startSessionMonitoring, [])

  useEffect(() => {
    document.title = settings.businessName
  }, [settings.businessName])

  if (loading) return <main className="p-8 text-center" role="status">Checking Django session…</main>

  return (
    <Routes key={epoch}>

      {/* Public login route */}
      <Route
        path="/login"
        element={<Login />}
      />

      {/* Authenticated routes */}
      <Route element={<RequireSession />}>

        <Route path="/" element={<MainLayout />}>

          <Route
            index
            element={
              <RequireAccess path="/">
                <Dashboard />
              </RequireAccess>
            }
          />

          <Route
            path="pos"
            element={
              <RequireAccess path="/pos">
                <POS />
              </RequireAccess>
            }
          />

          <Route
            path="products"
            element={
              <RequireAccess path="/products">
                <Products />
              </RequireAccess>
            }
          />

          <Route
            path="inventory"
            element={
              <RequireAccess path="/inventory">
                <Inventory />
              </RequireAccess>
            }
          />

          <Route
            path="purchases"
            element={
              <RequireAccess path="/purchases">
                <Purchases />
              </RequireAccess>
            }
          />

          <Route
            path="sales"
            element={
              <RequireAccess path="/sales">
                <Sales />
              </RequireAccess>
            }
          />

          <Route
            path="expenses"
            element={
              <RequireAccess path="/expenses">
                <Expenses />
              </RequireAccess>
            }
          />

          <Route
            path="reports"
            element={
              <RequireAccess path="/reports">
                <Reports />
              </RequireAccess>
            }
          />

          <Route
            path="employees"
            element={
              <RequireAccess path="/employees">
                <Employees />
              </RequireAccess>
            }
          />

          <Route
            path="settings"
            element={
              <RequireAccess path="/settings">
                <Settings />
              </RequireAccess>
            }
          />

          {/* Unknown routes */}
          <Route
            path="*"
            element={<Navigate to="/" replace />}
          />

        </Route>
      </Route>
    </Routes>
  )
}