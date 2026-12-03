import type {
  Product,
  ProductInput,
} from '../types/product'

const STORAGE_KEY = 'retailshop.products.v1'

interface ProductSnapshot {
  products: Product[]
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

function loadProducts(): ProductSnapshot {
  try {
    const stored = localStorage.getItem(STORAGE_KEY)

    if (stored === null) {
      return { products: [], error: null }
    }

    const parsed: unknown = JSON.parse(stored)

    if (
      !Array.isArray(parsed) ||
      !parsed.every(isProduct)
    ) {
      throw new Error('Invalid product data')
    }

    return {
      products: parsed,
      error: null,
    }
  } catch {
    return {
      products: [],
      error:
        'Product storage could not be read. ' +
        'Existing data has not been overwritten.',
    }
  }
}

let snapshot = loadProducts()

const listeners = new Set<() => void>()

export function getProductSnapshot() {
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

function persistProducts(products: Product[]) {
  if (snapshot.error) {
    throw new Error(snapshot.error)
  }

  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify(products),
    )
  } catch {
    throw new Error(
      'Products could not be saved. ' +
      'Check your browser storage settings.',
    )
  }

  snapshot = {
    products,
    error: null,
  }

  listeners.forEach((listener) => listener())
}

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

export function createProduct(
  input: ProductInput,
  openingStock: number,
): Product {
  const validated = validateProduct(input)

  if (!isNonNegativeInteger(openingStock)) {
    throw new Error('Enter a valid opening stock.')
  }

  const nextId =
    snapshot.products.reduce(
      (max, product) => Math.max(max, product.id),
      0,
    ) + 1

  const now = new Date().toISOString()

  const product: Product = {
    ...validated,
    id: nextId,
    stockQuantity: openingStock,
    isActive: true,
    createdAt: now,
    updatedAt: now,
  }

  persistProducts([
    ...snapshot.products,
    product,
  ])

  return product
}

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

  persistProducts(
    snapshot.products.map((product) =>
      product.id === id ? updated : product,
    ),
  )

  return updated
}

export function toggleProductStatus(id: number) {
  const existing = snapshot.products.find(
    (product) => product.id === id,
  )

  if (!existing) {
    throw new Error('Product not found.')
  }

  persistProducts(
    snapshot.products.map((product) =>
      product.id === id
        ? {
            ...product,
            isActive: !product.isActive,
            updatedAt: new Date().toISOString(),
          }
        : product,
    ),
  )
}

export function isLowStock(product: Product) {
  return (
    product.stockQuantity <= product.reorderLevel
  )
}