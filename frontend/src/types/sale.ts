export type PaymentMethod = 'cash' | 'mpesa'

export interface CartItem {
  productId: number
  quantity: number
  expectedUnitPrice: number
}

export type { SaleItem, Sale, Receipt } from '../api/contracts'

export interface CheckoutItem extends CartItem {
  expectedUnitPrice: number
}

export interface CheckoutInput {
  items: CheckoutItem[]
  paymentMethod: PaymentMethod
  amountReceived: number
  paymentReference: string
  paymentConfirmed?: boolean
}

export const paymentLabels: Record<PaymentMethod, string> = {
  cash: 'Cash',
  mpesa: 'M-Pesa',
}