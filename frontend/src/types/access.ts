export type EmployeeRole =
  | 'owner'
  | 'manager'
  | 'cashier'

export type StaffRole = Exclude<
  EmployeeRole,
  'owner'
>

export interface Employee {
  id: number
  name: string
  username: string
  role: EmployeeRole
  isActive: boolean
}

export interface EmployeeInput {
  name: string
  username: string
  role: StaffRole
}

export interface BusinessSettings {
  businessName: string
  phone: string
  address: string
  receiptFooter: string
}

export const roleLabels: Record<EmployeeRole, string> = {
  owner: 'Owner',
  manager: 'Manager',
  cashier: 'Cashier',
}

export const defaultSettings: BusinessSettings = {
  businessName: 'RetailShop',
  phone: '',
  address: '',
  receiptFooter: 'Thank you for shopping with us.',
}

export type AppPath =
  | '/'
  | '/pos'
  | '/products'
  | '/inventory'
  | '/purchases'
  | '/sales'
  | '/expenses'
  | '/reports'
  | '/employees'
  | '/settings'

const pagePermissions: Record<
  AppPath,
  EmployeeRole[]
> = {
  '/': ['owner'],

  '/pos': ['owner', 'manager', 'cashier'],

  '/products': ['owner', 'manager'],
  '/inventory': ['owner', 'manager'],
  '/purchases': ['owner', 'manager'],
  '/sales': ['owner', 'manager'],
  '/expenses': ['owner', 'manager'],

  '/reports': ['owner'],
  '/employees': ['owner'],
  '/settings': ['owner'],
}

export function canAccess(
  role: EmployeeRole,
  path: AppPath,
): boolean {
  return pagePermissions[path].includes(role)
}

export function getHomePath(
  role: EmployeeRole,
): AppPath {
  return role === 'owner' ? '/' : '/pos'
}