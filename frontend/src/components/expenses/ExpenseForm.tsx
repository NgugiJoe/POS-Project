import { useState } from 'react'
import type { FormEvent } from 'react'

import { Save, X } from 'lucide-react'

import type {
  Expense,
  ExpenseInput,
} from '../../types/expense'

import {
  expenseCategories,
} from '../../types/expense'

import { parseMoney } from '../../utils/money'

interface ExpenseFormProps {
  expense: Expense | null
  today: string
  onSave: (input: ExpenseInput) => Promise<void>
  onCancel: () => void
}

const inputClass =
  'mt-1 w-full rounded-lg border border-slate-300 ' +
  'bg-white px-3 py-3 text-base outline-none ' +
  'focus:border-brand-600 focus:ring-2 ' +
  'focus:ring-brand-100'

export default function ExpenseForm({
  expense,
  today,
  onSave,
  onCancel,
}: ExpenseFormProps) {
  const [error, setError] = useState('')

  async function handleSubmit(
    event: FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault()
    setError('')

    const formData = new FormData(
      event.currentTarget,
    )

    const amount = parseMoney(
      String(formData.get('amount') ?? ''),
    )

    if (amount === null || amount <= 0) {
      setError('Enter a valid expense amount.')
      return
    }

    try {
      await onSave({
        category: String(
          formData.get('category') ?? '',
        ),

        description: String(
          formData.get('description') ?? '',
        ),

        expenseDate: String(
          formData.get('expenseDate') ?? '',
        ),

        amount,
      })
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to save expense.',
      )
    }
  }

  return (
    <section className="rounded-xl border border-slate-200 bg-white shadow-sm">

      <div className="flex items-center justify-between border-b border-slate-200 p-5">
        <div>
          <h2 className="text-lg font-semibold">
            {expense
              ? 'Edit Expense'
              : 'Record Expense'}
          </h2>

          <p className="mt-1 text-sm text-slate-500">
            Enter your business expenditure.
          </p>
        </div>

        <button
          type="button"
          onClick={onCancel}
          aria-label="Close expense form"
          className="rounded-lg p-2 hover:bg-slate-100"
        >
          <X size={22} />
        </button>
      </div>

      <form
        onSubmit={handleSubmit}
        className="space-y-5 p-5"
      >
        {error && (
          <p
            role="alert"
            className="rounded-lg bg-red-50 p-3 text-sm text-red-700"
          >
            {error}
          </p>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block text-sm font-medium">
            Category *

            <select
              name="category"
              required
              defaultValue={expense?.category ?? ''}
              className={inputClass}
            >
              <option value="">
                Select category
              </option>

              {Array.from(new Set([...expenseCategories, ...(expense ? [expense.category] : [])])).map((category) => (
                <option
                  key={category}
                  value={category}
                >
                  {category}
                </option>
              ))}
            </select>
          </label>

          <label className="block text-sm font-medium">
            Amount (KSh) *

            <input
              name="amount"
              type="text"
              inputMode="decimal"
              required
              defaultValue={
                expense
                  ? (expense.amount / 100).toFixed(2)
                  : ''
              }
              placeholder="0.00"
              className={inputClass}
            />
          </label>

          <label className="block text-sm font-medium">
            Expense Date *

            <input
              name="expenseDate"
              type="date"
              required
              max={today}
              defaultValue={
                expense?.expenseDate ?? today
              }
              className={inputClass}
            />
          </label>
        </div>

        <label className="block text-sm font-medium">
          Description *

          <textarea
            name="description"
            required
            rows={3}
            maxLength={500}
            defaultValue={expense?.description ?? ''}
            placeholder="Describe what the money was spent on..."
            className={`${inputClass} resize-y`}
          />
        </label>

        <p className="text-xs text-slate-500">
          Record paid operating expenses only.
          Supplier purchases and payments should
          be recorded under Purchases.
        </p>

        <div className="flex flex-col-reverse gap-3 border-t border-slate-200 pt-4 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg border border-slate-300 px-5 py-3 text-sm font-medium hover:bg-slate-50"
          >
            Cancel
          </button>

          <button
            type="submit"
            className="flex items-center justify-center gap-2 rounded-lg bg-brand-700 px-5 py-3 text-sm font-semibold text-white hover:bg-brand-800"
          >
            <Save size={18} />
            Save Expense
          </button>
        </div>
      </form>
    </section>
  )
}