from django.conf import settings
from django.db import models
from django.db.models import Q

from apps.sales.models import MAX_MONEY


class Expense(models.Model):
    category = models.CharField(
        max_length=100,
        db_index=True,
    )

    description = models.CharField(
        max_length=500,
    )

    amount = models.PositiveBigIntegerField()

    expense_date = models.DateField(
        db_index=True,
    )

    employee = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="recorded_expenses",
    )

    employee_name = models.CharField(
        max_length=320,
    )

    updated_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="updated_expenses",
    )

    idempotency_key = models.UUIDField(
        editable=False,
    )

    request_fingerprint = models.CharField(
        max_length=64,
        editable=False,
    )

    created_at = models.DateTimeField(
        auto_now_add=True,
    )

    updated_at = models.DateTimeField(
        auto_now=True,
    )

    class Meta:
        ordering = [
            "-expense_date",
            "-id",
        ]

        constraints = [
            models.UniqueConstraint(
                fields=["employee", "idempotency_key"],
                name="expenses_unique_employee_request",
            ),

            models.CheckConstraint(
                condition=Q(
                    amount__gt=0,
                    amount__lte=MAX_MONEY,
                ),
                name="expenses_valid_amount",
            ),
        ]

    @property
    def expense_number(self):
        return f"EXP-{self.pk:06d}"

    def __str__(self):
        return (
            f"{self.expense_number} - "
            f"{self.category}"
        )