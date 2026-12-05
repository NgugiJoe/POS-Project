import { useState } from 'react'
import { Link } from 'react-router'
import { canRetry, clearAfterReview, resolvePending, useWriteState } from '../services/writeService'
import type { Pending } from '../services/writeService'
import { retailApi } from '../api/retail'
import type { Receipt } from '../api/contracts'
import SaleReceipt from './pos/SaleReceipt'

export default function RecoveryPanel() {
  const { busy, pending, storageError, result } = useWriteState()
  const [error, setError] = useState('')
  const [receipt, setReceipt] = useState<Receipt | null>(null)
  async function resolve(p: Pending, retry: boolean) {
    setError(''); setReceipt(null)
    try { await resolvePending(p, retry) } catch (e) { setError(e instanceof Error ? e.message : 'Unable to resolve request.') }
  }
  async function showReceipt(id: number) {
    try { setReceipt((await retailApi.sales.receipt(id)).data) } catch (e) { setError(e instanceof Error ? e.message : 'Receipt unavailable.') }
  }
  return <div className="space-y-3 mb-4">
    {storageError && <p role="alert" className="rounded-lg bg-red-50 p-3 text-red-700">{storageError}</p>}
    {busy && <p role="status" className="rounded-lg bg-blue-50 p-3 text-blue-800">Submitting request. Do not close or reload this tab.</p>}
    {!busy && pending.map(p => <section key={p.key} className="rounded-lg border border-amber-300 bg-amber-50 p-4 space-y-2">
      <h2 className="font-semibold">Pending: {p.label}</h2>
      <p className="text-sm">The outcome is uncertain. Do not repeat this transaction as a new one. Request key: <code className="break-all">{p.key}</code></p>
      <div className="flex flex-wrap gap-2">
        {p.kind !== 'manual' && <button className="rounded border px-3 py-2" onClick={() => void resolve(p, false)}>Check PostgreSQL</button>}
        {canRetry(p) && <button className="rounded bg-brand-700 text-white px-3 py-2" onClick={() => void resolve(p, true)}>Retry original request</button>}
        <button className="rounded border px-3 py-2" onClick={() => { if (window.confirm('Only clear after the owner has independently reconciled this operation in PostgreSQL. An unconfirmed write may still complete. Clear recovery marker?')) { try { clearAfterReview(p); setError('') } catch (e) { setError(String(e)) } } }}>Clear after manual reconciliation</button>
      </div>
      <p className="text-xs">Recovery keys survive reloads and browser restarts. Original request contents are held only in memory. If the server cannot find the record, ask the owner to reconcile before clearing. Do not invent a replacement transaction.</p>
    </section>)}
    {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    {result && <div className="rounded-lg bg-green-50 p-3 text-green-800 text-sm">{result.message} {result.saleId && <button className="underline" onClick={() => void showReceipt(result.saleId!)}>Open receipt</button>} <Link to="/pos" className="underline ml-2">Return to POS</Link></div>}
    {receipt && <div><button className="underline" onClick={() => setReceipt(null)}>Close receipt</button><SaleReceipt sale={receipt}/></div>}
  </div>
}
