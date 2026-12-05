import { ReceiptText } from 'lucide-react'

import type { Receipt } from '../../types/sale'

import { paymentLabels } from '../../types/sale'

import { formatCurrency } from '../../utils/currency'





interface SaleReceiptProps {
  sale: Receipt
}

const dateFormatter = new Intl.DateTimeFormat(
  'en-KE',
  {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Africa/Nairobi',
  },
)



export default function SaleReceipt({
  sale,
}: SaleReceiptProps) {
  const settings = sale.businessSettings

  return (
    <div
      className="mx-auto w-full max-w-md
                 rounded-xl border border-slate-200
                 bg-white p-5"
    >
      <div className="text-center">
        <ReceiptText
          size={30}
          className="mx-auto text-brand-700"
        />

        <h2 className="mt-2 wrap-break-word text-xl font-bold">
  {settings.businessName}
</h2>

{settings.address && (
  <p className="mt-1 whitespace-pre-line text-xs text-slate-500">
    {settings.address}
  </p>
)}

{settings.phone && (
  <p className="mt-1 text-xs text-slate-500">
    Tel: {settings.phone}
  </p>
)}

        <p className="text-sm text-slate-500">
          Sales Receipt
        </p>

        <p className="mt-3 font-semibold">
          {sale.receiptNumber}
          <span className="block text-xs font-normal text-slate-500">Served by {sale.employeeName}</span>
        </p>

        <p className="text-xs text-slate-500">
          {dateFormatter.format(
            new Date(sale.createdAt),
          )}
        </p>
      </div>

      <div
        className="mt-5 space-y-3 border-y
                   border-dashed border-slate-300
                   py-4"
      >
        {sale.items.map((item) => (
          <div
            key={item.productId}
            className="flex justify-between gap-3"
          >
            <div className="min-w-0">
              <p
                className="wrap-break-word
                           text-sm font-medium"
              >
                {item.productName}
              </p>

              <p className="text-xs text-slate-500">
                {item.quantity} ×{' '}
                {formatCurrency(item.unitPrice / 100)}
              </p>
            </div>

            <p className="shrink-0 text-sm font-medium">
              {formatCurrency(item.subtotal / 100)}
            </p>
          </div>
        ))}
      </div>

      <div className="mt-4 space-y-3 text-sm">
        <div className="flex justify-between font-bold">
          <span>Total</span>

          <span className="text-lg text-brand-700">
            {formatCurrency(sale.total / 100)}
          </span>
        </div>

        <div className="flex justify-between">
          <span className="text-slate-500">
            Payment
          </span>

          <span>
            {paymentLabels[sale.paymentMethod]}
          </span>
        </div>

        <div className="flex justify-between">
          <span className="text-slate-500">
            Amount Received
          </span>

          <span>
            {formatCurrency(
              sale.amountReceived / 100,
            )}
          </span>
        </div>

        {sale.paymentMethod === 'cash' && (
          <div className="flex justify-between">
            <span className="text-slate-500">
              Change
            </span>

            <span className="font-semibold">
              {formatCurrency(sale.change / 100)}
            </span>
          </div>
        )}

        {sale.paymentReference && (
          <div className="flex justify-between gap-3">
            <span className="text-slate-500">
              Reference
            </span>

            <span className="wrap-break-word">
              {sale.paymentReference}
            </span>
          </div>
        )}
      </div>

      {settings.receiptFooter && (
  <p className="mt-5 border-t border-dashed border-slate-300 pt-4 text-center whitespace-pre-line wrap-break-word text-xs text-slate-500">
    {settings.receiptFooter}
  </p>
)}
    </div>
  )
}