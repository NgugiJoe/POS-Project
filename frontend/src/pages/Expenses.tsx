import { useState } from 'react'

import {
  Plus,
  Search,
  Wallet,
  CalendarDays,
  ReceiptText,
  Pencil,
  CheckCircle,
} from 'lucide-react'

import StatCard from '../components/StatCard'

import ExpenseForm from
  '../components/expenses/ExpenseForm'

import useExpenses from '../hooks/useExpenses'
import useCurrentDate from '../hooks/useCurrentDate'

import type {
  Expense,
  ExpenseInput,
} from '../types/expense'

import {
  expenseCategories,
} from '../types/expense'

import {
  getBusinessDate,
  formatBusinessDate,
} from '../utils/businessDate'

import { formatCurrency } from '../utils/currency'

export default function Expenses() {
  const {
    expenses,
    storageError,
    saveExpense,
  } = useExpenses()

  const currentDate = useCurrentDate()
  const today = getBusinessDate(currentDate)
  const currentMonth = today.slice(0, 7)

  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('')

  const [formOpen, setFormOpen] = useState(false)

  const [editingExpense, setEditingExpense] =
    useState<Expense | null>(null)

  const [notification, setNotification] =
    useState('')

  const todayTotal = expenses
    .filter(
      (expense) => expense.expenseDate === today,
    )
    .reduce(
      (sum, expense) => sum + expense.amount,
      0,
    )

  const monthTotal = expenses
    .filter((expense) =>
      expense.expenseDate.startsWith(currentMonth),
    )
    .reduce(
      (sum, expense) => sum + expense.amount,
      0,
    )

  const searchTerm = search.trim().toLowerCase()

  const filteredExpenses = expenses
    .filter((expense) => {
      const matchesSearch = [
        expense.description,
        expense.category,
        expense.expenseDate,
      ].some((value) =>
        value.toLowerCase().includes(searchTerm),
      )

      const matchesCategory =
        category === '' ||
        expense.category === category

      return matchesSearch && matchesCategory
    })
    .sort(
      (a, b) =>
        b.expenseDate.localeCompare(a.expenseDate) ||
        b.id - a.id,
    )

  const filteredTotal = filteredExpenses.reduce(
    (sum, expense) => sum + expense.amount,
    0,
  )

  function openForm(
    expense: Expense | null = null,
  ) {
    setEditingExpense(expense)
    setFormOpen(true)
    setNotification('')

    window.scrollTo({
      top: 0,
      behavior: 'smooth',
    })
  }

  function closeForm() {
    setFormOpen(false)
    setEditingExpense(null)
  }

  async function handleSave(input: ExpenseInput) {
    await saveExpense(input, editingExpense?.id)

    setNotification(
      editingExpense
        ? 'Expense updated successfully.'
        : 'Expense recorded successfully.',
    )

    closeForm()
  }

  return (
    <div className="space-y-6">

      {/* Page heading */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
            Expenses
          </h1>

          <p className="mt-1 text-sm text-slate-500">
            Track your daily business expenditure.
          </p>
        </div>

        <button
          type="button"
          disabled={Boolean(storageError)}
          onClick={() => openForm()}
          className="flex items-center justify-center gap-2 rounded-lg bg-brand-700 px-5 py-3 text-sm font-semibold text-white hover:bg-brand-800"
        >
          <Plus size={20} />
          Record Expense
        </button>
      </div>

      {storageError ? (
        <p
          role="alert"
          className="rounded-lg bg-red-50 p-3 text-sm text-red-700"
        >
          {storageError}
        </p>
      ) : (
        <>
          <p className="rounded-lg border border-blue-200 bg-blue-50 p-3 text-sm text-blue-800">
            Expenses are stored in PostgreSQL.
          </p>

          {notification && (
            <div
              role="status"
              className="flex items-center gap-2 rounded-lg bg-green-50 p-3 text-sm text-green-700"
            >
              <CheckCircle size={18} />
              {notification}
            </div>
          )}

          {formOpen && (
            <ExpenseForm
              key={editingExpense?.id ?? 'new'}
              expense={editingExpense}
              today={today}
              onSave={handleSave}
              onCancel={closeForm}
            />
          )}

          {/* Statistics */}
          <section className="grid gap-4 sm:grid-cols-3">
            <StatCard
              title="Today's Expenses"
              value={formatCurrency(todayTotal / 100)}
              description="Expenses recorded for today"
              icon={Wallet}
              variant="orange"
            />

            <StatCard
              title="This Month"
              value={formatCurrency(monthTotal / 100)}
              description="Current month's expenditure"
              icon={CalendarDays}
              variant="blue"
            />

            <StatCard
              title="Expense Records"
              value={String(expenses.length)}
              description="All recorded expenses"
              icon={ReceiptText}
              variant="purple"
            />
          </section>

          {/* Search and filter */}
          <section className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row">
            <div className="relative min-w-0 flex-1">
              <Search
                size={18}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              />

              <input
                type="search"
                value={search}
                onChange={(event) =>
                  setSearch(event.target.value)
                }
                aria-label="Search expenses"
                placeholder="Search expenses..."
                className="w-full rounded-lg border border-slate-300 py-3 pl-10 pr-3 text-sm"
              />
            </div>

            <select
              value={category}
              onChange={(event) =>
                setCategory(event.target.value)
              }
              aria-label="Filter expense category"
              className="rounded-lg border border-slate-300 bg-white px-3 py-3 text-sm"
            >
              <option value="">
                All Categories
              </option>

              {Array.from(new Set([...expenseCategories, ...expenses.map(expense => expense.category)])).map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </section>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-slate-500">
              {filteredExpenses.length} expense record(s)
            </p>

            <p className="text-sm font-semibold">
              Total: {formatCurrency(filteredTotal / 100)}
            </p>
          </div>

          {filteredExpenses.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white p-10 text-center">
              <Wallet
                size={40}
                className="mx-auto text-slate-300"
              />

              <p className="mt-3 font-semibold">
                No expenses found
              </p>

              <p className="mt-1 text-sm text-slate-500">
                Record an expense or change your filters.
              </p>
            </div>
          ) : (
            <section className="space-y-3">
              {filteredExpenses.map((expense) => (
                <article
                  key={expense.id}
                  className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-600">
                        {expense.category}
                      </span>

                      <h3 className="mt-3 wrap-break-word font-medium">
                        {expense.description}
                      </h3>

                      <p className="mt-2 text-xs text-slate-500">
                        {formatBusinessDate(
                          expense.expenseDate,
                        )}
                      </p>
                    </div>

                    <div className="shrink-0 text-right">
                      <p className="font-bold text-red-600">
                        {formatCurrency(
                          expense.amount / 100,
                        )}
                      </p>

                      <button
                        type="button"
                        onClick={() => openForm(expense)}
                        aria-label={`Edit expense ${expense.description}`}
                        className="mt-3 inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-blue-600 hover:bg-blue-50"
                      >
                        <Pencil size={15} />
                        Edit
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </section>
          )}
        </>
      )}
    </div>
  )
}