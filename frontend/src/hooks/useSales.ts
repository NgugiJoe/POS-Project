import { useSyncExternalStore } from 'react'

import {
  getProductSnapshot,
  subscribeToProducts,
  completeSale,
} from '../services/productService'

export default function useSales() {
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