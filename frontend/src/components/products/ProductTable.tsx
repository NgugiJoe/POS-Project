import {
  Pencil,
  Archive,
  RotateCcw,
  PackageOpen,
} from 'lucide-react'

import type { Product } from '../../types/product'

import {
  isLowStock,
} from '../../services/productService'

import {
  formatCurrency,
} from '../../utils/currency'

interface ProductTableProps {
  products: Product[]
  onEdit: (product: Product) => void
  onToggleStatus: (id: number) => void
}

function StockBadge({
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
        {product.stockQuantity} left
      </span>
    )
  }

  return (
    <span
      className="rounded-full bg-emerald-100
                 px-3 py-1 text-xs font-medium
                 text-emerald-700"
    >
      {product.stockQuantity} in stock
    </span>
  )
}

function ProductActions({
  product,
  onEdit,
  onToggleStatus,
}: {
  product: Product
  onEdit: (product: Product) => void
  onToggleStatus: (id: number) => void
}) {
  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        title="Edit product"
        aria-label={`Edit ${product.name}`}
        onClick={() => onEdit(product)}
        className="rounded-lg border
                   border-slate-200 p-2.5
                   text-blue-600 hover:bg-blue-50"
      >
        <Pencil size={16} />
      </button>

      <button
        type="button"
        title={
          product.isActive
            ? 'Deactivate product'
            : 'Reactivate product'
        }
        aria-label={
          product.isActive
            ? `Deactivate ${product.name}`
            : `Reactivate ${product.name}`
        }
        onClick={() => onToggleStatus(product.id)}
        className={`rounded-lg border
                    border-slate-200 p-2.5 ${
          product.isActive
            ? 'text-orange-600 hover:bg-orange-50'
            : 'text-green-600 hover:bg-green-50'
        }`}
      >
        {product.isActive ? (
          <Archive size={16} />
        ) : (
          <RotateCcw size={16} />
        )}
      </button>
    </div>
  )
}

export default function ProductTable({
  products,
  onEdit,
  onToggleStatus,
}: ProductTableProps) {
  if (products.length === 0) {
    return (
      <div
        className="flex min-h-64 flex-col
                   items-center justify-center
                   rounded-xl border
                   border-slate-200 bg-white p-6"
      >
        <PackageOpen
          size={48}
          className="text-slate-300"
        />

        <h3 className="mt-4 font-semibold">
          No products found
        </h3>

        <p
          className="mt-2 text-center
                     text-sm text-slate-500"
        >
          Add a new product or change your filters.
        </p>
      </div>
    )
  }

  return (
    <>
      {/* Mobile product cards */}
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
              </div>

              <StockBadge product={product} />
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3">
              <div>
                <p className="text-xs text-slate-500">
                  Buying price
                </p>

                <p className="mt-1 text-sm font-medium">
                  {formatCurrency(
                    product.buyingPrice / 100,
                  )}
                </p>
              </div>

              <div>
                <p className="text-xs text-slate-500">
                  Selling price
                </p>

                <p
                  className="mt-1 text-sm font-semibold
                             text-brand-700"
                >
                  {formatCurrency(
                    product.sellingPrice / 100,
                  )}
                </p>
              </div>
            </div>

            <div
              className="mt-4 flex items-center
                         justify-between border-t
                         border-slate-100 pt-3"
            >
              <span
                className={`text-xs font-medium ${
                  product.isActive
                    ? 'text-green-700'
                    : 'text-slate-500'
                }`}
              >
                {product.isActive
                  ? 'Active'
                  : 'Inactive'}
              </span>

              <ProductActions
                product={product}
                onEdit={onEdit}
                onToggleStatus={onToggleStatus}
              />
            </div>
          </article>
        ))}
      </div>

      {/* Desktop products table */}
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
                       font-medium text-slate-600"
          >
            <tr>
              <th className="px-5 py-4">Product</th>
              <th className="px-5 py-4">Category</th>

              <th className="px-5 py-4 text-right">
                Buying Price
              </th>

              <th className="px-5 py-4 text-right">
                Selling Price
              </th>

              <th className="px-5 py-4">Stock</th>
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
                    {product.sku}
                    {' · '}
                    {product.unit}
                  </p>
                </td>

                <td className="px-5 py-4">
                  {product.category}
                </td>

                <td className="px-5 py-4 text-right">
                  {formatCurrency(
                    product.buyingPrice / 100,
                  )}
                </td>

                <td
                  className="px-5 py-4 text-right
                             font-semibold text-brand-700"
                >
                  {formatCurrency(
                    product.sellingPrice / 100,
                  )}
                </td>

                <td className="px-5 py-4">
                  <StockBadge product={product} />
                </td>

                <td className="px-5 py-4">
                  <span
                    className={`rounded-full px-3 py-1
                                text-xs font-medium ${
                      product.isActive
                        ? 'bg-green-100 text-green-700'
                        : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {product.isActive
                      ? 'Active'
                      : 'Inactive'}
                  </span>
                </td>

                <td className="px-5 py-4">
                  <ProductActions
                    product={product}
                    onEdit={onEdit}
                    onToggleStatus={onToggleStatus}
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