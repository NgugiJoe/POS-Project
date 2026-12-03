import { Routes, Route } from 'react-router'

import MainLayout from './layouts/MainLayout'
import Dashboard from './pages/Dashboard'
import Placeholder from './pages/Placeholder'

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<MainLayout />}>

        <Route index element={<Dashboard />} />

        <Route
          path="pos"
          element={
            <Placeholder
              title="Point of Sale"
              description="Record customer sales and payments."
            />
          }
        />

        <Route
          path="products"
          element={
            <Placeholder
              title="Products"
              description="Manage products, categories and prices."
            />
          }
        />

        <Route
          path="inventory"
          element={
            <Placeholder
              title="Inventory"
              description="Track stock quantities and movements."
            />
          }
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
          path="sales"
          element={
            <Placeholder
              title="Sales History"
              description="View completed sales and transactions."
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