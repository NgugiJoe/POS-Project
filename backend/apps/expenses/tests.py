from datetime import timedelta
from uuid import uuid4

from django.db import IntegrityError, transaction
from django.test import TestCase
from django.utils import timezone

from rest_framework.test import APIClient

from apps.accounts.models import User

from .models import Expense


class ExpenseTests(TestCase):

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

        self.today = timezone.localdate()

    def payload(self, **overrides):
        data = {
            "idempotencyKey": str(uuid4()),

            "category": "Transport",

            "description": (
                "Transport for collecting goods"
            ),

            "amount": 40000,

            "expenseDate": self.today.isoformat(),
        }

        data.update(overrides)

        return data

    def create_expense(self, **overrides):
        return self.client.post(
            "/api/expenses/",
            self.payload(**overrides),
            format="json",
        )

    def test_manager_can_record_and_retrieve_expense(self):
        response = self.create_expense()

        self.assertEqual(
            response.status_code,
            201,
            response.data,
        )

        expense_id = response.data["id"]

        expense = Expense.objects.get(
            pk=expense_id,
        )

        self.assertEqual(expense.amount, 40000)

        self.assertEqual(
            expense.employee,
            self.manager,
        )

        self.assertEqual(
            expense.updated_by,
            self.manager,
        )

        self.assertEqual(
            expense.expense_date,
            self.today,
        )

        response = self.client.get(
            f"/api/expenses/{expense_id}/",
        )

        self.assertEqual(response.status_code, 200)

        self.assertEqual(
            response.data["amount"],
            40000,
        )

    def test_expense_retry_and_key_conflict(self):
        payload = self.payload()

        first = self.client.post(
            "/api/expenses/",
            payload,
            format="json",
        )

        retry = self.client.post(
            "/api/expenses/",
            payload,
            format="json",
        )

        self.assertEqual(first.status_code, 201)
        self.assertEqual(retry.status_code, 200)

        self.assertEqual(
            first.data["id"],
            retry.data["id"],
        )

        payload["amount"] = 50000

        conflict = self.client.post(
            "/api/expenses/",
            payload,
            format="json",
        )

        self.assertEqual(conflict.status_code, 409)

        self.assertEqual(
            Expense.objects.count(),
            1,
        )

        self.assertEqual(
            Expense.objects.get().amount,
            40000,
        )

    def test_edit_preserves_original_employee(self):
        created = self.create_expense()

        self.assertEqual(created.status_code, 201)

        expense_id = created.data["id"]

        yesterday = self.today - timedelta(days=1)

        self.client.force_authenticate(
            user=self.owner,
        )

        response = self.client.patch(
            f"/api/expenses/{expense_id}/",
            {
                "amount": 45000,
                "expenseDate": yesterday.isoformat(),
            },
            format="json",
        )

        self.assertEqual(response.status_code, 200)

        expense = Expense.objects.get(
            pk=expense_id,
        )

        self.assertEqual(expense.amount, 45000)

        self.assertEqual(
            expense.expense_date,
            yesterday,
        )

        self.assertEqual(
            expense.employee,
            self.manager,
        )

        self.assertEqual(
            expense.updated_by,
            self.owner,
        )

        self.assertEqual(
            Expense.objects.count(),
            1,
        )

    def test_invalid_expenses_are_rejected(self):
        tomorrow = self.today + timedelta(days=1)

        for invalid_data in (
            {"amount": 0},
            {"amount": -100},
            {"amount": "invalid"},
            {"category": ""},
            {"description": "   "},
            {"expenseDate": tomorrow.isoformat()},
            {"employeeId": self.owner.pk},
        ):
            with self.subTest(data=invalid_data):
                response = self.create_expense(
                    **invalid_data,
                )

                self.assertEqual(
                    response.status_code,
                    400,
                )

        self.assertEqual(
            Expense.objects.count(),
            0,
        )

    def test_filters_and_paginated_total(self):
        yesterday = self.today - timedelta(days=1)

        # 51 records force the API to use two pages.
        Expense.objects.bulk_create([
            Expense(
                category="Transport",
                description=f"Transport expense {index}",
                amount=100,
                expense_date=self.today,

                employee=self.manager,
                employee_name=self.manager.display_name,
                updated_by=self.manager,

                idempotency_key=uuid4(),
                request_fingerprint="test",
            )
            for index in range(51)
        ])

        response = self.create_expense(
            category="Electricity",
            amount=20000,
            expenseDate=yesterday.isoformat(),
        )

        self.assertEqual(response.status_code, 201)

        response = self.client.get(
            "/api/expenses/",
            {
                "category": "transport",
                "search": "expense",
                "startDate": self.today.isoformat(),
                "endDate": self.today.isoformat(),
            },
        )

        self.assertEqual(response.status_code, 200)

        self.assertEqual(response.data["count"], 51)

        self.assertEqual(
            len(response.data["results"]),
            50,
        )

        self.assertEqual(
            response.data["totalAmount"],
            5100,
        )

        response = self.client.get(
            "/api/expenses/",
            {
                "category": "transport",
                "page": 2,
            },
        )

        self.assertEqual(response.status_code, 200)

        self.assertEqual(
            len(response.data["results"]),
            1,
        )

        self.assertEqual(
            response.data["totalAmount"],
            5100,
        )

    def test_cashier_and_anonymous_access_is_denied(self):
        created = self.create_expense()

        self.assertEqual(created.status_code, 201)

        expense_id = created.data["id"]

        for user in (self.cashier, None):
            with self.subTest(user=user):
                self.client.force_authenticate(user=user)

                response = self.client.get(
                    "/api/expenses/",
                )

                self.assertEqual(response.status_code, 403)

                response = self.create_expense()

                self.assertEqual(response.status_code, 403)

                response = self.client.get(
                    f"/api/expenses/{expense_id}/",
                )

                self.assertEqual(response.status_code, 403)

                response = self.client.patch(
                    f"/api/expenses/{expense_id}/",
                    {"amount": 1},
                    format="json",
                )

                self.assertEqual(response.status_code, 403)

    def test_expense_requires_csrf(self):
        client = APIClient(
            enforce_csrf_checks=True,
        )

        client.force_login(self.manager)

        payload = self.payload()

        response = client.post(
            "/api/expenses/",
            payload,
            format="json",
        )

        self.assertEqual(response.status_code, 403)

        token = client.get(
            "/api/auth/csrf/",
        ).json()["csrfToken"]

        response = client.post(
            "/api/expenses/",
            payload,
            format="json",
            HTTP_X_CSRFTOKEN=token,
        )

        self.assertEqual(response.status_code, 201)

    def test_database_constraint_and_no_deletion(self):
        created = self.create_expense()

        self.assertEqual(created.status_code, 201)

        expense_id = created.data["id"]

        with self.assertRaises(IntegrityError):
            with transaction.atomic():
                Expense.objects.filter(
                    pk=expense_id,
                ).update(amount=0)

        response = self.client.delete(
            f"/api/expenses/{expense_id}/",
        )

        self.assertEqual(response.status_code, 405)

        self.assertEqual(
            Expense.objects.get(
                pk=expense_id,
            ).amount,
            40000,
        )