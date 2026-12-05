from django.utils import timezone

from rest_framework import serializers

from apps.products.serializers import StrictSerializer
from apps.sales.models import MAX_MONEY

from .models import Expense


class ExpenseInputSerializer(StrictSerializer):
    category = serializers.CharField(
        max_length=100,
        allow_blank=False,
    )

    description = serializers.CharField(
        max_length=500,
        allow_blank=False,
    )

    amount = serializers.IntegerField(
        min_value=1,
        max_value=MAX_MONEY,
    )

    expenseDate = serializers.DateField(
        source="expense_date",
    )

    def validate_expenseDate(self, value):
        if value > timezone.localdate():
            raise serializers.ValidationError(
                "Expense date cannot be in the future."
            )

        return value


class ExpenseCreateSerializer(ExpenseInputSerializer):
    idempotencyKey = serializers.UUIDField(
        source="idempotency_key",
    )


class ExpenseSerializer(serializers.ModelSerializer):
    expenseNumber = serializers.CharField(
        source="expense_number",
        read_only=True,
    )

    expenseDate = serializers.DateField(
        source="expense_date",
        read_only=True,
    )

    employeeId = serializers.IntegerField(
        source="employee_id",
        read_only=True,
    )

    employeeName = serializers.CharField(
        source="employee_name",
        read_only=True,
    )

    updatedById = serializers.IntegerField(
        source="updated_by_id",
        read_only=True,
    )

    createdAt = serializers.DateTimeField(
        source="created_at",
        read_only=True,
    )

    updatedAt = serializers.DateTimeField(
        source="updated_at",
        read_only=True,
    )

    class Meta:
        model = Expense

        fields = (
            "id",
            "expenseNumber",
            "category",
            "description",
            "amount",
            "expenseDate",
            "employeeId",
            "employeeName",
            "updatedById",
            "createdAt",
            "updatedAt",
        )

        read_only_fields = fields


class ExpenseFilterSerializer(serializers.Serializer):
    search = serializers.CharField(
        max_length=200,
        required=False,
        allow_blank=True,
    )

    category = serializers.CharField(
        max_length=100,
        required=False,
        allow_blank=True,
    )

    startDate = serializers.DateField(
        source="start_date",
        required=False,
    )

    endDate = serializers.DateField(
        source="end_date",
        required=False,
    )

    def validate(self, attrs):
        start_date = attrs.get("start_date")
        end_date = attrs.get("end_date")

        if (
            start_date is not None
            and end_date is not None
            and start_date > end_date
        ):
            raise serializers.ValidationError({
                "endDate": (
                    "End date must not be before start date."
                ),
            })

        return attrs