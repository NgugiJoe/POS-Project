from django.test import Client, TestCase

from .models import User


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