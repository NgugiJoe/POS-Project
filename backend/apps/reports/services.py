from contextlib import contextmanager
from datetime import datetime, time, timedelta

from django.db import connection, transaction

from django.db.models import (
    BigIntegerField,
    Count,
    F,
    Min,
    Sum,
)

from django.db.models.functions import (
    Lower,
    TruncDate,
)

from django.utils import timezone

from apps.expenses.models import Expense

from apps.inventory.models import (
    MovementType,
    StockMovement,
)

from apps.products.models import Product

from apps.purchases.models import (
    Purchase,
    PurchasePayment,
)

from apps.sales.models import (
    Sale,
    SaleItem,
    PaymentMethod,
)


BUSINESS_TIME_ZONE = timezone.get_default_timezone()

LOSS_TYPES = (
    MovementType.DAMAGE,
    MovementType.EXPIRED,
    MovementType.LOSS,
)


@contextmanager
def report_snapshot():
    """
    Read reports using one consistent PostgreSQL snapshot
    when called outside an existing transaction.
    """

    already_atomic = connection.in_atomic_block

    with transaction.atomic():
        if not already_atomic:
            with connection.cursor() as cursor:
                cursor.execute(
                    "SET TRANSACTION ISOLATION LEVEL "
                    "REPEATABLE READ, READ ONLY"
                )

        yield


def business_today():
    return timezone.localdate(
        timezone=BUSINESS_TIME_ZONE,
    )


def date_bounds(start_date, end_date):
    """
    Return an inclusive starting timestamp and an
    exclusive ending timestamp in the business time zone.
    """

    start = datetime.combine(
        start_date,
        time.min,
        tzinfo=BUSINESS_TIME_ZONE,
    )

    end = datetime.combine(
        end_date + timedelta(days=1),
        time.min,
        tzinfo=BUSINESS_TIME_ZONE,
    )

    return start, end


def sum_amount(queryset, field):
    result = queryset.aggregate(
        value=Sum(field, default=0),
    )

    return int(result["value"])


def percentage(amount, total):
    if total == 0:
        return None

    return round(amount * 100 / total, 2)


def daily_sales(start_date, end_date):
    start, end = date_bounds(
        start_date,
        end_date,
    )

    rows = (
        Sale.objects
        .filter(
            created_at__gte=start,
            created_at__lt=end,
        )
        .annotate(
            business_day=TruncDate(
                "created_at",
                tzinfo=BUSINESS_TIME_ZONE,
            ),
        )
        .values("business_day")
        .annotate(
            revenue=Sum("total"),
            cost=Sum("cost_total"),
            transactions=Count("id"),
        )
        .order_by("business_day")
    )

    records = {
        row["business_day"]: row
        for row in rows
    }

    result = []

    number_of_days = (
        end_date - start_date
    ).days + 1

    for offset in range(number_of_days):
        day = start_date + timedelta(days=offset)

        row = records.get(day, {})

        revenue = int(row.get("revenue", 0))
        cost = int(row.get("cost", 0))

        result.append({
            "date": day.isoformat(),
            "day": day.strftime("%a"),
            "revenue": revenue,
            "costOfGoodsSold": cost,
            "grossProfit": revenue - cost,
            "transactions": int(
                row.get("transactions", 0)
            ),
        })

    return result

def build_financial_report(
    *,
    start_date,
    end_date,
):
    start, end = date_bounds(
        start_date,
        end_date,
    )

    # -------------------------------------
    # Sales and historical product costs
    # -------------------------------------

    sales = Sale.objects.filter(
        created_at__gte=start,
        created_at__lt=end,
    )

    sales_totals = sales.aggregate(
        revenue=Sum("total", default=0),
        cost=Sum("cost_total", default=0),
        transactions=Count("id"),
    )

    revenue = int(sales_totals["revenue"])
    cost_of_goods_sold = int(sales_totals["cost"])

    transactions = int(
        sales_totals["transactions"]
    )

    gross_profit = (
        revenue - cost_of_goods_sold
    )

    # -------------------------------------
    # Sales payment-method breakdown
    # -------------------------------------

    payment_breakdown = {
        PaymentMethod.CASH: {
            "paymentMethod": "cash",
            "total": 0,
            "transactions": 0,
        },

        PaymentMethod.MPESA: {
            "paymentMethod": "mpesa",
            "total": 0,
            "transactions": 0,
        },
    }

    payment_rows = (
        sales
        .values("payment_method")
        .annotate(
            total=Sum("total"),
            transactions=Count("id"),
        )
        .order_by("payment_method")
    )

    for row in payment_rows:
        payment_breakdown[
            row["payment_method"]
        ] = {
            "paymentMethod": row["payment_method"],
            "total": int(row["total"]),
            "transactions": int(
                row["transactions"]
            ),
        }

    # -------------------------------------
    # Operating expenses
    # -------------------------------------

    expenses = Expense.objects.filter(
        expense_date__gte=start_date,
        expense_date__lte=end_date,
    )

    operating_expenses = sum_amount(
        expenses,
        "amount",
    )

    expense_rows = (
        expenses
        .values(category_key=Lower("category"))
        .annotate(
            label=Min("category"),
            amount=Sum("amount"),
            count=Count("id"),
        )
        .order_by("-amount", "label")
    )

    expense_breakdown = [
        {
            "category": row["label"],
            "amount": int(row["amount"]),
            "count": int(row["count"]),
        }
        for row in expense_rows
    ]

    # -------------------------------------
    # Purchases received during the period
    # -------------------------------------

    purchases = Purchase.objects.filter(
        created_at__gte=start,
        created_at__lt=end,
    )

    total_purchases = sum_amount(
        purchases,
        "total",
    )

    # -------------------------------------
    # Supplier payments during the period
    # -------------------------------------

    payments = PurchasePayment.objects.filter(
        created_at__gte=start,
        created_at__lt=end,
    )

    supplier_payments = sum_amount(
        payments,
        "amount",
    )

    # Outstanding supplier balances as of
    # the end of the selected reporting day.

    purchases_to_end = sum_amount(
        Purchase.objects.filter(
            created_at__lt=end,
        ),
        "total",
    )

    payments_to_end = sum_amount(
        PurchasePayment.objects.filter(
            created_at__lt=end,
        ),
        "amount",
    )

    supplier_outstanding = (
        purchases_to_end - payments_to_end
    )

    # -------------------------------------
    # Recorded inventory losses
    # -------------------------------------

    losses = StockMovement.objects.filter(
        created_at__gte=start,
        created_at__lt=end,

        movement_type__in=LOSS_TYPES,
    )

    loss_expression = (
        F("quantity") * F("unit_cost")
    )

    loss_rows = (
        losses
        .values("movement_type")
        .annotate(
            amount=Sum(
                loss_expression,
                output_field=BigIntegerField(),
            ),
            quantity=Sum("quantity"),
        )
        .order_by("movement_type")
    )

    loss_breakdown = [
        {
            "type": row["movement_type"],
            "amount": int(row["amount"]),
            "quantity": int(row["quantity"]),
        }
        for row in loss_rows
    ]

    inventory_losses = sum(
        row["amount"]
        for row in loss_breakdown
    )

    # -------------------------------------
    # Profitability and recorded money flow
    # -------------------------------------

    operating_profit = (
        gross_profit - operating_expenses
    )

    adjusted_operating_profit = (
        operating_profit - inventory_losses
    )

    net_money_movement = (
        revenue
        - supplier_payments
        - operating_expenses
    )

    return {
        "startDate": start_date.isoformat(),
        "endDate": end_date.isoformat(),

        "salesRevenue": revenue,

        "costOfGoodsSold": cost_of_goods_sold,

        "grossProfit": gross_profit,

        "grossMargin": percentage(
            gross_profit,
            revenue,
        ),

        "transactions": transactions,
        "itemsSold": sum_amount(SaleItem.objects.filter(sale__created_at__gte=start, sale__created_at__lt=end), "quantity"),

        "operatingExpenses": operating_expenses,

        "operatingProfit": operating_profit,

        "operatingMargin": percentage(
            operating_profit,
            revenue,
        ),

        "inventoryLosses": inventory_losses,

        "adjustedOperatingProfit": (
            adjusted_operating_profit
        ),

        "totalPurchases": total_purchases,

        "supplierPayments": supplier_payments,

        "supplierOutstanding": supplier_outstanding,

        "netMoneyMovement": net_money_movement,

        "paymentBreakdown": list(
            payment_breakdown.values()
        ),

        "expenseBreakdown": expense_breakdown,

        "inventoryLossBreakdown": loss_breakdown,

        "dailySales": daily_sales(
            start_date,
            end_date,
        ),
    }

def build_dashboard():
    today = business_today()

    report = build_financial_report(
        start_date=today,
        end_date=today,
    )

    week_start = today - timedelta(days=6)

    weekly_sales = daily_sales(
        week_start,
        today,
    )

    low_stock = Product.objects.filter(
        is_active=True,

        stock_quantity__lte=F(
            "reorder_level"
        ),
    )

    low_stock_products = [
        {
            "id": product.pk,
            "name": product.name,
            "quantity": product.stock_quantity,
            "reorderLevel": product.reorder_level,
        }
        for product in low_stock.order_by(
            "stock_quantity",
            "name",
            "id",
        )[:5]
    ]

    recent_sales = (
        Sale.objects
        .annotate(
            item_count=Sum(
                "items__quantity",
                default=0,
            ),
        )
        .order_by("-created_at", "-id")[:5]
    )

    recent_sales_data = [
        {
            "id": sale.pk,
            "receiptNumber": sale.receipt_number,
            "employeeName": sale.employee_name,
            "itemCount": int(sale.item_count),
            "paymentMethod": sale.payment_method,
            "total": sale.total,

            "createdAt": timezone.localtime(
                sale.created_at,
                BUSINESS_TIME_ZONE,
            ).isoformat(),
        }
        for sale in recent_sales
    ]

    return {
        "businessDate": today.isoformat(),

        "todaySales": report["salesRevenue"],

        "grossProfit": report["grossProfit"],

        "transactions": report["transactions"],

        "todayExpenses": report["operatingExpenses"],

        "operatingProfit": report["operatingProfit"],

        "inventoryLosses": report["inventoryLosses"],

        "adjustedOperatingProfit": (
            report["adjustedOperatingProfit"]
        ),

        "lowStockCount": low_stock.count(),

        "outOfStockCount": Product.objects.filter(
            is_active=True,
            stock_quantity=0,
        ).count(),

        "lowStockProducts": low_stock_products,

        "weeklySales": [
            {
                "date": row["date"],
                "day": row["day"],
                "sales": row["revenue"],
            }
            for row in weekly_sales
        ],

        "recentSales": recent_sales_data,
    }