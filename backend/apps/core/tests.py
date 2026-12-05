from django.test import TestCase
from rest_framework.test import APIClient

from apps.accounts.models import User

from .models import BusinessSettings

class HealthCheckTests(TestCase):

    def test_database_health(self):
        response = self.client.get(
            "/api/health/",
        )

        self.assertEqual(response.status_code, 200)

        self.assertEqual(
            response.json()["status"],
            "ok",
        )

        self.assertEqual(
            response.json()["database"],
            "connected",
        )

class BusinessSettingsTests(TestCase):

    @classmethod
    def setUpTestData(cls):
        cls.owner = User.objects.create_superuser(
            username="owner",
            password="Zebra-Cloud!7062",
        )

        cls.manager = User.objects.create_user(
            username="manager01",
            password="Zebra-Cloud!7062",
            role=User.Role.MANAGER,
        )

        cls.cashier = User.objects.create_user(
            username="cashier01",
            password="Zebra-Cloud!7062",
            role=User.Role.CASHIER,
        )

    def setUp(self):
        self.client = APIClient()

    def test_unauthenticated_cannot_view_settings(self):
        response = self.client.get(
            "/api/settings/",
        )

        self.assertEqual(response.status_code, 403)

    def test_employee_can_read_default_settings(self):
        self.client.force_login(self.cashier)

        response = self.client.get(
            "/api/settings/",
        )

        self.assertEqual(response.status_code, 200)

        self.assertEqual(
            response.json()["businessName"],
            "RetailShop",
        )

        self.assertEqual(
            BusinessSettings.objects.count(),
            1,
        )

    def test_non_owners_cannot_update_settings(self):
        for user in (self.manager, self.cashier):
            with self.subTest(user=user):
                self.client.force_login(user)

                response = self.client.patch(
                    "/api/settings/",
                    {"businessName": "Unauthorized Change"},
                    format="json",
                )

                self.assertEqual(
                    response.status_code,
                    403,
                )

    def test_owner_can_update_settings(self):
        self.client.force_login(self.owner)

        response = self.client.patch(
            "/api/settings/",
            {
                "businessName": "My Retail Shop",
                "phone": "0700000000",
                "address": "Kenya",
                "receiptFooter": "Thank you!",
            },
            format="json",
        )

        self.assertEqual(response.status_code, 200)

        settings = BusinessSettings.objects.get(
            pk=1,
        )

        self.assertEqual(
            settings.business_name,
            "My Retail Shop",
        )

        self.assertEqual(
            BusinessSettings.objects.count(),
            1,
        )

        self.client.logout()
        self.client.force_login(self.cashier)

        response = self.client.get(
            "/api/settings/",
        )

        self.assertEqual(
            response.json()["businessName"],
            "My Retail Shop",
        )

    def test_empty_business_name_is_rejected(self):
        self.client.force_login(self.owner)

        response = self.client.patch(
            "/api/settings/",
            {"businessName": "   "},
            format="json",
        )

        self.assertEqual(response.status_code, 400)

class IntegrationRecoveryTests(TestCase):
    """The integration client cannot recover another employee's records."""

    @classmethod
    def setUpTestData(cls):
        from apps.products.services import create_product
        from apps.purchases.models import Supplier
        cls.owner = User.objects.create_superuser(username="integration-owner")
        cls.manager = User.objects.create_user(username="integration-manager", role=User.Role.MANAGER)
        cls.cashier = User.objects.create_user(username="integration-cashier", role=User.Role.CASHIER)
        cls.product = create_product(employee=cls.owner, category="Food", opening_stock=10,
            name="Test integration product", sku="INTEGRATION-001", barcode="", unit="Piece",
            buying_price=1000, selling_price=2000, reorder_level=1)
        cls.supplier = Supplier.objects.create(name="Integration supplier")

    def setUp(self):
        self.client = APIClient()
        self.client.force_login(self.owner)

    def recovery(self, kind, key, **extra):
        return self.client.get("/api/integration/recovery/", {"kind": kind, "key": str(key), **extra})

    def test_stale_tab_cannot_write_as_another_employee(self):
        response = self.client.patch("/api/settings/", {"businessName": "Should not change"}, format="json",
            HTTP_X_RETAILSHOP_EMPLOYEE=str(self.manager.pk))
        self.assertEqual(response.status_code, 403)
        self.assertFalse(BusinessSettings.objects.filter(business_name="Should not change").exists())
        response = self.client.get("/api/settings/", HTTP_X_RETAILSHOP_EMPLOYEE=str(self.owner.pk))
        self.assertEqual(response.status_code, 200)
        response = self.client.get("/api/settings/", HTTP_X_RETAILSHOP_EMPLOYEE=str(self.owner.pk), HTTP_X_RETAILSHOP_ROLE="cashier")
        self.assertEqual(response.status_code, 403)
        response = self.client.get("/api/products/", HTTP_X_RETAILSHOP_EMPLOYEE=str(self.manager.pk))
        self.assertEqual(response.status_code, 403)

    def test_recover_checkout_only_for_original_employee(self):
        from uuid import uuid4
        key = uuid4()
        response = self.client.post("/api/sales/checkout/", {
            "idempotencyKey": str(key), "items": [{"productId": self.product.pk, "quantity": 1, "expectedUnitPrice": 2000}],
            "paymentMethod": "cash", "amountReceived": 2000}, format="json")
        self.assertEqual(response.status_code, 201, response.data)
        sale_id = response.data["id"]
        self.assertEqual(self.recovery("sale", key).json(), {"found": True, "id": sale_id})
        self.assertEqual(self.recovery("sale", uuid4()).json(), {"found": False})
        self.client.force_login(self.cashier)
        self.assertEqual(self.recovery("sale", key).json(), {"found": False})
        self.assertEqual(self.recovery("purchase", key).status_code, 403)
        self.assertEqual(self.recovery("expense", key).status_code, 403)
        self.assertEqual(self.recovery("payment", key, target=1).status_code, 403)
        self.client.logout()
        self.assertEqual(self.recovery("sale", key).status_code, 403)

    def test_recover_purchase_and_payment(self):
        from uuid import uuid4
        key, payment_key = uuid4(), uuid4()
        response = self.client.post("/api/purchases/", {"idempotencyKey": str(key), "supplierId": self.supplier.pk,
            "items": [{"productId": self.product.pk, "quantity": 2, "unitCost": 1000}], "amountPaid": 0}, format="json")
        self.assertEqual(response.status_code, 201, response.data)
        purchase_id = response.data["id"]
        self.assertEqual(self.recovery("purchase", key).json(), {"found": True, "id": purchase_id})
        response = self.client.post(f"/api/purchases/{purchase_id}/payments/", {"idempotencyKey": str(payment_key), "amount": 1000}, format="json")
        self.assertEqual(response.status_code, 201, response.data)
        self.assertEqual(self.recovery("payment", payment_key, target=purchase_id).json()["found"], True)
        self.assertEqual(self.recovery("payment", payment_key, target=purchase_id + 1).json(), {"found": False})
        self.assertEqual(self.recovery("payment", payment_key).status_code, 400)
        self.client.force_login(self.manager)
        self.assertEqual(self.recovery("purchase", key).json(), {"found": False})
        self.assertEqual(self.recovery("payment", payment_key, target=purchase_id).json(), {"found": False})

    def test_recover_expense_and_invalid_recovery_input(self):
        from uuid import uuid4
        from django.utils import timezone
        key = uuid4()
        response = self.client.post("/api/expenses/", {"idempotencyKey": str(key), "category": "Transport", "description": "Integration test", "amount": 1000, "expenseDate": timezone.localdate().isoformat()}, format="json")
        self.assertEqual(response.status_code, 201, response.data)
        self.assertEqual(self.recovery("expense", key).json(), {"found": True, "id": response.data["id"]})
        self.assertEqual(self.recovery("invalid", key).status_code, 400)
        self.assertEqual(self.recovery("expense", "bad-key").status_code, 400)
