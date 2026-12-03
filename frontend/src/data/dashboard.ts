export const dashboardSummary = {
  todaySales: 12450,
  grossProfit: 3280,
  transactions: 46,
  lowStockCount: 3,
}

export const weeklySales = [
  { day: 'Mon', sales: 8500 },
  { day: 'Tue', sales: 11200 },
  { day: 'Wed', sales: 9800 },
  { day: 'Thu', sales: 12450 },
  { day: 'Fri', sales: 14200 },
  { day: 'Sat', sales: 16800 },
  { day: 'Sun', sales: 10500 },
]

export const recentSales = [
  {
    id: 'SALE-0046',
    cashier: 'Cashier 01',
    paymentMethod: 'M-Pesa',
    total: 850,
    time: '14:20',
  },
  {
    id: 'SALE-0045',
    cashier: 'Cashier 02',
    paymentMethod: 'Cash',
    total: 350,
    time: '14:12',
  },
  {
    id: 'SALE-0044',
    cashier: 'Cashier 01',
    paymentMethod: 'M-Pesa',
    total: 1250,
    time: '13:56',
  },
  {
    id: 'SALE-0043',
    cashier: 'Cashier 01',
    paymentMethod: 'Cash',
    total: 160,
    time: '13:40',
  },
]

export const lowStockProducts = [
  {
    id: 1,
    name: 'Sugar 1kg',
    quantity: 4,
    reorderLevel: 10,
  },
  {
    id: 2,
    name: 'Cooking Oil 1L',
    quantity: 2,
    reorderLevel: 8,
  },
  {
    id: 3,
    name: 'Maize Flour 2kg',
    quantity: 0,
    reorderLevel: 10,
  },
]