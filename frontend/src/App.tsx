import { lazy } from 'react'

import { Routes, Route } from 'react-router'

import MainLayout from './layouts/MainLayout'
import Placeholder from './pages/Placeholder'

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

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<MainLayout />}>

        <Route index element={<Dashboard />} />

        <Route
          path="pos"
          element={<POS />}
        />

        <Route
          path="products"
          element={<Products />}
        />

        <Route
          path="inventory"
          element={<Inventory />}
        />

        <Route
          path="sales"
          element={<Sales />}
        />

        <Route
          path="purchases"
          element={
            <Placeholder
              title="Purchases"
              description="Manage suppliers and stock purchases."
            />
          }
        />

        <Route
          path="expenses"
          element={
            <Placeholder
              title="Expenses"
              description="Record business operating expenses."
            />
          }
        />

        <Route
          path="reports"
          element={
            <Placeholder
              title="Reports"
              description="Analyze business performance and profitability."
            />
          }
        />

        <Route
          path="employees"
          element={
            <Placeholder
              title="Employees"
              description="Manage employee accounts and permissions."
            />
          }
        />

        <Route
          path="settings"
          element={
            <Placeholder
              title="Settings"
              description="Configure your business preferences."
            />
          }
        />

        <Route
          path="*"
          element={
            <Placeholder
              title="Page Not Found"
              description="The requested page does not exist."
            />
          }
        />

      </Route>
    </Routes>
  )
}