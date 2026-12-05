import { retailApi } from '../api/retail'
import { collectPages } from '../api/integration'
import useResource from './useResource'
import useProducts from './useProducts'
import { saveSupplier, receivePurchase, recordPurchasePayment } from '../services/productService'
export default function usePurchases() {
  const catalogue = useProducts()
  const suppliers = useResource('suppliers', async () => (await retailApi.suppliers.list()).data)
  const purchases = useResource('purchases', () => collectPages(page => retailApi.purchases.list({ page })))
  const summary = useResource('purchase-summary', async () => (await retailApi.purchases.summary()).data)
  return { products: catalogue.products, suppliers: suppliers.data ?? [], purchases: purchases.data ?? [], storageError: catalogue.storageError || suppliers.storageError || purchases.storageError || summary.storageError, saveSupplier, receivePurchase, recordPurchasePayment, summary: summary.data ?? { totalPurchases: 0, totalPaid: 0, outstanding: 0 } }
}
