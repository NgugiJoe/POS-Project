import { retailApi } from '../api/retail'
import type { Product } from '../types/product'
import useResource from './useResource'
import { createProduct, updateProduct, toggleProductStatus, adjustStock } from '../services/productService'
export async function managementProducts(): Promise<Product[]> {
  const { data } = await retailApi.products.list()
  if (!data.every(p => 'buyingPrice' in p)) throw new Error('Management catalogue unavailable for this session.')
  return data as Product[]
}
export default function useProducts() {
  const { data, storageError } = useResource('products-management', managementProducts, true, true)
  const products = data ?? []
  return { products, storageError, createProduct, updateProduct, adjustStock, toggleProductStatus: (id: number) => { const p = products.find(p => p.id === id); if (!p) throw new Error('Product not found.'); return toggleProductStatus(id, p.isActive) } }
}
