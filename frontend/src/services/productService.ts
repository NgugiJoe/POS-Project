import type {
  Product,
  ProductInput,
} from '../types/product'

import type {
  StockMovement,
  StockAdjustmentInput,
} from '../types/inventory'

import type {
  Sale,
  SaleItem,
  CheckoutInput,
} from '../types/sale'

import type {
  Supplier,
  SupplierInput,
  Purchase,
  PurchaseItem,
  PurchasePayment,
  PurchaseInput,
} from '../types/purchase'

import {
  getPurchasePaid,
  getPurchaseBalance,
} from '../types/purchase'

import {
  adjustmentTypes,
  movementLabels,
  isStockIncrease,
} from '../types/inventory'

import type {
  Expense,
  ExpenseInput,
} from '../types/expense'

import {
  expenseCategories,
} from '../types/expense'

import {
  getBusinessDate,
  isBusinessDate,
} from '../utils/businessDate'

const STORAGE_KEY = 'retailshop.products.v1'

interface StoredData {
  version: 5
  products: Product[]
  movements: StockMovement[]
  sales: Sale[]
  suppliers: Supplier[]
  purchases: Purchase[]
  expenses: Expense[]
}

interface ProductSnapshot {
  products: Product[]
  movements: StockMovement[]
  sales: Sale[]
  suppliers: Supplier[]
  purchases: Purchase[]
  expenses: Expense[]
  error: string | null
}
function isNonNegativeInteger(value: number) {
  return Number.isSafeInteger(value) && value >= 0
}

function isProduct(value: unknown): value is Product {
  if (typeof value !== 'object' || value === null) {
    return false
  }

  const p = value as Product

  return (
    Number.isSafeInteger(p.id) &&
    p.id > 0 &&
    typeof p.name === 'string' &&
    typeof p.sku === 'string' &&
    typeof p.barcode === 'string' &&
    typeof p.category === 'string' &&
    typeof p.unit === 'string' &&
    isNonNegativeInteger(p.buyingPrice) &&
    isNonNegativeInteger(p.sellingPrice) &&
    isNonNegativeInteger(p.stockQuantity) &&
    isNonNegativeInteger(p.reorderLevel) &&
    typeof p.isActive === 'boolean' &&
    typeof p.createdAt === 'string' &&
    typeof p.updatedAt === 'string'
  )
}

function isMovement(
  value: unknown,
): value is StockMovement {
  if (typeof value !== 'object' || value === null) {
    return false
  }

  const m = value as StockMovement

  if (
    !Number.isSafeInteger(m.id) ||
    m.id <= 0 ||
    !Number.isSafeInteger(m.productId) ||
    m.productId <= 0 ||
    typeof m.productName !== 'string' ||
    typeof m.productSku !== 'string' ||
    !Object.hasOwn(movementLabels, m.type) ||
    !isNonNegativeInteger(m.quantity) ||
    m.quantity === 0 ||
    !isNonNegativeInteger(m.previousStock) ||
    !isNonNegativeInteger(m.newStock) ||
    typeof m.notes !== 'string' ||
    typeof m.createdAt !== 'string' ||
    Number.isNaN(Date.parse(m.createdAt))
  ) {
    return false
  }

  const expectedStock = isStockIncrease(m.type)
    ? m.previousStock + m.quantity
    : m.previousStock - m.quantity

  return expectedStock === m.newStock
}

function isSaleItem(value: unknown): value is SaleItem {
  if (typeof value !== 'object' || value === null) {
    return false
  }

  const item = value as SaleItem

  return (
    Number.isSafeInteger(item.productId) &&
    item.productId > 0 &&
    typeof item.productName === 'string' &&
    typeof item.productSku === 'string' &&
    Number.isSafeInteger(item.quantity) &&
    item.quantity > 0 &&
    isNonNegativeInteger(item.unitPrice) &&
    item.unitPrice > 0 &&
    isNonNegativeInteger(item.unitCost) &&
    isNonNegativeInteger(item.subtotal) &&
    item.subtotal === item.unitPrice * item.quantity &&
    Number.isSafeInteger(
      item.unitCost * item.quantity,
    )
  )
}

function isSale(value: unknown): value is Sale {
  if (typeof value !== 'object' || value === null) {
    return false
  }

  const sale = value as Sale

  if (
    !Number.isSafeInteger(sale.id) ||
    sale.id <= 0 ||
    typeof sale.receiptNumber !== 'string' ||
    !Array.isArray(sale.items) ||
    sale.items.length === 0 ||
    !sale.items.every(isSaleItem) ||
    !isNonNegativeInteger(sale.total) ||
    !isNonNegativeInteger(sale.costTotal) ||
    !isNonNegativeInteger(sale.amountReceived) ||
    !isNonNegativeInteger(sale.change) ||
    typeof sale.paymentReference !== 'string' ||
    typeof sale.createdAt !== 'string' ||
    Number.isNaN(Date.parse(sale.createdAt)) ||
    (
      sale.paymentMethod !== 'cash' &&
      sale.paymentMethod !== 'mpesa'
    )
  ) {
    return false
  }

  const total = sale.items.reduce<number>(
    (sum, item) => sum + item.subtotal,
    0,
  )

  const costTotal = sale.items.reduce<number>(
    (sum, item) =>
      sum + item.unitCost * item.quantity,
    0,
  )

  const uniqueProducts = new Set(
    sale.items.map((item) => item.productId),
  )

  return (
    uniqueProducts.size === sale.items.length &&
    sale.total === total &&
    sale.total > 0 &&
    sale.costTotal === costTotal &&
    sale.amountReceived >= sale.total &&
    sale.change === sale.amountReceived - sale.total &&
    (
      sale.paymentMethod === 'cash' ||
      (
        sale.amountReceived === sale.total &&
        sale.change === 0
      )
    )
  )
}

function isSupplier(
  value: unknown,
): value is Supplier {
  if (typeof value !== 'object' || value === null) {
    return false
  }

  const supplier = value as Supplier

  return (
    Number.isSafeInteger(supplier.id) &&
    supplier.id > 0 &&
    typeof supplier.name === 'string' &&
    supplier.name.trim().length > 0 &&
    typeof supplier.phone === 'string' &&
    typeof supplier.createdAt === 'string' &&
    !Number.isNaN(Date.parse(supplier.createdAt))
  )
}

function isPurchaseItem(
  value: unknown,
): value is PurchaseItem {
  if (typeof value !== 'object' || value === null) {
    return false
  }

  const item = value as PurchaseItem

  return (
    Number.isSafeInteger(item.productId) &&
    item.productId > 0 &&
    typeof item.productName === 'string' &&
    typeof item.productSku === 'string' &&
    Number.isSafeInteger(item.quantity) &&
    item.quantity > 0 &&
    isNonNegativeInteger(item.unitCost) &&
    isNonNegativeInteger(item.subtotal) &&
    item.subtotal === item.quantity * item.unitCost
  )
}

function isPurchasePayment(
  value: unknown,
): value is PurchasePayment {
  if (typeof value !== 'object' || value === null) {
    return false
  }

  const payment = value as PurchasePayment

  return (
    Number.isSafeInteger(payment.id) &&
    payment.id > 0 &&
    Number.isSafeInteger(payment.amount) &&
    payment.amount > 0 &&
    typeof payment.createdAt === 'string' &&
    !Number.isNaN(Date.parse(payment.createdAt))
  )
}

function isPurchase(
  value: unknown,
): value is Purchase {
  if (typeof value !== 'object' || value === null) {
    return false
  }

  const purchase = value as Purchase

  if (
    !Number.isSafeInteger(purchase.id) ||
    purchase.id <= 0 ||
    typeof purchase.purchaseNumber !== 'string' ||
    !Number.isSafeInteger(purchase.supplierId) ||
    purchase.supplierId <= 0 ||
    typeof purchase.supplierName !== 'string' ||
    typeof purchase.invoiceReference !== 'string' ||
    !isNonNegativeInteger(purchase.total) ||
    typeof purchase.createdAt !== 'string' ||
    Number.isNaN(Date.parse(purchase.createdAt)) ||
    !Array.isArray(purchase.items) ||
    purchase.items.length === 0 ||
    !purchase.items.every(isPurchaseItem) ||
    !Array.isArray(purchase.payments) ||
    !purchase.payments.every(isPurchasePayment)
  ) {
    return false
  }

  const items: PurchaseItem[] = purchase.items

  const total = items.reduce(
    (sum, item) => sum + item.subtotal,
    0,
  )

  const uniqueProducts = new Set(
    items.map((item) => item.productId),
  )

  const paid = getPurchasePaid(purchase)

  return (
    uniqueProducts.size === items.length &&
    Number.isSafeInteger(total) &&
    Number.isSafeInteger(paid) &&
    total === purchase.total &&
    paid <= total
  )
}

function isExpense(
  value: unknown,
): value is Expense {
  if (
    typeof value !== 'object' ||
    value === null
  ) {
    return false
  }

  const expense = value as Expense

  return (
    Number.isSafeInteger(expense.id) &&
    expense.id > 0 &&

    expenseCategories.includes(
      expense.category,
    ) &&

    typeof expense.description === 'string' &&
    expense.description.trim().length > 0 &&
    expense.description.length <= 300 &&

    Number.isSafeInteger(expense.amount) &&
    expense.amount > 0 &&

    typeof expense.expenseDate === 'string' &&
    isBusinessDate(expense.expenseDate) &&

    typeof expense.createdAt === 'string' &&
    !Number.isNaN(Date.parse(expense.createdAt)) &&

    typeof expense.updatedAt === 'string' &&
    !Number.isNaN(Date.parse(expense.updatedAt))
  )
}

function getNextId<T extends { id: number }>(
  records: T[],
): number {
  return (
    records.reduce(
      (max, record) => Math.max(max, record.id),
      0,
    ) + 1
  )
}

// Convert existing product records to the new format.
function migrateProducts(
  products: Product[],
): StoredData {
  const now = new Date().toISOString()

  const movements: StockMovement[] = products
    .filter((product) => product.stockQuantity > 0)
    .map((product, index) => ({
      id: index + 1,
      productId: product.id,
      productName: product.name,
      productSku: product.sku,

      type: 'opening',
      quantity: product.stockQuantity,

      previousStock: 0,
      newStock: product.stockQuantity,

      notes:
        'Existing stock balance imported during ' +
        'the inventory module upgrade.',

      createdAt: now,
    }))

return {
  version: 5,
  products,
  movements,
  sales: [],
  suppliers: [],
  purchases: [],
  expenses: [],
}
}

// Read stored products and stock movements.
function loadData(): ProductSnapshot {
  const emptySnapshot: ProductSnapshot = {
    products: [],
    movements: [],
    sales: [],
    suppliers: [],
    purchases: [],
    expenses: [],
    error: null,
  }

  try {
    const stored = localStorage.getItem(STORAGE_KEY)

    if (stored === null) {
      return emptySnapshot
    }

    const parsed: unknown = JSON.parse(stored)

    // Original product-only storage.
    if (
      Array.isArray(parsed) &&
      parsed.every(isProduct)
    ) {
      const migrated = migrateProducts(parsed)

      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify(migrated),
      )

      return {
        ...migrated,
        error: null,
      }
    }

    if (
      typeof parsed !== 'object' ||
      parsed === null
    ) {
      throw new Error('Invalid shop data.')
    }

    const data = parsed as {
      version?: number
      products?: unknown
      movements?: unknown
      sales?: unknown
      suppliers?: unknown
      purchases?: unknown
      expenses?: unknown
    }

    if (
      data.version !== 2 &&
      data.version !== 3 &&
      data.version !== 4 &&
      data.version !== 5
    ) {
      throw new Error('Unsupported storage version.')
    }

    if (
      !Array.isArray(data.products) ||
      !data.products.every(isProduct) ||
      !Array.isArray(data.movements) ||
      !data.movements.every(isMovement)
    ) {
      throw new Error('Invalid inventory data.')
    }

    // Sales were introduced in version 3.
    if (
      data.version >= 3 &&
      (
        !Array.isArray(data.sales) ||
        !data.sales.every(isSale)
      )
    ) {
      throw new Error('Invalid sales data.')
    }

    const sales: Sale[] =
      data.version >= 3
        ? data.sales as Sale[]
        : []

    // Purchases were introduced in version 4.
    if (
      data.version >= 4 &&
      (
        !Array.isArray(data.suppliers) ||
        !data.suppliers.every(isSupplier) ||
        !Array.isArray(data.purchases) ||
        !data.purchases.every(isPurchase)
      )
    ) {
      throw new Error('Invalid purchase data.')
    }

    const suppliers: Supplier[] =
      data.version >= 4
        ? data.suppliers as Supplier[]
        : []

    const purchases: Purchase[] =
      data.version >= 4
        ? data.purchases as Purchase[]
        : []

    // Expenses were introduced in version 5.
    if (
      data.version === 5 &&
      (
        !Array.isArray(data.expenses) ||
        !data.expenses.every(isExpense)
      )
    ) {
      throw new Error('Invalid expense data.')
    }

    const expenses: Expense[] =
      data.version === 5
        ? data.expenses as Expense[]
        : []

    const upgraded: StoredData = {
      version: 5,
      products: data.products,
      movements: data.movements,
      sales,
      suppliers,
      purchases,
      expenses,
    }

    if (data.version !== 5) {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify(upgraded),
      )
    }

    return {
      products: upgraded.products,
      movements: upgraded.movements,
      sales: upgraded.sales,
      suppliers: upgraded.suppliers,
      purchases: upgraded.purchases,
      expenses: upgraded.expenses,
      error: null,
    }
  } catch {
    return {
      ...emptySnapshot,
      error:
        'Shop data could not be read or upgraded. ' +
        'Existing data has not been overwritten.',
    }
  }
}

let snapshot: ProductSnapshot = loadData()

const listeners = new Set<() => void>()

export function getProductSnapshot(): ProductSnapshot {
  return snapshot
}

export function subscribeToProducts(
  listener: () => void,
) {
  listeners.add(listener)

  return () => {
    listeners.delete(listener)
  }
}

// Save products and movements in a single operation.
function persistData(
  products: Product[],
  movements: StockMovement[],
  sales: Sale[] = snapshot.sales,
  suppliers: Supplier[] = snapshot.suppliers,
  purchases: Purchase[] = snapshot.purchases,
  expenses: Expense[] = snapshot.expenses,
) {
  if (snapshot.error) {
    throw new Error(snapshot.error)
  }

  const data: StoredData = {
    version: 5,
    products,
    movements,
    sales,
    suppliers,
    purchases,
    expenses,
  }

  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify(data),
    )
  } catch {
    throw new Error(
      'Shop data could not be saved. ' +
      'Check your browser storage settings.',
    )
  }

  snapshot = {
    products,
    movements,
    sales,
    suppliers,
    purchases,
    expenses,
    error: null,
  }

  listeners.forEach((listener) => listener())
}

// Validate product information.
function validateProduct(
  input: ProductInput,
  existingId?: number,
): ProductInput {
  const cleaned: ProductInput = {
    ...input,
    name: input.name.trim(),
    sku: input.sku.trim().toUpperCase(),
    barcode: input.barcode.trim(),
    category: input.category.trim(),
    unit: input.unit.trim(),
  }

  if (
    !cleaned.name ||
    !cleaned.sku ||
    !cleaned.category ||
    !cleaned.unit
  ) {
    throw new Error(
      'Name, SKU, category and unit are required.',
    )
  }

  if (!isNonNegativeInteger(cleaned.buyingPrice)) {
    throw new Error('Enter a valid buying price.')
  }

  if (
    !isNonNegativeInteger(cleaned.sellingPrice) ||
    cleaned.sellingPrice === 0
  ) {
    throw new Error(
      'Selling price must be greater than zero.',
    )
  }

  if (!isNonNegativeInteger(cleaned.reorderLevel)) {
    throw new Error('Enter a valid reorder level.')
  }

  const duplicateSku = snapshot.products.some(
    (product) =>
      product.id !== existingId &&
      product.sku.toUpperCase() === cleaned.sku,
  )

  if (duplicateSku) {
    throw new Error(
      'A product with this SKU already exists.',
    )
  }

  if (cleaned.barcode) {
    const duplicateBarcode = snapshot.products.some(
      (product) =>
        product.id !== existingId &&
        product.barcode === cleaned.barcode,
    )

    if (duplicateBarcode) {
      throw new Error(
        'A product with this barcode already exists.',
      )
    }
  }

  return cleaned
}

// Create a new product and its opening stock movement.
export function createProduct(
  input: ProductInput,
  openingStock: number,
): Product {
  const validated = validateProduct(input)

  

  if (!isNonNegativeInteger(openingStock)) {
    throw new Error('Enter a valid opening stock.')
  }

  const now = new Date().toISOString()

  const product: Product = {
    ...validated,
    id: getNextId(snapshot.products),
    stockQuantity: openingStock,
    isActive: true,
    createdAt: now,
    updatedAt: now,
  }

  const movements = [...snapshot.movements]

  if (openingStock > 0) {
    movements.push({
      id: getNextId(movements),
      productId: product.id,
      productName: product.name,
      productSku: product.sku,

      type: 'opening',
      quantity: openingStock,

      previousStock: 0,
      newStock: openingStock,

      notes: 'Opening stock at product creation.',
      createdAt: now,
    })
  }

  persistData(
    [...snapshot.products, product],
    movements,
  )

  return product
}

// Update product information without changing stock.
export function updateProduct(
  id: number,
  input: ProductInput,
): Product {
  const existing = snapshot.products.find(
    (product) => product.id === id,
  )

  if (!existing) {
    throw new Error('Product not found.')
  }

  const validated = validateProduct(input, id)
  if (
  existing.stockQuantity > 0 &&
  validated.buyingPrice !== existing.buyingPrice
) {
  throw new Error(
    'Buying costs for existing stock are managed ' +
    'through supplier purchases.',
  )
}

  const updated: Product = {
    ...existing,
    ...validated,
    updatedAt: new Date().toISOString(),
  }

  persistData(
    snapshot.products.map((product) =>
      product.id === id ? updated : product,
    ),
    snapshot.movements,
  )

  return updated
}

// Activate or deactivate a product.
export function toggleProductStatus(id: number) {
  const existing = snapshot.products.find(
    (product) => product.id === id,
  )

  if (!existing) {
    throw new Error('Product not found.')
  }

  persistData(
    snapshot.products.map((product) =>
      product.id === id
        ? {
            ...product,
            isActive: !product.isActive,
            updatedAt: new Date().toISOString(),
          }
        : product,
    ),
    snapshot.movements,
  )
}

// Determine whether a product needs restocking.
export function isLowStock(product: Product) {
  return (
    product.stockQuantity <= product.reorderLevel
  )
}

// Record an inventory adjustment.
export function adjustStock(
  input: StockAdjustmentInput,
): StockMovement {
  const product = snapshot.products.find(
    (item) => item.id === input.productId,
  )

  if (!product) {
    throw new Error('Product not found.')
  }

  if (!adjustmentTypes.includes(input.type)) {
    throw new Error('Invalid adjustment type.')
  }

  if (
    !Number.isSafeInteger(input.quantity) ||
    input.quantity <= 0
  ) {
    throw new Error(
      'Quantity must be a positive whole number.',
    )
  }

  const notes = input.notes.trim()

  if (!notes) {
    throw new Error(
      'Enter a reason for the stock adjustment.',
    )
  }

  if (notes.length > 500) {
    throw new Error(
      'Adjustment notes cannot exceed 500 characters.',
    )
  }

  if (
    !product.isActive &&
    input.type === 'restock'
  ) {
    throw new Error(
      'Reactivate this product before restocking it.',
    )
  }

  const previousStock = product.stockQuantity

  const newStock = isStockIncrease(input.type)
    ? previousStock + input.quantity
    : previousStock - input.quantity

  if (newStock < 0) {
    throw new Error(
      `Insufficient stock. Only ${previousStock} ` +
      'unit(s) are currently available.',
    )
  }

  if (!Number.isSafeInteger(newStock)) {
    throw new Error('The resulting stock is too large.')
  }

  const now = new Date().toISOString()

  const movement: StockMovement = {
    id: getNextId(snapshot.movements),
    productId: product.id,

    productName: product.name,
    productSku: product.sku,

    type: input.type,
    quantity: input.quantity,

    previousStock,
    newStock,

    notes,
    createdAt: now,
  }

  const updatedProducts = snapshot.products.map(
    (item) =>
      item.id === product.id
        ? {
            ...item,
            stockQuantity: newStock,
            updatedAt: now,
          }
        : item,
  )

  persistData(
    updatedProducts,
    [...snapshot.movements, movement],
  )

  return movement
}

export function completeSale(
  input: CheckoutInput,
): Sale {
  if (snapshot.error) {
    throw new Error(snapshot.error)
  }

  if (input.items.length === 0) {
    throw new Error('The cart is empty.')
  }

  if (
    input.paymentMethod !== 'cash' &&
    input.paymentMethod !== 'mpesa'
  ) {
    throw new Error('Invalid payment method.')
  }

  const reference = input.paymentReference
    .trim()
    .toUpperCase()

  if (reference.length > 100) {
    throw new Error(
      'Payment reference is too long.',
    )
  }

  const seenProducts = new Set<number>()

  const saleItems: SaleItem[] = []

  let total = 0
  let costTotal = 0

  // Validate every product before saving anything.
  for (const cartItem of input.items) {
    if (seenProducts.has(cartItem.productId)) {
      throw new Error('Duplicate product in cart.')
    }

    seenProducts.add(cartItem.productId)

    const product = snapshot.products.find(
      (item) => item.id === cartItem.productId,
    )

    if (!product || !product.isActive) {
      throw new Error(
        'A product in the cart is unavailable.',
      )
    }

    if (
      !Number.isSafeInteger(cartItem.quantity) ||
      cartItem.quantity <= 0
    ) {
      throw new Error('Invalid product quantity.')
    }

    if (
      cartItem.quantity > product.stockQuantity
    ) {
      throw new Error(
        `Insufficient stock for ${product.name}. ` +
        `Only ${product.stockQuantity} available.`,
      )
    }

    if (
      cartItem.expectedUnitPrice !==
      product.sellingPrice
    ) {
      throw new Error(
        `The price of ${product.name} has changed. ` +
        'Review the cart before completing the sale.',
      )
    }

    const subtotal =
      product.sellingPrice * cartItem.quantity

    const itemCost =
      product.buyingPrice * cartItem.quantity

    total += subtotal
    costTotal += itemCost

    if (
      !Number.isSafeInteger(subtotal) ||
      !Number.isSafeInteger(itemCost) ||
      !Number.isSafeInteger(total) ||
      !Number.isSafeInteger(costTotal)
    ) {
      throw new Error('Transaction amount is too large.')
    }

    saleItems.push({
      productId: product.id,
      productName: product.name,
      productSku: product.sku,

      quantity: cartItem.quantity,

      unitPrice: product.sellingPrice,
      unitCost: product.buyingPrice,

      subtotal,
    })
  }

  if (total <= 0) {
    throw new Error('Invalid sale total.')
  }

  // Validate the payment.
  const amountReceived =
    input.paymentMethod === 'mpesa'
      ? total
      : input.amountReceived

  if (
    !Number.isSafeInteger(amountReceived) ||
    amountReceived < total
  ) {
    throw new Error(
      'The amount received is insufficient.',
    )
  }

  const now = new Date().toISOString()

  const saleId = getNextId(snapshot.sales)

  const receiptNumber =
    `SALE-${String(saleId).padStart(6, '0')}`

  const sale: Sale = {
    id: saleId,
    receiptNumber,

    items: saleItems,

    total,
    costTotal,

    paymentMethod: input.paymentMethod,
    amountReceived,
    change: amountReceived - total,

    paymentReference:
      input.paymentMethod === 'mpesa'
        ? reference
        : '',

    createdAt: now,
  }

  // Prepare all inventory changes.
  const updatedProducts = [...snapshot.products]

  const updatedMovements = [...snapshot.movements]

  let movementId = getNextId(updatedMovements)

  for (const item of saleItems) {
    const index = updatedProducts.findIndex(
      (product) => product.id === item.productId,
    )

    const product = updatedProducts[index]

    const previousStock = product.stockQuantity

    const newStock =
      previousStock - item.quantity

    updatedProducts[index] = {
      ...product,
      stockQuantity: newStock,
      updatedAt: now,
    }

    updatedMovements.push({
      id: movementId++,
      productId: product.id,
      productName: product.name,
      productSku: product.sku,

      type: 'sale',
      quantity: item.quantity,

      previousStock,
      newStock,

      notes: `Customer sale — ${receiptNumber}`,
      createdAt: now,
    })
  }

  // Save the entire transaction together.
  persistData(
    updatedProducts,
    updatedMovements,
    [...snapshot.sales, sale],
  )

  return sale
}

export function saveSupplier(
  input: SupplierInput,
  id?: number,
): Supplier {
  const name = input.name.trim()
  const phone = input.phone.trim()

  if (!name) {
    throw new Error('Supplier name is required.')
  }

  if (name.length > 150 || phone.length > 30) {
    throw new Error('Supplier details are too long.')
  }

  const duplicate = snapshot.suppliers.some(
    (supplier) =>
      supplier.id !== id &&
      supplier.name.toLowerCase() === name.toLowerCase(),
  )

  if (duplicate) {
    throw new Error(
      'A supplier with this name already exists.',
    )
  }

  const existing = snapshot.suppliers.find(
    (supplier) => supplier.id === id,
  )

  if (id !== undefined && !existing) {
    throw new Error('Supplier not found.')
  }

  const supplier: Supplier = {
    id: existing?.id ?? getNextId(snapshot.suppliers),

    name,
    phone,

    createdAt:
      existing?.createdAt ?? new Date().toISOString(),
  }

  const suppliers = existing
    ? snapshot.suppliers.map((item) =>
        item.id === supplier.id ? supplier : item,
      )
    : [...snapshot.suppliers, supplier]

  persistData(
    snapshot.products,
    snapshot.movements,
    snapshot.sales,
    suppliers,
  )

  return supplier
}


function calculateAverageCost(
  product: Product,
  quantity: number,
  unitCost: number,
): number {
  const newStock = product.stockQuantity + quantity

  if (
    !Number.isSafeInteger(newStock) ||
    newStock <= 0
  ) {
    throw new Error('Invalid resulting stock quantity.')
  }

  const existingValue =
    BigInt(product.stockQuantity) *
    BigInt(product.buyingPrice)

  const purchasedValue =
    BigInt(quantity) * BigInt(unitCost)

  const combinedValue =
    existingValue + purchasedValue

  const divisor = BigInt(newStock)

  // Round to the nearest cent using integer arithmetic.
  return Number(
    (
      combinedValue +
      divisor / BigInt(2)
    ) / divisor,
  )
}

export function receivePurchase(
  input: PurchaseInput,
): Purchase {
  if (snapshot.error) {
    throw new Error(snapshot.error)
  }

  const supplier = snapshot.suppliers.find(
    (item) => item.id === input.supplierId,
  )

  if (!supplier) {
    throw new Error('Select a valid supplier.')
  }

  if (input.items.length === 0) {
    throw new Error('Add at least one product.')
  }

  const invoiceReference =
    input.invoiceReference.trim().toUpperCase()

  if (invoiceReference.length > 100) {
    throw new Error('Invoice reference is too long.')
  }

  if (invoiceReference) {
    const duplicate = snapshot.purchases.some(
      (purchase) =>
        purchase.supplierId === supplier.id &&
        purchase.invoiceReference.toUpperCase() ===
          invoiceReference,
    )

    if (duplicate) {
      throw new Error(
        'This supplier invoice has already been recorded.',
      )
    }
  }

  const seenProducts = new Set<number>()

  const items: PurchaseItem[] = []

  let total = 0

  // Validate the entire purchase first.
  for (const item of input.items) {
    if (seenProducts.has(item.productId)) {
      throw new Error('Duplicate product in purchase.')
    }

    seenProducts.add(item.productId)

    const product = snapshot.products.find(
      (p) => p.id === item.productId,
    )

    if (!product || !product.isActive) {
      throw new Error(
        'A selected product is unavailable or inactive.',
      )
    }

    if (
      !Number.isSafeInteger(item.quantity) ||
      item.quantity <= 0
    ) {
      throw new Error(
        `Enter a valid quantity for ${product.name}.`,
      )
    }

    if (!isNonNegativeInteger(item.unitCost)) {
      throw new Error(
        `Enter a valid buying cost for ${product.name}.`,
      )
    }

    if (
      !Number.isSafeInteger(
        product.stockQuantity + item.quantity,
      )
    ) {
      throw new Error(
        `Stock quantity is too large for ${product.name}.`,
      )
    }

    const subtotal = item.quantity * item.unitCost

    total += subtotal

    if (
      !Number.isSafeInteger(subtotal) ||
      !Number.isSafeInteger(total)
    ) {
      throw new Error('Purchase amount is too large.')
    }

    items.push({
      productId: product.id,
      productName: product.name,
      productSku: product.sku,

      quantity: item.quantity,
      unitCost: item.unitCost,
      subtotal,
    })
  }

  if (
    !isNonNegativeInteger(input.amountPaid) ||
    input.amountPaid > total
  ) {
    throw new Error(
      'Amount paid must be between zero and the purchase total.',
    )
  }

  const now = new Date().toISOString()

  const purchaseId = getNextId(snapshot.purchases)

  const purchaseNumber =
    `PUR-${String(purchaseId).padStart(6, '0')}`

  const payments: PurchasePayment[] =
    input.amountPaid > 0
      ? [{
          id: 1,
          amount: input.amountPaid,
          createdAt: now,
        }]
      : []

  const purchase: Purchase = {
    id: purchaseId,
    purchaseNumber,

    supplierId: supplier.id,
    supplierName: supplier.name,

    invoiceReference,

    items,
    payments,
    total,

    createdAt: now,
  }

  const updatedProducts = [...snapshot.products]

  const updatedMovements = [...snapshot.movements]

  let movementId = getNextId(updatedMovements)

  // Prepare stock and cost updates.
  for (const item of items) {
    const index = updatedProducts.findIndex(
      (product) => product.id === item.productId,
    )

    const product = updatedProducts[index]

    const previousStock = product.stockQuantity

    const newStock = previousStock + item.quantity

    const buyingPrice = calculateAverageCost(
      product,
      item.quantity,
      item.unitCost,
    )

    updatedProducts[index] = {
      ...product,
      stockQuantity: newStock,
      buyingPrice,
      updatedAt: now,
    }

    updatedMovements.push({
      id: movementId++,

      productId: product.id,
      productName: product.name,
      productSku: product.sku,

      type: 'purchase',
      quantity: item.quantity,

      previousStock,
      newStock,

      notes:
        `${purchaseNumber} — ${supplier.name}`,

      createdAt: now,
    })
  }

  // Save the complete purchase in one operation.
  persistData(
    updatedProducts,
    updatedMovements,
    snapshot.sales,
    snapshot.suppliers,
    [...snapshot.purchases, purchase],
  )

  return purchase
}

export function recordPurchasePayment(
  purchaseId: number,
  amount: number,
): Purchase {
  const purchase = snapshot.purchases.find(
    (item) => item.id === purchaseId,
  )

  if (!purchase) {
    throw new Error('Purchase not found.')
  }

  if (
    !Number.isSafeInteger(amount) ||
    amount <= 0
  ) {
    throw new Error('Enter a valid payment amount.')
  }

  const balance = getPurchaseBalance(purchase)

  if (amount > balance) {
    throw new Error(
      'Payment cannot exceed the outstanding balance.',
    )
  }

  const payment: PurchasePayment = {
    id: getNextId(purchase.payments),
    amount,
    createdAt: new Date().toISOString(),
  }

  const updated: Purchase = {
    ...purchase,
    payments: [...purchase.payments, payment],
  }

  persistData(
    snapshot.products,
    snapshot.movements,
    snapshot.sales,
    snapshot.suppliers,
    snapshot.purchases.map((item) =>
      item.id === purchaseId ? updated : item,
    ),
  )

  return updated
}

export function saveExpense(
  input: ExpenseInput,
  id?: number,
): Expense {
  if (snapshot.error) {
    throw new Error(snapshot.error)
  }

  const description = input.description.trim()

  if (
    !expenseCategories.includes(input.category)
  ) {
    throw new Error('Select a valid expense category.')
  }

  if (!description || description.length > 300) {
    throw new Error(
      'Enter a description of up to 300 characters.',
    )
  }

  if (
    !Number.isSafeInteger(input.amount) ||
    input.amount <= 0
  ) {
    throw new Error('Enter a valid expense amount.')
  }

  const today = getBusinessDate(new Date())

  if (
    !isBusinessDate(input.expenseDate) ||
    input.expenseDate > today
  ) {
    throw new Error(
      'Enter a valid expense date that is not in the future.',
    )
  }

  const existing = snapshot.expenses.find(
    (expense) => expense.id === id,
  )

  if (id !== undefined && !existing) {
    throw new Error('Expense not found.')
  }

  const now = new Date().toISOString()

  const expense: Expense = {
    id:
      existing?.id ??
      getNextId(snapshot.expenses),

    category: input.category,
    description,
    amount: input.amount,
    expenseDate: input.expenseDate,

    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  }

  const expenses = existing
    ? snapshot.expenses.map((item) =>
        item.id === expense.id
          ? expense
          : item,
      )
    : [...snapshot.expenses, expense]

  persistData(
    snapshot.products,
    snapshot.movements,
    snapshot.sales,
    snapshot.suppliers,
    snapshot.purchases,
    expenses,
  )

  return expense
}