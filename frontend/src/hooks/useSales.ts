import { useSyncExternalStore } from 'react'

import {
  getProductSnapshot,
  subscribeToProducts,
  completeSale,
} from '../services/productService'

import type { Product } from '../types/product'

import type {
  Sale,
  CheckoutInput,
} from '../types/sale'

interface UseSalesResult {
  products: Product[]
  sales: Sale[]
  storageError: string | null
  completeSale: (input: CheckoutInput) => Sale
}

export default function useSales(): UseSalesResult {
  const snapshot = useSyncExternalStore(
    subscribeToProducts,
    getProductSnapshot,
  )

  return {
    products: snapshot.products,
    sales: snapshot.sales,
    storageError: snapshot.error,
    completeSale,
  }
}