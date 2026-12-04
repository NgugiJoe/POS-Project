from concurrent.futures import ThreadPoolExecutor
from threading import Barrier
from unittest.mock import patch

from django.db import (
    IntegrityError,
    connections,
    transaction,
)

from django.test import (
    TestCase,
    TransactionTestCase,
)

from rest_framework.exceptions import ValidationError
from rest_framework.test import APIClient

from apps.accounts.models import User

from apps.products.models import Product
from apps.products.services import create_product

from .models import StockMovement, MovementType
from .services import adjust_stock


class InventoryAPITests(TestCase):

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

        cls.product = create_product(
            employee=cls.owner,
            category="Food",
            opening_stock=50,
            name="Sugar 1kg",
            sku="SUGAR-001",
            barcode="",
            unit="Packet",
            buying_price=13000,
            selling_price=16000,
            reorder_level=10,
        )

    def setUp(self):
        self.client = APIClient()

        self.client.force_authenticate(
            user=self.manager,
        )

    def adjustment(self, movement_type, quantity, **extra):
        data = {
            "productId": self.product.pk,
            "type": movement_type,
            "quantity": quantity,
            "notes": "Inventory test adjustment.",
        }

        data.update(extra)

        return self.client.post(
            "/api/inventory/adjustments/",
            data,
            format="json",
        )

    def test_restock_increases_stock(self):
        response = self.adjustment("restock", 20)

        self.assertEqual(response.status_code, 201)

        self.product.refresh_from_db()

        self.assertEqual(
            self.product.stock_quantity,
            70,
        )

        self.assertEqual(response.data["previousStock"], 50)
        self.assertEqual(response.data["newStock"], 70)

        self.assertEqual(
            response.data["employeeId"],
            self.manager.pk,
        )

    def test_damaged_stock_is_deducted(self):
        response = self.adjustment("damage", 3)

        self.assertEqual(response.status_code, 201)

        self.product.refresh_from_db()

        self.assertEqual(
            self.product.stock_quantity,
            47,
        )

        self.assertEqual(response.data["unitCost"], 13000)

    def test_insufficient_stock_is_rejected(self):
        response = self.adjustment("damage", 51)

        self.assertEqual(response.status_code, 400)

        self.product.refresh_from_db()

        self.assertEqual(
            self.product.stock_quantity,
            50,
        )

        self.assertEqual(
            StockMovement.objects.filter(
                product=self.product,
            ).count(),
            1,
        )

    def test_invalid_adjustments_are_rejected(self):
        for movement_type, quantity, notes in (
            ("sale", 1, "Invalid sale"),
            ("purchase", 1, "Invalid purchase"),
            ("opening", 1, "Invalid opening"),
            ("damage", 0, "Zero quantity"),
            ("damage", -1, "Negative quantity"),
            ("damage", 1, ""),
        ):
            with self.subTest(
                movement_type=movement_type,
                quantity=quantity,
            ):
                response = self.adjustment(
                    movement_type,
                    quantity,
                    notes=notes,
                )

                self.assertEqual(
                    response.status_code,
                    400,
                )

        self.product.refresh_from_db()

        self.assertEqual(
            self.product.stock_quantity,
            50,
        )

    def test_inventory_summary(self):
        response = self.client.get(
            "/api/inventory/summary/",
        )

        self.assertEqual(response.status_code, 200)

        self.assertEqual(
            response.data,
            {
                "totalProducts": 1,
                "totalStockUnits": 50,
                "costValue": 650000,
                "retailValue": 800000,
                "potentialProfit": 150000,
                "lowStockCount": 0,
                "outOfStockCount": 0,
            },
        )

        self.adjustment("damage", 45)

        response = self.client.get(
            "/api/inventory/summary/",
        )

        self.assertEqual(
            response.data["lowStockCount"],
            1,
        )

        self.assertEqual(
            response.data["totalStockUnits"],
            5,
        )

    def test_movement_history_and_filtering(self):
        self.adjustment("damage", 3)

        response = self.client.get(
            "/api/inventory/movements/",
            {"type": "damage"},
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["count"], 1)

        movement = response.data["results"][0]

        self.assertEqual(movement["type"], "damage")
        self.assertEqual(movement["quantity"], 3)

        self.assertEqual(
            movement["employeeId"],
            self.manager.pk,
        )

    def test_cashier_cannot_access_inventory_management(self):
        self.client.force_authenticate(
            user=self.cashier,
        )

        for url in (
            "/api/inventory/summary/",
            "/api/inventory/movements/",
        ):
            response = self.client.get(url)

            self.assertEqual(
                response.status_code,
                403,
            )

        response = self.adjustment("restock", 10)

        self.assertEqual(response.status_code, 403)

    def test_stock_update_rolls_back_if_history_fails(self):
        with patch(
            "apps.inventory.services.StockMovement.objects.create",
            side_effect=RuntimeError("Simulated failure"),
        ):
            with self.assertRaises(RuntimeError):
                adjust_stock(
                    employee=self.manager,
                    product_id=self.product.pk,
                    movement_type="restock",
                    quantity=10,
                    notes="Rollback test",
                )

        self.product.refresh_from_db()

        self.assertEqual(
            self.product.stock_quantity,
            50,
        )

        self.assertEqual(
            StockMovement.objects.filter(
                product=self.product,
            ).count(),
            1,
        )

    def test_inactive_product_cannot_be_restocked(self):
        Product.objects.filter(
            pk=self.product.pk,
        ).update(is_active=False)

        response = self.adjustment("restock", 10)

        self.assertEqual(response.status_code, 400)

        response = self.adjustment("damage", 2)

        self.assertEqual(response.status_code, 201)

        self.product.refresh_from_db()

        self.assertEqual(
            self.product.stock_quantity,
            48,
        )

    def test_database_rejects_invalid_movement_math(self):
        with self.assertRaises(IntegrityError):
            with transaction.atomic():
                StockMovement.objects.create(
                    product=self.product,
                    employee=self.manager,

                    product_name=self.product.name,
                    product_sku=self.product.sku,
                    employee_name=self.manager.display_name,

                    movement_type=MovementType.DAMAGE,
                    quantity=3,

                    previous_stock=50,
                    new_stock=53,

                    unit_cost=13000,
                    notes="Invalid movement",
                )


class ConcurrentInventoryTests(TransactionTestCase):

    def setUp(self):
        self.owner = User.objects.create_superuser(
            username="owner",
        )

        self.product = create_product(
            employee=self.owner,
            category="Food",
            opening_stock=1,
            name="Sugar 1kg",
            sku="SUGAR-001",
            barcode="",
            unit="Packet",
            buying_price=13000,
            selling_price=16000,
            reorder_level=0,
        )

    def test_concurrent_deductions_cannot_oversell(self):
        barrier = Barrier(2)

        product_id = self.product.pk
        employee_id = self.owner.pk

        def deduct_stock():
            try:
                employee = User.objects.get(
                    pk=employee_id,
                )

                barrier.wait(timeout=10)

                adjust_stock(
                    employee=employee,
                    product_id=product_id,
                    movement_type="adjustment-out",
                    quantity=1,
                    notes="Concurrent deduction test",
                )

                return "success"

            except ValidationError:
                return "rejected"

            finally:
                connections.close_all()

        with ThreadPoolExecutor(max_workers=2) as executor:
            first = executor.submit(deduct_stock)
            second = executor.submit(deduct_stock)

            results = [
                first.result(timeout=30),
                second.result(timeout=30),
            ]

        self.assertCountEqual(
            results,
            ["success", "rejected"],
        )

        self.product.refresh_from_db()

        self.assertEqual(
            self.product.stock_quantity,
            0,
        )

        self.assertEqual(
            StockMovement.objects.filter(
                product=self.product,
                movement_type="adjustment-out",
            ).count(),
            1,
        )