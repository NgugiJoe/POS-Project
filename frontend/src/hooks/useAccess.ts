import { useSyncExternalStore } from 'react'

import {
  getAccessSnapshot,
  subscribeToAccess,
  signIn,
  signOut,
  saveEmployee,
  toggleEmployeeStatus,
  saveBusinessSettings,
} from '../services/accessService'

import type {
  Employee,
  BusinessSettings,
} from '../types/access'

interface UseAccessResult {
  employee: Employee | null
  employees: Employee[]
  settings: BusinessSettings
  storageError: string | null

  signIn: typeof signIn
  signOut: typeof signOut
  saveEmployee: typeof saveEmployee
  toggleEmployeeStatus: typeof toggleEmployeeStatus
  saveBusinessSettings: typeof saveBusinessSettings
}

export default function useAccess(): UseAccessResult {
  const snapshot = useSyncExternalStore(
    subscribeToAccess,
    getAccessSnapshot,
  )

  const employee = snapshot.employees.find(
    (item) =>
      item.id === snapshot.employeeId &&
      item.isActive,
  ) ?? null

  return {
    employee,
    employees: snapshot.employees,
    settings: snapshot.settings,
    storageError: snapshot.error,

    signIn,
    signOut,
    saveEmployee,
    toggleEmployeeStatus,
    saveBusinessSettings,
  }
}