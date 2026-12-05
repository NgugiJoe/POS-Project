from rest_framework import serializers

from apps.products.models import MAX_PRICE, MAX_STOCK
from apps.products.serializers import StrictSerializer

from .models import (
    Sale,
    SaleItem,
    PaymentMethod,
    MAX_MONEY,
)


class CheckoutItemSerializer(StrictSerializer):
    productId = serializers.IntegerField(
        source="product_id",
        min_value=1,
        max_value=MAX_MONEY,
    )

    quantity = serializers.IntegerField(
        min_value=1,
        max_value=MAX_STOCK,
    )

    expectedUnitPrice = serializers.IntegerField(
        source="expected_unit_price",
        min_value=1,
        max_value=MAX_PRICE,
    )


class CheckoutSerializer(StrictSerializer):
    idempotencyKey = serializers.UUIDField(
        source="idempotency_key",
    )

    items = CheckoutItemSerializer(
        many=True,
        allow_empty=False,
        max_length=100,
    )

    paymentMethod = serializers.ChoiceField(
        source="payment_method",
        choices=PaymentMethod.values,
    )

    amountReceived = serializers.IntegerField(
        source="amount_received",
        min_value=0,
        max_value=MAX_MONEY,
    )

    paymentReference = serializers.CharField(
        source="payment_reference",
        max_length=100,
        allow_blank=True,
        required=False,
        default="",
    )

    paymentConfirmed = serializers.BooleanField(
        source="payment_confirmed",
        required=False,
        default=False,
    )

    def validate(self, attrs):
        product_ids = [
            item["product_id"]
            for item in attrs["items"]
        ]

        if len(product_ids) != len(set(product_ids)):
            raise serializers.ValidationError({
                "items": "Duplicate products are not allowed.",
            })

        reference = attrs["payment_reference"].strip().upper()

        if len(reference) > 100:
            raise serializers.ValidationError({
                "paymentReference": "Reference is too long.",
            })

        attrs["payment_reference"] = reference

        if attrs["payment_method"] == PaymentMethod.MPESA:
            if not attrs["payment_confirmed"]:
                raise serializers.ValidationError({
                    "paymentConfirmed": (
                        "Confirm that M-Pesa payment "
                        "has been received."
                    ),
                })

        elif reference:
            raise serializers.ValidationError({
                "paymentReference": (
                    "Cash payments do not require a reference."
                ),
            })

        return attrs


class ReceiptItemSerializer(serializers.ModelSerializer):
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

    unitPrice = serializers.IntegerField(
        source="unit_price",
        read_only=True,
    )

    class Meta:
        model = SaleItem
        fields = (
            "productId",
            "productName",
            "productSku",
            "quantity",
            "unitPrice",
            "subtotal",
        )


class SaleItemSerializer(ReceiptItemSerializer):
    unitCost = serializers.IntegerField(
        source="unit_cost",
        read_only=True,
    )

    stockMovementId = serializers.IntegerField(
        source="stock_movement_id",
        read_only=True,
    )

    class Meta(ReceiptItemSerializer.Meta):
        fields = ReceiptItemSerializer.Meta.fields + (
            "unitCost",
            "stockMovementId",
        )


class ReceiptSerializer(serializers.ModelSerializer):
    receiptNumber = serializers.CharField(
        source="receipt_number",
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

    items = ReceiptItemSerializer(
        many=True,
        read_only=True,
    )

    paymentMethod = serializers.CharField(
        source="payment_method",
        read_only=True,
    )

    amountReceived = serializers.IntegerField(
        source="amount_received",
        read_only=True,
    )

    paymentReference = serializers.CharField(
        source="payment_reference",
        read_only=True,
    )

    createdAt = serializers.DateTimeField(
        source="created_at",
        read_only=True,
    )

    businessSettings = serializers.SerializerMethodField()

    def get_businessSettings(self, obj):
        return {
            "businessName": obj.business_name,
            "phone": obj.business_phone,
            "address": obj.business_address,
            "receiptFooter": obj.receipt_footer,
        }

    class Meta:
        model = Sale

        fields = (
            "id",
            "receiptNumber",
            "employeeId",
            "employeeName",
            "items",
            "total",
            "paymentMethod",
            "amountReceived",
            "change",
            "paymentReference",
            "businessSettings",
            "createdAt",
        )


class SaleSerializer(ReceiptSerializer):
    items = SaleItemSerializer(
        many=True,
        read_only=True,
    )

    costTotal = serializers.IntegerField(
        source="cost_total",
        read_only=True,
    )

    class Meta(ReceiptSerializer.Meta):
        fields = ReceiptSerializer.Meta.fields + (
            "costTotal",
        )


class SaleFilterSerializer(serializers.Serializer):
    search = serializers.CharField(
        max_length=200,
        required=False,
        allow_blank=True,
    )

    paymentMethod = serializers.ChoiceField(
        source="payment_method",
        choices=PaymentMethod.values,
        required=False,
    )