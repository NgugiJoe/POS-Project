import {
  ArrowUp,
  ArrowDown,
  History,
} from 'lucide-react'

import type {
  StockMovement,
} from '../../types/inventory'

import {
  movementLabels,
  isStockIncrease,
} from '../../types/inventory'

interface StockMovementTableProps {
  movements: StockMovement[]
}

const dateFormatter = new Intl.DateTimeFormat(
  'en-KE',
  {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Africa/Nairobi',
  },
)

function formatMovementDate(value: string) {
  return dateFormatter.format(new Date(value))
}

function MovementQuantity({
  movement,
}: {
  movement: StockMovement
}) {
  const increase = isStockIncrease(movement.type)

  const Icon = increase ? ArrowUp : ArrowDown

  return (
    <span
      className={`inline-flex items-center gap-1
                  font-semibold ${
        increase
          ? 'text-green-700'
          : 'text-red-600'
      }`}
    >
      <Icon size={15} />

      {increase ? '+' : '−'}
      {movement.quantity}
    </span>
  )
}

export default function StockMovementTable({
  movements,
}: StockMovementTableProps) {
  if (movements.length === 0) {
    return (
      <div
        className="flex min-h-64 flex-col
                   items-center justify-center
                   rounded-xl border border-slate-200
                   bg-white p-6"
      >
        <History
          size={48}
          className="text-slate-300"
        />

        <h3 className="mt-4 font-semibold">
          No stock movements found
        </h3>

        <p className="mt-2 text-sm text-slate-500">
          Stock adjustments will appear here.
        </p>
      </div>
    )
  }

  return (
    <>
      {/* Mobile history cards */}
      <div className="space-y-3 md:hidden">
        {movements.map((movement) => (
          <article
            key={movement.id}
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
                  {movement.productName}
                </h3>

                <p className="mt-1 text-xs text-slate-500">
                  {movement.productSku}
                </p>
              </div>

              <MovementQuantity movement={movement} />
            </div>

            <p className="mt-3 text-sm font-medium">
              {movementLabels[movement.type]}
            </p>

            <div
              className="mt-3 grid grid-cols-2
                         gap-3 rounded-lg bg-slate-50 p-3"
            >
              <div>
                <p className="text-xs text-slate-500">
                  Previous Stock
                </p>

                <p className="mt-1 font-semibold">
                  {movement.previousStock}
                </p>
              </div>

              <div>
                <p className="text-xs text-slate-500">
                  New Stock
                </p>

                <p className="mt-1 font-semibold">
                  {movement.newStock}
                </p>
              </div>
            </div>

            <p
              className="mt-3 wrap-break-word
                         text-sm text-slate-600"
            >
              {movement.notes}<span className="block text-xs text-slate-500">By {movement.employeeName}</span>
            </p>

            <p
              className="mt-3 border-t
                         border-slate-100 pt-3
                         text-xs text-slate-500"
            >
              {formatMovementDate(movement.createdAt)}
            </p>
          </article>
        ))}
      </div>

      {/* Desktop history table */}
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
              <th className="px-5 py-4">Date &amp; Time</th>
              <th className="px-5 py-4">Product</th>
              <th className="px-5 py-4">Movement</th>
              <th className="px-5 py-4">Quantity</th>
              <th className="px-5 py-4">Before</th>
              <th className="px-5 py-4">After</th>
              <th className="px-5 py-4">Notes</th>
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-100">
            {movements.map((movement) => (
              <tr
                key={movement.id}
                className="hover:bg-slate-50"
              >
                <td className="px-5 py-4 text-slate-600">
                  {formatMovementDate(
                    movement.createdAt,
                  )}
                </td>

                <td className="px-5 py-4">
                  <p className="font-medium">
                    {movement.productName}
                  </p>

                  <p className="mt-1 text-xs text-slate-500">
                    {movement.productSku}
                  </p>
                </td>

                <td className="px-5 py-4">
                  {movementLabels[movement.type]}
                </td>

                <td className="px-5 py-4">
                  <MovementQuantity movement={movement} />
                </td>

                <td className="px-5 py-4">
                  {movement.previousStock}
                </td>

                <td className="px-5 py-4 font-semibold">
                  {movement.newStock}
                </td>

                <td
                  className="min-w-48 max-w-72
                             whitespace-normal
                             wrap-break-word px-5 py-4
                             text-slate-600"
                >
                  {movement.notes}<span className="block text-xs text-slate-500">By {movement.employeeName}</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  )
}