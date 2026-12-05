import { useSyncExternalStore } from 'react'
import { apiClient, newRequestKey } from '../api/client.js'
import { isUncertain } from '../api/integration.js'
import { getAccessSnapshot } from './accessService.js'
import { refreshData } from '../hooks/useResource.js'

export type PendingKind = 'sale' | 'purchase' | 'payment' | 'expense' | 'manual'
export interface Pending { employeeId: number; key: string; kind: PendingKind; target?: number; label: string }
const prefix = 'retailshop.pending.v1.'
let busy = false
let lastResult: { employeeId: number; message: string; saleId?: number } | null = null
let revision = 0
let recoveryVersion = 0
const listeners = new Set<() => void>()
const retries = new Map<string, () => Promise<unknown>>()
const subscribe = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn) } }
function publish() { revision++; listeners.forEach(fn => fn()) }
function currentEmployee() { const state = getAccessSnapshot(); const id = state.employee?.id; if (!id || state.error || state.busy || state.loading) throw new Error('Verify your Django session before submitting.'); return id }
function storageKey(p: Pending) { return prefix + p.employeeId + '.' + p.key }
export function getPending(employeeId: number): Pending[] {
  const records: Pending[] = []
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i)
    if (!key?.startsWith(prefix + employeeId + '.')) continue
    const raw = localStorage.getItem(key)
    if (raw) {
      const p = JSON.parse(raw) as Pending
      if (p.employeeId === employeeId && storageKey(p) === key) records.push(p)
    }
  }
  return records
}
function clear(p: Pending) { localStorage.removeItem(storageKey(p)); retries.delete(p.key); publish() }
export function useWriteState() {
  useSyncExternalStore(subscribe, () => revision)
  const employeeId = getAccessSnapshot().employee?.id
  let pending: Pending[] = []
  let storageError: string | null = null
  try { if (employeeId) pending = getPending(employeeId) } catch { storageError = 'Browser recovery storage is unavailable. Financial writes are blocked to protect recovery information.' }
  return { busy, pending, storageError, recoveryVersion, result: lastResult?.employeeId === employeeId ? lastResult : null }
}
export function forgetWriteMemory() { retries.clear(); lastResult = null; publish() }
export async function write<T>(label: string, fn: (key: string) => Promise<T>, kind: PendingKind = 'manual', target?: number): Promise<T> {
  const employeeId = currentEmployee()
  if (busy || getPending(employeeId).length) throw new Error('Resolve the pending transaction before starting another write.')
  const p: Pending = { employeeId, key: newRequestKey(), kind, label, ...(target === undefined ? {} : { target }) }
  // Only opaque recovery metadata, never passwords, financial amounts or request bodies.
  localStorage.setItem(storageKey(p), JSON.stringify(p))
  busy = true; lastResult = null; publish()
  if (kind !== 'manual') retries.set(p.key, () => fn(p.key))
  try {
    const value = await fn(p.key)
    clear(p); refreshData(); return value
  } catch (error) {
    if (!isUncertain(error)) clear(p)
    else { refreshData(); throw new Error('Transaction outcome is uncertain. Use the recovery panel before submitting again.') }
    throw error
  } finally { busy = false; publish() }
}
export function canRetry(p: Pending) { return retries.has(p.key) }
export async function resolvePending(p: Pending, retry = false) {
  if (busy || currentEmployee() !== p.employeeId) throw new Error('Session changed or another request is running.')
  busy = true; publish()
  try {
    if (retry) {
      const fn = retries.get(p.key)
      if (!fn) throw new Error('Original request is no longer in memory. Check the database instead.')
      const value = await fn() as { id?: number }
      lastResult = { employeeId: p.employeeId, message: `${p.label} confirmed by the server.`, ...(p.kind === 'sale' && value.id ? { saleId: value.id } : {}) }
    } else {
      if (p.kind === 'manual') throw new Error('This operation has no server retry key. Review the relevant records manually.')
      const { data } = await apiClient.get<{ found: boolean; id?: number }>('/api/integration/recovery/', { kind: p.kind, key: p.key, target: p.target })
      if (!data.found) throw new Error('No committed record found yet. This does not prove the original request failed. Retry the original request if available, or reconcile with the owner before clearing.')
      lastResult = { employeeId: p.employeeId, message: `${p.label} found in PostgreSQL. No duplicate was created.`, ...(p.kind === 'sale' && data.id ? { saleId: data.id } : {}) }
    }
    recoveryVersion++; clear(p); refreshData()
  } finally { busy = false; publish() }
}
export function clearAfterReview(p: Pending) {
  if (busy || currentEmployee() !== p.employeeId) throw new Error('Session changed or another request is running.')
  recoveryVersion++; clear(p); refreshData()
}

if (typeof window !== 'undefined') {
  window.addEventListener('retailshop:identity-change', forgetWriteMemory)
  window.addEventListener('storage', (event: StorageEvent) => {
    const id = getAccessSnapshot().employee?.id
    if (id && event.key?.startsWith(prefix + id + '.')) {
      if (event.newValue === null) { recoveryVersion++; refreshData() }
      publish()
    }
  })
}
