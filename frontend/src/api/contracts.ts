// Wire contracts for the implemented Django APIs. All monetary amounts are cents.
export type Role = 'owner' | 'manager' | 'cashier'
export type PaymentMethod = 'cash' | 'mpesa'
export type ManagementRole = 'manager' | 'cashier'
export interface Employee { id: number; name: string; username: string; role: Role; isActive: boolean }
export interface EmployeeCreate { name: string; username: string; role: ManagementRole; password: string }
export type EmployeeUpdate = Partial<Omit<EmployeeCreate, 'password'> & { isActive: boolean }>
export interface BusinessSettings { businessName: string; phone: string; address: string; receiptFooter: string }
export interface Health { status: string; application?: string; database: string }
export interface Detail { detail: string }
export interface Page<T> { count: number; next: string | null; previous: string | null; results: T[] }
export interface Category { id: number; name: string }
export interface CashierProduct { id: number; name: string; sku: string; barcode: string; category: string; unit: string; sellingPrice: number; stockQuantity: number; isActive: boolean }
export interface Product extends CashierProduct { buyingPrice: number; reorderLevel: number; createdAt: string; updatedAt: string }
export type ProductInput = Pick<Product, 'name' | 'sku' | 'barcode' | 'category' | 'unit' | 'buyingPrice' | 'sellingPrice' | 'reorderLevel'>
export type ProductCreate = ProductInput & { openingStock?: number }
export type ProductUpdate = Partial<ProductInput & { isActive: boolean }>
export type ManualMovement = 'restock' | 'damage' | 'expired' | 'loss' | 'adjustment-in' | 'adjustment-out'
export type MovementType = ManualMovement | 'opening' | 'sale' | 'purchase'
export interface StockAdjustment { productId: number; type: ManualMovement; quantity: number; notes: string }
export interface StockMovement { id: number; productId: number; productName: string; productSku: string; employeeId: number; employeeName: string; type: MovementType; quantity: number; previousStock: number; newStock: number; unitCost: number; notes: string; createdAt: string }
export interface InventorySummary { totalProducts: number; totalStockUnits: number; costValue: number; retailValue: number; potentialProfit: number; lowStockCount: number; outOfStockCount: number }
export interface CheckoutItem { productId: number; quantity: number; expectedUnitPrice: number }
export interface CheckoutInput { idempotencyKey: string; items: CheckoutItem[]; paymentMethod: PaymentMethod; amountReceived: number; paymentReference?: string; paymentConfirmed?: boolean }
export interface ReceiptItem { productId: number; productName: string; productSku: string; quantity: number; unitPrice: number; subtotal: number }
export interface Receipt { id: number; receiptNumber: string; employeeId: number; employeeName: string; items: ReceiptItem[]; total: number; paymentMethod: PaymentMethod; amountReceived: number; change: number; paymentReference: string; businessSettings: BusinessSettings; createdAt: string }
export interface SaleItem extends ReceiptItem { unitCost: number; stockMovementId: number }
export interface Sale extends Omit<Receipt, 'items'> { items: SaleItem[]; costTotal: number }
export interface Supplier { id: number; name: string; phone: string; createdAt: string; updatedAt: string }
export type SupplierInput = Pick<Supplier, 'name'> & { phone?: string }
export interface PurchaseItemInput { productId: number; quantity: number; unitCost: number }
export interface PurchaseInput { idempotencyKey: string; supplierId: number; invoiceReference?: string; items: PurchaseItemInput[]; amountPaid?: number }
export interface PurchaseItem extends PurchaseItemInput { productName: string; productSku: string; subtotal: number; previousBuyingPrice: number; newBuyingPrice: number; stockMovementId: number }
export interface PurchasePayment { id: number; amount: number; employeeId: number; employeeName: string; createdAt: string }
export interface Purchase { id: number; purchaseNumber: string; supplierId: number; supplierName: string; employeeId: number; employeeName: string; invoiceReference: string; items: PurchaseItem[]; payments: PurchasePayment[]; total: number; amountPaid: number; outstanding: number; status: 'Unpaid' | 'Paid' | 'Partially Paid'; createdAt: string }
export interface PurchaseSummary { totalPurchases: number; totalPaid: number; outstanding: number }
export interface PurchasePaymentInput { idempotencyKey: string; amount: number }
export interface ExpenseInput { category: string; description: string; amount: number; expenseDate: string }
export interface Expense extends ExpenseInput { id: number; expenseNumber: string; employeeId: number; employeeName: string; updatedById: number; createdAt: string; updatedAt: string }
export type ExpenseCreate = ExpenseInput & { idempotencyKey: string }
export interface ExpensePage extends Page<Expense> { totalAmount: number }
export type ReportFilter = { period?: 'today' | 'last7' | 'month' } | { period: 'custom'; startDate: string; endDate: string }
export interface DailySale { date: string; day: string; revenue: number; costOfGoodsSold: number; grossProfit: number; transactions: number }
export interface FinancialReport { period: 'today' | 'last7' | 'month' | 'custom'; startDate: string; endDate: string; salesRevenue: number; costOfGoodsSold: number; grossProfit: number; grossMargin: number | null; transactions: number; itemsSold: number; operatingExpenses: number; operatingProfit: number; operatingMargin: number | null; inventoryLosses: number; adjustedOperatingProfit: number; totalPurchases: number; supplierPayments: number; supplierOutstanding: number; netMoneyMovement: number; paymentBreakdown: { paymentMethod: PaymentMethod; total: number; transactions: number }[]; expenseBreakdown: { category: string; amount: number; count: number }[]; inventoryLossBreakdown: { type: 'damage' | 'expired' | 'loss'; amount: number; quantity: number }[]; dailySales: DailySale[] }
export interface Dashboard { businessDate: string; todaySales: number; grossProfit: number; transactions: number; todayExpenses: number; operatingProfit: number; inventoryLosses: number; adjustedOperatingProfit: number; lowStockCount: number; outOfStockCount: number; lowStockProducts: { id: number; name: string; quantity: number; reorderLevel: number }[]; weeklySales: { date: string; day: string; sales: number }[]; recentSales: { id: number; receiptNumber: string; employeeName: string; itemCount: number; paymentMethod: PaymentMethod; total: number; createdAt: string }[] }
