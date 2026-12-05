import { retailApi } from '../api/retail'
import { collectPages } from '../api/integration'
import useResource from './useResource'
import { saveExpense } from '../services/productService'
export default function useExpenses() {
  const { data, storageError } = useResource('expenses', () => collectPages(page => retailApi.expenses.list({ page })))
  return { expenses: data ?? [], storageError, saveExpense }
}
