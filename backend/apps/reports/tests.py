from datetime import datetime, time, timedelta
from uuid import uuid4

from django.db import connection

from django.test import (
    TestCase,
    TransactionTestCase,
)

from django.utils import timezone

from rest_framework.test import APIClient

from apps.accounts.models import User

from apps.expenses.services import create_expense

from apps.inventory.models import StockMovement
from apps.inventory.services import adjust_stock

from apps.products.services import create_product

from apps.purchases.models import (
    Supplier,
    Purchase,
    PurchasePayment,
)

from apps.purchases.services import (
    receive_purchase,
    record_purchase_payment,
)

from apps.sales.models import Sale
from apps.sales.services import complete_sale

from .services import (
    business_today,
    report_snapshot,
)


def make_product(
    employee,
    name,
    sku,
    stock,
    cost,
    price,
):
    return create_product(
        employee=employee,
        category="Food",
        opening_stock=stock,

        name=name,
        sku=sku,
        barcode="",
        unit="Packet",

        buying_price=cost,
        selling_price=price,
        reorder_level=5,
    )


def timestamp(day, hour=12):
    return datetime.combine(
        day,
        time(hour=hour),
        tzinfo=timezone.get_default_timezone(),
    )


class FinancialReportTests(TestCase):

    @classmethod
    def setUpTestData(cls):
        cls.today = business_today()

        cls.yesterday = (
            cls.today - timedelta(days=1)
        )

        cls.owner = User.objects.create_superuser(
            username="owner",
        )

        cls.manager = User.objects.create_user(
            username="manager01",
            role=User.Role.MANAGER,
        )

        cls.cashier = User.objects.create_user(
            username="cashier01",
            role=User.Role.CASHIER,
        )

        cls.sugar = make_product(
            cls.owner,
            "Sugar 1kg",
            "SUGAR-001",
            50,
            13000,
            16000,
        )

        cls.milk = make_product(
            cls.owner,
            "Milk 500ml",
            "MILK-001",
            24,
            5000,
            6500,
        )

        cls.bread = make_product(
            cls.owner,
            "Bread 400g",
            "BREAD-001",
            20,
            5000,
            6500,
        )

        cls.flour = make_product(
            cls.owner,
            "Maize Flour",
            "FLOUR-001",
            0,
            12000,
            15000,
        )

        # Yesterday: KSh 385 cash sale.
        cls.cash_sale, _ = complete_sale(
            employee=cls.cashier,
            idempotency_key=uuid4(),

            items=[
                {
                    "product_id": cls.sugar.pk,
                    "quantity": 2,
                    "expected_unit_price": 16000,
                },
                {
                    "product_id": cls.milk.pk,
                    "quantity": 1,
                    "expected_unit_price": 6500,
                },
            ],

            payment_method="cash",
            amount_received=50000,
        )

        # Today: KSh 65 M-Pesa sale.
        cls.mpesa_sale, _ = complete_sale(
            employee=cls.cashier,
            idempotency_key=uuid4(),

            items=[
                {
                    "product_id": cls.bread.pk,
                    "quantity": 1,
                    "expected_unit_price": 6500,
                },
            ],

            payment_method="mpesa",
            amount_received=6500,
            payment_confirmed=True,
            payment_reference="REPORTTEST001",
        )

        Sale.objects.filter(
            pk=cls.cash_sale.pk,
        ).update(
            created_at=timestamp(cls.yesterday),
        )

        Sale.objects.filter(
            pk=cls.mpesa_sale.pk,
        ).update(
            created_at=timestamp(cls.today),
        )

        # Yesterday: purchase KSh 2,800,
        # with KSh 1,000 paid initially.
        supplier = Supplier.objects.create(
            name="Test Wholesalers",
        )

        cls.purchase, _ = receive_purchase(
            employee=cls.manager,
            idempotency_key=uuid4(),

            supplier_id=supplier.pk,
            invoice_reference="REPORT-INV-001",

            items=[
                {
                    "product_id": cls.sugar.pk,
                    "quantity": 20,
                    "unit_cost": 14000,
                },
            ],

            amount_paid=100000,
        )

        Purchase.objects.filter(
            pk=cls.purchase.pk,
        ).update(
            created_at=timestamp(cls.yesterday),
        )

        PurchasePayment.objects.filter(
            purchase=cls.purchase,
        ).update(
            created_at=timestamp(cls.yesterday),
        )

        # Today: additional supplier payment of KSh 800.
        payment_key = uuid4()

        record_purchase_payment(
            employee=cls.manager,

            purchase_id=cls.purchase.pk,

            idempotency_key=payment_key,
            amount=80000,
        )

        PurchasePayment.objects.filter(
            purchase=cls.purchase,
            idempotency_key=payment_key,
        ).update(
            created_at=timestamp(cls.today),
        )

        # Yesterday: transport expense of KSh 400.
        create_expense(
            employee=cls.manager,
            idempotency_key=uuid4(),

            category="Transport",
            description="Collecting stock",
            amount=40000,
            expense_date=cls.yesterday,
        )

        # Today: electricity expense of KSh 200.
        create_expense(
            employee=cls.manager,
            idempotency_key=uuid4(),

            category="Electricity",
            description="Electricity tokens",
            amount=20000,
            expense_date=cls.today,
        )

        # Today: two damaged milk packets at KSh 50 each.
        loss = adjust_stock(
            employee=cls.manager,
            product_id=cls.milk.pk,

            movement_type="damage",
            quantity=2,
            notes="Damaged milk packets",
        )

        StockMovement.objects.filter(
            pk=loss.pk,
        ).update(
            created_at=timestamp(cls.today),
        )

        # A stock correction must not count as damage.
        adjust_stock(
            employee=cls.manager,
            product_id=cls.sugar.pk,

            movement_type="adjustment-out",
            quantity=1,
            notes="Stock count correction",
        )

    def setUp(self):
        self.client = APIClient()

        self.client.force_authenticate(
            user=self.owner,
        )

    def report(self, **params):
        return self.client.get(
            "/api/reports/financial/",
            params,
        )

    def test_today_financial_report(self):
        response = self.report(period="today")

        self.assertEqual(
            response.status_code,
            200,
            response.data,
        )

        report = response.data

        self.assertEqual(report["salesRevenue"], 6500)

        self.assertEqual(
            report["costOfGoodsSold"],
            5000,
        )

        self.assertEqual(report["grossProfit"], 1500)

        self.assertEqual(
            report["operatingExpenses"],
            20000,
        )

        self.assertEqual(
            report["operatingProfit"],
            -18500,
        )

        self.assertEqual(
            report["inventoryLosses"],
            10000,
        )

        self.assertEqual(
            report["adjustedOperatingProfit"],
            -28500,
        )

        self.assertEqual(report["totalPurchases"], 0)

        self.assertEqual(
            report["supplierPayments"],
            80000,
        )

        self.assertEqual(
            report["supplierOutstanding"],
            100000,
        )

        self.assertEqual(
            report["netMoneyMovement"],
            -93500,
        )

        self.assertEqual(report["transactions"], 1)

    def test_custom_period_financial_calculations(self):
        response = self.report(
            period="custom",
            startDate=self.yesterday.isoformat(),
            endDate=self.today.isoformat(),
        )

        self.assertEqual(response.status_code, 200)

        report = response.data

        expected = {
            "salesRevenue": 45000,
            "costOfGoodsSold": 36000,
            "grossProfit": 9000,
            "grossMargin": 20.0,
            "transactions": 2,
            "itemsSold": 4,

            "operatingExpenses": 60000,
            "operatingProfit": -51000,

            "inventoryLosses": 10000,
            "adjustedOperatingProfit": -61000,

            "totalPurchases": 280000,
            "supplierPayments": 180000,
            "supplierOutstanding": 100000,

            "netMoneyMovement": -195000,
        }

        for field, value in expected.items():
            with self.subTest(field=field):
                self.assertEqual(
                    report[field],
                    value,
                )

        self.assertEqual(
            report["paymentBreakdown"],
            [
                {
                    "paymentMethod": "cash",
                    "total": 38500,
                    "transactions": 1,
                },
                {
                    "paymentMethod": "mpesa",
                    "total": 6500,
                    "transactions": 1,
                },
            ],
        )

        self.assertEqual(
            report["expenseBreakdown"],
            [
                {
                    "category": "Transport",
                    "amount": 40000,
                    "count": 1,
                },
                {
                    "category": "Electricity",
                    "amount": 20000,
                    "count": 1,
                },
            ],
        )

        self.assertEqual(
            report["inventoryLossBreakdown"],
            [
                {
                    "type": "damage",
                    "amount": 10000,
                    "quantity": 2,
                },
            ],
        )

        self.assertEqual(
            len(report["dailySales"]),
            2,
        )

        self.assertEqual(
            report["dailySales"][0]["revenue"],
            38500,
        )

        self.assertEqual(
            report["dailySales"][1]["revenue"],
            6500,
        )

    def test_historical_supplier_balance(self):
        response = self.report(
            period="custom",
            startDate=self.yesterday.isoformat(),
            endDate=self.yesterday.isoformat(),
        )

        self.assertEqual(response.status_code, 200)

        report = response.data

        self.assertEqual(
            report["supplierOutstanding"],
            180000,
        )

        self.assertEqual(
            report["supplierPayments"],
            100000,
        )

        self.assertEqual(
            report["totalPurchases"],
            280000,
        )

        self.assertEqual(
            report["salesRevenue"],
            38500,
        )

        self.assertEqual(
            report["inventoryLosses"],
            0,
        )

    def test_empty_period_returns_zero_totals(self):
        empty_day = (
            self.today - timedelta(days=3)
        )

        response = self.report(
            period="custom",
            startDate=empty_day.isoformat(),
            endDate=empty_day.isoformat(),
        )

        self.assertEqual(response.status_code, 200)

        report = response.data

        for field in (
            "salesRevenue",
            "costOfGoodsSold",
            "grossProfit",
            "transactions",
            "operatingExpenses",
            "operatingProfit",
            "inventoryLosses",
            "adjustedOperatingProfit",
            "totalPurchases",
            "supplierPayments",
            "supplierOutstanding",
            "netMoneyMovement",
        ):
            self.assertEqual(report[field], 0)

        self.assertIsNone(report["grossMargin"])
        self.assertIsNone(report["operatingMargin"])

        self.assertEqual(
            report["dailySales"][0]["revenue"],
            0,
        )

    def test_nairobi_midnight_boundary(self):
        midnight = timestamp(
            self.today,
            hour=0,
        )

        Sale.objects.filter(
            pk=self.cash_sale.pk,
        ).update(
            created_at=(
                midnight - timedelta(microseconds=1)
            ),
        )

        Sale.objects.filter(
            pk=self.mpesa_sale.pk,
        ).update(
            created_at=midnight,
        )

        response = self.report(period="today")

        self.assertEqual(response.status_code, 200)

        self.assertEqual(
            response.data["salesRevenue"],
            6500,
        )

        self.assertEqual(
            response.data["transactions"],
            1,
        )

    def test_invalid_date_ranges_are_rejected(self):
        tomorrow = self.today + timedelta(days=1)

        too_old = self.today - timedelta(days=366)

        invalid_requests = [
            {"period": "invalid"},

            {"period": "custom"},

            {
                "period": "custom",
                "startDate": self.today.isoformat(),
                "endDate": self.yesterday.isoformat(),
            },

            {
                "period": "custom",
                "startDate": self.today.isoformat(),
                "endDate": tomorrow.isoformat(),
            },

            {
                "period": "custom",
                "startDate": too_old.isoformat(),
                "endDate": self.today.isoformat(),
            },

            {
                "period": "today",
                "startDate": self.yesterday.isoformat(),
            },
        ]

        for params in invalid_requests:
            with self.subTest(params=params):
                response = self.report(**params)

                self.assertEqual(
                    response.status_code,
                    400,
                )

    def test_standard_reporting_periods(self):
        response = self.report()

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["period"], "today")

        response = self.report(period="last7")

        self.assertEqual(response.status_code, 200)

        self.assertEqual(
            response.data["startDate"],
            (
                self.today - timedelta(days=6)
            ).isoformat(),
        )

        self.assertEqual(
            len(response.data["dailySales"]),
            7,
        )

        self.assertEqual(
            response.data["salesRevenue"],
            45000,
        )

        response = self.report(period="month")

        self.assertEqual(response.status_code, 200)

        self.assertEqual(
            response.data["startDate"],
            self.today.replace(day=1).isoformat(),
        )

        self.assertEqual(
            response.data["endDate"],
            self.today.isoformat(),
        )

    def test_dashboard_statistics_and_charts(self):
        response = self.client.get(
            "/api/reports/dashboard/",
        )

        self.assertEqual(response.status_code, 200)

        dashboard = response.data

        self.assertEqual(dashboard["todaySales"], 6500)

        self.assertEqual(dashboard["grossProfit"], 1500)

        self.assertEqual(dashboard["todayExpenses"], 20000)

        self.assertEqual(dashboard["operatingProfit"], -18500)

        self.assertEqual(dashboard["inventoryLosses"], 10000)

        self.assertEqual(
            dashboard["adjustedOperatingProfit"],
            -28500,
        )

        self.assertEqual(
            dashboard["transactions"],
            1,
        )

        self.assertEqual(
            dashboard["lowStockCount"],
            1,
        )

        self.assertEqual(
            dashboard["outOfStockCount"],
            1,
        )

        self.assertEqual(
            dashboard["lowStockProducts"][0]["id"],
            self.flour.pk,
        )

        self.assertEqual(
            len(dashboard["weeklySales"]),
            7,
        )

        self.assertEqual(
            sum(
                day["sales"]
                for day in dashboard["weeklySales"]
            ),
            45000,
        )

        self.assertEqual(
            dashboard["recentSales"][0]["id"],
            self.mpesa_sale.pk,
        )

        self.assertEqual(
            dashboard["recentSales"][1]["itemCount"],
            3,
        )

    def test_financial_reports_are_owner_only(self):
        for user in (
            self.manager,
            self.cashier,
            None,
        ):
            with self.subTest(user=user):
                self.client.force_authenticate(user=user)

                for url in (
                    "/api/reports/financial/",
                    "/api/reports/dashboard/",
                ):
                    response = self.client.get(url)

                    self.assertEqual(
                        response.status_code,
                        403,
                    )


class ReportSnapshotTests(TransactionTestCase):

    def test_report_uses_read_only_repeatable_read(self):
        with report_snapshot():
            with connection.cursor() as cursor:
                cursor.execute(
                    "SHOW transaction_isolation"
                )

                isolation = cursor.fetchone()[0]

                cursor.execute(
                    "SHOW transaction_read_only"
                )

                read_only = cursor.fetchone()[0]

            self.assertEqual(
                isolation,
                "repeatable read",
            )

            self.assertEqual(
                read_only,
                "on",
            )