import { useState } from 'react'
import type { FormEvent } from 'react'

import { Save, X } from 'lucide-react'

import type {
  Product,
  ProductInput,
} from '../../types/product'

interface ProductFormProps {
  product: Product | null
  categories: string[]

  onSave: (
    input: ProductInput,
    openingStock: number,
  ) => Promise<void>

  onCancel: () => void
}

const inputClass =
  'mt-1 w-full rounded-lg border border-slate-300 ' +
  'bg-white px-3 py-2.5 text-sm outline-none ' +
  'focus:border-brand-600 focus:ring-2 ' +
  'focus:ring-brand-100'

const labelClass =
  'block text-sm font-medium text-slate-700'

const units = [
  'Piece',
  'Packet',
  'Bottle',
  'Box',
  'Bag',
  'Carton',
  'Kilogram',
  'Litre',
]

function parsePrice(value: string): number {
  const cleaned = value.trim()

  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) {
    throw new Error(
      'Enter valid prices with a maximum ' +
      'of two decimal places.',
    )
  }

  const [whole, fraction = ''] = cleaned.split('.')

  const amount =
    Number(whole) * 100 +
    Number(fraction.padEnd(2, '0'))

  if (!Number.isSafeInteger(amount)) {
    throw new Error('The entered price is too large.')
  }

  return amount
}

export default function ProductForm({
  product,
  categories,
  onSave,
  onCancel,
}: ProductFormProps) {
  const [error, setError] = useState('')

  async function handleSubmit(
    event: FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault()
    setError('')

    const formData = new FormData(
      event.currentTarget,
    )

    function read(name: string) {
      return String(formData.get(name) ?? '')
    }

    try {
      const input: ProductInput = {
        name: read('name'),
        sku: read('sku'),
        barcode: read('barcode'),
        category: read('category'),
        unit: read('unit'),

        buyingPrice: parsePrice(
          read('buyingPrice'),
        ),

        sellingPrice: parsePrice(
          read('sellingPrice'),
        ),

        reorderLevel: Number(
          read('reorderLevel'),
        ),
      }

      const openingStock = product
        ? 0
        : Number(read('openingStock'))

      await onSave(input, openingStock)
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to save the product.',
      )
    }
  }

  return (
    <section
      className="rounded-xl border border-slate-200
                 bg-white shadow-sm"
    >
      {/* Form header */}
      <div
        className="flex items-center justify-between
                   border-b border-slate-200 p-5"
      >
        <div>
          <h2 className="text-lg font-semibold">
            {product
              ? 'Edit Product'
              : 'Add New Product'}
          </h2>

          <p className="mt-1 text-sm text-slate-500">
            Enter the product information below.
          </p>
        </div>

        <button
          type="button"
          onClick={onCancel}
          aria-label="Close product form"
          className="rounded-lg p-2
                     hover:bg-slate-100"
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
            className="rounded-lg border border-red-200
                       bg-red-50 p-3 text-sm text-red-700"
          >
            {error}
          </div>
        )}

        <div
          className="grid grid-cols-1
                     gap-5 sm:grid-cols-2"
        >
          {/* Product name */}
          <label className={labelClass}>
            Product Name *

            <input
              name="name"
              required
              maxLength={150}
              defaultValue={product?.name ?? ''}
              placeholder="e.g. Sugar 1kg"
              className={inputClass}
            />
          </label>

          {/* SKU */}
          <label className={labelClass}>
            Product Code (SKU) *

            <input
              name="sku"
              required
              maxLength={50}
              defaultValue={product?.sku ?? ''}
              placeholder="e.g. SUG-001"
              className={inputClass}
            />
          </label>

          {/* Barcode */}
          <label className={labelClass}>
            Barcode

            <input
              name="barcode"
              maxLength={100}
              defaultValue={product?.barcode ?? ''}
              placeholder="Optional"
              className={inputClass}
            />
          </label>

          {/* Category */}
          <label className={labelClass}>
            Category *

            <input
              name="category"
              list="product-categories"
              required
              maxLength={100}
              defaultValue={product?.category ?? ''}
              placeholder="e.g. Groceries"
              className={inputClass}
            />

            <datalist id="product-categories">
              {categories.map((category) => (
                <option
                  key={category}
                  value={category}
                />
              ))}
            </datalist>
          </label>

          {/* Unit */}
          <label className={labelClass}>
            Unit of Measurement *

            <select
              name="unit"
              required
              defaultValue={product?.unit ?? 'Piece'}
              className={inputClass}
            >
              {units.map((unit) => (
                <option key={unit} value={unit}>
                  {unit}
                </option>
              ))}
            </select>
          </label>

          {/* Reorder level */}
          <label className={labelClass}>
            Reorder Level *

            <input
              type="number"
              name="reorderLevel"
              min="0"
              step="1"
              required
              defaultValue={
                product?.reorderLevel ?? 5
              }
              className={inputClass}
            />
          </label>

          {/* Buying price */}
          <label className={labelClass}>
            Buying Price (KSh) *

            <input
  type="text"
  inputMode="decimal"
  name="buyingPrice"
  required
  readOnly={Boolean(
    product && product.stockQuantity > 0
  )}
  defaultValue={
    product
      ? (product.buyingPrice / 100).toFixed(2)
      : ''
  }
  placeholder="0.00"
  className={`${inputClass} read-only:bg-slate-100`}
/>

{product && product.stockQuantity > 0 && (
  <span className="mt-1 block text-xs text-slate-500">
    Average buying cost is updated through purchases.
  </span>
)}
          </label>

          {/* Selling price */}
          <label className={labelClass}>
            Selling Price (KSh) *

            <input
              type="text"
              inputMode="decimal"
              name="sellingPrice"
              required
              defaultValue={
                product
                  ? (product.sellingPrice / 100)
                      .toFixed(2)
                  : ''
              }
              placeholder="0.00"
              className={inputClass}
            />
          </label>

          {/* Opening stock */}
          {!product && (
            <label className={labelClass}>
              Opening Stock *

              <input
                type="number"
                name="openingStock"
                min="0"
                step="1"
                required
                defaultValue={0}
                className={inputClass}
              />
            </label>
          )}
        </div>

        {product && (
          <div
            className="rounded-lg bg-slate-50
                       p-3 text-sm text-slate-600"
          >
            Current stock: {product.stockQuantity}
            {' '}{product.unit}(s).

            Stock adjustments are managed separately
            through the inventory module.
          </div>
        )}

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
            className="flex items-center justify-center
                       gap-2 rounded-lg bg-brand-700
                       px-5 py-3 text-sm font-semibold
                       text-white hover:bg-brand-800"
          >
            <Save size={18} />

            {product
              ? 'Save Changes'
              : 'Create Product'}
          </button>
        </div>
      </form>
    </section>
  )
}