import { useState } from 'react'
import type { FormEvent } from 'react'

import {
  Plus,
  Users,
  UserCheck,
  UserX,
  Pencil,
  ShieldCheck,
  Save,
  X,
} from 'lucide-react'

import StatCard from '../components/StatCard'

import useAccess from '../hooks/useAccess'
import useResource, { refreshData } from '../hooks/useResource'
import { retailApi } from '../api/retail'
import { write } from '../services/writeService'

import type {
  Employee,
  StaffRole,
} from '../types/access'

import { roleLabels } from '../types/access'

const inputClass =
  'mt-1 w-full rounded-lg border border-slate-300 ' +
  'bg-white px-3 py-3 text-base outline-none ' +
  'focus:border-brand-600 focus:ring-2 ' +
  'focus:ring-brand-100'

export default function Employees() {
  const {
    saveEmployee,
    toggleEmployeeStatus,
  } = useAccess()

  const resource = useResource('employees', async () => (await retailApi.employees.list()).data)
  const employees = resource.data ?? []
  const storageError = resource.storageError
  const [resetEmployee, setResetEmployee] = useState<Employee | null>(null)
  const [formOpen, setFormOpen] = useState(false)

  const [editingEmployee, setEditingEmployee] =
    useState<Employee | null>(null)

  const [error, setError] = useState('')
  const [notification, setNotification] = useState('')

  const activeCount = employees.filter(
    (employee) => employee.isActive,
  ).length

  function openForm(employee: Employee | null = null) {
    setEditingEmployee(employee)
    setFormOpen(true)
    setError('')
    setNotification('')

    window.scrollTo({
      top: 0,
      behavior: 'smooth',
    })
  }

  function closeForm() {
    setEditingEmployee(null)
    setFormOpen(false)
    setError('')
  }

  async function handleSave(
    event: FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault()
    setError('')
    setNotification('')

    const data = new FormData(event.currentTarget)

    try {
      const employee = await write('Save employee', () => saveEmployee(
        {
          name: String(data.get('name') ?? ''),
          username: String(data.get('username') ?? ''),
          role: String(data.get('role') ?? '') as StaffRole,
        },
        editingEmployee?.id, String(data.get('password') ?? ''),
      ))
      refreshData()

      setNotification(
        `${employee.name} saved successfully.`,
      )

      closeForm()
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to save employee.',
      )
    }
  }

  async function handleToggle(employee: Employee) {
    setError('')
    setNotification('')

    try {
      await write('Update employee status', () => toggleEmployeeStatus(employee))

      setNotification(
        employee.isActive
          ? `${employee.name} has been deactivated.`
          : `${employee.name} has been reactivated.`,
      )
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to update employee.',
      )
    }
  }

  return (
    <div className="space-y-6">

      {/* Page heading */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
            Employees
          </h1>

          <p className="mt-1 text-sm text-slate-500">
            Manage employee accounts and access levels.
          </p>
        </div>

        <button
          type="button"
          disabled={Boolean(storageError)}
          onClick={() => openForm()}
          className="flex items-center justify-center gap-2 rounded-lg bg-brand-700 px-5 py-3 text-sm font-semibold text-white hover:bg-brand-800"
        >
          <Plus size={20} />
          Add Employee
        </button>
      </div>

      <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
        Employee accounts and passwords are managed by Django.
      </p>

      {(error || storageError) && (
        <p
          role="alert"
          className="rounded-lg bg-red-50 p-3 text-sm text-red-700"
        >
          {storageError || error}
        </p>
      )}

      {notification && (
        <p
          role="status"
          className="rounded-lg bg-green-50 p-3 text-sm text-green-700"
        >
          {notification}
        </p>
      )}

      {!storageError && (
        <>
          {/* Employee form */}
          {formOpen && (
            <section className="rounded-xl border border-slate-200 bg-white shadow-sm">

              <div className="flex items-center justify-between border-b border-slate-200 p-5">
                <h2 className="text-lg font-semibold">
                  {editingEmployee
                    ? 'Edit Employee'
                    : 'Add Employee'}
                </h2>

                <button
                  type="button"
                  onClick={closeForm}
                  aria-label="Close employee form"
                  className="rounded-lg p-2 hover:bg-slate-100"
                >
                  <X size={22} />
                </button>
              </div>

              <form
                key={editingEmployee?.id ?? 'new'}
                onSubmit={handleSave}
                className="space-y-5 p-5"
              >
                <div className="grid gap-4 sm:grid-cols-2">
                  <label className="block text-sm font-medium">
                    Full Name *

                    <input
                      name="name"
                      required
                      maxLength={100}
                      defaultValue={editingEmployee?.name ?? ''}
                      placeholder="Employee name"
                      className={inputClass}
                    />
                  </label>

                  <label className="block text-sm font-medium">
                    Username *

                    <input
                      name="username"
                      required
                      minLength={3}
                      maxLength={30}
                      autoCapitalize="none"
                      autoComplete="off"
                      defaultValue={editingEmployee?.username ?? ''}
                      placeholder="e.g. cashier01"
                      className={inputClass}
                    />
                  </label>

                  <label className="block text-sm font-medium">
                    Employee Role *

                    <select
                      name="role"
                      defaultValue={editingEmployee?.role ?? 'cashier'}
                      className={inputClass}
                    >
                      <option value="cashier">
                        Cashier
                      </option>

                      <option value="manager">
                        Manager
                      </option>
                    </select>
                  </label>
                </div>

                {!editingEmployee && <label className="block text-sm font-medium">Temporary password *<input type="password" name="password" minLength={10} maxLength={4096} required autoComplete="new-password" className={inputClass}/></label>}
                <div className="rounded-lg bg-slate-50 p-4 text-sm text-slate-600">
                  <p>
                    <strong>Cashier:</strong> Can record sales.
                  </p>

                  <p className="mt-2">
                    <strong>Manager:</strong> Can manage
                    sales, products, stock, purchases
                    and expenses.
                  </p>
                </div>

                <div className="flex flex-col-reverse gap-3 border-t border-slate-200 pt-4 sm:flex-row sm:justify-end">
                  <button
                    type="button"
                    onClick={closeForm}
                    className="rounded-lg border border-slate-300 px-5 py-3 text-sm font-medium hover:bg-slate-50"
                  >
                    Cancel
                  </button>

                  <button
                    type="submit"
                    className="flex items-center justify-center gap-2 rounded-lg bg-brand-700 px-5 py-3 text-sm font-semibold text-white hover:bg-brand-800"
                  >
                    <Save size={18} />
                    Save Employee
                  </button>
                </div>
              </form>
            </section>
          )}

          {resetEmployee && <form className="rounded-xl bg-white border p-4 space-y-3" onSubmit={async event => { event.preventDefault(); setError(''); const data = new FormData(event.currentTarget); try { await write('Reset employee password', () => retailApi.employees.resetPassword(resetEmployee.id, String(data.get('newPassword')))); setNotification('Password reset. Previous sessions are invalid.'); setResetEmployee(null) } catch (e) { setError(e instanceof Error ? e.message : 'Password reset failed.') } }}>
            <h2 className="font-semibold">Reset password for {resetEmployee.name}</h2><input aria-label="New password" name="newPassword" type="password" minLength={10} required autoComplete="new-password" className={inputClass}/><div className="flex gap-3"><button type="submit" className="rounded bg-brand-700 px-4 py-2 text-white">Reset password</button><button type="button" onClick={() => setResetEmployee(null)}>Cancel</button></div>
          </form>}
          {/* Employee statistics */}
          <section className="grid gap-4 sm:grid-cols-3">
            <StatCard
              title="Total Employees"
              value={String(employees.length)}
              description="All registered accounts"
              icon={Users}
              variant="blue"
            />

            <StatCard
              title="Active Accounts"
              value={String(activeCount)}
              description="Employees allowed to sign in"
              icon={UserCheck}
              variant="green"
            />

            <StatCard
              title="Inactive Accounts"
              value={String(employees.length - activeCount)}
              description="Disabled employee accounts"
              icon={UserX}
              variant="orange"
            />
          </section>

          {/* Employee list */}
          <section className="grid gap-4 xl:grid-cols-2">
            {employees.map((employee) => (
              <article
                key={employee.id}
                className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-brand-100 text-brand-700">
                      {employee.role === 'owner'
                        ? <ShieldCheck size={23} />
                        : <Users size={23} />}
                    </div>

                    <div className="min-w-0">
                      <h3 className="wrap-break-word font-semibold">
                        {employee.name}
                      </h3>

                      <p className="mt-1 text-sm text-slate-500">
                        @{employee.username}
                      </p>
                    </div>
                  </div>

                  <span
                    className={`shrink-0 rounded-full px-3 py-1 text-xs font-medium ${
                      employee.isActive
                        ? 'bg-green-100 text-green-700'
                        : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    {employee.isActive ? 'Active' : 'Inactive'}
                  </span>
                </div>

                <div className="mt-4 flex items-center justify-between text-sm">
                  <span className="text-slate-500">
                    Role
                  </span>

                  <span className="font-medium">
                    {roleLabels[employee.role]}
                  </span>
                </div>

                <div className="mt-4 border-t border-slate-100 pt-4">
                  {employee.role === 'owner' ? (
                    <p className="text-xs text-slate-500">
                      Primary owner account — protected.
                    </p>
                  ) : (
                    <div className="flex flex-wrap justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => openForm(employee)}
                        className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-4 py-2.5 text-sm font-medium text-blue-600 hover:bg-blue-50"
                      >
                        <Pencil size={16} />
                        Edit
                      </button>

                      <button type="button" className="rounded border px-4 py-2 text-sm" onClick={() => { setResetEmployee(employee); window.scrollTo({ top: 0 }) }}>Reset password</button>
                      <button
                        type="button"
                        onClick={() => handleToggle(employee)}
                        className={`rounded-lg border border-slate-200 px-4 py-2.5 text-sm font-medium ${
                          employee.isActive
                            ? 'text-red-600 hover:bg-red-50'
                            : 'text-green-700 hover:bg-green-50'
                        }`}
                      >
                        {employee.isActive
                          ? 'Deactivate'
                          : 'Reactivate'}
                      </button>
                    </div>
                  )}
                </div>
              </article>
            ))}
          </section>
        </>
      )}
    </div>
  )
}