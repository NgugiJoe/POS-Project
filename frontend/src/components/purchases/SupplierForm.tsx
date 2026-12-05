import { useState } from 'react'
import type { FormEvent } from 'react'

import { Save, X } from 'lucide-react'

import type {
  Supplier,
  SupplierInput,
} from '../../types/purchase'

interface SupplierFormProps {
  supplier: Supplier | null
  onSave: (input: SupplierInput) => Promise<void>
  onCancel: () => void
}

const inputClass =
  'mt-1 w-full rounded-lg border border-slate-300 ' +
  'bg-white px-3 py-3 text-base outline-none ' +
  'focus:border-brand-600 focus:ring-2 ' +
  'focus:ring-brand-100'

export default function SupplierForm({
  supplier,
  onSave,
  onCancel,
}: SupplierFormProps) {
  const [error, setError] = useState('')

  async function handleSubmit(
    event: FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault()
    setError('')

    const formData = new FormData(event.currentTarget)

    try {
      await onSave({
        name: String(formData.get('name') ?? ''),
        phone: String(formData.get('phone') ?? ''),
      })
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to save supplier.',
      )
    }
  }

  return (
    <section className="rounded-xl border border-slate-200 bg-white shadow-sm">

      <div className="flex items-center justify-between border-b border-slate-200 p-5">
        <div>
          <h2 className="text-lg font-semibold">
            {supplier ? 'Edit Supplier' : 'Add Supplier'}
          </h2>

          <p className="mt-1 text-sm text-slate-500">
            Enter the supplier's contact details.
          </p>
        </div>

        <button
          type="button"
          onClick={onCancel}
          aria-label="Close supplier form"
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
            Supplier Name *

            <input
              name="name"
              required
              maxLength={150}
              defaultValue={supplier?.name ?? ''}
              placeholder="e.g. General Wholesalers"
              className={inputClass}
            />
          </label>

          <label className="block text-sm font-medium">
            Phone Number (Optional)

            <input
              type="tel"
              name="phone"
              maxLength={30}
              defaultValue={supplier?.phone ?? ''}
              placeholder="e.g. 07XXXXXXXX"
              className={inputClass}
            />
          </label>
        </div>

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
            Save Supplier
          </button>
        </div>
      </form>
    </section>
  )
}