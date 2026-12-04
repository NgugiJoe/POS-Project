from django.test import Client, TestCase

from .models import User

from rest_framework.test import APIClient

class AuthenticationTests(TestCase):

    def setUp(self):
        self.password = "RetailShop-Test-Password-2026!"

        self.employee = User.objects.create_user(
            username="cashier01",
            password=self.password,
            first_name="Test",
            last_name="Cashier",
        )

        self.client = Client(
            enforce_csrf_checks=True,
        )

    def get_csrf_token(self):
        response = self.client.get(
            "/api/auth/csrf/",
        )

        self.assertEqual(response.status_code, 200)

        return response.json()["csrfToken"]

    def sign_in(self, password=None):
        token = self.get_csrf_token()

        return self.client.post(
            "/api/auth/login/",
            {
                "username": self.employee.username,
                "password": (
                    self.password
                    if password is None
                    else password
                ),
            },
            content_type="application/json",
            HTTP_X_CSRFTOKEN=token,
        )

    def test_default_employee_role(self):
        self.assertEqual(
            self.employee.role,
            User.Role.CASHIER,
        )

    def test_superuser_has_owner_role(self):
        owner = User.objects.create_superuser(
            username="testowner",
            password=self.password,
        )

        self.assertEqual(
            owner.role,
            User.Role.OWNER,
        )

        self.assertTrue(owner.is_superuser)
        self.assertTrue(owner.is_staff)

    def test_password_is_hashed(self):
        self.assertNotEqual(
            self.employee.password,
            self.password,
        )

        self.assertTrue(
            self.employee.check_password(
                self.password,
            )
        )

    def test_successful_login(self):
        response = self.sign_in()

        self.assertEqual(response.status_code, 200)

        employee = response.json()["employee"]

        self.assertEqual(
            employee["username"],
            "cashier01",
        )

        self.assertEqual(
            employee["role"],
            "cashier",
        )

        self.assertNotIn("password", employee)

        self.assertIn(
            "retailshop_session",
            response.cookies,
        )

    def test_invalid_password(self):
        response = self.sign_in(
            password="incorrect-password",
        )

        self.assertEqual(response.status_code, 401)

    def test_login_requires_csrf(self):
        response = self.client.post(
            "/api/auth/login/",
            {
                "username": self.employee.username,
                "password": self.password,
            },
            content_type="application/json",
        )

        self.assertEqual(response.status_code, 403)

    def test_inactive_employee_cannot_login(self):
        self.employee.is_active = False

        self.employee.save(
            update_fields=["is_active"],
        )

        response = self.sign_in()

        self.assertEqual(response.status_code, 401)

    def test_current_employee_requires_login(self):
        response = self.client.get(
            "/api/auth/me/",
        )

        self.assertEqual(response.status_code, 401)

    def test_authenticated_employee_details(self):
        login_response = self.sign_in()

        self.assertEqual(
            login_response.status_code,
            200,
        )

        response = self.client.get(
            "/api/auth/me/",
        )

        self.assertEqual(response.status_code, 200)

        self.assertEqual(
            response.json()["employee"]["id"],
            self.employee.pk,
        )

    def test_deactivated_employee_loses_access(self):
        login_response = self.sign_in()

        self.assertEqual(
            login_response.status_code,
            200,
        )

        self.employee.is_active = False

        self.employee.save(
            update_fields=["is_active"],
        )

        response = self.client.get(
            "/api/auth/me/",
        )

        self.assertEqual(response.status_code, 401)

    def test_logout(self):
        login_response = self.sign_in()

        self.assertEqual(
            login_response.status_code,
            200,
        )

        token = login_response.json()["csrfToken"]

        response = self.client.post(
            "/api/auth/logout/",
            {},
            content_type="application/json",
            HTTP_X_CSRFTOKEN=token,
        )

        self.assertEqual(response.status_code, 200)

        response = self.client.get(
            "/api/auth/me/",
        )

        self.assertEqual(response.status_code, 401)


class EmployeeManagementTests(TestCase):

    password = "Zebra-Cloud!7062"
    new_password = "Mountain-River!5913"

    @classmethod
    def setUpTestData(cls):
        cls.owner = User.objects.create_superuser(
            username="owner",
            password=cls.password,
        )

        cls.manager = User.objects.create_user(
            username="manager01",
            password=cls.password,
            role=User.Role.MANAGER,
        )

        cls.cashier = User.objects.create_user(
            username="cashier01",
            password=cls.password,
            role=User.Role.CASHIER,
        )

    def setUp(self):
        self.client = APIClient()

    def employee_payload(self):
        return {
            "name": "New Employee",
            "username": "employee02",
            "role": "cashier",
            "password": self.password,
        }

    def test_owner_can_view_employees(self):
        self.client.force_login(self.owner)

        response = self.client.get(
            "/api/employees/",
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(len(response.json()), 3)

        response = self.client.get(
            f"/api/employees/{self.cashier.pk}/",
        )

        self.assertEqual(response.status_code, 200)
        self.assertNotIn("password", response.json())
        self.assertNotIn("is_superuser", response.json())

    def test_non_owners_cannot_manage_employees(self):
        for user in (None, self.manager, self.cashier):
            with self.subTest(user=user):
                self.client.logout()

                if user is not None:
                    self.client.force_login(user)

                response = self.client.get(
                    "/api/employees/",
                )

                self.assertEqual(
                    response.status_code,
                    403,
                )

                response = self.client.post(
                    "/api/employees/",
                    self.employee_payload(),
                    format="json",
                )

                self.assertEqual(
                    response.status_code,
                    403,
                )

                response = self.client.patch(
                    f"/api/employees/{self.cashier.pk}/",
                    {"role": "manager"},
                    format="json",
                )

                self.assertEqual(
                    response.status_code,
                    403,
                )

                response = self.client.post(
                    f"/api/employees/{self.cashier.pk}/reset-password/",
                    {"newPassword": self.new_password},
                    format="json",
                )

                self.assertEqual(
                    response.status_code,
                    403,
                )

    def test_owner_can_create_employee(self):
        self.client.force_login(self.owner)

        response = self.client.post(
            "/api/employees/",
            self.employee_payload(),
            format="json",
        )

        self.assertEqual(response.status_code, 201)

        employee = User.objects.get(
            username="employee02",
        )

        self.assertTrue(
            employee.check_password(self.password),
        )

        self.assertEqual(
            employee.role,
            User.Role.CASHIER,
        )

        self.assertFalse(employee.is_staff)
        self.assertFalse(employee.is_superuser)
        self.assertNotIn("password", response.json())

    def test_duplicate_username_is_rejected(self):
        self.client.force_login(self.owner)

        payload = self.employee_payload()
        payload["username"] = "CASHIER01"

        response = self.client.post(
            "/api/employees/",
            payload,
            format="json",
        )

        self.assertEqual(response.status_code, 400)
        self.assertIn("username", response.json())

    def test_weak_password_is_rejected(self):
        self.client.force_login(self.owner)

        payload = self.employee_payload()
        payload["password"] = "1234567890"

        response = self.client.post(
            "/api/employees/",
            payload,
            format="json",
        )

        self.assertEqual(response.status_code, 400)
        self.assertIn("password", response.json())

        self.assertFalse(
            User.objects.filter(
                username="employee02",
            ).exists(),
        )

    def test_owner_role_cannot_be_created(self):
        self.client.force_login(self.owner)

        payload = self.employee_payload()
        payload["role"] = "owner"

        response = self.client.post(
            "/api/employees/",
            payload,
            format="json",
        )

        self.assertEqual(response.status_code, 400)

    def test_owner_can_edit_and_deactivate_employee(self):
        self.client.force_login(self.owner)

        response = self.client.patch(
            f"/api/employees/{self.cashier.pk}/",
            {
                "name": "Updated Employee",
                "role": "manager",
                "isActive": False,
            },
            format="json",
        )

        self.assertEqual(response.status_code, 200)

        self.cashier.refresh_from_db()

        self.assertEqual(
            self.cashier.display_name,
            "Updated Employee",
        )

        self.assertEqual(
            self.cashier.role,
            User.Role.MANAGER,
        )

        self.assertFalse(self.cashier.is_active)

    def test_owner_account_is_protected(self):
        self.client.force_login(self.owner)

        response = self.client.patch(
            f"/api/employees/{self.owner.pk}/",
            {"isActive": False},
            format="json",
        )

        self.assertEqual(response.status_code, 403)

        response = self.client.post(
            f"/api/employees/{self.owner.pk}/reset-password/",
            {"newPassword": self.new_password},
            format="json",
        )

        self.assertEqual(response.status_code, 403)

        self.owner.refresh_from_db()
        self.assertTrue(self.owner.is_active)

    def test_password_reset_invalidates_old_session(self):
        employee_client = APIClient()
        employee_client.force_login(self.cashier)

        self.client.force_login(self.owner)

        response = self.client.post(
            f"/api/employees/{self.cashier.pk}/reset-password/",
            {"newPassword": self.new_password},
            format="json",
        )

        self.assertEqual(response.status_code, 200)

        self.cashier.refresh_from_db()

        self.assertTrue(
            self.cashier.check_password(
                self.new_password,
            ),
        )

        self.assertFalse(
            self.cashier.check_password(
                self.password,
            ),
        )

        response = employee_client.get(
            "/api/auth/me/",
        )

        self.assertEqual(response.status_code, 401)

    def test_employee_can_change_own_password(self):
        self.client.force_login(self.cashier)

        other_client = APIClient()
        other_client.force_login(self.cashier)

        response = self.client.post(
            "/api/auth/change-password/",
            {
                "currentPassword": self.password,
                "newPassword": self.new_password,
            },
            format="json",
        )

        self.assertEqual(response.status_code, 200)

        self.cashier.refresh_from_db()

        self.assertTrue(
            self.cashier.check_password(
                self.new_password,
            ),
        )

        response = self.client.get(
            "/api/auth/me/",
        )

        self.assertEqual(response.status_code, 200)

        response = other_client.get(
            "/api/auth/me/",
        )

        self.assertEqual(response.status_code, 401)

    def test_wrong_current_password_is_rejected(self):
        self.client.force_login(self.cashier)

        response = self.client.post(
            "/api/auth/change-password/",
            {
                "currentPassword": "incorrect-password",
                "newPassword": self.new_password,
            },
            format="json",
        )

        self.assertEqual(response.status_code, 400)

        self.cashier.refresh_from_db()

        self.assertTrue(
            self.cashier.check_password(
                self.password,
            ),
        )

    def test_reactivation_does_not_restore_old_session(self):
        employee_client = APIClient()
        employee_client.force_login(self.cashier)

        self.client.force_login(self.owner)

        for active in (False, True):
            response = self.client.patch(
                f"/api/employees/{self.cashier.pk}/",
                {"isActive": active},
                format="json",
            )

            self.assertEqual(
                response.status_code,
                200,
            )

        response = employee_client.get(
            "/api/auth/me/",
        )

        self.assertEqual(response.status_code, 401)

        self.cashier.refresh_from_db()
        self.assertTrue(self.cashier.is_active)

    def test_role_change_invalidates_old_session(self):
        employee_client = APIClient()
        employee_client.force_login(self.cashier)

        self.client.force_login(self.owner)

        response = self.client.patch(
            f"/api/employees/{self.cashier.pk}/",
            {"role": "manager"},
            format="json",
        )

        self.assertEqual(response.status_code, 200)

        response = employee_client.get(
            "/api/auth/me/",
        )

        self.assertEqual(response.status_code, 401)

    def test_employee_creation_requires_csrf(self):
        client = APIClient(
            enforce_csrf_checks=True,
        )

        client.force_login(self.owner)

        response = client.post(
            "/api/employees/",
            self.employee_payload(),
            format="json",
        )

        self.assertEqual(response.status_code, 403)

        token_response = client.get(
            "/api/auth/csrf/",
        )

        token = token_response.json()["csrfToken"]

        response = client.post(
            "/api/employees/",
            self.employee_payload(),
            format="json",
            HTTP_X_CSRFTOKEN=token,
        )

        self.assertEqual(response.status_code, 201)