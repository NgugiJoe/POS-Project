import type { ApiResult } from './client.js'
import type { Page } from './contracts.js'

// Retrieve every page for existing small-shop client-side history filters.
// Reject inconsistent pagination rather than silently using an incomplete total.
export async function collectPages<T extends { id: number }>(load: (page: number) => Promise<ApiResult<Page<T>>>): Promise<T[]> {
  const items = new Map<number, T>()
  let expected: number | undefined
  for (let page = 1; page <= 200; page++) {
    const { data } = await load(page)
    if (!Array.isArray(data.results) || !Number.isSafeInteger(data.count) || data.count < 0) throw new Error('Invalid history response.')
    expected ??= data.count
    if (expected !== data.count) throw new Error('History changed while loading. Refresh and try again.')
    for (const item of data.results) {
      if (items.has(item.id)) throw new Error('History changed while loading. Refresh and try again.')
      items.set(item.id, item)
    }
    if (!data.next) {
      if (items.size !== expected) throw new Error('Incomplete history response. Refresh and try again.')
      return [...items.values()]
    }
  }
  throw new Error('History exceeds the current 10,000-record view limit. Use server reports; paginated history UI is required.')
}
export function isUncertain(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return true
  const e = error as { kind?: string; status?: number | null }
  return e.kind !== 'http' || !e.status || e.status >= 500 || e.status === 408 || e.status === 429
}
