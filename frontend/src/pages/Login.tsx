import { useState } from 'react'
import type { FormEvent } from 'react'
import { Store, ArrowRight } from 'lucide-react'
import { Navigate } from 'react-router'
import useAccess from '../hooks/useAccess'
import { getHomePath } from '../types/access'

export default function Login() {
  const { employee, signIn, signOut, busy, logoutUnconfirmed, storageError, refreshSession } = useAccess()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  if (employee && !busy) return <Navigate to={getHomePath(employee.role)} replace />
  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError('')
    if (busy) return
    try { await signIn(username.trim(), password) } catch (err) { setError(err instanceof Error ? err.message : 'Unable to sign in.') }
    finally { setPassword('') }
  }
  return <main className="flex min-h-dvh items-center justify-center bg-slate-50 px-4 py-10">
    <div className="w-full max-w-md">
      <div className="mb-8 text-center"><div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-brand-700 text-white"><Store size={32}/></div><h1 className="mt-5 text-3xl font-bold">RetailShop</h1><p className="mt-2 text-sm text-slate-500">Sales &amp; Inventory Management</p></div>
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <h2 className="text-xl font-bold">Welcome back</h2><p className="mt-2 text-sm text-slate-500">Sign in with your Django employee account.</p>
        {(error || storageError) && <p role="alert" className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error || storageError}</p>}
        <form onSubmit={handleSubmit} className="mt-6 space-y-5"><fieldset disabled={busy || logoutUnconfirmed} className="space-y-5">
          <label className="block text-sm font-medium">Username<input required autoComplete="username" autoCapitalize="none" value={username} onChange={e => setUsername(e.target.value)} className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-3"/></label>
          <label className="block text-sm font-medium">Password<input required type="password" autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-3"/></label>
          <button type="submit" className="flex w-full items-center justify-center gap-2 rounded-lg bg-brand-700 px-4 py-3.5 font-semibold text-white">{busy ? 'Signing in…' : 'Sign In'}<ArrowRight size={19}/></button>
        </fieldset></form>
        {logoutUnconfirmed ? <button disabled={busy} className="mt-4 underline text-sm" onClick={() => void signOut().catch(() => undefined)}>Retry logout</button> : storageError && <button disabled={busy} className="mt-4 underline text-sm" onClick={() => void refreshSession()}>Retry session verification</button>}
      </section>
    </div>
  </main>
}
