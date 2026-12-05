import { useState } from 'react'

import {
  Plus,
  Search,
  Package,
  CheckCircle,
  AlertTriangle,
} from 'lucide-react'

import StatCard from '../components/StatCard'

import ProductForm from
  '../components/products/ProductForm'

import ProductTable from
  '../components/products/ProductTable'

import useProducts from '../hooks/useProducts'

import {
  isLowStock,
} from '../services/productService'

import type {
  Product,
  ProductInput,
  ProductStatus,
} from '../types/product'

export default function Products() {
  const {
    products,
    storageError,
    createProduct,
    updateProduct,
    toggleProductStatus,
  } = useProducts()

  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('')
  const [status, setStatus] =
    useState<ProductStatus>('all')

  const [formOpen, setFormOpen] = useState(false)

  const [editingProduct, setEditingProduct] =
    useState<Product | null>(null)

  const [notification, setNotification] =
    useState('')

  const [error, setError] = useState('')

  // Available categories
  const categories = Array.from(
    new Set(
      products.map((product) => product.category),
    ),
  ).sort((a, b) => a.localeCompare(b))

  // Product statistics
  const activeProducts = products.filter(
    (product) => product.isActive,
  )

  const lowStockProducts = activeProducts.filter(
    isLowStock,
  )

  // Search and filter products
  const searchTerm = search.trim().toLowerCase()

  const filteredProducts = products
    .filter((product) => {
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

      const matchesStatus =
        status === 'all' ||
        (status === 'active' && product.isActive) ||
        (status === 'inactive' && !product.isActive) ||
        (
          status === 'low-stock' &&
          product.isActive &&
          isLowStock(product)
        )

      return (
        matchesSearch &&
        matchesCategory &&
        matchesStatus
      )
    })
    .sort((a, b) => a.name.localeCompare(b.name))

  function openCreateForm() {
    setEditingProduct(null)
    setFormOpen(true)
    setNotification('')
    setError('')

    window.scrollTo({
      top: 0,
      behavior: 'smooth',
    })
  }

  function openEditForm(product: Product) {
    setEditingProduct(product)
    setFormOpen(true)
    setNotification('')
    setError('')

    window.scrollTo({
      top: 0,
      behavior: 'smooth',
    })
  }

  function closeForm() {
    setFormOpen(false)
    setEditingProduct(null)
  }

  async function handleSave(
    input: ProductInput,
    openingStock: number,
  ) {
    if (editingProduct) {
      await updateProduct(editingProduct.id, input)

      setNotification(
        'Product updated successfully.',
      )
    } else {
      await createProduct(input, openingStock)

      setNotification(
        'Product created successfully.',
      )
    }

    closeForm()
  }

  async function handleToggleStatus(id: number) {
    setError('')
    setNotification('')

    try {
      await toggleProductStatus(id)

      setNotification(
        'Product status updated successfully.',
      )
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to update product status.',
      )
    }
  }

  function clearFilters() {
    setSearch('')
    setCategory('')
    setStatus('all')
  }

  return (
    <div className="space-y-6">

      {/* Page header */}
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
            Products
          </h1>

          <p className="mt-1 text-sm text-slate-500">
            Manage your product catalogue and prices.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateForm}
          disabled={Boolean(storageError)}
          className="flex items-center justify-center
                     gap-2 rounded-lg bg-brand-700
                     px-5 py-3 text-sm font-semibold
                     text-white hover:bg-brand-800"
        >
          <Plus size={20} />
          Add Product
        </button>
      </div>

      {/* Storage notice */}
      <div
        className="rounded-lg border border-blue-200
                   bg-blue-50 p-3 text-sm text-blue-800"
      >
        Products are stored in PostgreSQL.
      </div>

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

      {/* Error notification */}
      {(error || storageError) && (
        <div
          role="alert"
          className="rounded-lg border border-red-200
                     bg-red-50 p-3 text-sm text-red-700"
        >
          {storageError || error}
        </div>
      )}

      {/* Product form */}
      {formOpen && (
        <ProductForm
          key={editingProduct?.id ?? 'new'}
          product={editingProduct}
          categories={categories}
          onSave={handleSave}
          onCancel={closeForm}
        />
      )}

      {/* Statistics */}
      <section
        className="grid grid-cols-1
                   gap-4 sm:grid-cols-3"
      >
        <StatCard
          title="Total Products"
          value={storageError ? '—' : String(products.length)}
          description="All registered products"
          icon={Package}
          variant="blue"
        />

        <StatCard
          title="Active Products"
          value={storageError ? '—' : String(activeProducts.length)}
          description="Available in the catalogue"
          icon={CheckCircle}
          variant="green"
        />

        <StatCard
          title="Low Stock"
          value={storageError ? '—' : String(lowStockProducts.length)}
          description="Products requiring restocking"
          icon={AlertTriangle}
          variant="orange"
        />
      </section>

      {/* Search and filters */}
      <section
        className="rounded-xl border
                   border-slate-200 bg-white
                   p-4 shadow-sm"
      >
        <div
          className="grid grid-cols-1 gap-3
                     md:grid-cols-[2fr_1fr_1fr_auto]"
        >
          <div className="relative">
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
              aria-label="Search products"
              placeholder="Search name, SKU or barcode..."
              className="w-full rounded-lg border
                         border-slate-300 py-3 pl-10
                         pr-3 text-sm outline-none
                         focus:border-brand-600"
            />
          </div>

          <select
            value={category}
            onChange={(event) =>
              setCategory(event.target.value)
            }
            aria-label="Filter by category"
            className="rounded-lg border
                       border-slate-300 bg-white
                       px-3 py-3 text-sm"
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
            value={status}
            onChange={(event) =>
              setStatus(
                event.target.value as ProductStatus,
              )
            }
            aria-label="Filter by status"
            className="rounded-lg border
                       border-slate-300 bg-white
                       px-3 py-3 text-sm"
          >
            <option value="all">All Statuses</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
            <option value="low-stock">Low Stock</option>
          </select>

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

      {/* Results count */}
      <p className="text-sm text-slate-500">
        Showing {filteredProducts.length}
        {' of '}
        {products.length} products
      </p>

      {/* Product list */}
      <ProductTable
        products={filteredProducts}
        onEdit={openEditForm}
        onToggleStatus={handleToggleStatus}
      />

    </div>
  )
}