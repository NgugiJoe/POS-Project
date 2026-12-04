from rest_framework import serializers

from apps.products.models import MAX_STOCK

from apps.products.serializers import StrictSerializer

from .models import (
    StockMovement,
    MANUAL_ADJUSTMENT_TYPES,
)


from .models import (
    StockMovement,
    MovementType,
    MANUAL_ADJUSTMENT_TYPES,
)

class StockMovementSerializer(serializers.ModelSerializer):
    productId = serializers.IntegerField(
        source="product_id",
        read_only=True,
    )

    productName = serializers.CharField(
        source="product_name",
        read_only=True,
    )

    productSku = serializers.CharField(
        source="product_sku",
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

    type = serializers.CharField(
        source="movement_type",
        read_only=True,
    )

    previousStock = serializers.IntegerField(
        source="previous_stock",
        read_only=True,
    )

    newStock = serializers.IntegerField(
        source="new_stock",
        read_only=True,
    )

    unitCost = serializers.IntegerField(
        source="unit_cost",
        read_only=True,
    )

    createdAt = serializers.DateTimeField(
        source="created_at",
        read_only=True,
    )

    class Meta:
        model = StockMovement

        fields = (
            "id",
            "productId",
            "productName",
            "productSku",
            "employeeId",
            "employeeName",
            "type",
            "quantity",
            "previousStock",
            "newStock",
            "unitCost",
            "notes",
            "createdAt",
        )

        read_only_fields = fields


class StockAdjustmentSerializer(StrictSerializer):
    productId = serializers.IntegerField(
        source="product_id",
        min_value=1,
    )

    type = serializers.ChoiceField(
        source="movement_type",
        choices=MANUAL_ADJUSTMENT_TYPES,
    )

    quantity = serializers.IntegerField(
        min_value=1,
        max_value=MAX_STOCK,
    )

    notes = serializers.CharField(
        min_length=1,
        max_length=500,
        allow_blank=False,
    )


class MovementFilterSerializer(serializers.Serializer):
    productId = serializers.IntegerField(
        min_value=1,
        required=False,
    )

    type = serializers.ChoiceField(
        choices=MovementType.values,
        required=False,
    )

    search = serializers.CharField(
        max_length=200,
        required=False,
        allow_blank=True,
    )