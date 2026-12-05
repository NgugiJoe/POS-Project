import { useEffect, useState, useSyncExternalStore } from 'react'
import useAccess from './useAccess.js'
let revision = 0
const listeners = new Set<() => void>()
export function refreshData() { revision++; listeners.forEach(fn => fn()) }
const subscribe = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn) } }
export default function useResource<T>(key: string, loader: () => Promise<T>, enabled = true, poll = false) {
  const { employee, epoch } = useAccess()
  const version = useSyncExternalStore(subscribe, () => revision)
  const identity = `${epoch}:${employee?.id ?? 0}:${key}`
  const [result, setResult] = useState<{ key: string; data: T | null; error: string | null } | null>(null)
  useEffect(() => {
    if (!enabled || !employee) return
    let active = true
    let sequence = 0
    const run = async () => {
      const current = ++sequence
      try { const data = await loader(); if (active && current === sequence) setResult({ key: identity, data, error: null }) }
      catch (error) { if (active && current === sequence) setResult({ key: identity, data: null, error: error instanceof Error ? error.message : 'Unable to load server records.' }) }
    }
    void run()
    const onFocus = () => { if (document.visibilityState === 'visible') void run() }
    window.addEventListener('focus', onFocus)
    const timer = poll ? window.setInterval(onFocus, 15_000) : undefined
    return () => { active = false; window.removeEventListener('focus', onFocus); clearInterval(timer) }
    // loader is supplied inline; key identifies its inputs.
  }, [identity, version, enabled, poll, employee?.id])
  const current = result?.key === identity ? result : null
  return { data: enabled ? current?.data ?? null : null, storageError: enabled ? current?.error ?? (current?.data == null ? 'Loading server records…' : null) : null }
}
