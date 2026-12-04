export const expenseCategories = [
  'Rent',
  'Electricity',
  'Water',
  'Transport',
  'Employee Wages',
  'Internet and Airtime',
  'Packaging',
  'Cleaning',
  'Repairs and Maintenance',
  'Bank and M-Pesa Charges',
  'Security',
  'Marketing',
  'Other',
] as const

export type ExpenseCategory =
  (typeof expenseCategories)[number]

export interface Expense {
  id: number
  category: ExpenseCategory
  description: string

  amount: number
  expenseDate: string

  createdAt: string
  updatedAt: string
}

export interface ExpenseInput {
  category: ExpenseCategory
  description: string

  amount: number
  expenseDate: string
}