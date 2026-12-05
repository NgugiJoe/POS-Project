import { useState } from 'react'
import type { FormEvent } from 'react'

import { Truck } from 'lucide-react'

import type { Purchase } from '../../types/purchase'

import {
  getPurchasePaid,
  getPurchaseBalance,
  getPurchaseStatus,
} from '../../types/purchase'

import {
  formatCurrency,
} from '../../utils/currency'

import { parseMoney } from '../../utils/money'

interface PurchaseHistoryProps {
  purchases: Purchase[]
  onPayment: (
    purchaseId: number,
    amount: number,
  ) => Promise<void>
}

const dateFormatter = new Intl.DateTimeFormat(
  'en-KE',
  {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Africa/Nairobi',
  },
)

function formatDate(value: string) {
  return dateFormatter.format(new Date(value))
}

function PurchaseCard({
  purchase,
  onPayment,
}: {
  purchase: Purchase
  onPayment: (
    purchaseId: number,
    amount: number,
  ) => Promise<void>
}) {
  const [amount, setAmount] = useState('')
  const [error, setError] = useState('')

  const paid = getPurchasePaid(purchase)

  const balance = getPurchaseBalance(purchase)

  const status = getPurchaseStatus(purchase)

  const parsedAmount = parseMoney(amount)

  async function handlePayment(
    event: FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault()
    setError('')

    if (
      parsedAmount === null ||
      parsedAmount <= 0 ||
      parsedAmount > balance
    ) {
      setError('Enter a valid payment amount.')
      return
    }

    try {
      await onPayment(purchase.id, parsedAmount)
      setAmount('')
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to record payment.',
      )
    }
  }

  return (
    <details className="rounded-xl border border-slate-200 bg-white shadow-sm">

      <summary className="cursor-pointer p-4">
        <span className="inline-flex w-[calc(100%-20px)] flex-wrap items-center justify-between gap-3 align-middle">

          <span>
            <span className="block font-semibold">
              {purchase.supplierName}
            </span>

            <span className="mt-1 block text-xs text-slate-500">
              {purchase.purchaseNumber} · {purchase.employeeName}
              {' · '}
              {formatDate(purchase.createdAt)}
            </span>
          </span>

          <span className="text-right">
            <span className="block font-bold">
              {formatCurrency(purchase.total / 100)}
            </span>

            <span
              className={`mt-1 inline-block rounded-full px-3 py-1 text-xs font-medium ${
                status === 'Paid'
                  ? 'bg-green-100 text-green-700'
                  : status === 'Unpaid'
                    ? 'bg-red-100 text-red-700'
                    : 'bg-orange-100 text-orange-700'
              }`}
            >
              {status}
            </span>
          </span>
        </span>
      </summary>

      <div className="space-y-5 border-t border-slate-200 p-4">

        {purchase.invoiceReference && (
          <p className="text-sm text-slate-500">
            Supplier Invoice: {purchase.invoiceReference}
          </p>
        )}

        {/* Purchased products */}
        <div>
          <h3 className="font-semibold">
            Purchased Products
          </h3>

          <div className="mt-3 divide-y divide-slate-100">
            {purchase.items.map((item) => (
              <div
                key={item.productId}
                className="flex justify-between gap-3 py-3"
              >
                <div className="min-w-0">
                  <p className="wrap-break-word text-sm font-medium">
                    {item.productName}
                  </p>

                  <p className="mt-1 text-xs text-slate-500">
                    {item.quantity} ×{' '}
                    {formatCurrency(item.unitCost / 100)}
                  </p>
                </div>

                <p className="shrink-0 text-sm font-semibold">
                  {formatCurrency(item.subtotal / 100)}
                </p>
              </div>
            ))}
          </div>
        </div>

        {/* Purchase balance */}
        <div className="space-y-3 rounded-lg bg-slate-50 p-4 text-sm">
          <div className="flex justify-between">
            <span>Total</span>
            <span className="font-semibold">
              {formatCurrency(purchase.total / 100)}
            </span>
          </div>

          <div className="flex justify-between">
            <span>Amount Paid</span>
            <span className="font-semibold text-green-700">
              {formatCurrency(paid / 100)}
            </span>
          </div>

          <div className="flex justify-between border-t border-slate-200 pt-3 font-bold">
            <span>Outstanding</span>

            <span
              className={
                balance > 0
                  ? 'text-orange-700'
                  : 'text-brand-700'
              }
            >
              {formatCurrency(balance / 100)}
            </span>
          </div>
        </div>

        {/* Previous payments */}
        <div>
          <h3 className="font-semibold">
            Payment History
          </h3>

          {purchase.payments.length === 0 ? (
            <p className="mt-2 text-sm text-slate-500">
              No payments have been recorded.
            </p>
          ) : (
            <div className="mt-2 divide-y divide-slate-100">
              {purchase.payments.map((payment) => (
                <div
                  key={payment.id}
                  className="flex justify-between gap-3 py-3 text-sm"
                >
                  <span className="text-slate-500">
                    {formatDate(payment.createdAt)} · {payment.employeeName}
                  </span>

                  <span className="font-semibold text-green-700">
                    {formatCurrency(payment.amount / 100)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Record another payment */}
        {balance > 0 && (
          <form
            onSubmit={handlePayment}
            className="space-y-3 border-t border-slate-200 pt-4"
          >
            <label className="block text-sm font-medium">
              Record Payment (KSh)

              <input
                type="text"
                inputMode="decimal"
                required
                value={amount}
                onChange={(event) =>
                  setAmount(event.target.value)
                }
                placeholder="0.00"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-3 text-base"
              />
            </label>

            {error && (
              <p
                role="alert"
                className="text-sm text-red-600"
              >
                {error}
              </p>
            )}

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() =>
                  setAmount(
                    (balance / 100).toFixed(2),
                  )
                }
                className="rounded-lg border border-slate-300 px-3 py-3 text-sm font-medium hover:bg-slate-50"
              >
                Full Balance
              </button>

              <button
                type="submit"
                disabled={
                  parsedAmount === null ||
                  parsedAmount <= 0 ||
                  parsedAmount > balance
                }
                className="rounded-lg bg-brand-700 px-3 py-3 text-sm font-semibold text-white hover:bg-brand-800"
              >
                Record Payment
              </button>
            </div>
          </form>
        )}
      </div>
    </details>
  )
}

export default function PurchaseHistory({
  purchases,
  onPayment,
}: PurchaseHistoryProps) {
  if (purchases.length === 0) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-10 text-center">
        <Truck
          size={40}
          className="mx-auto text-slate-300"
        />

        <p className="mt-3 font-semibold">
          No purchases found
        </p>

        <p className="mt-1 text-sm text-slate-500">
          Recorded purchases will appear here.
        </p>
      </div>
    )
  }

  return (
    <div className="space-y-3">
      {purchases.map((purchase) => (
        <PurchaseCard
          key={purchase.id}
          purchase={purchase}
          onPayment={onPayment}
        />
      ))}
    </div>
  )
}