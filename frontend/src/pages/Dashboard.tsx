import {
  Wallet,
  TrendingUp,
  ShoppingCart,
  Package,
  ArrowRight,
  AlertTriangle,
} from 'lucide-react'

import { Link } from 'react-router'
import useInventory from '../hooks/useInventory'
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts'

import StatCard from '../components/StatCard'
import useCurrentDate from '../hooks/useCurrentDate'
import useSales from '../hooks/useSales'

import { paymentLabels } from '../types/sale'

import { formatCurrency } from '../utils/currency'

import useExpenses from '../hooks/useExpenses'

import {
  getBusinessDate,
} from '../utils/businessDate'

const nairobiDayFormatter = new Intl.DateTimeFormat(
  'en-KE',
  {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    timeZone: 'Africa/Nairobi',
  },
)

const weekdayFormatter = new Intl.DateTimeFormat(
  'en-KE',
  {
    weekday: 'short',
    timeZone: 'Africa/Nairobi',
  },
)

const saleTimeFormatter = new Intl.DateTimeFormat(
  'en-KE',
  {
    dateStyle: 'short',
    timeStyle: 'short',
    timeZone: 'Africa/Nairobi',
  },
)

function getDayKey(value: Date | string) {
  return nairobiDayFormatter.format(
    typeof value === 'string'
      ? new Date(value)
      : value,
  )
}


export default function Dashboard() {
  const currentDate = useCurrentDate()

  const { expenses } = useExpenses()

const businessToday = getBusinessDate(currentDate)

const todayExpenses = expenses
  .filter(
    (expense) =>
      expense.expenseDate === businessToday,
  )
  .reduce(
    (sum, expense) => sum + expense.amount,
    0,
  )

  const { sales } = useSales()

const todayKey = getDayKey(currentDate)

const todaysSales = sales.filter(
  (sale) => getDayKey(sale.createdAt) === todayKey,
)

const dashboardSummary = {
  todaySales: todaysSales.reduce(
    (sum, sale) => sum + sale.total,
    0,
  ) / 100,

  grossProfit: todaysSales.reduce(
    (sum, sale) =>
      sum + sale.total - sale.costTotal,
    0,
  ) / 100,

  transactions: todaysSales.length,
}
const todayOperatingProfit =
  dashboardSummary.grossProfit -
  todayExpenses / 100

// Calculate sales for the last seven days.
const weeklySales = Array.from(
  { length: 7 },
  (_, index) => {
    const date = new Date(
      currentDate.getTime() -
      (6 - index) * 86_400_000,
    )

    const dateKey = getDayKey(date)

    const dailyTotal = sales
      .filter(
        (sale) =>
          getDayKey(sale.createdAt) === dateKey,
      )
      .reduce(
        (sum, sale) => sum + sale.total,
        0,
      )

    return {
      day: weekdayFormatter.format(date),
      sales: dailyTotal / 100,
    }
  },
)

// Latest five completed transactions.
const recentSales = [...sales]
  .sort((a, b) => b.id - a.id)
  .slice(0, 5)
  .map((sale) => ({
    id: sale.receiptNumber,

    itemCount: sale.items.reduce<number>(
      (sum, item) => sum + item.quantity,
      0,
    ),

    paymentMethod:
      paymentLabels[sale.paymentMethod],

    total: sale.total / 100,

    time: saleTimeFormatter.format(
      new Date(sale.createdAt),
    ),
  }))

const {
  products,
  lowStockProducts: inventoryLowStock,
  storageError,
} = useInventory()

const lowStockProducts = inventoryLowStock
  .slice(0, 5)
  .map((product) => ({
    id: product.id,
    name: product.name,
    quantity: product.stockQuantity,
    reorderLevel: product.reorderLevel,
  }))

const today = new Intl.DateTimeFormat('en-KE', {
  dateStyle: 'full',
  timeZone: 'Africa/Nairobi',
}).format(currentDate)

  return (
    <div className="space-y-6">

      {/* Page heading */}
      <div
        className="flex flex-col gap-4
                   sm:flex-row sm:items-center
                   sm:justify-between"
      >
        <div>
          <h1
            className="text-2xl font-bold
                       tracking-tight sm:text-3xl"
          >
            Business Overview
          </h1>

          <p className="mt-1 text-sm text-slate-500">
            {today}
          </p>
        </div>

        <Link
          to="/pos"
          className="inline-flex items-center
                     justify-center gap-2 rounded-lg
                     bg-brand-700 px-5 py-3
                     text-sm font-semibold text-white
                     hover:bg-brand-800"
        >
          <ShoppingCart size={18} />
          New Sale
        </Link>
      </div>

      {/* Demonstration notice */}
      <div
        className="rounded-lg border border-amber-200
                   bg-amber-50 p-3 text-sm
                   text-amber-800"
      >
        Development preview — inventory information is live
        within this browser. Sales and profit figures are
        still demonstration data.
      </div>

      {/* Statistics cards */}
      <section
  className="grid grid-cols-1 gap-4
             sm:grid-cols-2 xl:grid-cols-3"
>
        <StatCard
          title="Today's Sales"
          value={
  storageError
    ? '—'
    : formatCurrency(dashboardSummary.todaySales)
}
          description="Total recorded sales"
          icon={Wallet}
          variant="green"
        />

        <StatCard
          title="Today's Gross Profit"
          value={
  storageError
    ? '—'
    : formatCurrency(dashboardSummary.grossProfit)
}
          description="Before operating expenses"
          icon={TrendingUp}
          variant="blue"
        />

        <StatCard
          title="Transactions"
         value={
  storageError
    ? '—'
    : String(dashboardSummary.transactions)
}
          description="Completed sales today"
          icon={ShoppingCart}
          variant="purple"
        />

        <StatCard
  title="Low Stock"
  value={
    storageError
      ? '—'
      : String(inventoryLowStock.length)
  }
  description="Products requiring attention"
  icon={Package}
  variant="orange"
        />

        <StatCard
  title="Today's Expenses"
  value={
    storageError
      ? '—'
      : formatCurrency(todayExpenses / 100)
  }
  description="Recorded operating expenses"
  icon={Wallet}
  variant="orange"
/>

<StatCard
  title="Today's Operating Profit"
  value={
    storageError
      ? '—'
      : formatCurrency(todayOperatingProfit)
  }
  description="Estimated profit after expenses"
  icon={TrendingUp}
  variant={
    todayOperatingProfit >= 0
      ? 'green'
      : 'orange'
  }
/>


      </section>

      {/* Sales chart and low stock */}
      <section
        className="grid grid-cols-1 gap-6
                   xl:grid-cols-3"
      >

        {/* Weekly sales chart */}
        <div
          className="min-w-0 rounded-xl border
                     border-slate-200 bg-white p-5
                     shadow-sm xl:col-span-2"
        >
          <h2 className="text-lg font-semibold">
           Sales performance over the last seven days
          </h2>

          <p className="mt-1 text-sm text-slate-500">
            Sales performance by day
          </p>

          <div className="mt-6 h-72 w-full">
            <ResponsiveContainer
              width="100%"
              height="100%"
            >
              <BarChart data={weeklySales}>
                <CartesianGrid
                  strokeDasharray="3 3"
                  vertical={false}
                  stroke="#e2e8f0"
                />

                <XAxis
                  dataKey="day"
                  axisLine={false}
                  tickLine={false}
                  fontSize={12}
                />

                <YAxis
                  axisLine={false}
                  tickLine={false}
                  fontSize={12}
                  width={45}
                  tickFormatter={(value: number) =>
                    `${value / 1000}k`
                  }
                />

                <Tooltip />

                <Bar
                  dataKey="sales"
                  name="Sales (KES)"
                  fill="#059669"
                  radius={[5, 5, 0, 0]}
                  maxBarSize={48}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Low stock alerts */}
        <div
          className="rounded-xl border
                     border-slate-200 bg-white p-5
                     shadow-sm"
        >
          <div className="flex items-center gap-2">
            <AlertTriangle
              size={20}
              className="text-orange-500"
            />

            <h2 className="text-lg font-semibold">
              Low Stock Alerts
            </h2>
          </div>

          <p className="mt-1 text-sm text-slate-500">
            Products that need restocking
          </p>

          <div className="mt-5 divide-y divide-slate-100">
  {storageError && (
    <p className="py-4 text-sm text-red-600">
      Inventory information is unavailable.
    </p>
  )}
  {!storageError && lowStockProducts.length === 0 && (
    <p className="py-4 text-sm text-slate-500">
      {products.length === 0
        ? 'No products have been registered yet.'
        : 'No active products require restocking.'}
    </p>
  )}
  {lowStockProducts.map((product) => (
    <div
                key={product.id}
                className="flex items-center
                           justify-between gap-3 py-4"
              >
                <div>
                  <p className="text-sm font-medium">
                    {product.name}
                  </p>

                  <p className="text-xs text-slate-500">
                    Reorder at {product.reorderLevel}
                  </p>
                </div>

                <span
                  className={`rounded-full px-3 py-1
                              text-xs font-medium ${
                    product.quantity === 0
                      ? 'bg-red-100 text-red-700'
                      : 'bg-orange-100 text-orange-700'
                  }`}
                >
                  {product.quantity === 0
                    ? 'Out of stock'
                    : `${product.quantity} left`}
                </span>
              </div>
            ))}
          </div>

          <Link
            to="/inventory"
            className="mt-4 flex items-center gap-2
                       text-sm font-medium
                       text-brand-700 hover:underline"
          >
            View Inventory
            <ArrowRight size={16} />
          </Link>
        </div>
      </section>

      {/* Recent transactions */}
      <section
        className="rounded-xl border border-slate-200
                   bg-white shadow-sm"
      >
        <div
          className="flex flex-wrap items-center
                     justify-between gap-3 p-5"
        >
          <div>
            <h2 className="text-lg font-semibold">
              Recent Sales
            </h2>

            <p className="mt-1 text-sm text-slate-500">
              Latest completed transactions
            </p>
          </div>

          <Link
            to="/sales"
            className="flex items-center gap-2
                       text-sm font-medium text-brand-700
                       hover:underline"
          >
            View All
            <ArrowRight size={16} />
          </Link>
        </div>

        <div className="overflow-x-auto">
          <table
            className="w-full whitespace-nowrap
                       text-left text-sm"
          >
            <thead
              className="border-y border-slate-100
                         bg-slate-50 text-xs
                         text-slate-500"
            >
              <tr>
                <th className="px-5 py-3">Sale ID</th>
                <th className="px-5 py-3">Items</th>
                <th className="px-5 py-3">Payment</th>
                <th className="px-5 py-3">Time</th>
                <th className="px-5 py-3 text-right">
                  Amount
                </th>
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-100">
                {recentSales.length === 0 && (
  <tr>
    <td
      colSpan={5}
      className="px-5 py-8 text-center
                 text-sm text-slate-500"
    >
      {storageError
        ? storageError
        : 'Development mode — sales and inventory are based on records stored in this browser.'}
    </td>
  </tr>
)}
              {recentSales.map((sale) => (
                <tr
                  key={sale.id}
                  className="hover:bg-slate-50"
                >
                  <td className="px-5 py-4 font-medium">
                    {sale.id}
                  </td>

                  <td className="px-5 py-4">
                    {sale.itemCount}
                  </td>

                  <td className="px-5 py-4">
                    <span
                      className="rounded-full
                                 bg-brand-50 px-3 py-1
                                 text-xs text-brand-700"
                    >
                      {sale.paymentMethod}
                    </span>
                  </td>

                  <td className="px-5 py-4 text-slate-500">
                    {sale.time}
                  </td>

                  <td
                    className="px-5 py-4 text-right
                               font-semibold"
                  >
                    {formatCurrency(sale.total)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}