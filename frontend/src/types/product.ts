export interface Product {
  id: number
  name: string
  sku: string
  barcode: string
  category: string
  unit: string

  buyingPrice: number
  sellingPrice: number

  stockQuantity: number
  reorderLevel: number

  isActive: boolean
  createdAt: string
  updatedAt: string
}

export interface ProductInput {
  name: string
  sku: string
  barcode: string
  category: string
  unit: string

  buyingPrice: number
  sellingPrice: number

  reorderLevel: number
}

export type ProductStatus =
  | 'all'
  | 'active'
  | 'inactive'
  | 'low-stock'