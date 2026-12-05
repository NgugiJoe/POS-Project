import { useState } from 'react'
import { retailApi } from '../api/retail'
import { write } from '../services/writeService'
export default function PasswordChange({ onClose }: { onClose: () => void }) {
  const [error, setError] = useState(''); const [busy, setBusy] = useState(false); const [done, setDone] = useState(false)
  return <form className="mb-4 rounded-xl bg-white border p-4 space-y-3" onSubmit={async event => {
    event.preventDefault(); if (busy) return; setBusy(true); setError(''); const form = event.currentTarget; const data = new FormData(form)
    try { await write('Change password', () => retailApi.auth.changePassword(String(data.get('currentPassword')), String(data.get('newPassword')))); form.reset(); setDone(true) } catch (e) { setError(e instanceof Error ? e.message : 'Password change failed.') } finally { setBusy(false) }
  }}><h2 className="font-semibold">Change password</h2>{done ? <p role="status">Password changed successfully. Other sessions are invalidated.</p> : <fieldset disabled={busy} className="space-y-3"><label className="block">Current password<input type="password" required name="currentPassword" autoComplete="current-password" className="block border rounded p-2 w-full"/></label><label className="block">New password<input type="password" required minLength={10} name="newPassword" autoComplete="new-password" className="block border rounded p-2 w-full"/></label><button className="rounded bg-brand-700 text-white px-4 py-2" type="submit">Change password</button></fieldset>}{error && <p role="alert" className="text-red-700">{error}</p>}<button type="button" onClick={onClose} disabled={busy} className="underline">Close</button></form>
}
