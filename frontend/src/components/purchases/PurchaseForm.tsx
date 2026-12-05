import { useState } from 'react'
import type { FormEvent } from 'react'

import {
  Save,
  X,
  Trash2,
} from 'lucide-react'

import type { Product } from '../../types/product'

import type {
  Supplier,
  PurchaseInput,
  PurchaseItemInput,
} from '../../types/purchase'

import {
  formatCurrency,
} from '../../utils/currency'

import { parseMoney } from '../../utils/money'

interface PurchaseFormProps {
  products: Product[]
  suppliers: Supplier[]
  onSave: (input: PurchaseInput) => Promise<void>
  onCancel: () => void
}

interface DraftItem {
  productId: number
  quantity: string
  unitCost: string
}

const inputClass =
  'w-full rounded-lg border border-slate-300 ' +
  'bg-white px-3 py-3 text-base outline-none ' +
  'focus:border-brand-600 focus:ring-2 ' +
  'focus:ring-brand-100'

export default function PurchaseForm({
  products,
  suppliers,
  onSave,
  onCancel,
}: PurchaseFormProps) {
  const [supplierId, setSupplierId] = useState('')

  const [invoiceReference, setInvoiceReference] =
    useState('')

  const [lines, setLines] = useState<DraftItem[]>([])

  const [amountPaid, setAmountPaid] = useState('0')

  const [error, setError] = useState('')

  const activeProducts = products
    .filter((product) => product.isActive)
    .sort((a, b) => a.name.localeCompare(b.name))

  const parsedItems = lines.map((line) => ({
    productId: line.productId,
    quantity: Number(line.quantity),
    unitCost: parseMoney(line.unitCost),
  }))

  const validItems =
    parsedItems.length > 0 &&
    parsedItems.every((item) =>
      Number.isSafeInteger(item.quantity) &&
      item.quantity > 0 &&
      item.unitCost !== null &&
      item.unitCost > 0 &&
      Number.isSafeInteger(
        item.quantity * item.unitCost,
      ),
    )

  const total = parsedItems.reduce(
    (sum, item) =>
      sum +
      (
        Number.isSafeInteger(item.quantity) &&
        item.quantity > 0 &&
        item.unitCost !== null
          ? item.quantity * item.unitCost
          : 0
      ),
    0,
  )

  const paid = parseMoney(amountPaid)

  const validPayment =
    paid !== null && paid <= total

  const balance =
    paid === null ? total : total - paid

  const canSave =
    suppliers.some(
      (supplier) => supplier.id === Number(supplierId),
    ) &&
    validItems &&
    validPayment &&
    Number.isSafeInteger(total)

  function addProduct(productId: number) {
    const product = activeProducts.find(
      (item) => item.id === productId,
    )

    if (!product) {
      return
    }

    setLines((current) => {
      if (
        current.some(
          (line) => line.productId === productId,
        )
      ) {
        return current
      }

      return [
        ...current,
        {
          productId,
          quantity: '1',
          unitCost:
            (product.buyingPrice / 100).toFixed(2),
        },
      ]
    })

    setError('')
  }

  function updateLine(
    productId: number,
    field: 'quantity' | 'unitCost',
    value: string,
  ) {
    setLines((current) =>
      current.map((line) =>
        line.productId === productId
          ? { ...line, [field]: value }
          : line,
      ),
    )
  }

  function removeLine(productId: number) {
    setLines((current) =>
      current.filter(
        (line) => line.productId !== productId,
      ),
    )
  }

  async function handleSubmit(
    event: FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault()
    setError('')

    if (!canSave || paid === null) {
      setError('Check your purchase details.')
      return
    }

    const items: PurchaseItemInput[] =
      parsedItems.map((item) => ({
        productId: item.productId,
        quantity: item.quantity,
        unitCost: item.unitCost ?? 0,
      }))

    try {
      await onSave({
        supplierId: Number(supplierId),
        invoiceReference,
        items,
        amountPaid: paid,
      })
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to record purchase.',
      )
    }
  }

  return (
    <section className="rounded-xl border border-slate-200 bg-white shadow-sm">

      <div className="flex items-center justify-between border-b border-slate-200 p-5">
        <div>
          <h2 className="text-lg font-semibold">
            New Purchase
          </h2>

          <p className="mt-1 text-sm text-slate-500">
            Record goods received from a supplier.
          </p>
        </div>

        <button
          type="button"
          onClick={onCancel}
          aria-label="Close purchase form"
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
            Supplier *

            <select
              required
              value={supplierId}
              onChange={(event) =>
                setSupplierId(event.target.value)
              }
              className={`${inputClass} mt-1`}
            >
              <option value="">
                Select supplier
              </option>

              {suppliers.map((supplier) => (
                <option
                  key={supplier.id}
                  value={supplier.id}
                >
                  {supplier.name}
                </option>
              ))}
            </select>
          </label>

          <label className="block text-sm font-medium">
            Invoice Reference (Optional)

            <input
              value={invoiceReference}
              onChange={(event) =>
                setInvoiceReference(event.target.value)
              }
              maxLength={100}
              placeholder="Supplier invoice number"
              className={`${inputClass} mt-1`}
            />
          </label>
        </div>

        {/* Add products */}
        <label className="block text-sm font-medium">
          Add Products

          <select
            value=""
            onChange={(event) =>
              addProduct(Number(event.target.value))
            }
            className={`${inputClass} mt-1`}
          >
            <option value="">
              Select a product to add
            </option>

            {activeProducts.map((product) => (
              <option
                key={product.id}
                value={product.id}
                disabled={lines.some(
                  (line) =>
                    line.productId === product.id,
                )}
              >
                {product.name} ({product.sku})
              </option>
            ))}
          </select>
        </label>

        {lines.length === 0 && (
          <p className="rounded-lg bg-slate-50 p-5 text-center text-sm text-slate-500">
            Select products to include in this purchase.
          </p>
        )}

        {/* Purchase items */}
        <div className="space-y-3">
          {lines.map((line) => {
            const product = products.find(
              (item) => item.id === line.productId,
            )

            const quantity = Number(line.quantity)

            const cost = parseMoney(line.unitCost)

            const subtotal =
              Number.isSafeInteger(quantity) &&
              quantity > 0 &&
              cost !== null
                ? quantity * cost
                : 0

            return (
              <article
                key={line.productId}
                className="rounded-lg border border-slate-200 bg-slate-50 p-4"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="wrap-break-word font-semibold">
                      {product?.name ?? 'Unknown Product'}
                    </p>

                    <p className="mt-1 text-xs text-slate-500">
                      Current stock: {product?.stockQuantity ?? 0}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      removeLine(line.productId)
                    }
                    aria-label={`Remove ${product?.name ?? 'product'}`}
                    className="rounded-lg p-2 text-red-600 hover:bg-red-50"
                  >
                    <Trash2 size={18} />
                  </button>
                </div>

                <div className="mt-4 grid grid-cols-2 gap-3">
                  <label className="text-sm font-medium">
                    Quantity

                    <input
                      type="number"
                      min="1"
                      step="1"
                      required
                      value={line.quantity}
                      onChange={(event) =>
                        updateLine(
                          line.productId,
                          'quantity',
                          event.target.value,
                        )
                      }
                      className={`${inputClass} mt-1`}
                    />
                  </label>

                  <label className="text-sm font-medium">
                    Unit Cost (KSh)

                    <input
                      type="text"
                      inputMode="decimal"
                      required
                      value={line.unitCost}
                      onChange={(event) =>
                        updateLine(
                          line.productId,
                          'unitCost',
                          event.target.value,
                        )
                      }
                      className={`${inputClass} mt-1`}
                    />
                  </label>
                </div>

                <div className="mt-3 flex items-center justify-between text-sm">
                  <span className="text-slate-500">
                    Subtotal
                  </span>

                  <span className="font-semibold">
                    {formatCurrency(subtotal / 100)}
                  </span>
                </div>
              </article>
            )
          })}
        </div>

        {/* Payment details */}
        <div className="space-y-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
          <div className="flex items-center justify-between gap-3">
            <span className="font-semibold">
              Purchase Total
            </span>

            <span className="text-xl font-bold text-brand-700">
              {formatCurrency(total / 100)}
            </span>
          </div>

          <label className="block text-sm font-medium">
            Amount Paid (KSh)

            <input
              type="text"
              inputMode="decimal"
              required
              value={amountPaid}
              onChange={(event) =>
                setAmountPaid(event.target.value)
              }
              className={`${inputClass} mt-1`}
            />
          </label>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setAmountPaid('0')}
              className="rounded-lg border border-slate-300 bg-white py-2.5 text-sm font-medium hover:bg-slate-100"
            >
              Pay Later
            </button>

            <button
              type="button"
              disabled={!validItems || !Number.isSafeInteger(total)}
              onClick={() =>
                setAmountPaid(
                  (total / 100).toFixed(2),
                )
              }
              className="rounded-lg border border-brand-200 bg-white py-2.5 text-sm font-medium text-brand-700 hover:bg-brand-50"
            >
              Pay in Full
            </button>
          </div>

          {!validPayment && (
            <p className="text-sm text-red-600">
              Enter a valid amount that does not
              exceed the purchase total.
            </p>
          )}

          <div className="flex items-center justify-between border-t border-slate-200 pt-3">
            <span className="text-sm font-medium">
              Outstanding Balance
            </span>

            <span
              className={`font-bold ${
                balance > 0
                  ? 'text-orange-700'
                  : 'text-brand-700'
              }`}
            >
              {validPayment
                ? formatCurrency(balance / 100)
                : '—'}
            </span>
          </div>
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
            disabled={!canSave}
            className="flex items-center justify-center gap-2 rounded-lg bg-brand-700 px-5 py-3 text-sm font-semibold text-white hover:bg-brand-800"
          >
            <Save size={18} />
            Record Purchase
          </button>
        </div>
      </form>
    </section>
  )
}