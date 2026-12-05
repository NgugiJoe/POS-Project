import { useRef, useState } from 'react'

import type { FormEvent } from 'react'

import {
  Search,
  Plus,
  Minus,
  Trash2,
  ShoppingCart,
  Banknote,
  Smartphone,
  CheckCircle,
  Package,
} from 'lucide-react'

import { Link } from 'react-router'

import { usePOS } from '../hooks/useSales'
import { refreshData } from '../hooks/useResource'

import SaleReceipt from
  '../components/pos/SaleReceipt'

import type { CashierProduct as Product } from '../api/contracts'

import type {
  CartItem,
  PaymentMethod,
  Receipt,
} from '../types/sale'

import { formatCurrency } from '../utils/currency'

import { parseMoney } from '../utils/money'

import useAccess from '../hooks/useAccess'

import { canAccess } from '../types/access'


const inputClass =
  'w-full rounded-lg border border-slate-300 ' +
  'bg-white px-3 py-3 text-base outline-none ' +
  'focus:border-brand-600 focus:ring-2 ' +
  'focus:ring-brand-100'

export default function POS() {
  const {
    products,
    storageError,
    completeSale,
  } = usePOS()

const { employee } = useAccess()

const canViewSales =
  employee !== null &&
  canAccess(employee.role, '/sales')

const canManageProducts =
  employee !== null &&
  canAccess(employee.role, '/products')

  const [search, setSearch] = useState('')

  const [cart, setCart] = useState<CartItem[]>([])

  const [paymentMethod, setPaymentMethod] =
    useState<PaymentMethod>('cash')

  const [cashReceived, setCashReceived] =
    useState('')

  const [paymentReference, setPaymentReference] =
    useState('')

  const [mpesaConfirmed, setMpesaConfirmed] =
    useState(false)

  const [error, setError] = useState('')

  const [receipt, setReceipt] =
    useState<Receipt | null>(null)

  const searchRef =
    useRef<HTMLInputElement>(null)

  const checkoutRef =
    useRef<HTMLElement>(null)

  const activeProducts = products
    .filter((product) => product.isActive)
    .sort((a, b) => a.name.localeCompare(b.name))

  const searchTerm =
    search.trim().toLowerCase()

  const matchingProducts = activeProducts.filter(
    (product) =>
      [
        product.name,
        product.sku,
        product.barcode,
      ].some((value) =>
        value.toLowerCase().includes(searchTerm),
      ),
  )

  // Limit visible results to keep the POS fast.
  const visibleProducts =
    matchingProducts.slice(0, 24)

  // Read current product information from the store.
  const cartItems = cart.flatMap((item) => {
    const product = products.find(
      (p) => p.id === item.productId,
    )

    if (!product) {
      return []
    }

    return [{
      product,
      quantity: item.quantity,
      expectedUnitPrice: item.expectedUnitPrice,
      subtotal:
        item.expectedUnitPrice * item.quantity,
    }]
  })

  const total = cartItems.reduce(
    (sum, item) => sum + item.subtotal,
    0,
  )

  const itemCount = cart.reduce(
    (sum, item) => sum + item.quantity,
    0,
  )

  const received = parseMoney(cashReceived)

  const change =
    received === null
      ? 0
      : Math.max(0, received - total)

  const cartValid =
    cartItems.length === cart.length &&
    cartItems.every(
      (item) =>
        item.product.isActive &&
        item.expectedUnitPrice === item.product.sellingPrice &&
        item.quantity > 0 &&
        item.quantity <= item.product.stockQuantity,
    )

  const paymentValid =
    paymentMethod === 'cash'
      ? received !== null && received >= total
      : mpesaConfirmed

  const priceChanged = cartItems.some(item => item.expectedUnitPrice !== item.product.sellingPrice)

  const canCheckout =
    !storageError &&
    cart.length > 0 &&
    cartValid &&
    total > 0 &&
    Number.isSafeInteger(total) &&
    paymentValid

  function getCartQuantity(productId: number) {
    return cart.find(
      (item) => item.productId === productId,
    )?.quantity ?? 0
  }

  function addProduct(product: Product) {
    setError('')
    setReceipt(null)
    setMpesaConfirmed(false)

    setCart((current) => {
      const existing = current.find(
        (item) => item.productId === product.id,
      )

      const quantity = existing?.quantity ?? 0

      if (
        !product.isActive ||
        quantity >= product.stockQuantity
      ) {
        return current
      }

      if (existing) {
        return current.map((item) =>
          item.productId === product.id
            ? {
                ...item,
                quantity: item.quantity + 1,
              }
            : item,
        )
      }

      return [
        ...current,
        {
          productId: product.id,
          quantity: 1,
          expectedUnitPrice: product.sellingPrice,
        },
      ]
    })
  }

  function decreaseQuantity(productId: number) {
    setError('')
    setMpesaConfirmed(false)

    setCart((current) =>
      current
        .map((item) =>
          item.productId === productId
            ? {
                ...item,
                quantity: item.quantity - 1,
              }
            : item,
        )
        .filter((item) => item.quantity > 0),
    )
  }

  function removeProduct(productId: number) {
    setError('')
    setMpesaConfirmed(false)

    setCart((current) =>
      current.filter(
        (item) => item.productId !== productId,
      ),
    )
  }

  function clearCart() {
    setCart([])
    setCashReceived('')
    setPaymentReference('')
    setMpesaConfirmed(false)
    setError('')
  }

  // Enter an exact SKU or barcode to add a product.
  function handleSearch(
    event: FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault()

    if (!searchTerm) {
      return
    }

    const exactProduct = activeProducts.find(
      (product) =>
        product.sku.toLowerCase() === searchTerm ||
        (
          product.barcode !== '' &&
          product.barcode.toLowerCase() === searchTerm
        ),
    )

    const product =
      exactProduct ??
      (
        matchingProducts.length === 1
          ? matchingProducts[0]
          : undefined
      )

    if (!product) {
      setError(
        'Select a product from the search results.',
      )
      return
    }

    if (
      getCartQuantity(product.id) >=
      product.stockQuantity
    ) {
      setError(
        `No more stock available for ${product.name}.`,
      )
      return
    }

    addProduct(product)
    setSearch('')
    searchRef.current?.focus()
  }

  async function handleCheckout(
    event: FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault()
    setError('')

    if (!canCheckout) {
      setError(
        'Check stock quantities and payment details.',
      )
      return
    }

    try {
      const sale = await completeSale({
        items: cartItems.map((item) => ({
          productId: item.product.id,
          quantity: item.quantity,
          expectedUnitPrice:
            item.expectedUnitPrice,
        })),

        paymentMethod,

        amountReceived:
          paymentMethod === 'cash'
            ? received ?? 0
            : total,

        paymentReference,
        paymentConfirmed: paymentMethod === 'mpesa' && mpesaConfirmed,
      })

      clearCart()
      setSearch('')
      setPaymentMethod('cash')
      setReceipt(sale)

      window.scrollTo({
        top: 0,
        behavior: 'smooth',
      })
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to complete the sale.',
      )
      refreshData()
    }
  }

  function startNewSale() {
    setReceipt(null)
    clearCart()
    setSearch('')
    searchRef.current?.focus()
  }

  return (
    <div className="space-y-5">

      {/* Page header */}
      <div
        className="flex flex-wrap items-center
                   justify-between gap-3"
      >
        <div>
          <h1
            className="text-2xl font-bold
                       tracking-tight sm:text-3xl"
          >
            Point of Sale
          </h1>

          <p className="mt-1 text-sm text-slate-500">
            Select products and complete checkout.
          </p>
        </div>

        {canViewSales && (
  <Link
    to="/sales"
    className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium hover:bg-slate-50"
  >
    Sales History
  </Link>
)}
      </div>

      {/* Error messages */}
      {priceChanged && <div role="alert" className="rounded-lg bg-amber-50 p-3 text-amber-900">A cart price has changed. Clear and rebuild the cart after confirming the new prices with the customer.</div>}
      {(error || storageError) && (
        <div
          role="alert"
          className="rounded-lg border border-red-200
                     bg-red-50 p-3 text-sm text-red-700"
        >
          {storageError || error}
        </div>
      )}

      {/* Completed sale receipt */}
      {receipt && (
        <section
          className="space-y-4 rounded-xl
                     border border-green-200
                     bg-green-50 p-4"
        >
          <div
            role="status"
            className="flex items-center justify-center
                       gap-2 font-semibold
                       text-green-700"
          >
            <CheckCircle size={22} />
            Sale completed successfully
          </div>

          <SaleReceipt sale={receipt} />

          <button
            type="button"
            onClick={startNewSale}
            className="mx-auto block rounded-lg
                       bg-brand-700 px-6 py-3
                       font-semibold text-white
                       hover:bg-brand-800"
          >
            New Sale
          </button>
        </section>
      )}

      {!storageError && (
        <div
          className="grid items-start gap-5
                     xl:grid-cols-[minmax(0,1fr)_380px]"
        >

          {/* Product selection */}
          <section className="min-w-0 space-y-4">

            <form
              onSubmit={handleSearch}
              className="relative"
            >
              <Search
                size={20}
                className="absolute left-3 top-1/2
                           -translate-y-1/2
                           text-slate-400"
              />

              <input
                ref={searchRef}
                type="search"
                value={search}
                onChange={(event) =>
                  setSearch(event.target.value)
                }
                aria-label="Search products"
                placeholder="Search name, SKU or barcode..."
                autoComplete="off"
                className={`${inputClass} pl-11`}
              />
            </form>

            {matchingProducts.length > 0 && (
              <p className="text-xs text-slate-500">
                Showing {visibleProducts.length}
                {' of '}
                {matchingProducts.length} products
              </p>
            )}

            {activeProducts.length === 0 && (
              <div
                className="rounded-xl border
                           border-slate-200
                           bg-white p-6 text-center"
              >
                <Package
                  size={36}
                  className="mx-auto text-slate-300"
                />

                <p className="mt-3 font-medium">
                  No active products available
                </p>

                {canManageProducts ? (
  <Link
    to="/products"
    className="mt-3 inline-block text-sm font-medium text-brand-700"
  >
    Manage Products
  </Link>
) : (
  <p className="mt-3 text-sm text-slate-500">
    Contact your manager to register products.
  </p>
)}
              </div>
            )}

            {activeProducts.length > 0 &&
              matchingProducts.length === 0 && (
                <p
                  className="rounded-xl border
                             border-slate-200 bg-white
                             p-6 text-center text-sm
                             text-slate-500"
                >
                  No matching products found.
                </p>
              )}

            <div
              className="grid grid-cols-2 gap-3
                         sm:grid-cols-3
                         2xl:grid-cols-4"
            >
              {visibleProducts.map((product) => {
                const remaining =
                  product.stockQuantity -
                  getCartQuantity(product.id)

                return (
                  <button
                    key={product.id}
                    type="button"
                    disabled={remaining <= 0}
                    onClick={() => addProduct(product)}
                    className="flex min-h-32 min-w-0
                               flex-col justify-between
                               rounded-xl border
                               border-slate-200 bg-white
                               p-3 text-left shadow-sm
                               transition-colors
                               hover:border-brand-500
                               hover:bg-brand-50"
                  >
                    <div>
                      <h3
                        className="wrap-break-word
                                   text-sm font-semibold"
                      >
                        {product.name}
                      </h3>

                      <p
                        className="mt-1 text-xs
                                   text-slate-500"
                      >
                        {product.sku}
                      </p>

                      <p
                        className={`mt-2 text-xs ${
                          remaining <= 0
                            ? 'text-red-600'
                            : 'text-slate-500'
                        }`}
                      >
                        {remaining <= 0
                          ? 'None left to add'
                          : `${remaining} available`}
                      </p>
                    </div>

                    <div
                      className="mt-3 flex items-center
                                 justify-between gap-1"
                    >
                      <span
                        className="text-sm font-bold
                                   text-brand-700"
                      >
                        {formatCurrency(
                          product.sellingPrice / 100,
                        )}
                      </span>

                      <Plus
                        size={20}
                        className="shrink-0 text-brand-700"
                      />
                    </div>
                  </button>
                )
              })}
            </div>

            {matchingProducts.length > 24 && (
              <p className="text-xs text-slate-500">
                Search by product name, SKU or barcode
                to find more products.
              </p>
            )}
          </section>

          {/* Checkout panel */}
          <section
            ref={checkoutRef}
            className="min-w-0 scroll-mt-20 rounded-xl
                       border border-slate-200 bg-white
                       shadow-sm xl:sticky xl:top-20"
          >
            <div
              className="flex items-center
                         justify-between gap-3
                         border-b border-slate-200 p-4"
            >
              <div className="flex items-center gap-2">
                <ShoppingCart size={20} />

                <h2 className="font-semibold">
                  Current Sale
                </h2>

                <span
                  className="rounded-full bg-brand-100
                             px-2 py-1 text-xs
                             text-brand-700"
                >
                  {itemCount}
                </span>
              </div>

              <button
                type="button"
                disabled={cart.length === 0}
                onClick={clearCart}
                className="text-xs font-medium
                           text-red-600 hover:underline"
              >
                Clear Cart
              </button>
            </div>

            {/* Cart items */}
            <div
              className="max-h-96 divide-y
                         divide-slate-100 overflow-y-auto
                         px-4"
            >
              {cart.length === 0 && (
                <div className="py-10 text-center">
                  <ShoppingCart
                    size={36}
                    className="mx-auto text-slate-300"
                  />

                  <p
                    className="mt-3 text-sm
                               text-slate-500"
                  >
                    Select a product to start.
                  </p>
                </div>
              )}

              {cartItems.map((item) => (
                <div
                  key={item.product.id}
                  className="space-y-3 py-4"
                >
                  <div
                    className="flex items-start
                               justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p
                        className="wrap-break-word
                                   text-sm font-medium"
                      >
                        {item.product.name}
                      </p>

                      <p className="text-xs text-slate-500">
                        {formatCurrency(
                          item.expectedUnitPrice / 100,
                        )}
                        {' each'}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        removeProduct(item.product.id)
                      }
                      aria-label={
                        `Remove ${item.product.name}`
                      }
                      className="rounded-md p-2
                                 text-red-500
                                 hover:bg-red-50"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>

                  <div
                    className="flex items-center
                               justify-between gap-3"
                  >
                    <div
                      className="flex items-center
                                 rounded-lg border
                                 border-slate-200"
                    >
                      <button
                        type="button"
                        onClick={() =>
                          decreaseQuantity(
                            item.product.id,
                          )
                        }
                        aria-label={
                          `Decrease ${item.product.name}`
                        }
                        className="p-3 hover:bg-slate-100"
                      >
                        <Minus size={16} />
                      </button>

                      <span
                        className="min-w-8 text-center
                                   font-semibold"
                      >
                        {item.quantity}
                      </span>

                      <button
                        type="button"
                        disabled={
                          item.quantity >=
                          item.product.stockQuantity
                        }
                        onClick={() =>
                          addProduct(item.product)
                        }
                        aria-label={
                          `Increase ${item.product.name}`
                        }
                        className="p-3 hover:bg-slate-100"
                      >
                        <Plus size={16} />
                      </button>
                    </div>

                    <p className="text-sm font-bold">
                      {formatCurrency(
                        item.subtotal / 100,
                      )}
                    </p>
                  </div>
                </div>
              ))}
            </div>

            {/* Payment and checkout */}
            <form
              onSubmit={handleCheckout}
              className="space-y-4 border-t
                         border-slate-200 p-4"
            >
              <div
                className="flex items-center
                           justify-between gap-3"
              >
                <span className="font-semibold">
                  Total
                </span>

                <span
                  className="text-2xl font-bold
                             text-brand-700"
                >
                  {formatCurrency(total / 100)}
                </span>
              </div>

              {!cartValid && (
                <p
                  role="alert"
                  className="text-sm text-red-600"
                >
                  Stock has changed. Update or clear
                  the cart before checking out.
                </p>
              )}

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  aria-pressed={
                    paymentMethod === 'cash'
                  }
                  onClick={() => {
                    setPaymentMethod('cash')
                    setMpesaConfirmed(false)
                  }}
                  className={`flex items-center
                              justify-center gap-2
                              rounded-lg border p-3
                              text-sm font-medium ${
                    paymentMethod === 'cash'
                      ? 'border-brand-600 bg-brand-50 text-brand-700'
                      : 'border-slate-300 text-slate-600'
                  }`}
                >
                  <Banknote size={20} />
                  Cash
                </button>

                <button
                  type="button"
                  aria-pressed={
                    paymentMethod === 'mpesa'
                  }
                  onClick={() =>
                    setPaymentMethod('mpesa')
                  }
                  className={`flex items-center
                              justify-center gap-2
                              rounded-lg border p-3
                              text-sm font-medium ${
                    paymentMethod === 'mpesa'
                      ? 'border-brand-600 bg-brand-50 text-brand-700'
                      : 'border-slate-300 text-slate-600'
                  }`}
                >
                  <Smartphone size={20} />
                  M-Pesa
                </button>
              </div>

              {paymentMethod === 'cash' ? (
                <div className="space-y-3">
                  <label
                    className="block text-sm font-medium"
                  >
                    Cash Received (KSh)

                    <input
                      type="text"
                      inputMode="decimal"
                      value={cashReceived}
                      onChange={(event) =>
                        setCashReceived(
                          event.target.value,
                        )
                      }
                      placeholder="0.00"
                      className={`${inputClass} mt-1`}
                    />
                  </label>

                  <button
                    type="button"
                    disabled={cart.length === 0}
                    onClick={() =>
                      setCashReceived(
                        (total / 100).toFixed(2),
                      )
                    }
                    className="w-full rounded-lg border
                               border-slate-200 py-2
                               text-sm font-medium
                               text-brand-700
                               hover:bg-brand-50"
                  >
                    Exact Amount
                  </button>

                  <div
                    className="flex items-center
                               justify-between
                               rounded-lg bg-slate-50 p-3"
                  >
                    <span className="text-sm text-slate-600">
                      {received !== null &&
                        received < total
                        ? 'Amount Remaining'
                        : 'Change'}
                    </span>

                    <span
                      className={`font-bold ${
                        received !== null &&
                        received < total
                          ? 'text-red-600'
                          : 'text-brand-700'
                      }`}
                    >
                      {formatCurrency(
                        received !== null &&
                        received < total
                          ? (total - received) / 100
                          : change / 100,
                      )}
                    </span>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <label
                    className="block text-sm font-medium"
                  >
                    M-Pesa Reference (Optional)

                    <input
                      type="text"
                      value={paymentReference}
                      onChange={(event) =>
                        setPaymentReference(
                          event.target.value,
                        )
                      }
                      maxLength={100}
                      placeholder="Transaction code"
                      className={`${inputClass} mt-1`}
                    />
                  </label>

                  <label
                    className="flex items-start gap-3
                               rounded-lg bg-brand-50
                               p-3 text-sm
                               text-brand-900"
                  >
                    <input
                      type="checkbox"
                      checked={mpesaConfirmed}
                      onChange={(event) =>
                        setMpesaConfirmed(
                          event.target.checked,
                        )
                      }
                      className="mt-0.5 h-5 w-5
                                 shrink-0
                                 accent-brand-700"
                    />

                    I confirm that the full M-Pesa
                    payment has been received.
                  </label>
                </div>
              )}

              <button
                type="submit"
                disabled={!canCheckout}
                className="flex w-full items-center
                           justify-center gap-2
                           rounded-lg bg-brand-700
                           px-4 py-4 font-semibold
                           text-white
                           hover:bg-brand-800"
              >
                <CheckCircle size={20} />
                Complete Sale
              </button>
            </form>
          </section>
        </div>
      )}

      {/* Mobile shortcut to the checkout panel */}
      {!receipt && cart.length > 0 && (
        <button
          type="button"
          onClick={() =>
            checkoutRef.current?.scrollIntoView({
              behavior: 'smooth',
              block: 'start',
            })
          }
          className="sticky bottom-3 z-10 flex w-full
                     items-center justify-between
                     rounded-xl bg-brand-900
                     px-4 py-3 text-white shadow-lg
                     xl:hidden"
        >
          <span className="flex items-center gap-2">
            <ShoppingCart size={20} />
            {itemCount} item(s)
          </span>

          <span className="font-semibold">
            Checkout · {formatCurrency(total / 100)}
          </span>
        </button>
      )}
    </div>
  )
}