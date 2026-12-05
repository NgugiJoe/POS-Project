import { useState } from 'react'

import {
  Wallet,
  TrendingUp,
  ReceiptText,
  ChartNoAxesCombined,
} from 'lucide-react'

import StatCard from '../components/StatCard'

import useResource from '../hooks/useResource'
import { retailApi } from '../api/retail'
import type { ReportFilter } from '../api/contracts'
import useCurrentDate from '../hooks/useCurrentDate'

import {
  getBusinessDate,
  shiftBusinessDate,
  isBusinessDate,
  formatBusinessDate,
} from '../utils/businessDate'


import { formatCurrency } from '../utils/currency'

type ReportPeriod =
  | 'today'
  | 'week'
  | 'month'
  | 'custom'

const periods: {
  value: ReportPeriod
  label: string
}[] = [
  { value: 'today', label: 'Today' },
  { value: 'week', label: 'Last 7 Days' },
  { value: 'month', label: 'This Month' },
  { value: 'custom', label: 'Custom' },
]

function money(amount: number) {
  return formatCurrency(amount / 100)
}

function MoneyRow({
  label,
  amount,
  strong = false,
}: {
  label: string
  amount: number
  strong?: boolean
}) {
  return (
    <div
      className={`flex items-center justify-between gap-3 py-3 ${
        strong
          ? 'border-t border-slate-200 font-semibold'
          : ''
      }`}
    >
      <span className="text-sm text-slate-600">
        {label}
      </span>

      <span
        className={`shrink-0 text-sm tabular-nums ${
          amount < 0
            ? 'text-red-600'
            : strong
              ? 'text-brand-700'
              : 'text-slate-900'
        } ${strong ? 'font-bold' : 'font-medium'}`}
      >
        {money(amount)}
      </span>
    </div>
  )
}

export default function Reports() {
  const currentDate = useCurrentDate()

  const today = getBusinessDate(currentDate)

  const [period, setPeriod] =
    useState<ReportPeriod>('today')

  const [customStart, setCustomStart] =
    useState(today)

  const [customEnd, setCustomEnd] =
    useState(today)

  const startDate =
    period === 'week'
      ? shiftBusinessDate(today, -6)
      : period === 'month'
        ? `${today.slice(0, 7)}-01`
        : period === 'custom'
          ? customStart
          : today

  const endDate =
    period === 'custom'
      ? customEnd
      : today

  const validRange =
    isBusinessDate(startDate) &&
    isBusinessDate(endDate) &&
    startDate <= endDate &&
    endDate <= today

  const filter: ReportFilter = { period: 'custom', startDate, endDate }
  const { data, storageError } = useResource(`financial:${startDate}:${endDate}`, async () => (await retailApi.reports.financial(filter)).data, validRange)
  const report = data && validRange && !storageError ? {
    ...data,
    revenue: data.salesRevenue,
    purchaseTotal: data.totalPurchases,
    moneyIn: data.salesRevenue,
    moneyOut: data.supplierPayments + data.operatingExpenses,
    cashSales: data.paymentBreakdown.find(row => row.paymentMethod === 'cash')?.total ?? 0,
    mpesaSales: data.paymentBreakdown.find(row => row.paymentMethod === 'mpesa')?.total ?? 0,
  } : null

  return (
    <div className="space-y-6">

      {/* Page heading */}
      <div>
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
          Financial Reports
        </h1>

        <p className="mt-1 text-sm text-slate-500">
          Monitor sales, expenses and business profitability.
        </p>
      </div>

      {storageError && (
        <p
          role="alert"
          className="rounded-lg bg-red-50 p-3 text-sm text-red-700"
        >
          {storageError}
        </p>
      )}

      {/* Date range selection */}
      <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {periods.map((item) => (
            <button
              key={item.value}
              type="button"
              aria-pressed={period === item.value}
              onClick={() => setPeriod(item.value)}
              className={`rounded-lg border px-3 py-3 text-sm font-medium ${
                period === item.value
                  ? 'border-brand-700 bg-brand-700 text-white'
                  : 'border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {period === 'custom' && (
          <div className="grid gap-3 sm:grid-cols-2">

            <label className="block text-sm font-medium">
              Start Date

              <input
                type="date"
                value={customStart}
                max={today}
                onChange={(event) =>
                  setCustomStart(event.target.value)
                }
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-3 text-base"
              />
            </label>

            <label className="block text-sm font-medium">
              End Date

              <input
                type="date"
                value={customEnd}
                min={customStart || undefined}
                max={today}
                onChange={(event) =>
                  setCustomEnd(event.target.value)
                }
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-3 text-base"
              />
            </label>
          </div>
        )}

        {validRange ? (
          <p className="text-sm text-slate-500">
            Reporting period:{' '}
            {formatBusinessDate(startDate)}
            {startDate !== endDate &&
              ` — ${formatBusinessDate(endDate)}`}
          </p>
        ) : (
          <p
            role="alert"
            className="text-sm text-red-600"
          >
            Select a valid date range ending today
            or earlier.
          </p>
        )}
      </section>

      {report && (
        <>
          {/* Main financial statistics */}
          <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              title="Sales Revenue"
              value={money(report.revenue)}
              description={`${report.transactions} completed transactions`}
              icon={Wallet}
              variant="green"
            />

            <StatCard
              title="Gross Profit"
              value={money(report.grossProfit)}
              description="Revenue less product costs"
              icon={TrendingUp}
              variant="blue"
            />

            <StatCard
              title="Operating Expenses"
              value={money(report.operatingExpenses)}
              description="Recorded business expenditure"
              icon={ReceiptText}
              variant="orange"
            />

            <StatCard
              title="Operating Profit"
              value={money(report.operatingProfit)}
              description="Estimated profit after expenses"
              icon={ChartNoAxesCombined}
              variant={
                report.operatingProfit >= 0
                  ? 'green'
                  : 'orange'
              }
            />
          </section>

          {/* Additional sales indicators */}
          <section className="grid grid-cols-2 gap-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:grid-cols-4">
            <div>
              <p className="text-xs text-slate-500">
                Transactions
              </p>

              <p className="mt-2 text-xl font-bold">
                {report.transactions}
              </p>
            </div>

            <div>
              <p className="text-xs text-slate-500">
                Units Sold
              </p>

              <p className="mt-2 text-xl font-bold">
                {report.itemsSold}
              </p>
            </div>

            <div>
              <p className="text-xs text-slate-500">
                Gross Margin
              </p>

              <p className="mt-2 text-xl font-bold">
                {report.grossMargin !== null
                  ? `${report.grossMargin.toFixed(1)}%`
                  : '—'}
              </p>
            </div>

            <div>
              <p className="text-xs text-slate-500">
                Operating Margin
              </p>

              <p className="mt-2 text-xl font-bold">
                {report.operatingMargin !== null
                  ? `${report.operatingMargin.toFixed(1)}%`
                  : '—'}
              </p>
            </div>
          </section>

          <div className="grid items-start gap-6 xl:grid-cols-2">

            {/* Profit statement */}
            <section className="min-w-0 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="text-lg font-semibold">
                Profit Statement
              </h2>

              <p className="mt-1 text-sm text-slate-500">
                Estimated profit for the selected period.
              </p>

              <div className="mt-4">
                <MoneyRow
                  label="Sales Revenue"
                  amount={report.revenue}
                />

                <MoneyRow
                  label="Cost of Goods Sold"
                  amount={-report.costOfGoodsSold}
                />

                <MoneyRow
                  label="Gross Profit"
                  amount={report.grossProfit}
                  strong
                />

                <MoneyRow
                  label="Operating Expenses"
                  amount={-report.operatingExpenses}
                />

                <MoneyRow
                  label="Operating Profit"
                  amount={report.operatingProfit}
                  strong
                />
                <MoneyRow label="Recorded Inventory Losses" amount={-report.inventoryLosses} />
                <MoneyRow label="Adjusted Operating Profit" amount={report.adjustedOperatingProfit} strong />
              </div>
            </section>

            {/* Recorded money movement */}
            <section className="min-w-0 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="text-lg font-semibold">
                Money Movement
              </h2>

              <p className="mt-1 text-sm text-slate-500">
                Recorded inflows and outflows during
                the selected period.
              </p>

              <div className="mt-4">
                <MoneyRow
                  label="Sales Received"
                  amount={report.moneyIn}
                />

                <MoneyRow
                  label="Supplier Payments"
                  amount={-report.supplierPayments}
                />

                <MoneyRow
                  label="Operating Expenses"
                  amount={-report.operatingExpenses}
                />

                <MoneyRow
                  label="Total Money Out"
                  amount={-report.moneyOut}
                  strong
                />

                <MoneyRow
                  label="Net Money Movement"
                  amount={report.netMoneyMovement}
                  strong
                />
              </div>

              <p className="mt-3 text-xs text-slate-500">
                This is not your actual cash,
                bank or M-Pesa balance.
              </p>
            </section>

            {/* Sales payment methods */}
            <section className="min-w-0 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="text-lg font-semibold">
                Sales by Payment Method
              </h2>

              <div className="mt-4">
                <MoneyRow
                  label="Cash Sales"
                  amount={report.cashSales}
                />

                <MoneyRow
                  label="M-Pesa Sales"
                  amount={report.mpesaSales}
                />

                <MoneyRow
                  label="Total Sales"
                  amount={report.revenue}
                  strong
                />
              </div>

              {report.revenue > 0 && (
                <>
                  <div
                    role="img"
                    aria-label="Cash and M-Pesa sales distribution"
                    className="mt-4 flex h-3 overflow-hidden rounded-full bg-slate-100"
                  >
                    <div
                      className="bg-emerald-600"
                      style={{
                        width: `${
                          report.cashSales /
                          report.revenue * 100
                        }%`,
                      }}
                    />

                    <div
                      className="bg-blue-600"
                      style={{
                        width: `${
                          report.mpesaSales /
                          report.revenue * 100
                        }%`,
                      }}
                    />
                  </div>

                  <div className="mt-3 flex flex-wrap justify-between gap-2 text-xs text-slate-500">
                    <span>
                      Cash: {(
                        report.cashSales /
                        report.revenue * 100
                      ).toFixed(1)}%
                    </span>

                    <span>
                      M-Pesa: {(
                        report.mpesaSales /
                        report.revenue * 100
                      ).toFixed(1)}%
                    </span>
                  </div>
                </>
              )}
            </section>

            {/* Purchases and supplier balances */}
            <section className="min-w-0 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="text-lg font-semibold">
                Purchases &amp; Suppliers
              </h2>

              <div className="mt-4">
                <MoneyRow
                  label="Purchases Received"
                  amount={report.purchaseTotal}
                />

                <MoneyRow
                  label="Payments Made"
                  amount={report.supplierPayments}
                />

                <MoneyRow
                  label="Outstanding at End of Period"
                  amount={report.supplierOutstanding}
                  strong
                />
              </div>

              <p className="mt-3 text-xs text-slate-500">
                Outstanding balance covers all
                purchases, not just the selected period.
              </p>
            </section>
          </div>

          {/* Expense breakdown */}
          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-lg font-semibold">
              Expense Breakdown
            </h2>

            <p className="mt-1 text-sm text-slate-500">
              See where your business money is spent.
            </p>

            {report.expenseBreakdown.length === 0 ? (
              <p className="mt-5 py-4 text-sm text-slate-500">
                No expenses recorded for this period.
              </p>
            ) : (
              <div className="mt-5 space-y-5">
                {report.expenseBreakdown.map((item) => {
                  const percentage =
                    item.amount /
                    report.operatingExpenses * 100

                  return (
                    <div key={item.category}>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                        <span className="font-medium">
                          {item.category}
                        </span>

                        <span className="font-semibold">
                          {money(item.amount)}
                        </span>
                      </div>

                      <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100">
                        <div
                          className="h-full rounded-full bg-brand-600"
                          style={{
                            width: `${percentage}%`,
                          }}
                        />
                      </div>

                      <p className="mt-1 text-xs text-slate-500">
                        {percentage.toFixed(1)}% of expenses
                      </p>
                    </div>
                  )
                })}
              </div>
            )}
          </section>

          <p className="text-xs leading-relaxed text-slate-500">
            Reports use PostgreSQL records. Adjusted profit includes recorded damage, expiry and missing-stock costs; unrecorded costs, taxes and other accounting adjustments are excluded. Recorded money movement is not the actual till balance.
          </p>
        </>
      )}
    </div>
  )
}