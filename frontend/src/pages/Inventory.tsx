import { useState } from 'react'

import {
  Plus,
  Search,
  Package,
  History,
  Wallet,
  TrendingUp,
  AlertTriangle,
  PackageX,
  CheckCircle,
} from 'lucide-react'

import { Link } from 'react-router'

import StatCard from '../components/StatCard'

import StockAdjustmentForm from
  '../components/inventory/StockAdjustmentForm'

import StockTable from
  '../components/inventory/StockTable'

import StockMovementTable from
  '../components/inventory/StockMovementTable'

import useInventory from '../hooks/useInventory'

import {
  isLowStock,
} from '../services/productService'

import {
  formatCurrency,
} from '../utils/currency'

import type {
  StockAdjustmentInput,
  StockMovementType,
} from '../types/inventory'

import {
  movementLabels,
  adjustmentTypes,
} from '../types/inventory'

type InventoryTab =
  | 'stock'
  | 'movements'

type StockFilter =
  | 'all'
  | 'in-stock'
  | 'low-stock'
  | 'out-of-stock'
  | 'inactive'

type MovementFilter =
  | 'all'
  | StockMovementType

const filterClass =
  'rounded-lg border border-slate-300 ' +
  'bg-white px-3 py-3 text-sm ' +
  'outline-none focus:border-brand-600'

export default function Inventory() {
  const {
    products,
    movements,
    summary,
    storageError,
    adjustStock,
  } = useInventory()

  const [tab, setTab] =
    useState<InventoryTab>('stock')

  const [search, setSearch] = useState('')

  const [category, setCategory] = useState('')

  const [stockFilter, setStockFilter] =
    useState<StockFilter>('all')

  const [movementFilter, setMovementFilter] =
    useState<MovementFilter>('all')

  const [formOpen, setFormOpen] = useState(false)

  const [selectedProductId, setSelectedProductId] =
    useState<number | null>(null)

  const [notification, setNotification] =
    useState('')

  const categories = Array.from(
    new Set(
      products.map((product) => product.category),
    ),
  ).sort((a, b) => a.localeCompare(b))

  const sortedProducts = [...products].sort(
    (a, b) => a.name.localeCompare(b.name),
  )

  const searchTerm = search.trim().toLowerCase()

  // Filter current inventory.
  const filteredProducts = sortedProducts.filter(
    (product) => {
      const matchesSearch = [
        product.name,
        product.sku,
        product.barcode,
        product.category,
      ].some((value) =>
        value.toLowerCase().includes(searchTerm),
      )

      const matchesCategory =
        category === '' ||
        product.category === category

      const matchesStock =
        stockFilter === 'all' ||

        (
          stockFilter === 'in-stock' &&
          product.isActive &&
          product.stockQuantity > product.reorderLevel
        ) ||

        (
          stockFilter === 'low-stock' &&
          product.isActive &&
          isLowStock(product)
        ) ||

        (
          stockFilter === 'out-of-stock' &&
          product.isActive &&
          product.stockQuantity === 0
        ) ||

        (
          stockFilter === 'inactive' &&
          !product.isActive
        )

      return (
        matchesSearch &&
        matchesCategory &&
        matchesStock
      )
    },
  )

  // Filter stock movement history.
  const filteredMovements = movements
    .filter((movement) => {
      const matchesSearch = [
        movement.productName,
        movement.productSku,
        movement.notes,
        movementLabels[movement.type],
      ].some((value) =>
        value.toLowerCase().includes(searchTerm),
      )

      const matchesType =
        movementFilter === 'all' ||
        movement.type === movementFilter

      return matchesSearch && matchesType
    })
    .sort((a, b) => {
      const dateDifference =
        Date.parse(b.createdAt) -
        Date.parse(a.createdAt)

      return dateDifference || b.id - a.id
    })

  function openAdjustment(productId?: number) {
    setSelectedProductId(productId ?? null)
    setFormOpen(true)
    setNotification('')

    window.scrollTo({
      top: 0,
      behavior: 'smooth',
    })
  }

  function closeAdjustment() {
    setFormOpen(false)
    setSelectedProductId(null)
  }

  function handleAdjustment(
    input: StockAdjustmentInput,
  ) {
    const movement = adjustStock(input)

    setNotification(
      `${movement.productName}: stock updated ` +
      `from ${movement.previousStock} ` +
      `to ${movement.newStock}.`,
    )

    closeAdjustment()
  }

  function changeTab(nextTab: InventoryTab) {
    setTab(nextTab)
    setSearch('')
  }

  function clearFilters() {
    setSearch('')
    setCategory('')
    setStockFilter('all')
    setMovementFilter('all')
  }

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
            Inventory
          </h1>

          <p className="mt-1 text-sm text-slate-500">
            Monitor stock levels and inventory movements.
          </p>
        </div>

        <button
          type="button"
          onClick={() => openAdjustment()}
          disabled={
            Boolean(storageError) ||
            products.length === 0
          }
          className="flex items-center justify-center
                     gap-2 rounded-lg bg-brand-700
                     px-5 py-3 text-sm font-semibold
                     text-white hover:bg-brand-800"
        >
          <Plus size={20} />
          Adjust Stock
        </button>
      </div>

      {/* Development notice */}
      <div
        className="rounded-lg border border-blue-200
                   bg-blue-50 p-3 text-sm text-blue-800"
      >
        Development mode — inventory records are
        currently stored in this browser only.
      </div>

      {/* Storage error */}
      {storageError && (
        <div
          role="alert"
          className="rounded-lg border border-red-200
                     bg-red-50 p-3 text-sm text-red-700"
        >
          {storageError}
        </div>
      )}

      {/* Success notification */}
      {notification && (
        <div
          role="status"
          className="flex items-center gap-2
                     rounded-lg border border-green-200
                     bg-green-50 p-3
                     text-sm text-green-800"
        >
          <CheckCircle size={18} />
          {notification}
        </div>
      )}

      {/* Empty catalogue notice */}
      {!storageError && products.length === 0 && (
        <div
          className="rounded-xl border
                     border-slate-200 bg-white p-5"
        >
          <p className="font-medium">
            Your product catalogue is empty.
          </p>

          <p className="mt-1 text-sm text-slate-500">
            Create products before managing inventory.
          </p>

          <Link
            to="/products"
            className="mt-4 inline-flex rounded-lg
                       bg-brand-700 px-4 py-2.5
                       text-sm font-medium text-white"
          >
            Go to Products
          </Link>
        </div>
      )}

      {/* Stock adjustment form */}
      {formOpen && !storageError && (
        <StockAdjustmentForm
          key={selectedProductId ?? 'new'}
          products={sortedProducts}
          selectedProductId={selectedProductId}
          onSave={handleAdjustment}
          onCancel={closeAdjustment}
        />
      )}

      {!storageError && (
        <>
          {/* Inventory statistics */}
          <section
            className="grid grid-cols-1 gap-4
                       sm:grid-cols-2 xl:grid-cols-4"
          >
            <StatCard
              title="Stock Cost Value"
              value={formatCurrency(
                summary.costValue / 100,
              )}
              description="Stock at current buying prices"
              icon={Wallet}
              variant="blue"
            />

            <StatCard
              title="Potential Sales Value"
              value={formatCurrency(
                summary.retailValue / 100,
              )}
              description="Stock at current selling prices"
              icon={TrendingUp}
              variant="green"
            />

            <StatCard
              title="Low Stock"
              value={String(summary.lowStockCount)}
              description="Includes out-of-stock products"
              icon={AlertTriangle}
              variant="orange"
            />

            <StatCard
              title="Out of Stock"
              value={String(summary.outOfStockCount)}
              description="Active products with no stock"
              icon={PackageX}
              variant="purple"
            />
          </section>

          {/* Additional inventory summary */}
          <section
            className="grid grid-cols-1 gap-4
                       rounded-xl border border-slate-200
                       bg-white p-5 shadow-sm
                       sm:grid-cols-3"
          >
            <div>
              <p className="text-sm text-slate-500">
                Registered Products
              </p>

              <p className="mt-2 text-2xl font-bold">
                {summary.totalProducts}
              </p>
            </div>

            <div>
              <p className="text-sm text-slate-500">
                Total Stock Units
              </p>

              <p className="mt-2 text-2xl font-bold">
                {summary.totalStockUnits.toLocaleString(
                  'en-KE',
                )}
              </p>

              <p className="text-xs text-slate-500">
                Across all product units
              </p>
            </div>

            <div>
              <p className="text-sm text-slate-500">
                Potential Gross Profit
              </p>

              <p
                className={`mt-2 text-2xl font-bold ${
                  summary.potentialProfit >= 0
                    ? 'text-brand-700'
                    : 'text-red-600'
                }`}
              >
                {formatCurrency(
                  summary.potentialProfit / 100,
                )}
              </p>

              <p className="text-xs text-slate-500">
                Estimated, not realized profit
              </p>
            </div>
          </section>

          {/* Inventory tabs */}
          <div
            className="flex gap-2 overflow-x-auto
                       border-b border-slate-200"
            aria-label="Inventory views"
          >
            <button
              type="button"
              aria-pressed={tab === 'stock'}
              onClick={() => changeTab('stock')}
              className={`flex items-center gap-2
                          whitespace-nowrap border-b-2
                          px-4 py-3 text-sm font-medium ${
                tab === 'stock'
                  ? 'border-brand-600 text-brand-700'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <Package size={18} />
              Stock Levels
            </button>

            <button
              type="button"
              aria-pressed={tab === 'movements'}
              onClick={() => changeTab('movements')}
              className={`flex items-center gap-2
                          whitespace-nowrap border-b-2
                          px-4 py-3 text-sm font-medium ${
                tab === 'movements'
                  ? 'border-brand-600 text-brand-700'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <History size={18} />
              Movement History
            </button>
          </div>

          {/* Search and filtering */}
          <section
            className="rounded-xl border
                       border-slate-200 bg-white
                       p-4 shadow-sm"
          >
            <div
              className="flex flex-col gap-3
                         md:flex-row"
            >
              <div className="relative min-w-0 flex-1">
                <Search
                  size={18}
                  className="absolute left-3 top-1/2
                             -translate-y-1/2
                             text-slate-400"
                />

                <input
                  type="search"
                  value={search}
                  onChange={(event) =>
                    setSearch(event.target.value)
                  }
                  aria-label={
                    tab === 'stock'
                      ? 'Search inventory'
                      : 'Search stock movements'
                  }
                  placeholder={
                    tab === 'stock'
                      ? 'Search product, SKU or barcode...'
                      : 'Search product or movement notes...'
                  }
                  className={`${filterClass} w-full pl-10`}
                />
              </div>

              {tab === 'stock' ? (
                <>
                  <select
                    value={category}
                    onChange={(event) =>
                      setCategory(event.target.value)
                    }
                    aria-label="Filter by category"
                    className={filterClass}
                  >
                    <option value="">
                      All Categories
                    </option>

                    {categories.map((item) => (
                      <option key={item} value={item}>
                        {item}
                      </option>
                    ))}
                  </select>

                  <select
                    value={stockFilter}
                    onChange={(event) =>
                      setStockFilter(
                        event.target.value as StockFilter,
                      )
                    }
                    aria-label="Filter by stock status"
                    className={filterClass}
                  >
                    <option value="all">
                      All Stock
                    </option>

                    <option value="in-stock">
                      Healthy Stock
                    </option>

                    <option value="low-stock">
                      Low Stock
                    </option>

                    <option value="out-of-stock">
                      Out of Stock
                    </option>

                    <option value="inactive">
                      Inactive Products
                    </option>
                  </select>
                </>
              ) : (
                <select
                  value={movementFilter}
                  onChange={(event) =>
                    setMovementFilter(
                      event.target.value as MovementFilter,
                    )
                  }
                  aria-label="Filter movement type"
                  className={filterClass}
                >
                  <option value="all">
                    All Movement Types
                  </option>

                  <option value="opening">
                    Opening Stock
                  </option>
                  <option value="sale">
                    Customer Sale
                   </option>

                   <option value="purchase">
                    Supplier Purchase
                  </option>

                  {adjustmentTypes.map((item) => (
                    <option key={item} value={item}>
                      {movementLabels[item]}
                    </option>
                  ))}
                </select>
              )}

              <button
                type="button"
                onClick={clearFilters}
                className="rounded-lg border
                           border-slate-200 px-4 py-3
                           text-sm font-medium
                           text-slate-600 hover:bg-slate-50"
              >
                Clear
              </button>
            </div>
          </section>

          {/* Tab contents */}
          {tab === 'stock' ? (
            <>
              <p className="text-sm text-slate-500">
                Showing {filteredProducts.length}
                {' of '}
                {products.length} products
              </p>

              <StockTable
                products={filteredProducts}
                onAdjust={openAdjustment}
              />
            </>
          ) : (
            <>
              <p className="text-sm text-slate-500">
                Showing {filteredMovements.length}
                {' of '}
                {movements.length} stock movements
              </p>

              <StockMovementTable
                movements={filteredMovements}
              />
            </>
          )}
        </>
      )}
    </div>
  )
}