import { useState } from 'react'

import {
  Plus,
  Search,
  Truck,
  Wallet,
  Clock,
  Users,
  Pencil,
  Phone,
  CheckCircle,
} from 'lucide-react'

import { Link } from 'react-router'

import StatCard from '../components/StatCard'

import SupplierForm from
  '../components/purchases/SupplierForm'

import PurchaseForm from
  '../components/purchases/PurchaseForm'

import PurchaseHistory from
  '../components/purchases/PurchaseHistory'

import usePurchases from '../hooks/usePurchases'

import type {
  Supplier,
  SupplierInput,
  PurchaseInput,
} from '../types/purchase'

import {
  getPurchaseBalance,
  getPurchaseStatus,
} from '../types/purchase'

import { formatCurrency } from '../utils/currency'

type PageTab = 'purchases' | 'suppliers'

type FormType = 'purchase' | 'supplier' | null

type PaymentFilter =
  | 'all'
  | 'paid'
  | 'outstanding'

export default function Purchases() {
  const {
    products,
    suppliers,
    purchases,
    summary,
    storageError,
    saveSupplier,
    receivePurchase,
    recordPurchasePayment,
  } = usePurchases()

  const [tab, setTab] =
    useState<PageTab>('purchases')

  const [form, setForm] =
    useState<FormType>(null)

  const [editingSupplier, setEditingSupplier] =
    useState<Supplier | null>(null)

  const [search, setSearch] = useState('')

  const [paymentFilter, setPaymentFilter] =
    useState<PaymentFilter>('all')

  const [notification, setNotification] =
    useState('')

  const activeProducts = products.filter(
    (product) => product.isActive,
  )

  const sortedSuppliers = [...suppliers].sort(
    (a, b) => a.name.localeCompare(b.name),
  )

  const searchTerm = search.trim().toLowerCase()

  const filteredPurchases = purchases
    .filter((purchase) => {
      const matchesSearch = [
        purchase.purchaseNumber,
        purchase.supplierName,
        purchase.invoiceReference,
        ...purchase.items.map(
          (item) => item.productName,
        ),
      ].some((value) =>
        value.toLowerCase().includes(searchTerm),
      )

      const status = getPurchaseStatus(purchase)

      const matchesPayment =
        paymentFilter === 'all' ||
        (
          paymentFilter === 'paid' &&
          status === 'Paid'
        ) ||
        (
          paymentFilter === 'outstanding' &&
          status !== 'Paid'
        )

      return matchesSearch && matchesPayment
    })
    .sort((a, b) => b.id - a.id)

  const filteredSuppliers = sortedSuppliers.filter(
    (supplier) =>
      [supplier.name, supplier.phone].some(
        (value) =>
          value.toLowerCase().includes(searchTerm),
      ),
  )

  function scrollToTop() {
    window.scrollTo({
      top: 0,
      behavior: 'smooth',
    })
  }

  function changeTab(nextTab: PageTab) {
    setTab(nextTab)
    setForm(null)
    setSearch('')
    setNotification('')
    setEditingSupplier(null)
  }

  function openSupplierForm(
    supplier: Supplier | null = null,
  ) {
    setTab('suppliers')
    setSearch('')
    setEditingSupplier(supplier)
    setForm('supplier')
    setNotification('')
    scrollToTop()
  }

  function openPurchaseForm() {
    setTab('purchases')
    setForm('purchase')
    setNotification('')
    scrollToTop()
  }

  function closeForm() {
    setForm(null)
    setEditingSupplier(null)
  }

  async function handleSupplierSave(input: SupplierInput) {
    const supplier = await saveSupplier(
      input,
      editingSupplier?.id,
    )

    setNotification(
      `${supplier.name} saved successfully.`,
    )

    closeForm()
  }

  async function handlePurchaseSave(input: PurchaseInput) {
    const purchase = await receivePurchase(input)

    setNotification(
      `${purchase.purchaseNumber} recorded successfully. ` +
      'Inventory has been updated.',
    )

    setSearch('')
    setPaymentFilter('all')

    closeForm()
  }

  async function handlePayment(
    purchaseId: number,
    amount: number,
  ) {
    const purchase = await recordPurchasePayment(
      purchaseId,
      amount,
    )

    setNotification(
      `Payment recorded for ${purchase.purchaseNumber}.`,
    )
  }

  return (
    <div className="space-y-6">

      {/* Heading */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
            Purchases &amp; Suppliers
          </h1>

          <p className="mt-1 text-sm text-slate-500">
            Receive stock and track supplier payments.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={Boolean(storageError)}
            onClick={() => openSupplierForm()}
            className="flex flex-1 items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-3 text-sm font-medium hover:bg-slate-50"
          >
            <Users size={18} />
            Add Supplier
          </button>

          <button
            type="button"
            disabled={
              Boolean(storageError) ||
              suppliers.length === 0 ||
              activeProducts.length === 0
            }
            onClick={openPurchaseForm}
            className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-brand-700 px-4 py-3 text-sm font-semibold whitespace-nowrap text-white hover:bg-brand-800"
          >
            <Plus size={18} />
            New Purchase
          </button>
        </div>
      </div>

      <p className="rounded-lg border border-blue-200 bg-blue-50 p-3 text-sm text-blue-800">
        Purchases and supplier payments are stored in PostgreSQL.
      </p>

      {storageError && (
        <p
          role="alert"
          className="rounded-lg bg-red-50 p-3 text-sm text-red-700"
        >
          {storageError}
        </p>
      )}

      {notification && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-lg bg-green-50 p-3 text-sm text-green-700"
        >
          <CheckCircle size={18} />
          {notification}
        </div>
      )}

      {!storageError && (
        <>
          {/* Entry forms */}
          {form === 'supplier' && (
            <SupplierForm
              key={editingSupplier?.id ?? 'new'}
              supplier={editingSupplier}
              onSave={handleSupplierSave}
              onCancel={closeForm}
            />
          )}

          {form === 'purchase' && (
            <PurchaseForm
              products={products}
              suppliers={sortedSuppliers}
              onSave={handlePurchaseSave}
              onCancel={closeForm}
            />
          )}

          {/* Empty catalogue guidance */}
          {activeProducts.length === 0 && (
            <div className="rounded-lg border border-slate-200 bg-white p-4 text-sm">
              Add active products before recording purchases.
              {' '}
              <Link
                to="/products"
                className="font-medium text-brand-700 hover:underline"
              >
                Manage Products
              </Link>
            </div>
          )}

          {suppliers.length === 0 && form !== 'supplier' && (
            <div className="rounded-lg border border-slate-200 bg-white p-4 text-sm">
              Register your first supplier to begin
              recording purchases.
            </div>
          )}

          {/* Summary statistics */}
          <section className="grid gap-4 sm:grid-cols-3">
            <StatCard
              title="Total Purchases"
              value={formatCurrency(
                summary.totalPurchases / 100,
              )}
              description="All recorded purchases"
              icon={Truck}
              variant="blue"
            />

            <StatCard
              title="Amount Paid"
              value={formatCurrency(
                summary.totalPaid / 100,
              )}
              description="All supplier payments"
              icon={Wallet}
              variant="green"
            />

            <StatCard
              title="Outstanding"
              value={formatCurrency(
                summary.outstanding / 100,
              )}
              description="Total owed to suppliers"
              icon={Clock}
              variant="orange"
            />
          </section>

          {/* Tabs */}
          <div className="flex gap-2 border-b border-slate-200">
            <button
              type="button"
              aria-pressed={tab === 'purchases'}
              onClick={() => changeTab('purchases')}
              className={`flex items-center gap-2 border-b-2 px-4 py-3 text-sm font-medium ${
                tab === 'purchases'
                  ? 'border-brand-600 text-brand-700'
                  : 'border-transparent text-slate-500'
              }`}
            >
              <Truck size={18} />
              Purchases
            </button>

            <button
              type="button"
              aria-pressed={tab === 'suppliers'}
              onClick={() => changeTab('suppliers')}
              className={`flex items-center gap-2 border-b-2 px-4 py-3 text-sm font-medium ${
                tab === 'suppliers'
                  ? 'border-brand-600 text-brand-700'
                  : 'border-transparent text-slate-500'
              }`}
            >
              <Users size={18} />
              Suppliers
            </button>
          </div>

          {/* Search and filtering */}
          <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row">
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
                aria-label={`Search ${tab}`}
                placeholder={
                  tab === 'purchases'
                    ? 'Search supplier, product or invoice...'
                    : 'Search supplier or phone...'
                }
                className="w-full rounded-lg border border-slate-300 py-3 pl-10 pr-3 text-sm"
              />
            </div>

            {tab === 'purchases' && (
              <select
                value={paymentFilter}
                onChange={(event) =>
                  setPaymentFilter(
                    event.target.value as PaymentFilter,
                  )
                }
                aria-label="Filter by payment status"
                className="rounded-lg border border-slate-300 bg-white px-3 py-3 text-sm"
              >
                <option value="all">
                  All Purchases
                </option>

                <option value="paid">
                  Fully Paid
                </option>

                <option value="outstanding">
                  Outstanding
                </option>
              </select>
            )}
          </div>

          {/* Purchases */}
          {tab === 'purchases' && (
            <>
              <p className="text-sm text-slate-500">
                Showing {filteredPurchases.length}
                {' of '}
                {purchases.length} purchases
              </p>

              <PurchaseHistory
                purchases={filteredPurchases}
                onPayment={handlePayment}
              />
            </>
          )}

          {/* Suppliers */}
          {tab === 'suppliers' && (
            <>
              <p className="text-sm text-slate-500">
                Showing {filteredSuppliers.length}
                {' of '}
                {suppliers.length} suppliers
              </p>

              {filteredSuppliers.length === 0 && (
                <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
                  No suppliers found.
                </div>
              )}

              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {filteredSuppliers.map((supplier) => {
                  const supplierPurchases =
                    purchases.filter(
                      (purchase) =>
                        purchase.supplierId === supplier.id,
                    )

                  const supplierTotal =
                    supplierPurchases.reduce(
                      (sum, purchase) =>
                        sum + purchase.total,
                      0,
                    )

                  const outstanding =
                    supplierPurchases.reduce(
                      (sum, purchase) =>
                        sum + getPurchaseBalance(purchase),
                      0,
                    )

                  return (
                    <article
                      key={supplier.id}
                      className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <h3 className="wrap-break-word font-semibold">
                            {supplier.name}
                          </h3>

                          <p className="mt-2 flex items-center gap-2 text-sm text-slate-500">
                            <Phone size={14} />

                            {supplier.phone || 'No phone number'}
                          </p>
                        </div>

                        <button
                          type="button"
                          onClick={() =>
                            openSupplierForm(supplier)
                          }
                          aria-label={`Edit ${supplier.name}`}
                          className="rounded-lg border border-slate-200 p-2.5 text-blue-600 hover:bg-blue-50"
                        >
                          <Pencil size={16} />
                        </button>
                      </div>

                      <div className="mt-5 space-y-3 border-t border-slate-100 pt-4 text-sm">
                        <div className="flex justify-between gap-2">
                          <span className="text-slate-500">
                            Purchases
                          </span>

                          <span className="font-medium">
                            {supplierPurchases.length}
                          </span>
                        </div>

                        <div className="flex justify-between gap-2">
                          <span className="text-slate-500">
                            Total Purchased
                          </span>

                          <span className="font-medium">
                            {formatCurrency(
                              supplierTotal / 100,
                            )}
                          </span>
                        </div>

                        <div className="flex justify-between gap-2">
                          <span className="text-slate-500">
                            Outstanding
                          </span>

                          <span
                            className={`font-bold ${
                              outstanding > 0
                                ? 'text-orange-700'
                                : 'text-brand-700'
                            }`}
                          >
                            {formatCurrency(
                              outstanding / 100,
                            )}
                          </span>
                        </div>
                      </div>
                    </article>
                  )
                })}
              </div>
            </>
          )}
        </>
      )}
    </div>
  )
}