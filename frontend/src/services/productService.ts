import { retailApi } from '../api/retail.js'
import type { Product, ProductInput } from '../types/product.js'
import type { StockAdjustmentInput } from '../types/inventory.js'
import type { CheckoutInput } from '../types/sale.js'
import type { SupplierInput, PurchaseInput } from '../types/purchase.js'
import type { ExpenseInput } from '../types/expense.js'
import { write } from './writeService.js'
export const isLowStock = (product: Product) => product.stockQuantity <= product.reorderLevel
export const createProduct = (input: ProductInput, openingStock: number) => write('Create product', async () => (await retailApi.products.create({ ...input, openingStock })).data)
export const updateProduct = (id: number, input: ProductInput) => write('Update product', async () => (await retailApi.products.update(id, input)).data)
export const toggleProductStatus = (id: number, active: boolean) => write('Update product status', async () => (await retailApi.products.update(id, { isActive: !active })).data)
export const adjustStock = (input: StockAdjustmentInput) => write('Stock adjustment', async () => (await retailApi.inventory.adjust(input)).data)
export const completeSale = (input: CheckoutInput) => write('Checkout', async key => (await retailApi.sales.checkout({ ...input, idempotencyKey: key, paymentReference: input.paymentMethod === 'cash' ? '' : input.paymentReference })).data, 'sale')
export const saveSupplier = (input: SupplierInput, id?: number) => write('Save supplier', async () => id === undefined ? (await retailApi.suppliers.create(input)).data : (await retailApi.suppliers.update(id, input)).data)
export const receivePurchase = (input: PurchaseInput) => write('Receive purchase', async key => (await retailApi.purchases.receive({ ...input, idempotencyKey: key })).data, 'purchase')
export const recordPurchasePayment = (id: number, amount: number) => write('Supplier payment', async key => (await retailApi.purchases.pay(id, { amount, idempotencyKey: key })).data, 'payment', id)
export const saveExpense = (input: ExpenseInput, id?: number) => id === undefined ? write('Record expense', async key => (await retailApi.expenses.create({ ...input, idempotencyKey: key })).data, 'expense') : write('Edit expense', async () => (await retailApi.expenses.update(id, input)).data)
