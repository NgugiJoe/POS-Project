import { apiClient, ApiError } from './client.js'
import type { ApiClient } from './client.js'
import type * as T from './contracts.js'

function idPath(base: string, id: number, suffix = ''): string {
  if (!Number.isSafeInteger(id) || id <= 0) throw new ApiError('protocol', 'Invalid record ID.')
  return `${base}${id}/${suffix}`
}

export function createRetailApi(client: ApiClient = apiClient) {
  return {
    health: () => client.get<T.Health>('/api/health/'),
    auth: {
      csrf: () => client.get<{ csrfToken: string }>('/api/auth/csrf/'),
      login: (username: string, password: string) => client.post<{ employee: T.Employee; csrfToken: string }>('/api/auth/login/', { username, password }),
      me: () => client.get<{ employee: T.Employee }>('/api/auth/me/'),
      logout: () => client.post<T.Detail>('/api/auth/logout/', {}),
      changePassword: (currentPassword: string, newPassword: string) => client.post<T.Detail>('/api/auth/change-password/', { currentPassword, newPassword }),
    },
    employees: {
      list: () => client.get<T.Employee[]>('/api/employees/'),
      get: (id: number) => client.get<T.Employee>(idPath('/api/employees/', id)),
      create: (input: T.EmployeeCreate) => client.post<T.Employee>('/api/employees/', input),
      update: (id: number, input: T.EmployeeUpdate) => client.patch<T.Employee>(idPath('/api/employees/', id), input),
      resetPassword: (id: number, newPassword: string) => client.post<T.Detail>(idPath('/api/employees/', id, 'reset-password/'), { newPassword }),
    },
    settings: {
      get: () => client.get<T.BusinessSettings>('/api/settings/'),
      update: (input: Partial<T.BusinessSettings>) => client.patch<T.BusinessSettings>('/api/settings/', input),
    },
    categories: {
      list: () => client.get<T.Category[]>('/api/categories/'),
      create: (name: string) => client.post<T.Category>('/api/categories/', { name }),
      rename: (id: number, name: string) => client.patch<T.Category>(idPath('/api/categories/', id), { name }),
    },
    products: {
      // The backend determines the fields from the authenticated role.
      list: (filters: { search?: string; category?: string } = {}) => client.get<(T.Product | T.CashierProduct)[]>('/api/products/', filters),
      get: (id: number) => client.get<T.Product | T.CashierProduct>(idPath('/api/products/', id)),
      create: (input: T.ProductCreate) => client.post<T.Product>('/api/products/', input),
      update: (id: number, input: T.ProductUpdate) => client.patch<T.Product>(idPath('/api/products/', id), input),
    },
    inventory: {
      summary: () => client.get<T.InventorySummary>('/api/inventory/summary/'),
      movements: (filters: { productId?: number; type?: T.MovementType; search?: string; page?: number } = {}) => client.get<T.Page<T.StockMovement>>('/api/inventory/movements/', filters),
      adjust: (input: T.StockAdjustment) => client.post<T.StockMovement>('/api/inventory/adjustments/', input),
    },
    sales: {
      checkout: (input: T.CheckoutInput) => client.post<T.Receipt>('/api/sales/checkout/', input),
      list: (filters: { search?: string; paymentMethod?: T.PaymentMethod; page?: number } = {}) => client.get<T.Page<T.Sale>>('/api/sales/', filters),
      get: (id: number) => client.get<T.Sale>(idPath('/api/sales/', id)),
      receipt: (id: number) => client.get<T.Receipt>(idPath('/api/sales/', id, 'receipt/')),
    },
    suppliers: {
      list: (search?: string) => client.get<T.Supplier[]>('/api/suppliers/', { search }),
      get: (id: number) => client.get<T.Supplier>(idPath('/api/suppliers/', id)),
      create: (input: T.SupplierInput) => client.post<T.Supplier>('/api/suppliers/', input),
      update: (id: number, input: Partial<T.SupplierInput>) => client.patch<T.Supplier>(idPath('/api/suppliers/', id), input),
    },
    purchases: {
      list: (filters: { search?: string; supplierId?: number; paymentStatus?: 'all' | 'paid' | 'outstanding'; page?: number } = {}) => client.get<T.Page<T.Purchase>>('/api/purchases/', filters),
      get: (id: number) => client.get<T.Purchase>(idPath('/api/purchases/', id)),
      receive: (input: T.PurchaseInput) => client.post<T.Purchase>('/api/purchases/', input),
      pay: (id: number, input: T.PurchasePaymentInput) => client.post<T.Purchase>(idPath('/api/purchases/', id, 'payments/'), input),
      summary: (supplierId?: number) => client.get<T.PurchaseSummary>('/api/purchases/summary/', { supplierId }),
    },
    expenses: {
      list: (filters: { search?: string; category?: string; startDate?: string; endDate?: string; page?: number } = {}) => client.get<T.ExpensePage>('/api/expenses/', filters),
      get: (id: number) => client.get<T.Expense>(idPath('/api/expenses/', id)),
      create: (input: T.ExpenseCreate) => client.post<T.Expense>('/api/expenses/', input),
      update: (id: number, input: Partial<T.ExpenseInput>) => client.patch<T.Expense>(idPath('/api/expenses/', id), input),
    },
    reports: {
      financial: (filters: T.ReportFilter = { period: 'today' }) => client.get<T.FinancialReport>('/api/reports/financial/', filters),
      dashboard: () => client.get<T.Dashboard>('/api/reports/dashboard/'),
    },
  }
}

export const retailApi = createRetailApi()
