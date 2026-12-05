export type StockMovementType =
  | 'opening'
  | 'restock'
  | 'damage'
  | 'expired'
  | 'loss'
  | 'adjustment-in'
  | 'adjustment-out'
  | 'sale'
  | 'purchase'

export type StockAdjustmentType = Exclude<
  StockMovementType,
  'opening' | 'sale' | 'purchase'
>

export interface StockMovement {
  id: number
  productId: number

  productName: string
  productSku: string
  employeeId: number
  employeeName: string
  unitCost: number

  type: StockMovementType
  quantity: number

  previousStock: number
  newStock: number

  notes: string
  createdAt: string
}

export interface StockAdjustmentInput {
  productId: number
  type: StockAdjustmentType
  quantity: number
  notes: string
}

export const movementLabels: Record<
  StockMovementType,
  string
> = {
  opening: 'Opening Stock',
  restock: 'Restocking',
  damage: 'Damaged Goods',
  expired: 'Expired Goods',
  loss: 'Lost or Missing Stock',
  'adjustment-in': 'Stock Correction (Increase)',
  'adjustment-out': 'Stock Correction (Decrease)',
    sale: 'Customer Sale',
    purchase: 'Supplier Purchase',
}

export const adjustmentTypes: StockAdjustmentType[] = [
  'restock',
  'damage',
  'expired',
  'loss',
  'adjustment-in',
  'adjustment-out',
]

export function isStockIncrease(
  type: StockMovementType,
): boolean {
  return (
    type === 'opening' ||
    type === 'restock' ||
    type === 'adjustment-in' ||
    type === 'purchase'
  )
}