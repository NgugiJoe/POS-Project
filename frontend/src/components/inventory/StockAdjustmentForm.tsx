import { useState } from 'react'
import type { FormEvent } from 'react'

import { Save, X } from 'lucide-react'

import type { Product } from '../../types/product'

import type {
  StockAdjustmentInput,
  StockAdjustmentType,
} from '../../types/inventory'

import {
  adjustmentTypes,
  movementLabels,
  isStockIncrease,
} from '../../types/inventory'

interface StockAdjustmentFormProps {
  products: Product[]
  selectedProductId: number | null
  onSave: (input: StockAdjustmentInput) => Promise<void>
  onCancel: () => void
}

const inputClass =
  'mt-1 w-full rounded-lg border border-slate-300 ' +
  'bg-white px-3 py-3 text-sm outline-none ' +
  'focus:border-brand-600 focus:ring-2 ' +
  'focus:ring-brand-100'

const labelClass =
  'block text-sm font-medium text-slate-700'

export default function StockAdjustmentForm({
  products,
  selectedProductId,
  onSave,
  onCancel,
}: StockAdjustmentFormProps) {
  const [productId, setProductId] = useState(
    selectedProductId
      ? String(selectedProductId)
      : '',
  )

  const [type, setType] =
    useState<StockAdjustmentType>('restock')

  const [quantity, setQuantity] = useState('')
  const [notes, setNotes] = useState('')
  const [error, setError] = useState('')

  const product = products.find(
    (item) => item.id === Number(productId),
  )

  const amount = Number(quantity)

  const validQuantity =
    Number.isSafeInteger(amount) && amount > 0

  const increase = isStockIncrease(type)

  const change = validQuantity
    ? increase
      ? amount
      : -amount
    : 0

  const currentStock = product?.stockQuantity ?? 0
  const newStock = currentStock + change

  const insufficientStock =
    validQuantity && newStock < 0

  const inactiveRestock =
    Boolean(product && !product.isActive) &&
    type === 'restock'

  const canSubmit =
    Boolean(product) &&
    validQuantity &&
    !insufficientStock &&
    !inactiveRestock &&
    Number.isSafeInteger(newStock) &&
    notes.trim().length > 0

  async function handleSubmit(
    event: FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault()
    setError('')

    if (!canSubmit || !product) {
      setError('Enter valid adjustment details.')
      return
    }

    try {
      await onSave({
        productId: product.id,
        type,
        quantity: amount,
        notes,
      })
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to adjust stock.',
      )
    }
  }

  return (
    <section
      className="rounded-xl border border-slate-200
                 bg-white shadow-sm"
    >
      <div
        className="flex items-center justify-between
                   border-b border-slate-200 p-5"
      >
        <div>
          <h2 className="text-lg font-semibold">
            Stock Adjustment
          </h2>

          <p className="mt-1 text-sm text-slate-500">
            Record an addition or deduction of stock.
          </p>
        </div>

        <button
          type="button"
          onClick={onCancel}
          aria-label="Close stock adjustment form"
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
          <div
            role="alert"
            className="rounded-lg bg-red-50 p-3
                       text-sm text-red-700"
          >
            {error}
          </div>
        )}

        <div
          className="grid grid-cols-1
                     gap-5 sm:grid-cols-2"
        >
          <label className={labelClass}>
            Product *

            <select
              required
              value={productId}
              onChange={(event) =>
                setProductId(event.target.value)
              }
              className={inputClass}
            >
              <option value="">
                Select a product
              </option>

              {products.map((item) => (
                <option
                  key={item.id}
                  value={item.id}
                >
                  {item.name} ({item.sku})
                  {!item.isActive && ' — Inactive'}
                </option>
              ))}
            </select>
          </label>

          <label className={labelClass}>
            Adjustment Type *

            <select
              value={type}
              onChange={(event) =>
  setType(
    event.target.value as StockAdjustmentType,
  )
}
              className={inputClass}
            >
              {adjustmentTypes.map((item) => (
                <option key={item} value={item}>
                  {movementLabels[item]}
                </option>
              ))}
            </select>
          </label>

          <label className={labelClass}>
            Quantity *

            <input
              type="number"
              inputMode="numeric"
              min="1"
              step="1"
              required
              value={quantity}
              onChange={(event) =>
                setQuantity(event.target.value)
              }
              placeholder="Enter quantity"
              className={inputClass}
            />
          </label>

          <div className="rounded-lg bg-slate-50 p-4">
            <p className="text-sm text-slate-500">
              Current Available Stock
            </p>

            <p className="mt-1 text-xl font-bold">
              {product ? currentStock : '—'}
            </p>

            {product && (
              <p className="text-xs text-slate-500">
                Unit: {product.unit}
              </p>
            )}
          </div>
        </div>

        {product && (
          <div
            className="grid grid-cols-3 gap-3
                       rounded-xl border border-slate-200
                       bg-slate-50 p-4"
          >
            <div>
              <p className="text-xs text-slate-500">
                Current Stock
              </p>

              <p className="mt-2 text-xl font-bold">
                {currentStock}
              </p>
            </div>

            <div>
              <p className="text-xs text-slate-500">
                Change
              </p>

              <p
                className={`mt-2 text-xl font-bold ${
                  increase
                    ? 'text-green-700'
                    : 'text-red-600'
                }`}
              >
                {increase ? '+' : '−'}
                {validQuantity ? amount : 0}
              </p>
            </div>

            <div>
              <p className="text-xs text-slate-500">
                New Stock
              </p>

              <p
                className={`mt-2 text-xl font-bold ${
                  insufficientStock
                    ? 'text-red-600'
                    : 'text-brand-700'
                }`}
              >
                {newStock}
              </p>
            </div>
          </div>
        )}

        {insufficientStock && (
          <p
            role="alert"
            className="text-sm font-medium text-red-600"
          >
            Insufficient stock. The resulting quantity
            cannot be negative.
          </p>
        )}

        {inactiveRestock && (
          <p
            role="alert"
            className="text-sm text-orange-700"
          >
            Reactivate this product before restocking it.
          </p>
        )}

        <label className={labelClass}>
          Reason / Notes *

          <textarea
            required
            rows={3}
            maxLength={500}
            value={notes}
            onChange={(event) =>
              setNotes(event.target.value)
            }
            placeholder="e.g. Received 20 packets from supplier"
            className={`${inputClass} resize-y`}
          />

          <span
            className="mt-1 block text-xs
                       text-slate-400"
          >
            {notes.length}/500 characters
          </span>
        </label>

        <div
          className="flex flex-col-reverse gap-3
                     border-t border-slate-200 pt-5
                     sm:flex-row sm:justify-end"
        >
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg border
                       border-slate-300 px-5 py-3
                       text-sm font-medium
                       hover:bg-slate-50"
          >
            Cancel
          </button>

          <button
            type="submit"
            disabled={!canSubmit}
            className="flex items-center justify-center
                       gap-2 rounded-lg bg-brand-700
                       px-5 py-3 text-sm font-semibold
                       text-white hover:bg-brand-800"
          >
            <Save size={18} />
            Save Adjustment
          </button>
        </div>
      </form>
    </section>
  )
}