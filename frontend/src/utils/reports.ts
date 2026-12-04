import type { Sale } from '../types/sale'
import type { Expense } from '../types/expense'
import type { Purchase } from '../types/purchase'

import {
  expenseCategories,
} from '../types/expense'

import {
  getPurchaseBalance,
} from '../types/purchase'

import {
  getBusinessDate,
  isDateInRange,
} from './businessDate'

export interface ReportInput {
  sales: Sale[]
  expenses: Expense[]
  purchases: Purchase[]
  startDate: string
  endDate: string
}

export function buildFinancialReport({
  sales,
  expenses,
  purchases,
  startDate,
  endDate,
}: ReportInput) {
  function includesTimestamp(value: string) {
    return isDateInRange(
      getBusinessDate(value),
      startDate,
      endDate,
    )
  }

  // Sales within the selected period.
  const periodSales = sales.filter(
    (sale) => includesTimestamp(sale.createdAt),
  )

  // Expenses within the selected period.
  const periodExpenses = expenses.filter(
    (expense) =>
      isDateInRange(
        expense.expenseDate,
        startDate,
        endDate,
      ),
  )

  // Purchases received within the period.
  const periodPurchases = purchases.filter(
    (purchase) =>
      includesTimestamp(purchase.createdAt),
  )

  // Revenue and cost of goods sold.
  const revenue = periodSales.reduce(
    (sum, sale) => sum + sale.total,
    0,
  )

  const costOfGoodsSold = periodSales.reduce(
    (sum, sale) => sum + sale.costTotal,
    0,
  )

  const grossProfit = revenue - costOfGoodsSold

  const operatingExpenses = periodExpenses.reduce(
    (sum, expense) => sum + expense.amount,
    0,
  )

  const operatingProfit =
    grossProfit - operatingExpenses

  // Sales statistics.
  const transactions = periodSales.length

  const itemsSold = periodSales.reduce(
    (sum, sale) =>
      sum + sale.items.reduce(
        (quantity, item) =>
          quantity + item.quantity,
        0,
      ),
    0,
  )

  const grossMargin =
    revenue > 0
      ? (grossProfit / revenue) * 100
      : 0

  const operatingMargin =
    revenue > 0
      ? (operatingProfit / revenue) * 100
      : 0

  // Payment method breakdown.
  const cashSales = periodSales
    .filter(
      (sale) => sale.paymentMethod === 'cash',
    )
    .reduce(
      (sum, sale) => sum + sale.total,
      0,
    )

  const mpesaSales = periodSales
    .filter(
      (sale) => sale.paymentMethod === 'mpesa',
    )
    .reduce(
      (sum, sale) => sum + sale.total,
      0,
    )

  // Value of stock purchased during the period.
  const purchaseTotal = periodPurchases.reduce(
    (sum, purchase) => sum + purchase.total,
    0,
  )

  // Supplier payments made during the period.
  // Include payments on older purchases.
  const supplierPayments = purchases.reduce(
    (sum, purchase) =>
      sum + purchase.payments
        .filter(
          (payment) =>
            includesTimestamp(payment.createdAt),
        )
        .reduce(
          (paid, payment) => paid + payment.amount,
          0,
        ),
    0,
  )

  // Current outstanding balance across all purchases.
  const supplierOutstanding = purchases.reduce(
    (sum, purchase) =>
      sum + getPurchaseBalance(purchase),
    0,
  )

  // Recorded money movement, not bank balance.
  const moneyIn = revenue

  const moneyOut =
    supplierPayments + operatingExpenses

  const netMoneyMovement =
    moneyIn - moneyOut

  // Expense breakdown by category.
  const expenseBreakdown = expenseCategories
    .map((category) => ({
      category,

      amount: periodExpenses
        .filter(
          (expense) => expense.category === category,
        )
        .reduce(
          (sum, expense) => sum + expense.amount,
          0,
        ),
    }))
    .filter((item) => item.amount > 0)
    .sort((a, b) => b.amount - a.amount)

  return {
    revenue,
    costOfGoodsSold,
    grossProfit,
    operatingExpenses,
    operatingProfit,

    transactions,
    itemsSold,
    grossMargin,
    operatingMargin,

    cashSales,
    mpesaSales,

    purchaseTotal,
    supplierPayments,
    supplierOutstanding,

    moneyIn,
    moneyOut,
    netMoneyMovement,

    expenseBreakdown,
  }
}

export type FinancialReport = ReturnType<
  typeof buildFinancialReport
>