export interface Supplier {
  id: number
  name: string
  phone: string
  createdAt: string
}

export interface SupplierInput {
  name: string
  phone: string
}

export interface PurchaseItem {
  productId: number
  productName: string
  productSku: string

  quantity: number
  unitCost: number
  subtotal: number
}

export interface PurchasePayment {
  employeeName: string
  employeeId: number
  id: number
  amount: number
  createdAt: string
}

export interface Purchase {
  employeeName: string
  employeeId: number
  id: number
  purchaseNumber: string

  supplierId: number
  supplierName: string

  invoiceReference: string

  items: PurchaseItem[]
  payments: PurchasePayment[]

  total: number
  createdAt: string
}

export interface PurchaseItemInput {
  productId: number
  quantity: number
  unitCost: number
}

export interface PurchaseInput {
  supplierId: number
  invoiceReference: string
  items: PurchaseItemInput[]
  amountPaid: number
}

export function getPurchasePaid(
  purchase: Purchase,
): number {
  return purchase.payments.reduce(
    (sum, payment) => sum + payment.amount,
    0,
  )
}

export function getPurchaseBalance(
  purchase: Purchase,
): number {
  return purchase.total - getPurchasePaid(purchase)
}

export function getPurchaseStatus(
  purchase: Purchase,
): 'Paid' | 'Unpaid' | 'Partially Paid' {
  const paid = getPurchasePaid(purchase)

  if (paid >= purchase.total) {
    return 'Paid'
  }

  return paid === 0 ? 'Unpaid' : 'Partially Paid'
}