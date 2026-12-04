import useProducts from './useProducts'

import {
  isLowStock,
} from '../services/productService'

export default function useInventory() {
  const {
    products,
    movements,
    storageError,
    adjustStock,
  } = useProducts()

  const activeProducts = products.filter(
    (product) => product.isActive,
  )

  const lowStockProducts = activeProducts.filter(
    isLowStock,
  )

  const outOfStockProducts = activeProducts.filter(
    (product) => product.stockQuantity === 0,
  )

  // Monetary values are stored in cents.
  // Include inactive products because their physical
  // stock may still be present in the shop.
  const costValue = products.reduce(
    (total, product) =>
      total +
      product.buyingPrice * product.stockQuantity,
    0,
  )

  const retailValue = products.reduce(
    (total, product) =>
      total +
      product.sellingPrice * product.stockQuantity,
    0,
  )

  const potentialProfit = retailValue - costValue

  const totalStockUnits = products.reduce(
    (total, product) =>
      total + product.stockQuantity,
    0,
  )

  return {
    products,
    movements,
    activeProducts,
    lowStockProducts,
    outOfStockProducts,
    storageError,
    adjustStock,

    summary: {
      totalProducts: products.length,
      totalStockUnits,
      costValue,
      retailValue,
      potentialProfit,
      lowStockCount: lowStockProducts.length,
      outOfStockCount: outOfStockProducts.length,
    },
  }
}