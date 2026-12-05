import { retailApi } from '../api/retail'
import { collectPages } from '../api/integration'
import useResource from './useResource'
import useProducts from './useProducts'
export default function useInventory() {
  const products = useProducts()
  const history = useResource('movements', () => collectPages(page => retailApi.inventory.movements({ page })))
  const summary = useResource('inventory-summary', async () => (await retailApi.inventory.summary()).data, true, true)
  return { ...products, movements: history.data ?? [], storageError: products.storageError || history.storageError || summary.storageError, summary: summary.data ?? { totalProducts: 0, totalStockUnits: 0, costValue: 0, retailValue: 0, potentialProfit: 0, lowStockCount: 0, outOfStockCount: 0 } }
}
