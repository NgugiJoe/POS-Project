import { useState } from 'react'

import {
  ReceiptText,
  Wallet,
  Search,
  Plus,
} from 'lucide-react'

import { Link } from 'react-router'

import useSales from '../hooks/useSales'

import StatCard from '../components/StatCard'

import SaleReceipt from
  '../components/pos/SaleReceipt'

import { paymentLabels } from '../types/sale'

import { formatCurrency } from '../utils/currency'

const dateFormatter = new Intl.DateTimeFormat(
  'en-KE',
  {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Africa/Nairobi',
  },
)

export default function Sales() {
  const { sales, storageError } = useSales()

  const [search, setSearch] = useState('')

  const [payment, setPayment] = useState('all')

  const searchTerm = search.trim().toLowerCase()

  const filteredSales = sales
    .filter((sale) => {
      const matchesSearch = [
        sale.receiptNumber,
        sale.paymentReference,
        ...sale.items.map(
          (item) => item.productName,
        ),
      ].some((value) =>
        value.toLowerCase().includes(searchTerm),
      )

      const matchesPayment =
        payment === 'all' ||
        sale.paymentMethod === payment

      return matchesSearch && matchesPayment
    })
    .sort((a, b) => b.id - a.id)

  const totalRevenue = filteredSales.reduce<number>(
    (sum, sale) => sum + sale.total,
    0,
  )

  return (
    <div className="space-y-5">
      <div
        className="flex flex-wrap items-center
                   justify-between gap-3"
      >
        <div>
          <h1
            className="text-2xl font-bold
                       tracking-tight sm:text-3xl"
          >
            Sales History
          </h1>

          <p className="mt-1 text-sm text-slate-500">
            View completed transactions and receipts.
          </p>
        </div>

        <Link
          to="/pos"
          className="flex items-center gap-2
                     rounded-lg bg-brand-700
                     px-5 py-3 text-sm font-semibold
                     text-white hover:bg-brand-800"
        >
          <Plus size={18} />
          New Sale
        </Link>
      </div>

      {storageError ? (
        <div
          role="alert"
          className="rounded-lg bg-red-50
                     p-3 text-sm text-red-700"
        >
          {storageError}
        </div>
      ) : (
        <>
          <section
            className="grid grid-cols-1 gap-4
                       sm:grid-cols-2"
          >
            <StatCard
              title="Transactions"
              value={String(filteredSales.length)}
              description="Matching sales records"
              icon={ReceiptText}
              variant="blue"
            />

            <StatCard
              title="Sales Revenue"
              value={formatCurrency(
                totalRevenue / 100,
              )}
              description="Total of matching sales"
              icon={Wallet}
              variant="green"
            />
          </section>

          <div
            className="flex flex-col gap-3
                       rounded-xl border
                       border-slate-200 bg-white
                       p-4 sm:flex-row"
          >
            <div className="relative flex-1">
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
                aria-label="Search sales"
                placeholder="Receipt, product or reference..."
                className="w-full rounded-lg border
                           border-slate-300 py-3
                           pl-10 pr-3 text-sm"
              />
            </div>

            <select
              value={payment}
              onChange={(event) =>
                setPayment(event.target.value)
              }
              aria-label="Filter payment method"
              className="rounded-lg border
                         border-slate-300 bg-white
                         px-4 py-3 text-sm"
            >
              <option value="all">
                All Payments
              </option>

              <option value="cash">Cash</option>
              <option value="mpesa">M-Pesa</option>
            </select>
          </div>

          {filteredSales.length === 0 && (
            <div
              className="rounded-xl border
                         border-slate-200 bg-white
                         p-10 text-center"
            >
              <ReceiptText
                size={40}
                className="mx-auto text-slate-300"
              />

              <p className="mt-3 font-medium">
                No sales found
              </p>

              <p className="mt-1 text-sm text-slate-500">
                Completed sales will appear here.
              </p>
            </div>
          )}

          <section className="space-y-3">
            {filteredSales.map((sale) => (
              <details
                key={sale.id}
                className="rounded-xl border
                           border-slate-200
                           bg-white shadow-sm"
              >
                <summary
                  className="cursor-pointer p-4"
                >
                  <div
                    className="inline-flex w-[calc(100%-20px)]
                               flex-wrap items-center
                               justify-between gap-3
                               align-middle"
                  >
                    <div>
                      <p className="font-semibold">
                        {sale.receiptNumber}
                      </p>

                      <p className="mt-1 text-xs text-slate-500">
                        {dateFormatter.format(
                          new Date(sale.createdAt),
                        )}
                      </p>

                      <p className="mt-1 text-xs text-slate-500">
                        {paymentLabels[sale.paymentMethod]}
                        {' · '}
                        {sale.items.reduce<number>(
                          (sum, item) =>
                            sum + item.quantity,
                          0,
                        )}
                        {' item(s)'}
                      </p>
                    </div>

                    <p
                      className="font-bold
                                 text-brand-700"
                    >
                      {formatCurrency(
                        sale.total / 100,
                      )}
                    </p>
                  </div>
                </summary>

                <div
                  className="border-t border-slate-100
                             bg-slate-50 p-4"
                >
                  <SaleReceipt sale={sale} />
                </div>
              </details>
            ))}
          </section>
        </>
      )}
    </div>
  )
}