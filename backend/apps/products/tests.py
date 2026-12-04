from django.db import IntegrityError, transaction
from django.test import TestCase

from rest_framework.test import APIClient

from apps.accounts.models import User

from apps.inventory.models import (
    StockMovement,
    MovementType,
)

from .models import Category, Product


class ProductAPITests(TestCase):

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
            user=self.owner,
        )

    def payload(self, **overrides):
        data = {
            "name": "Sugar 1kg",
            "sku": "SUGAR-001",
            "barcode": "600000000001",
            "category": "Food",
            "unit": "Packet",
            "buyingPrice": 13000,
            "sellingPrice": 16000,
            "openingStock": 50,
            "reorderLevel": 10,
        }

        data.update(overrides)

        return data

    def create_product(self, **overrides):
        response = self.client.post(
            "/api/products/",
            self.payload(**overrides),
            format="json",
        )

        self.assertEqual(
            response.status_code,
            201,
            response.data,
        )

        return Product.objects.get(
            pk=response.data["id"],
        )

    def test_create_product_with_opening_stock(self):
        product = self.create_product()

        self.assertEqual(product.stock_quantity, 50)

        self.assertEqual(
            product.category.name,
            "Food",
        )

        movement = StockMovement.objects.get(
            product=product,
        )

        self.assertEqual(
            movement.movement_type,
            MovementType.OPENING,
        )

        self.assertEqual(movement.previous_stock, 0)
        self.assertEqual(movement.new_stock, 50)
        self.assertEqual(movement.quantity, 50)
        self.assertEqual(movement.unit_cost, 13000)
        self.assertEqual(movement.employee, self.owner)

    def test_create_product_without_opening_stock(self):
        product = self.create_product(
            openingStock=0,
        )

        self.assertEqual(product.stock_quantity, 0)

        self.assertFalse(
            StockMovement.objects.filter(
                product=product,
            ).exists(),
        )

    def test_duplicate_sku_is_rejected(self):
        self.create_product()

        response = self.client.post(
            "/api/products/",
            self.payload(
                sku="sugar-001",
                barcode="600000000002",
                category="New Category",
            ),
            format="json",
        )

        self.assertEqual(response.status_code, 400)
        self.assertIn("sku", response.data)

        self.assertEqual(Product.objects.count(), 1)

        self.assertEqual(
            StockMovement.objects.count(),
            1,
        )

        # Category creation must also roll back.
        self.assertFalse(
            Category.objects.filter(
                name="New Category",
            ).exists(),
        )

    def test_duplicate_barcode_and_blank_barcodes(self):
        self.create_product()

        response = self.client.post(
            "/api/products/",
            self.payload(sku="SUGAR-002"),
            format="json",
        )

        self.assertEqual(response.status_code, 400)
        self.assertIn("barcode", response.data)

        self.create_product(
            sku="SUGAR-003",
            barcode="",
        )

        self.create_product(
            sku="SUGAR-004",
            barcode="",
        )

        self.assertEqual(Product.objects.count(), 3)

    def test_category_reuse_and_rename(self):
        first = self.create_product()

        second = self.create_product(
            sku="SUGAR-002",
            barcode="",
            category="food",
        )

        self.assertEqual(
            first.category_id,
            second.category_id,
        )

        self.assertEqual(Category.objects.count(), 1)

        response = self.client.patch(
            f"/api/categories/{first.category_id}/",
            {"name": "Groceries"},
            format="json",
        )

        self.assertEqual(response.status_code, 200)

        first.refresh_from_db()

        self.assertEqual(
            first.category.name,
            "Groceries",
        )

    def test_cashier_only_receives_active_safe_products(self):
        active = self.create_product()

        inactive = self.create_product(
            sku="SUGAR-002",
            barcode="",
        )

        Product.objects.filter(
            pk=inactive.pk,
        ).update(is_active=False)

        self.client.force_authenticate(
            user=self.cashier,
        )

        response = self.client.get("/api/products/")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(len(response.data), 1)

        product_data = response.data[0]

        self.assertEqual(product_data["id"], active.pk)
        self.assertIn("sellingPrice", product_data)
        self.assertNotIn("buyingPrice", product_data)

        response = self.client.get(
            f"/api/products/{active.pk}/",
        )

        self.assertEqual(response.status_code, 200)
        self.assertNotIn("buyingPrice", response.data)

        response = self.client.get(
            f"/api/products/{inactive.pk}/",
        )

        self.assertEqual(response.status_code, 404)

    def test_cashier_cannot_modify_products(self):
        product = self.create_product()

        self.client.force_authenticate(
            user=self.cashier,
        )

        response = self.client.post(
            "/api/products/",
            self.payload(sku="NEW-001"),
            format="json",
        )

        self.assertEqual(response.status_code, 403)

        response = self.client.patch(
            f"/api/products/{product.pk}/",
            {"sellingPrice": 100},
            format="json",
        )

        self.assertEqual(response.status_code, 403)

        response = self.client.get(
            "/api/categories/",
        )

        self.assertEqual(response.status_code, 403)

    def test_manager_can_edit_and_deactivate_product(self):
        product = self.create_product()

        self.client.force_authenticate(
            user=self.manager,
        )

        response = self.client.patch(
            f"/api/products/{product.pk}/",
            {
                "sellingPrice": 16500,
                "isActive": False,
            },
            format="json",
        )

        self.assertEqual(response.status_code, 200)

        product.refresh_from_db()

        self.assertEqual(product.selling_price, 16500)
        self.assertEqual(product.stock_quantity, 50)
        self.assertFalse(product.is_active)

    def test_stock_and_buying_cost_are_protected(self):
        product = self.create_product()

        url = f"/api/products/{product.pk}/"

        for changes in (
            {"stockQuantity": 100},
            {"openingStock": 100},
            {"buyingPrice": 15000},
        ):
            with self.subTest(changes=changes):
                response = self.client.patch(
                    url,
                    changes,
                    format="json",
                )

                self.assertEqual(
                    response.status_code,
                    400,
                )

        product.refresh_from_db()

        self.assertEqual(product.stock_quantity, 50)
        self.assertEqual(product.buying_price, 13000)

    def test_unauthenticated_cannot_read_products(self):
        client = APIClient()

        response = client.get("/api/products/")

        self.assertEqual(response.status_code, 403)

    def test_database_rejects_negative_stock(self):
        product = self.create_product()

        with self.assertRaises(IntegrityError):
            with transaction.atomic():
                Product.objects.filter(
                    pk=product.pk,
                ).update(stock_quantity=-1)

        product.refresh_from_db()

        self.assertEqual(product.stock_quantity, 50)