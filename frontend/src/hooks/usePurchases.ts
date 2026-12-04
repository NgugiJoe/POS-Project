import { useSyncExternalStore } from 'react'

import {
  getProductSnapshot,
  subscribeToProducts,
  saveSupplier,
  receivePurchase,
  recordPurchasePayment,
} from '../services/productService'

import type { Product } from '../types/product'

import type {
  Supplier,
  Purchase,
} from '../types/purchase'

import {
  getPurchasePaid,
} from '../types/purchase'

interface UsePurchasesResult {
  products: Product[]
  suppliers: Supplier[]
  purchases: Purchase[]
  storageError: string | null

  saveSupplier: typeof saveSupplier
  receivePurchase: typeof receivePurchase
  recordPurchasePayment: typeof recordPurchasePayment

  summary: {
    totalPurchases: number
    totalPaid: number
    outstanding: number
  }
}

export default function usePurchases(): UsePurchasesResult {
  const snapshot = useSyncExternalStore(
    subscribeToProducts,
    getProductSnapshot,
  )

  const totalPurchases = snapshot.purchases.reduce(
    (sum, purchase) => sum + purchase.total,
    0,
  )

  const totalPaid = snapshot.purchases.reduce(
    (sum, purchase) =>
      sum + getPurchasePaid(purchase),
    0,
  )

  return {
    products: snapshot.products,
    suppliers: snapshot.suppliers,
    purchases: snapshot.purchases,
    storageError: snapshot.error,

    saveSupplier,
    receivePurchase,
    recordPurchasePayment,

    summary: {
      totalPurchases,
      totalPaid,
      outstanding: totalPurchases - totalPaid,
    },
  }
}