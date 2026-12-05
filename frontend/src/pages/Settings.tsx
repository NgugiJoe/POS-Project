import { useState } from 'react'
import type { FormEvent } from 'react'

import {
  Store,
  Save,
  ReceiptText,
  CheckCircle,
} from 'lucide-react'

import useAccess from '../hooks/useAccess'
import { write } from '../services/writeService'

const inputClass =
  'mt-1 w-full rounded-lg border border-slate-300 ' +
  'bg-white px-3 py-3 text-base outline-none ' +
  'focus:border-brand-600 focus:ring-2 ' +
  'focus:ring-brand-100'

export default function Settings() {
  const {
    settings,
    storageError,
    saveBusinessSettings,
  } = useAccess()

  const [error, setError] = useState('')
  const [notification, setNotification] = useState('')

  async function handleSave(
    event: FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault()
    setError('')
    setNotification('')

    const data = new FormData(event.currentTarget)

    try {
      await write('Update settings', () => saveBusinessSettings({
        businessName: String(data.get('businessName') ?? ''),
        phone: String(data.get('phone') ?? ''),
        address: String(data.get('address') ?? ''),
        receiptFooter: String(data.get('receiptFooter') ?? ''),
      }))

      setNotification('Business settings saved successfully.')
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to save settings.',
      )
    }
  }

  return (
    <div className="space-y-6">

      <div>
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
          Business Settings
        </h1>

        <p className="mt-1 text-sm text-slate-500">
          Configure your shop information and receipts.
        </p>
      </div>

      {(error || storageError) && (
        <p
          role="alert"
          className="rounded-lg bg-red-50 p-3 text-sm text-red-700"
        >
          {storageError || error}
        </p>
      )}

      {notification && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-lg bg-green-50 p-3 text-sm text-green-700"
        >
          <CheckCircle size={18} />
          {notification}
        </div>
      )}

      <form
        onSubmit={handleSave}
        className="max-w-4xl space-y-6"
      >
        {/* Shop information */}
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center gap-2">
            <Store
              size={21}
              className="text-brand-700"
            />

            <h2 className="text-lg font-semibold">
              Business Information
            </h2>
          </div>

          <div className="mt-5 grid gap-5 sm:grid-cols-2">
            <label className="block text-sm font-medium">
              Business Name *

              <input
                name="businessName"
                required
                maxLength={100}
                defaultValue={settings.businessName}
                className={inputClass}
              />
            </label>

            <label className="block text-sm font-medium">
              Business Phone

              <input
                type="tel"
                name="phone"
                maxLength={30}
                defaultValue={settings.phone}
                placeholder="e.g. 07XXXXXXXX"
                className={inputClass}
              />
            </label>

            <label className="block text-sm font-medium sm:col-span-2">
              Business Address

              <textarea
                name="address"
                rows={2}
                maxLength={200}
                defaultValue={settings.address}
                placeholder="Shop location or address"
                className={`${inputClass} resize-y`}
              />
            </label>
          </div>
        </section>

        {/* Receipt settings */}
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center gap-2">
            <ReceiptText
              size={21}
              className="text-brand-700"
            />

            <h2 className="text-lg font-semibold">
              Receipt Settings
            </h2>
          </div>

          <label className="mt-5 block text-sm font-medium">
            Receipt Footer Message

            <textarea
              name="receiptFooter"
              rows={3}
              maxLength={200}
              defaultValue={settings.receiptFooter}
              className={`${inputClass} resize-y`}
            />
          </label>

          <p className="mt-2 text-xs text-slate-500">
            This message appears at the bottom of sales
            receipts. Leave it blank to hide the message.
          </p>
        </section>

        {/* Regional configuration */}
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-lg font-semibold">
            Regional Settings
          </h2>

          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div className="rounded-lg bg-slate-50 p-4">
              <p className="text-xs text-slate-500">
                Currency
              </p>

              <p className="mt-1 font-medium">
                Kenyan Shilling (KES)
              </p>
            </div>

            <div className="rounded-lg bg-slate-50 p-4">
              <p className="text-xs text-slate-500">
                Time Zone
              </p>

              <p className="mt-1 font-medium">
                Africa/Nairobi (UTC+3)
              </p>
            </div>
          </div>
        </section>

        <button
          type="submit"
          disabled={Boolean(storageError)}
          className="flex w-full items-center justify-center gap-2 rounded-lg bg-brand-700 px-6 py-3 font-semibold text-white hover:bg-brand-800 sm:w-auto"
        >
          <Save size={18} />
          Save Settings
        </button>
      </form>
    </div>
  )
}