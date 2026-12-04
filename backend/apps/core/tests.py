from django.test import TestCase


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