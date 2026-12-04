export type PaymentMethod = 'cash' | 'mpesa'

export interface CartItem {
  productId: number
  quantity: number
}

export interface SaleItem {
  productId: number
  productName: string
  productSku: string

  quantity: number
  unitPrice: number
  unitCost: number
  subtotal: number
}

export interface Sale {
  id: number
  receiptNumber: string

  items: SaleItem[]

  total: number
  costTotal: number

  paymentMethod: PaymentMethod
  amountReceived: number
  change: number

  paymentReference: string
  createdAt: string
}

export interface CheckoutItem extends CartItem {
  expectedUnitPrice: number
}

export interface CheckoutInput {
  items: CheckoutItem[]
  paymentMethod: PaymentMethod
  amountReceived: number
  paymentReference: string
}

export const paymentLabels: Record<PaymentMethod, string> = {
  cash: 'Cash',
  mpesa: 'M-Pesa',
}