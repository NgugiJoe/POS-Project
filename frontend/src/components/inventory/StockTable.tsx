import {
  ArrowLeftRight,
  PackageOpen,
} from 'lucide-react'

import type { Product } from '../../types/product'

import {
  isLowStock,
} from '../../services/productService'

import {
  formatCurrency,
} from '../../utils/currency'

interface StockTableProps {
  products: Product[]
  onAdjust: (productId: number) => void
}

function StockStatus({
  product,
}: {
  product: Product
}) {
  if (product.stockQuantity === 0) {
    return (
      <span
        className="rounded-full bg-red-100
                   px-3 py-1 text-xs font-medium
                   text-red-700"
      >
        Out of stock
      </span>
    )
  }

  if (isLowStock(product)) {
    return (
      <span
        className="rounded-full bg-orange-100
                   px-3 py-1 text-xs font-medium
                   text-orange-700"
      >
        Low stock
      </span>
    )
  }

  return (
    <span
      className="rounded-full bg-green-100
                 px-3 py-1 text-xs font-medium
                 text-green-700"
    >
      In stock
    </span>
  )
}

function AdjustButton({
  product,
  onAdjust,
}: {
  product: Product
  onAdjust: (productId: number) => void
}) {
  return (
    <button
      type="button"
      onClick={() => onAdjust(product.id)}
      aria-label={`Adjust stock for ${product.name}`}
      className="inline-flex items-center
                 justify-center gap-2 rounded-lg
                 border border-brand-200
                 px-3 py-2 text-xs font-medium
                 text-brand-700 hover:bg-brand-50"
    >
      <ArrowLeftRight size={16} />
      Adjust
    </button>
  )
}

export default function StockTable({
  products,
  onAdjust,
}: StockTableProps) {
  if (products.length === 0) {
    return (
      <div
        className="flex min-h-64 flex-col
                   items-center justify-center
                   rounded-xl border border-slate-200
                   bg-white p-6"
      >
        <PackageOpen
          size={48}
          className="text-slate-300"
        />

        <h3 className="mt-4 font-semibold">
          No inventory records found
        </h3>

        <p className="mt-2 text-sm text-slate-500">
          Add products or change your search filters.
        </p>
      </div>
    )
  }

  return (
    <>
      {/* Mobile layout */}
      <div className="space-y-3 md:hidden">
        {products.map((product) => (
          <article
            key={product.id}
            className="rounded-xl border
                       border-slate-200 bg-white
                       p-4 shadow-sm"
          >
            <div
              className="flex items-start
                         justify-between gap-3"
            >
              <div className="min-w-0">
                <h3 className="wrap-break-word font-semibold">
                  {product.name}
                </h3>

                <p className="mt-1 text-xs text-slate-500">
                  {product.sku} · {product.category}
                </p>

                {!product.isActive && (
                  <p className="mt-1 text-xs text-slate-500">
                    Inactive product
                  </p>
                )}
              </div>

              <StockStatus product={product} />
            </div>

            <div className="mt-4 grid grid-cols-2 gap-4">
              <div>
                <p className="text-xs text-slate-500">
                  Available Stock
                </p>

                <p className="mt-1 text-2xl font-bold">
                  {product.stockQuantity}
                </p>

                <p className="text-xs text-slate-500">
                  {product.unit}
                </p>
              </div>

              <div>
                <p className="text-xs text-slate-500">
                  Reorder Level
                </p>

                <p className="mt-1 text-2xl font-semibold">
                  {product.reorderLevel}
                </p>
              </div>

              <div>
                <p className="text-xs text-slate-500">
                  Cost Value
                </p>

                <p className="mt-1 text-sm font-medium">
                  {formatCurrency(
                    product.buyingPrice *
                    product.stockQuantity / 100,
                  )}
                </p>
              </div>

              <div>
                <p className="text-xs text-slate-500">
                  Retail Value
                </p>

                <p
                  className="mt-1 text-sm font-semibold
                             text-brand-700"
                >
                  {formatCurrency(
                    product.sellingPrice *
                    product.stockQuantity / 100,
                  )}
                </p>
              </div>
            </div>

            <div
              className="mt-4 flex justify-end
                         border-t border-slate-100 pt-3"
            >
              <AdjustButton
                product={product}
                onAdjust={onAdjust}
              />
            </div>
          </article>
        ))}
      </div>

      {/* Desktop layout */}
      <div
        className="hidden overflow-x-auto rounded-xl
                   border border-slate-200 bg-white
                   shadow-sm md:block"
      >
        <table
          className="w-full whitespace-nowrap
                     text-left text-sm"
        >
          <thead
            className="border-b border-slate-200
                       bg-slate-50 text-xs
                       text-slate-600"
          >
            <tr>
              <th className="px-5 py-4">Product</th>
              <th className="px-5 py-4">Available</th>
              <th className="px-5 py-4">Reorder At</th>
              <th className="px-5 py-4 text-right">
                Cost Value
              </th>
              <th className="px-5 py-4 text-right">
                Retail Value
              </th>
              <th className="px-5 py-4">Status</th>
              <th className="px-5 py-4">Actions</th>
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-100">
            {products.map((product) => (
              <tr
                key={product.id}
                className="hover:bg-slate-50"
              >
                <td className="px-5 py-4">
                  <p className="font-medium">
                    {product.name}
                  </p>

                  <p className="mt-1 text-xs text-slate-500">
                    {product.sku} · {product.category}
                  </p>

                  {!product.isActive && (
                    <p className="mt-1 text-xs text-slate-500">
                      Inactive product
                    </p>
                  )}
                </td>

                <td className="px-5 py-4">
                  <p className="font-semibold">
                    {product.stockQuantity}
                  </p>

                  <p className="text-xs text-slate-500">
                    {product.unit}
                  </p>
                </td>

                <td className="px-5 py-4">
                  {product.reorderLevel}
                </td>

                <td className="px-5 py-4 text-right">
                  {formatCurrency(
                    product.buyingPrice *
                    product.stockQuantity / 100,
                  )}
                </td>

                <td
                  className="px-5 py-4 text-right
                             font-semibold text-brand-700"
                >
                  {formatCurrency(
                    product.sellingPrice *
                    product.stockQuantity / 100,
                  )}
                </td>

                <td className="px-5 py-4">
                  <StockStatus product={product} />
                </td>

                <td className="px-5 py-4">
                  <AdjustButton
                    product={product}
                    onAdjust={onAdjust}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  )
}