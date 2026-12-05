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
from apps.core.models import BusinessSettings
from apps.products.models import Product
from apps.products.services import create_product
from apps.inventory.models import StockMovement

from .models import Sale, SaleItem


def make_product(
    employee,
    *,
    name,
    sku,
    stock,
    buying_price,
    selling_price,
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


class CheckoutTests(TestCase):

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

        cls.sugar = make_product(
            cls.owner,
            name="Sugar 1kg",
            sku="SUGAR-001",
            stock=50,
            buying_price=13000,
            selling_price=16000,
        )

        cls.milk = make_product(
            cls.owner,
            name="Milk 500ml",
            sku="MILK-001",
            stock=24,
            buying_price=5000,
            selling_price=6500,
        )

    def setUp(self):
        self.client = APIClient()

        self.client.force_authenticate(
            user=self.cashier,
        )

    def payload(self, **overrides):
        data = {
            "idempotencyKey": str(uuid4()),

            "items": [
                {
                    "productId": self.sugar.pk,
                    "quantity": 2,
                    "expectedUnitPrice": 16000,
                },
                {
                    "productId": self.milk.pk,
                    "quantity": 1,
                    "expectedUnitPrice": 6500,
                },
            ],

            "paymentMethod": "cash",
            "amountReceived": 50000,
            "paymentReference": "",
        }

        data.update(overrides)

        return data

    def checkout(self, payload):
        return self.client.post(
            "/api/sales/checkout/",
            payload,
            format="json",
        )

    def assert_original_stock(self):
        self.sugar.refresh_from_db()
        self.milk.refresh_from_db()

        self.assertEqual(self.sugar.stock_quantity, 50)
        self.assertEqual(self.milk.stock_quantity, 24)

        self.assertEqual(Sale.objects.count(), 0)
        self.assertEqual(SaleItem.objects.count(), 0)

        self.assertEqual(
            StockMovement.objects.filter(
                movement_type="sale",
            ).count(),
            0,
        )

    def test_cash_checkout(self):
        response = self.checkout(self.payload())

        self.assertEqual(
            response.status_code,
            201,
            response.data,
        )

        self.assertEqual(response.data["total"], 38500)
        self.assertEqual(response.data["change"], 11500)

        self.assertEqual(
            response.data["employeeId"],
            self.cashier.pk,
        )

        self.assertNotIn("costTotal", response.data)

        for item in response.data["items"]:
            self.assertNotIn("unitCost", item)

        sale = Sale.objects.get(
            pk=response.data["id"],
        )

        self.assertEqual(sale.total, 38500)
        self.assertEqual(sale.cost_total, 31000)
        self.assertEqual(sale.gross_profit, 7500)

        self.sugar.refresh_from_db()
        self.milk.refresh_from_db()

        self.assertEqual(self.sugar.stock_quantity, 48)
        self.assertEqual(self.milk.stock_quantity, 23)

        self.assertEqual(sale.items.count(), 2)

        for item in sale.items.all():
            self.assertEqual(
                item.stock_movement.movement_type,
                "sale",
            )

            self.assertEqual(
                item.stock_movement.employee_id,
                self.cashier.pk,
            )

            self.assertEqual(
                item.stock_movement.product_id,
                item.product_id,
            )

            self.assertEqual(
                item.stock_movement.quantity,
                item.quantity,
            )

    def test_insufficient_cash_is_rejected(self):
        response = self.checkout(
            self.payload(amountReceived=30000),
        )

        self.assertEqual(response.status_code, 400)

        self.assert_original_stock()

    def test_mpesa_checkout(self):
        response = self.checkout(
            self.payload(
                paymentMethod="mpesa",
                amountReceived=38500,
                paymentConfirmed=True,
                paymentReference="testmpesa001",
            ),
        )

        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.data["change"], 0)

        self.assertEqual(
            response.data["paymentReference"],
            "TESTMPESA001",
        )

    def test_invalid_mpesa_payment_is_rejected(self):
        for confirmed, amount in (
            (False, 38500),
            (True, 38000),
            (True, 40000),
        ):
            with self.subTest(
                confirmed=confirmed,
                amount=amount,
            ):
                response = self.checkout(
                    self.payload(
                        paymentMethod="mpesa",
                        paymentConfirmed=confirmed,
                        amountReceived=amount,
                    ),
                )

                self.assertEqual(
                    response.status_code,
                    400,
                )

        self.assert_original_stock()

    def test_duplicate_mpesa_reference_is_rejected(self):
        payload = self.payload(
            paymentMethod="mpesa",
            amountReceived=38500,
            paymentConfirmed=True,
            paymentReference="TESTMPESA002",
        )

        first = self.checkout(payload)

        self.assertEqual(first.status_code, 201)

        # New checkout key but reused payment reference.
        payload["idempotencyKey"] = str(uuid4())

        second = self.checkout(payload)

        self.assertEqual(second.status_code, 409)

        self.assertEqual(Sale.objects.count(), 1)

        self.sugar.refresh_from_db()
        self.milk.refresh_from_db()

        self.assertEqual(self.sugar.stock_quantity, 48)
        self.assertEqual(self.milk.stock_quantity, 23)

    def test_changed_price_is_rejected(self):
        Product.objects.filter(
            pk=self.sugar.pk,
        ).update(selling_price=17000)

        response = self.checkout(self.payload())

        self.assertEqual(response.status_code, 409)

        self.assert_original_stock()

    def test_insufficient_stock_rejects_entire_sale(self):
        payload = self.payload()

        payload["items"][1]["quantity"] = 25

        response = self.checkout(payload)

        self.assertEqual(response.status_code, 400)

        self.assert_original_stock()

    def test_invalid_cart_and_extra_fields_are_rejected(self):
        for overrides in (
            {"items": []},
            {"total": 1},
            {"employeeId": self.owner.pk},
        ):
            with self.subTest(overrides=overrides):
                response = self.checkout(
                    self.payload(**overrides),
                )

                self.assertEqual(
                    response.status_code,
                    400,
                )

        payload = self.payload()

        payload["items"].append(
            payload["items"][0].copy(),
        )

        response = self.checkout(payload)

        self.assertEqual(response.status_code, 400)

        payload = self.payload()
        payload["items"][0]["quantity"] = -1

        response = self.checkout(payload)

        self.assertEqual(response.status_code, 400)

        self.assert_original_stock()

    def test_inactive_and_missing_products_are_rejected(self):
        Product.objects.filter(
            pk=self.sugar.pk,
        ).update(is_active=False)

        response = self.checkout(self.payload())

        self.assertEqual(response.status_code, 400)

        payload = self.payload()

        payload["items"][0]["productId"] = 999999999

        response = self.checkout(payload)

        self.assertEqual(response.status_code, 400)

        self.assert_original_stock()

    def test_checkout_retry_does_not_deduct_stock_again(self):
        payload = self.payload(
            items=[
                {
                    "productId": self.sugar.pk,
                    "quantity": 50,
                    "expectedUnitPrice": 16000,
                },
            ],
            amountReceived=800000,
        )

        first = self.checkout(payload)

        self.assertEqual(first.status_code, 201)

        # Stock is now zero, but replay must succeed.
        second = self.checkout(payload)

        self.assertEqual(second.status_code, 200)

        self.assertEqual(
            first.data,
            second.data,
        )

        self.sugar.refresh_from_db()

        self.assertEqual(self.sugar.stock_quantity, 0)
        self.assertEqual(Sale.objects.count(), 1)
        self.assertEqual(SaleItem.objects.count(), 1)

        self.assertEqual(
            StockMovement.objects.filter(
                movement_type="sale",
            ).count(),
            1,
        )

    def test_checkout_key_cannot_be_reused_for_different_sale(self):
        payload = self.payload()

        first = self.checkout(payload)

        self.assertEqual(first.status_code, 201)

        payload["amountReceived"] = 60000

        second = self.checkout(payload)

        self.assertEqual(second.status_code, 409)

        self.assertEqual(Sale.objects.count(), 1)

        self.sugar.refresh_from_db()

        self.assertEqual(self.sugar.stock_quantity, 48)

    def test_cashier_receipt_permissions(self):
        first = self.checkout(self.payload())

        self.assertEqual(first.status_code, 201)

        sale_id = first.data["id"]

        response = self.client.get("/api/sales/")

        self.assertEqual(response.status_code, 403)

        response = self.client.get(
            f"/api/sales/{sale_id}/",
        )

        self.assertEqual(response.status_code, 403)

        response = self.client.get(
            f"/api/sales/{sale_id}/receipt/",
        )

        self.assertEqual(response.status_code, 200)

        self.assertNotIn("costTotal", response.data)

        self.client.force_authenticate(
            user=self.owner,
        )

        other_sale = self.checkout(self.payload())

        self.assertEqual(other_sale.status_code, 201)

        self.client.force_authenticate(
            user=self.cashier,
        )

        response = self.client.get(
            f"/api/sales/{other_sale.data['id']}/receipt/",
        )

        self.assertEqual(response.status_code, 404)

    def test_manager_can_view_sales_history(self):
        completed = self.checkout(self.payload())

        self.assertEqual(completed.status_code, 201)

        self.client.force_authenticate(
            user=self.manager,
        )

        response = self.client.get(
            "/api/sales/",
            {
                "search": completed.data["receiptNumber"],
                "paymentMethod": "cash",
            },
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["count"], 1)

        sale = response.data["results"][0]

        self.assertEqual(sale["costTotal"], 31000)

        self.assertIn("unitCost", sale["items"][0])

        response = self.client.get(
            f"/api/sales/{completed.data['id']}/",
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["total"], 38500)

    def test_receipt_preserves_historical_information(self):
        settings, _ = (
            BusinessSettings.objects.get_or_create(pk=1)
        )

        settings.business_name = "Original Shop"
        settings.save()

        response = self.checkout(self.payload())

        self.assertEqual(response.status_code, 201)

        sale_id = response.data["id"]

        # Simulate later catalogue and settings changes.
        Product.objects.filter(
            pk=self.sugar.pk,
        ).update(
            name="Renamed Sugar",
            selling_price=18000,
            buying_price=15000,
        )

        settings.business_name = "Renamed Shop"
        settings.save()

        self.client.force_authenticate(
            user=self.owner,
        )

        response = self.client.get(
            f"/api/sales/{sale_id}/",
        )

        self.assertEqual(response.status_code, 200)

        sale = response.data

        sugar = next(
            item
            for item in sale["items"]
            if item["productId"] == self.sugar.pk
        )

        self.assertEqual(sugar["productName"], "Sugar 1kg")
        self.assertEqual(sugar["unitPrice"], 16000)
        self.assertEqual(sugar["unitCost"], 13000)

        self.assertEqual(sale["costTotal"], 31000)

        self.assertEqual(
            sale["businessSettings"]["businessName"],
            "Original Shop",
        )

    def test_checkout_rolls_back_when_item_save_fails(self):
        with patch(
            "apps.sales.services.SaleItem.objects.bulk_create",
            side_effect=RuntimeError("Simulated failure"),
        ):
            with self.assertRaises(RuntimeError):
                self.checkout(self.payload())

        self.assert_original_stock()

    def test_unauthenticated_checkout_is_rejected(self):
        client = APIClient()

        response = client.post(
            "/api/sales/checkout/",
            self.payload(),
            format="json",
        )

        self.assertEqual(response.status_code, 403)

        self.assert_original_stock()

    def test_checkout_requires_csrf(self):
        client = APIClient(
            enforce_csrf_checks=True,
        )

        client.force_login(self.cashier)

        payload = self.payload()

        response = client.post(
            "/api/sales/checkout/",
            payload,
            format="json",
        )

        self.assertEqual(response.status_code, 403)

        self.assert_original_stock()

        token = client.get(
            "/api/auth/csrf/",
        ).json()["csrfToken"]

        response = client.post(
            "/api/sales/checkout/",
            payload,
            format="json",
            HTTP_X_CSRFTOKEN=token,
        )

        self.assertEqual(response.status_code, 201)

    def test_database_rejects_invalid_item_subtotal(self):
        response = self.checkout(self.payload())

        self.assertEqual(response.status_code, 201)

        item = SaleItem.objects.filter(
            sale_id=response.data["id"],
        ).first()

        with self.assertRaises(IntegrityError):
            with transaction.atomic():
                SaleItem.objects.filter(
                    pk=item.pk,
                ).update(subtotal=1)

        item.refresh_from_db()

        self.assertEqual(
            item.subtotal,
            item.quantity * item.unit_price,
        )

class ConcurrentCheckoutTests(TransactionTestCase):

    def setUp(self):
        self.owner = User.objects.create_superuser(
            username="owner",
        )

        self.cashier_a = User.objects.create_user(
            username="cashier01",
            role=User.Role.CASHIER,
        )

        self.cashier_b = User.objects.create_user(
            username="cashier02",
            role=User.Role.CASHIER,
        )

        self.product = make_product(
            self.owner,
            name="Sugar 1kg",
            sku="SUGAR-001",
            stock=1,
            buying_price=13000,
            selling_price=16000,
        )

        BusinessSettings.objects.get_or_create(pk=1)

    def run_competing_checkouts(
        self,
        *,
        employee_ids,
        keys,
    ):
        barrier = Barrier(2)

        product_id = self.product.pk

        def checkout(employee_id, key):
            try:
                employee = User.objects.get(
                    pk=employee_id,
                )

                client = APIClient()

                client.force_authenticate(
                    user=employee,
                )

                payload = {
                    "idempotencyKey": str(key),

                    "items": [
                        {
                            "productId": product_id,
                            "quantity": 1,
                            "expectedUnitPrice": 16000,
                        },
                    ],

                    "paymentMethod": "cash",
                    "amountReceived": 16000,
                    "paymentReference": "",
                }

                barrier.wait(timeout=10)

                response = client.post(
                    "/api/sales/checkout/",
                    payload,
                    format="json",
                )

                return response.status_code, response.json()

            finally:
                connections.close_all()

        with ThreadPoolExecutor(max_workers=2) as executor:
            first = executor.submit(
                checkout,
                employee_ids[0],
                keys[0],
            )

            second = executor.submit(
                checkout,
                employee_ids[1],
                keys[1],
            )

            return [
                first.result(timeout=30),
                second.result(timeout=30),
            ]

    def assert_one_completed_sale(self):
        self.product.refresh_from_db()

        self.assertEqual(self.product.stock_quantity, 0)

        self.assertEqual(Sale.objects.count(), 1)
        self.assertEqual(SaleItem.objects.count(), 1)

        self.assertEqual(
            StockMovement.objects.filter(
                movement_type="sale",
            ).count(),
            1,
        )

    def test_two_cashiers_cannot_sell_same_last_unit(self):
        results = self.run_competing_checkouts(
            employee_ids=[
                self.cashier_a.pk,
                self.cashier_b.pk,
            ],
            keys=[uuid4(), uuid4()],
        )

        statuses = [
            result[0]
            for result in results
        ]

        self.assertCountEqual(statuses, [201, 400])

        self.assert_one_completed_sale()

    def test_simultaneous_duplicate_checkout_is_saved_once(self):
        key = uuid4()

        results = self.run_competing_checkouts(
            employee_ids=[
                self.cashier_a.pk,
                self.cashier_a.pk,
            ],
            keys=[key, key],
        )

        statuses = [
            result[0]
            for result in results
        ]

        self.assertCountEqual(statuses, [201, 200])

        self.assertEqual(
            results[0][1]["id"],
            results[1][1]["id"],
        )

        self.assert_one_completed_sale()