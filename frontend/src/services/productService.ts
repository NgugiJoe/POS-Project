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

import {
  adjustmentTypes,
  movementLabels,
  isStockIncrease,
} from '../types/inventory'

const STORAGE_KEY = 'retailshop.products.v1'

interface StoredData {
  version: 3
  products: Product[]
  movements: StockMovement[]
  sales: Sale[]
}

interface ProductSnapshot {
  products: Product[]
  movements: StockMovement[]
  sales: Sale[]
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

  const total = sale.items.reduce(
    (sum, item) => sum + item.subtotal,
    0,
  )

  const costTotal = sale.items.reduce(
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
  version: 3,
  products,
  movements,
  sales: [],
}
}

// Read stored products and stock movements.
function loadData(): ProductSnapshot {
  try {
    const stored = localStorage.getItem(STORAGE_KEY)

    if (stored === null) {
      return {
        products: [],
        movements: [],
        sales: [],
        error: null,
      }
    }

    const parsed: unknown = JSON.parse(stored)

    // Migrate the original product-only format.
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
        products: migrated.products,
        movements: migrated.movements,
        sales: migrated.sales,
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
    }

    if (
      !Array.isArray(data.products) ||
      !data.products.every(isProduct) ||
      !Array.isArray(data.movements) ||
      !data.movements.every(isMovement)
    ) {
      throw new Error('Invalid inventory data.')
    }

    // Migrate the existing inventory format.
    if (data.version === 2) {
      const migrated: StoredData = {
        version: 3,
        products: data.products,
        movements: data.movements,
        sales: [],
      }

      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify(migrated),
      )

      return {
        products: migrated.products,
        movements: migrated.movements,
        sales: migrated.sales,
        error: null,
      }
    }

    // Validate the current storage format.
    if (
      data.version !== 3 ||
      !Array.isArray(data.sales) ||
      !data.sales.every(isSale)
    ) {
      throw new Error('Invalid sales data.')
    }

    return {
      products: data.products,
      movements: data.movements,
      sales: data.sales,
      error: null,
    }
  } catch {
    return {
      products: [],
      movements: [],
      sales: [],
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
) {
  if (snapshot.error) {
    throw new Error(snapshot.error)
  }

  const data: StoredData = {
    version: 3,
    products,
    movements,
    sales,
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