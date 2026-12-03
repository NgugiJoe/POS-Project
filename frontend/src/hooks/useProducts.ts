import { useSyncExternalStore } from 'react'

import {
  getProductSnapshot,
  subscribeToProducts,
  createProduct,
  updateProduct,
  toggleProductStatus,
} from '../services/productService'

export default function useProducts() {
  const snapshot = useSyncExternalStore(
    subscribeToProducts,
    getProductSnapshot,
  )

  return {
    products: snapshot.products,
    storageError: snapshot.error,

    createProduct,
    updateProduct,
    toggleProductStatus,
  }
}