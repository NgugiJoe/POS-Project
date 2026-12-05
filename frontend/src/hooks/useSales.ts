import { retailApi } from '../api/retail'
import { collectPages } from '../api/integration'
import useResource from './useResource'
import { completeSale } from '../services/productService'
export function usePOS() {
  const { data, storageError } = useResource('pos-products', async () => (await retailApi.products.list()).data, true, true)
  return { products: data ?? [], storageError, completeSale }
}
export default function useSales() {
  const { data, storageError } = useResource('sales-history', () => collectPages(page => retailApi.sales.list({ page })))
  return { sales: data ?? [], storageError }
}
