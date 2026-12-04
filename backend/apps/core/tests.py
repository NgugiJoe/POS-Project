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