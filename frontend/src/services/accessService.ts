import type {
  Employee,
  EmployeeInput,
  BusinessSettings,
} from '../types/access'

import {
  defaultSettings,
} from '../types/access'

const STORAGE_KEY = 'retailshop.access.v1'
const SESSION_KEY = 'retailshop.demo-session.v1'

const defaultOwner: Employee = {
  id: 1,
  name: 'Shop Owner',
  username: 'owner',
  role: 'owner',
  isActive: true,
}

interface AccessData {
  version: 1
  employees: Employee[]
  settings: BusinessSettings
}

interface AccessSnapshot {
  employees: Employee[]
  settings: BusinessSettings
  employeeId: number | null
  error: string | null
}

function isEmployee(value: unknown): value is Employee {
  if (typeof value !== 'object' || value === null) {
    return false
  }

  const employee = value as Employee

  return (
    Number.isSafeInteger(employee.id) &&
    employee.id > 0 &&
    typeof employee.name === 'string' &&
    employee.name.trim().length > 0 &&
    typeof employee.username === 'string' &&
    /^[a-z0-9._-]{3,30}$/.test(employee.username) &&
    (
      employee.role === 'owner' ||
      employee.role === 'manager' ||
      employee.role === 'cashier'
    ) &&
    typeof employee.isActive === 'boolean'
  )
}

function isSettings(
  value: unknown,
): value is BusinessSettings {
  if (typeof value !== 'object' || value === null) {
    return false
  }

  const settings = value as BusinessSettings

  return (
    typeof settings.businessName === 'string' &&
    settings.businessName.trim().length > 0 &&
    settings.businessName.length <= 100 &&
    typeof settings.phone === 'string' &&
    settings.phone.length <= 30 &&
    typeof settings.address === 'string' &&
    settings.address.length <= 200 &&
    typeof settings.receiptFooter === 'string' &&
    settings.receiptFooter.length <= 200
  )
}

function loadAccess(): AccessSnapshot {
  const initial: AccessSnapshot = {
    employees: [defaultOwner],
    settings: { ...defaultSettings },
    employeeId: null,
    error: null,
  }

  try {
    const stored = localStorage.getItem(STORAGE_KEY)

    let employees = initial.employees
    let settings = initial.settings

    if (stored !== null) {
      const parsed: unknown = JSON.parse(stored)

      if (
        typeof parsed !== 'object' ||
        parsed === null
      ) {
        throw new Error('Invalid access data.')
      }

      const data = parsed as Partial<AccessData>

      if (
        data.version !== 1 ||
        !Array.isArray(data.employees) ||
        !data.employees.every(isEmployee) ||
        !isSettings(data.settings)
      ) {
        throw new Error('Invalid employee records.')
      }

      const records: Employee[] = data.employees

      const owners = records.filter(
        (employee) => employee.role === 'owner',
      )

      if (
        owners.length !== 1 ||
        !owners[0].isActive ||
        owners[0].id !== 1 ||
        new Set(
          records.map((employee) => employee.id),
        ).size !== records.length ||
        new Set(
          records.map((employee) => employee.username),
        ).size !== records.length
      ) {
        throw new Error('Invalid employee accounts.')
      }

      employees = records
      settings = data.settings
    }

    const sessionId = Number(
      sessionStorage.getItem(SESSION_KEY),
    )

    const employee = employees.find(
      (item) =>
        item.id === sessionId &&
        item.isActive,
    )

    return {
      employees,
      settings,
      employeeId: employee?.id ?? null,
      error: null,
    }
  } catch {
    return {
      ...initial,
      error:
        'Employee or settings data could not be read. ' +
        'Existing records have not been overwritten.',
    }
  }
}

let snapshot: AccessSnapshot = loadAccess()

const listeners = new Set<() => void>()

export function getAccessSnapshot(): AccessSnapshot {
  return snapshot
}

export function subscribeToAccess(
  listener: () => void,
) {
  listeners.add(listener)

  return () => {
    listeners.delete(listener)
  }
}

function publish(next: AccessSnapshot) {
  snapshot = next

  listeners.forEach((listener) => listener())
}

function requireOwner() {
  if (snapshot.error) {
    throw new Error(snapshot.error)
  }

  const employee = snapshot.employees.find(
    (item) =>
      item.id === snapshot.employeeId &&
      item.isActive,
  )

  if (employee?.role !== 'owner') {
    throw new Error('Owner access is required.')
  }
}

function persistAccess(
  employees: Employee[],
  settings: BusinessSettings,
) {
  if (snapshot.error) {
    throw new Error(snapshot.error)
  }

  const data: AccessData = {
    version: 1,
    employees,
    settings,
  }

  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify(data),
    )
  } catch {
    throw new Error(
      'Unable to save employee or settings data.',
    )
  }

  publish({
    ...snapshot,
    employees,
    settings,
  })
}

// Temporary demonstration sign-in.
export function signIn(employeeId: number) {
  if (snapshot.error) {
    throw new Error(snapshot.error)
  }

  const employee = snapshot.employees.find(
    (item) => item.id === employeeId,
  )

  if (!employee || !employee.isActive) {
    throw new Error('This account is unavailable.')
  }

  try {
    sessionStorage.setItem(
      SESSION_KEY,
      String(employee.id),
    )
  } catch {
    throw new Error('Unable to start the demo session.')
  }

  publish({
    ...snapshot,
    employeeId: employee.id,
  })
}

export function signOut() {
  let error = snapshot.error

  try {
    sessionStorage.removeItem(SESSION_KEY)
  } catch {
    error = 'Unable to clear browser session storage.'
  }

  publish({
    ...snapshot,
    employeeId: null,
    error,
  })
}

// Create or edit an employee.
export function saveEmployee(
  input: EmployeeInput,
  id?: number,
): Employee {
  requireOwner()

  const name = input.name.trim()
  const username = input.username.trim().toLowerCase()

  if (!name || name.length > 100) {
    throw new Error('Enter a valid employee name.')
  }

  if (!/^[a-z0-9._-]{3,30}$/.test(username)) {
    throw new Error(
      'Username must contain 3–30 letters, numbers, ' +
      'dots, underscores or hyphens.',
    )
  }

  if (
    input.role !== 'manager' &&
    input.role !== 'cashier'
  ) {
    throw new Error('Select a valid employee role.')
  }

  const duplicate = snapshot.employees.some(
    (employee) =>
      employee.id !== id &&
      employee.username === username,
  )

  if (duplicate) {
    throw new Error('This username is already in use.')
  }

  const existing = snapshot.employees.find(
    (employee) => employee.id === id,
  )

  if (id !== undefined && !existing) {
    throw new Error('Employee not found.')
  }

  if (existing?.role === 'owner') {
    throw new Error(
      'The primary owner account cannot be modified.',
    )
  }

  const nextId =
    snapshot.employees.reduce(
      (max, employee) => Math.max(max, employee.id),
      0,
    ) + 1

  const employee: Employee = {
    id: existing?.id ?? nextId,
    name,
    username,
    role: input.role,
    isActive: existing?.isActive ?? true,
  }

  const employees = existing
    ? snapshot.employees.map((item) =>
        item.id === employee.id ? employee : item,
      )
    : [...snapshot.employees, employee]

  persistAccess(employees, snapshot.settings)

  return employee
}

// Activate or deactivate an employee.
export function toggleEmployeeStatus(id: number) {
  requireOwner()

  const employee = snapshot.employees.find(
    (item) => item.id === id,
  )

  if (!employee) {
    throw new Error('Employee not found.')
  }

  if (employee.role === 'owner') {
    throw new Error(
      'The primary owner account cannot be deactivated.',
    )
  }

  persistAccess(
    snapshot.employees.map((item) =>
      item.id === id
        ? {
            ...item,
            isActive: !item.isActive,
          }
        : item,
    ),
    snapshot.settings,
  )
}

// Update the shop's business details.
export function saveBusinessSettings(
  input: BusinessSettings,
): BusinessSettings {
  requireOwner()

  const settings: BusinessSettings = {
    businessName: input.businessName.trim(),
    phone: input.phone.trim(),
    address: input.address.trim(),
    receiptFooter: input.receiptFooter.trim(),
  }

  if (!isSettings(settings)) {
    throw new Error(
      'Enter a valid business name and contact details.',
    )
  }

  persistAccess(snapshot.employees, settings)

  return settings
}