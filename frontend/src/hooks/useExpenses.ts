import { useSyncExternalStore } from 'react'

import {
  getProductSnapshot,
  subscribeToProducts,
  saveExpense,
} from '../services/productService'

import type { Expense } from '../types/expense'

interface UseExpensesResult {
  expenses: Expense[]
  storageError: string | null
  saveExpense: typeof saveExpense
}

export default function useExpenses(): UseExpensesResult {
  const snapshot = useSyncExternalStore(
    subscribeToProducts,
    getProductSnapshot,
  )

  return {
    expenses: snapshot.expenses,
    storageError: snapshot.error,
    saveExpense,
  }
}