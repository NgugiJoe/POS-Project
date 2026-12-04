import { useSyncExternalStore } from 'react'

import {
  getProductSnapshot,
  subscribeToProducts,
  createProduct,
  updateProduct,
  toggleProductStatus,
  adjustStock,
} from '../services/productService'

export default function useProducts() {
  const snapshot = useSyncExternalStore(
    subscribeToProducts,
    getProductSnapshot,
  )

  return {
    products: snapshot.products,
    movements: snapshot.movements,
    storageError: snapshot.error,

    createProduct,
    updateProduct,
    toggleProductStatus,
    adjustStock,
  }
}