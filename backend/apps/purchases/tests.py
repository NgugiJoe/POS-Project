from concurrent.futures import ThreadPoolExecutor
from threading import Barrier
from unittest.mock import patch
from uuid import uuid4

from django.db import (
    IntegrityError,
    connections,
    transaction,
)

from django.test import (
    TestCase,
    TransactionTestCase,
)

from rest_framework.test import APIClient

from apps.accounts.models import User

from apps.products.models import Product, MAX_STOCK
from apps.products.services import create_product

from apps.inventory.models import StockMovement

from apps.sales.models import Sale

from .models import (
    Supplier,
    Purchase,
    PurchaseItem,
    PurchasePayment,
)

from .services import (
    calculate_weighted_average,
    receive_purchase,
)


def make_product(
    employee,
    *,
    name="Sugar 1kg",
    sku="SUGAR-001",
    stock=48,
    buying_price=13000,
    selling_price=16000,
):
    return create_product(
        employee=employee,
        category="Food",
        opening_stock=stock,

        name=name,
        sku=sku,
        barcode="",
        unit="Packet",

        buying_price=buying_price,
        selling_price=selling_price,
        reorder_level=5,
    )


class SupplierTests(TestCase):

    @classmethod
    def setUpTestData(cls):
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

    def setUp(self):
        self.client = APIClient()

        self.client.force_authenticate(
            user=self.manager,
        )

    def test_manager_can_create_and_edit_supplier(self):
        response = self.client.post(
            "/api/suppliers/",
            {
                "name": "General Wholesalers",
                "phone": "0700000000",
            },
            format="json",
        )

        self.assertEqual(response.status_code, 201)

        supplier_id = response.data["id"]

        response = self.client.patch(
            f"/api/suppliers/{supplier_id}/",
            {"phone": "0711111111"},
            format="json",
        )

        self.assertEqual(response.status_code, 200)

        supplier = Supplier.objects.get(
            pk=supplier_id,
        )

        self.assertEqual(
            supplier.phone,
            "0711111111",
        )

        response = self.client.get(
            f"/api/suppliers/{supplier_id}/",
        )

        self.assertEqual(response.status_code, 200)

        response = self.client.get(
            "/api/suppliers/",
            {"search": "wholesalers"},
        )

        self.assertEqual(len(response.data), 1)

    def test_duplicate_supplier_name_is_rejected(self):
        Supplier.objects.create(
            name="General Wholesalers",
        )

        response = self.client.post(
            "/api/suppliers/",
            {"name": "general wholesalers"},
            format="json",
        )

        self.assertEqual(response.status_code, 400)
        self.assertIn("name", response.data)
        self.assertEqual(Supplier.objects.count(), 1)

    def test_cashier_cannot_manage_suppliers(self):
        supplier = Supplier.objects.create(
            name="General Wholesalers",
        )

        self.client.force_authenticate(
            user=self.cashier,
        )

        response = self.client.get("/api/suppliers/")
        self.assertEqual(response.status_code, 403)

        response = self.client.post(
            "/api/suppliers/",
            {"name": "Unauthorized Supplier"},
            format="json",
        )

        self.assertEqual(response.status_code, 403)

        response = self.client.patch(
            f"/api/suppliers/{supplier.pk}/",
            {"name": "Unauthorized Change"},
            format="json",
        )

        self.assertEqual(response.status_code, 403)


class PurchaseTests(TestCase):

    @classmethod
    def setUpTestData(cls):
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

        cls.supplier = Supplier.objects.create(
            name="General Wholesalers",
        )

        cls.sugar = make_product(cls.owner)

        cls.milk = make_product(
            cls.owner,
            name="Milk 500ml",
            sku="MILK-001",
            stock=23,
            buying_price=5000,
            selling_price=6500,
        )

    def setUp(self):
        self.client = APIClient()

        self.client.force_authenticate(
            user=self.manager,
        )

    def payload(self, **overrides):
        data = {
            "idempotencyKey": str(uuid4()),
            "supplierId": self.supplier.pk,
            "invoiceReference": "INV-001",

            "items": [
                {
                    "productId": self.sugar.pk,
                    "quantity": 20,
                    "unitCost": 14000,
                },
            ],

            "amountPaid": 100000,
        }

        data.update(overrides)

        return data

    def purchase(self, **overrides):
        return self.client.post(
            "/api/purchases/",
            self.payload(**overrides),
            format="json",
        )

    def payment(self, purchase_id, amount, key=None):
        return self.client.post(
            f"/api/purchases/{purchase_id}/payments/",
            {
                "idempotencyKey": str(key or uuid4()),
                "amount": amount,
            },
            format="json",
        )

    def assert_original_stock(self):
        self.sugar.refresh_from_db()
        self.milk.refresh_from_db()

        self.assertEqual(self.sugar.stock_quantity, 48)
        self.assertEqual(self.sugar.buying_price, 13000)

        self.assertEqual(self.milk.stock_quantity, 23)
        self.assertEqual(self.milk.buying_price, 5000)

        self.assertEqual(Purchase.objects.count(), 0)
        self.assertEqual(PurchaseItem.objects.count(), 0)
        self.assertEqual(PurchasePayment.objects.count(), 0)

        self.assertEqual(
            StockMovement.objects.filter(
                movement_type="purchase",
            ).count(),
            0,
        )

    def test_purchase_updates_stock_and_weighted_cost(self):
        response = self.purchase(
            items=[
                {
                    "productId": self.sugar.pk,
                    "quantity": 20,
                    "unitCost": 14000,
                },
                {
                    "productId": self.milk.pk,
                    "quantity": 10,
                    "unitCost": 5500,
                },
            ],
        )

        self.assertEqual(
            response.status_code,
            201,
            response.data,
        )

        self.assertEqual(response.data["total"], 335000)

        self.assertEqual(
            response.data["amountPaid"],
            100000,
        )

        self.assertEqual(
            response.data["outstanding"],
            235000,
        )

        self.assertEqual(
            response.data["status"],
            "Partially Paid",
        )

        self.sugar.refresh_from_db()
        self.milk.refresh_from_db()

        self.assertEqual(self.sugar.stock_quantity, 68)
        self.assertEqual(self.sugar.buying_price, 13294)
        self.assertEqual(self.sugar.selling_price, 16000)

        self.assertEqual(self.milk.stock_quantity, 33)
        self.assertEqual(self.milk.buying_price, 5152)
        self.assertEqual(self.milk.selling_price, 6500)

        purchase = Purchase.objects.get(
            pk=response.data["id"],
        )

        self.assertEqual(purchase.employee, self.manager)

        self.assertEqual(purchase.items.count(), 2)
        self.assertEqual(purchase.payments.count(), 1)

        for item in purchase.items.all():
            movement = item.stock_movement

            self.assertEqual(
                movement.movement_type,
                "purchase",
            )

            self.assertEqual(
                movement.product_id,
                item.product_id,
            )

            self.assertEqual(
                movement.quantity,
                item.quantity,
            )

            self.assertEqual(
                movement.unit_cost,
                item.unit_cost,
            )

            self.assertEqual(
                movement.employee,
                self.manager,
            )

    def test_credit_and_fully_paid_purchases(self):
        credit = self.purchase(amountPaid=0)

        self.assertEqual(credit.status_code, 201)
        self.assertEqual(credit.data["status"], "Unpaid")
        self.assertEqual(credit.data["outstanding"], 280000)
        self.assertEqual(credit.data["payments"], [])

        paid = self.purchase(
            invoiceReference="INV-002",
            amountPaid=280000,
        )

        self.assertEqual(paid.status_code, 201)
        self.assertEqual(paid.data["status"], "Paid")
        self.assertEqual(paid.data["outstanding"], 0)

    def test_initial_overpayment_is_rejected(self):
        response = self.purchase(
            amountPaid=280001,
        )

        self.assertEqual(response.status_code, 400)

        self.assert_original_stock()

    def test_invalid_purchase_items_are_rejected(self):
        invalid_items = [
            [],
            [
                {
                    "productId": self.sugar.pk,
                    "quantity": 0,
                    "unitCost": 14000,
                },
            ],
            [
                {
                    "productId": self.sugar.pk,
                    "quantity": 1,
                    "unitCost": 0,
                },
            ],
            [
                {
                    "productId": 999999999,
                    "quantity": 1,
                    "unitCost": 14000,
                },
            ],
            [
                {
                    "productId": self.sugar.pk,
                    "quantity": MAX_STOCK,
                    "unitCost": 14000,
                },
            ],
        ]

        duplicate_item = {
            "productId": self.sugar.pk,
            "quantity": 1,
            "unitCost": 14000,
        }

        invalid_items.append([
            duplicate_item,
            duplicate_item.copy(),
        ])

        for items in invalid_items:
            with self.subTest(items=items):
                response = self.purchase(items=items)

                self.assertEqual(
                    response.status_code,
                    400,
                )

        response = self.purchase(total=1)
        self.assertEqual(response.status_code, 400)

        self.assert_original_stock()

        Product.objects.filter(
            pk=self.sugar.pk,
        ).update(is_active=False)

        response = self.purchase()

        self.assertEqual(response.status_code, 400)

        self.assert_original_stock()

    def test_duplicate_invoice_is_rejected_per_supplier(self):
        first = self.purchase()

        self.assertEqual(first.status_code, 201)

        second = self.purchase(
            invoiceReference="inv-001",
        )

        self.assertEqual(second.status_code, 409)

        self.sugar.refresh_from_db()

        self.assertEqual(self.sugar.stock_quantity, 68)
        self.assertEqual(Purchase.objects.count(), 1)

        other_supplier = Supplier.objects.create(
            name="Another Wholesaler",
        )

        third = self.purchase(
            supplierId=other_supplier.pk,
            invoiceReference="INV-001",
        )

        self.assertEqual(third.status_code, 201)
        self.assertEqual(Purchase.objects.count(), 2)

    def test_purchase_retry_and_changed_request(self):
        payload = self.payload()

        first = self.client.post(
            "/api/purchases/",
            payload,
            format="json",
        )

        second = self.client.post(
            "/api/purchases/",
            payload,
            format="json",
        )

        self.assertEqual(first.status_code, 201)
        self.assertEqual(second.status_code, 200)

        self.assertEqual(
            first.data["id"],
            second.data["id"],
        )

        payload["items"][0]["quantity"] = 21

        conflict = self.client.post(
            "/api/purchases/",
            payload,
            format="json",
        )

        self.assertEqual(conflict.status_code, 409)

        self.sugar.refresh_from_db()

        self.assertEqual(self.sugar.stock_quantity, 68)
        self.assertEqual(Purchase.objects.count(), 1)
        self.assertEqual(PurchasePayment.objects.count(), 1)

    def test_subsequent_payments_and_retry(self):
        created = self.purchase()

        self.assertEqual(created.status_code, 201)

        purchase_id = created.data["id"]

        key = uuid4()

        first = self.payment(
            purchase_id,
            80000,
            key,
        )

        self.assertEqual(first.status_code, 201)

        self.assertEqual(
            first.data["outstanding"],
            100000,
        )

        retry = self.payment(
            purchase_id,
            80000,
            key,
        )

        self.assertEqual(retry.status_code, 200)

        self.assertEqual(
            retry.data["outstanding"],
            100000,
        )

        final = self.payment(
            purchase_id,
            100000,
        )

        self.assertEqual(final.status_code, 201)
        self.assertEqual(final.data["status"], "Paid")
        self.assertEqual(final.data["outstanding"], 0)

        self.assertEqual(
            PurchasePayment.objects.count(),
            3,
        )

        self.sugar.refresh_from_db()

        self.assertEqual(self.sugar.stock_quantity, 68)
        self.assertEqual(self.sugar.buying_price, 13294)

        self.assertEqual(
            StockMovement.objects.filter(
                movement_type="purchase",
            ).count(),
            1,
        )

    def test_payment_overpayment_and_key_conflict(self):
        created = self.purchase()

        self.assertEqual(created.status_code, 201)

        purchase_id = created.data["id"]

        overpayment = self.payment(
            purchase_id,
            180001,
        )

        self.assertEqual(overpayment.status_code, 400)

        key = uuid4()

        paid = self.payment(
            purchase_id,
            80000,
            key,
        )

        self.assertEqual(paid.status_code, 201)

        conflict = self.payment(
            purchase_id,
            90000,
            key,
        )

        self.assertEqual(conflict.status_code, 409)

        self.assertEqual(PurchasePayment.objects.count(), 2)

    def test_purchase_rolls_back_if_payment_save_fails(self):
        with patch(
            "apps.purchases.services.PurchasePayment.objects.create",
            side_effect=RuntimeError("Simulated failure"),
        ):
            with self.assertRaises(RuntimeError):
                self.purchase()

        self.assert_original_stock()

    def test_summary_and_history_filters(self):
        first = self.purchase(
            items=[
                {
                    "productId": self.sugar.pk,
                    "quantity": 20,
                    "unitCost": 14000,
                },
                {
                    "productId": self.milk.pk,
                    "quantity": 10,
                    "unitCost": 5500,
                },
            ],
        )

        self.assertEqual(first.status_code, 201)

        payment = self.payment(
            first.data["id"],
            80000,
        )

        self.assertEqual(payment.status_code, 201)

        second = self.purchase(
            invoiceReference="INV-002",
            items=[
                {
                    "productId": self.sugar.pk,
                    "quantity": 1,
                    "unitCost": 14000,
                },
            ],
            amountPaid=14000,
        )

        self.assertEqual(second.status_code, 201)

        response = self.client.get(
            "/api/purchases/summary/",
        )

        self.assertEqual(response.status_code, 200)

        self.assertEqual(
            response.data,
            {
                "totalPurchases": 349000,
                "totalPaid": 194000,
                "outstanding": 155000,
            },
        )

        response = self.client.get(
            "/api/purchases/",
            {
                "search": "milk",
                "paymentStatus": "outstanding",
            },
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["count"], 1)

        self.assertEqual(
            response.data["results"][0]["id"],
            first.data["id"],
        )

        response = self.client.get(
            "/api/purchases/",
            {"paymentStatus": "paid"},
        )

        self.assertEqual(response.data["count"], 1)

        self.assertEqual(
            response.data["results"][0]["id"],
            second.data["id"],
        )

    def test_cashier_cannot_access_purchases(self):
        created = self.purchase()

        self.assertEqual(created.status_code, 201)

        purchase_id = created.data["id"]

        self.client.force_authenticate(
            user=self.cashier,
        )

        for url in (
            "/api/purchases/",
            "/api/purchases/summary/",
            f"/api/purchases/{purchase_id}/",
        ):
            response = self.client.get(url)

            self.assertEqual(response.status_code, 403)

        response = self.purchase(
            invoiceReference="UNAUTHORIZED",
        )

        self.assertEqual(response.status_code, 403)

        response = self.payment(
            purchase_id,
            10000,
        )

        self.assertEqual(response.status_code, 403)

        anonymous = APIClient()

        response = anonymous.get("/api/purchases/")

        self.assertEqual(response.status_code, 403)

    def test_purchase_preserves_historical_sale_costs(self):
        def sell_one():
            return self.client.post(
                "/api/sales/checkout/",
                {
                    "idempotencyKey": str(uuid4()),

                    "items": [
                        {
                            "productId": self.sugar.pk,
                            "quantity": 1,
                            "expectedUnitPrice": 16000,
                        },
                    ],

                    "paymentMethod": "cash",
                    "amountReceived": 16000,
                },
                format="json",
            )

        first_sale = sell_one()

        self.assertEqual(first_sale.status_code, 201)

        purchase = self.purchase()

        self.assertEqual(purchase.status_code, 201)

        self.sugar.refresh_from_db()

        self.assertEqual(self.sugar.stock_quantity, 67)
        self.assertEqual(self.sugar.buying_price, 13299)

        second_sale = sell_one()

        self.assertEqual(second_sale.status_code, 201)

        old = Sale.objects.get(
            pk=first_sale.data["id"],
        )

        new = Sale.objects.get(
            pk=second_sale.data["id"],
        )

        self.assertEqual(old.cost_total, 13000)
        self.assertEqual(new.cost_total, 13299)

        self.assertEqual(
            old.items.get().unit_cost,
            13000,
        )

    def test_database_rejects_invalid_purchase_subtotal(self):
        response = self.purchase()

        self.assertEqual(response.status_code, 201)

        item = PurchaseItem.objects.get(
            purchase_id=response.data["id"],
        )

        with self.assertRaises(IntegrityError):
            with transaction.atomic():
                PurchaseItem.objects.filter(
                    pk=item.pk,
                ).update(subtotal=1)

        item.refresh_from_db()

        self.assertEqual(
            item.subtotal,
            item.quantity * item.unit_cost,
        )

    def test_purchase_requires_csrf(self):
        client = APIClient(
            enforce_csrf_checks=True,
        )

        client.force_login(self.manager)

        payload = self.payload()

        response = client.post(
            "/api/purchases/",
            payload,
            format="json",
        )

        self.assertEqual(response.status_code, 403)

        self.assert_original_stock()

        token = client.get(
            "/api/auth/csrf/",
        ).json()["csrfToken"]

        response = client.post(
            "/api/purchases/",
            payload,
            format="json",
            HTTP_X_CSRFTOKEN=token,
        )

        self.assertEqual(response.status_code, 201)

    def test_weighted_average_cost_calculation(self):
        cases = [
            # Existing stock and a new purchase.
            (48, 13000, 20, 14000, 13294),

            # No existing stock.
            (0, 13000, 20, 14000, 14000),

            # Exact half-cent rounding.
            (1, 100, 1, 101, 101),
        ]

        for old_qty, old_cost, qty, cost, expected in cases:
            with self.subTest(
                old_qty=old_qty,
                old_cost=old_cost,
                qty=qty,
                cost=cost,
            ):
                result = calculate_weighted_average(
                    current_quantity=old_qty,
                    current_cost=old_cost,
                    received_quantity=qty,
                    received_cost=cost,
                )

                self.assertEqual(result, expected)


class ConcurrentPurchaseTests(TransactionTestCase):

    def setUp(self):
        self.owner = User.objects.create_superuser(
            username="owner",
        )

        self.manager_a = User.objects.create_user(
            username="manager01",
            role=User.Role.MANAGER,
        )

        self.manager_b = User.objects.create_user(
            username="manager02",
            role=User.Role.MANAGER,
        )

        self.supplier = Supplier.objects.create(
            name="General Wholesalers",
        )

        self.product = make_product(self.owner)

    def run_competing_requests(
        self,
        *,
        employee_ids,
        url,
        payloads,
    ):
        barrier = Barrier(2)

        def submit(employee_id, payload):
            try:
                employee = User.objects.get(
                    pk=employee_id,
                )

                client = APIClient()

                client.force_authenticate(
                    user=employee,
                )

                barrier.wait(timeout=10)

                response = client.post(
                    url,
                    payload,
                    format="json",
                )

                return (
                    response.status_code,
                    response.json(),
                )

            finally:
                connections.close_all()

        with ThreadPoolExecutor(max_workers=2) as executor:
            first = executor.submit(
                submit,
                employee_ids[0],
                payloads[0],
            )

            second = executor.submit(
                submit,
                employee_ids[1],
                payloads[1],
            )

            return [
                first.result(timeout=30),
                second.result(timeout=30),
            ]

    def test_simultaneous_duplicate_purchase_is_saved_once(self):
        payload = {
            "idempotencyKey": str(uuid4()),
            "supplierId": self.supplier.pk,
            "invoiceReference": "INV-CONCURRENT",

            "items": [
                {
                    "productId": self.product.pk,
                    "quantity": 20,
                    "unitCost": 14000,
                },
            ],

            "amountPaid": 100000,
        }

        results = self.run_competing_requests(
            employee_ids=[
                self.manager_a.pk,
                self.manager_a.pk,
            ],

            url="/api/purchases/",

            payloads=[
                payload,
                payload,
            ],
        )

        self.assertCountEqual(
            [result[0] for result in results],
            [201, 200],
        )

        self.assertEqual(
            results[0][1]["id"],
            results[1][1]["id"],
        )

        self.product.refresh_from_db()

        self.assertEqual(self.product.stock_quantity, 68)
        self.assertEqual(self.product.buying_price, 13294)

        self.assertEqual(Purchase.objects.count(), 1)
        self.assertEqual(PurchaseItem.objects.count(), 1)
        self.assertEqual(PurchasePayment.objects.count(), 1)

        self.assertEqual(
            StockMovement.objects.filter(
                movement_type="purchase",
            ).count(),
            1,
        )

    def test_simultaneous_payments_cannot_overpay(self):
        purchase, _ = receive_purchase(
            employee=self.owner,
            idempotency_key=uuid4(),

            supplier_id=self.supplier.pk,
            invoice_reference="INV-PAYMENTS",

            items=[
                {
                    "product_id": self.product.pk,
                    "quantity": 20,
                    "unit_cost": 14000,
                },
            ],

            amount_paid=100000,
        )

        # Total: KSh 2,800.
        # Already paid: KSh 1,000.
        # Outstanding: KSh 1,800.

        results = self.run_competing_requests(
            employee_ids=[
                self.manager_a.pk,
                self.manager_b.pk,
            ],

            url=(
                f"/api/purchases/"
                f"{purchase.pk}/payments/"
            ),

            payloads=[
                {
                    "idempotencyKey": str(uuid4()),
                    "amount": 150000,
                },
                {
                    "idempotencyKey": str(uuid4()),
                    "amount": 150000,
                },
            ],
        )

        self.assertCountEqual(
            [result[0] for result in results],
            [201, 400],
        )

        payments = purchase.payments.all()

        self.assertEqual(payments.count(), 2)

        paid = sum(
            payment.amount
            for payment in payments
        )

        self.assertEqual(paid, 250000)

        self.assertEqual(
            purchase.total - paid,
            30000,
        )

        self.product.refresh_from_db()

        self.assertEqual(self.product.stock_quantity, 68)