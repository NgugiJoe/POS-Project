import { useState } from 'react'
import type { FormEvent } from 'react'

import {
  Store,
  ArrowRight,
  ShieldCheck,
} from 'lucide-react'

import { Navigate } from 'react-router'

import useAccess from '../hooks/useAccess'

import {
  getHomePath,
  roleLabels,
} from '../types/access'

export default function Login() {
  const {
    employee,
    employees,
    settings,
    storageError,
    signIn,
  } = useAccess()

  const [employeeId, setEmployeeId] = useState('')
  const [error, setError] = useState('')

  const activeEmployees = employees.filter(
    (item) => item.isActive,
  )

  if (employee) {
    return (
      <Navigate
        to={getHomePath(employee.role)}
        replace
      />
    )
  }

  function handleSubmit(
    event: FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault()
    setError('')

    try {
      signIn(Number(employeeId))
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to sign in.',
      )
    }
  }

  return (
    <main className="flex min-h-dvh items-center justify-center bg-slate-50 px-4 py-10">
      <div className="w-full max-w-md">

        {/* Business branding */}
        <div className="mb-8 text-center">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-brand-700 text-white shadow-sm">
            <Store size={32} />
          </div>

          <h1 className="mt-5 wrap-break-word text-3xl font-bold text-slate-900">
            {settings.businessName}
          </h1>

          <p className="mt-2 text-sm text-slate-500">
            Sales &amp; Inventory Management
          </p>
        </div>

        {/* Login form */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
          <h2 className="text-xl font-bold">
            Welcome back
          </h2>

          <p className="mt-2 text-sm text-slate-500">
            Select your employee account to continue.
          </p>

          {(error || storageError) && (
            <p
              role="alert"
              className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700"
            >
              {storageError || error}
            </p>
          )}

          <form
            onSubmit={handleSubmit}
            className="mt-6 space-y-5"
          >
            <label className="block text-sm font-medium">
              Employee Account

              <select
                required
                value={employeeId}
                onChange={(event) =>
                  setEmployeeId(event.target.value)
                }
                className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-3 py-3 text-base focus:border-brand-600"
              >
                <option value="">
                  Select your account
                </option>

                {activeEmployees.map((item) => (
                  <option
                    key={item.id}
                    value={item.id}
                  >
                    {item.name} — {roleLabels[item.role]}
                  </option>
                ))}
              </select>
            </label>

            <button
              type="submit"
              disabled={!employeeId || Boolean(storageError)}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-brand-700 px-4 py-3.5 font-semibold text-white hover:bg-brand-800"
            >
              Sign In
              <ArrowRight size={19} />
            </button>
          </form>

          <div className="mt-6 flex items-start gap-2 rounded-lg bg-amber-50 p-3 text-xs text-amber-800">
            <ShieldCheck size={18} className="shrink-0" />

            <p>
              Development mode only. Real password
              authentication will be provided by
              the Django backend.
            </p>
          </div>
        </section>

        <p className="mt-6 text-center text-xs text-slate-400">
          Retail Management System
        </p>
      </div>
    </main>
  )
}