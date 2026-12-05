from rest_framework import serializers

from apps.products.models import MAX_PRICE, MAX_STOCK
from apps.products.serializers import StrictSerializer
from apps.sales.models import MAX_MONEY

from .models import (
    Supplier,
    Purchase,
    PurchaseItem,
    PurchasePayment,
)


class SupplierSerializer(serializers.ModelSerializer):
    createdAt = serializers.DateTimeField(
        source="created_at",
        read_only=True,
    )

    updatedAt = serializers.DateTimeField(
        source="updated_at",
        read_only=True,
    )

    class Meta:
        model = Supplier

        fields = (
            "id",
            "name",
            "phone",
            "createdAt",
            "updatedAt",
        )

        read_only_fields = fields


class SupplierInputSerializer(StrictSerializer):
    name = serializers.CharField(
        max_length=150,
        allow_blank=False,
    )

    phone = serializers.CharField(
        max_length=30,
        allow_blank=True,
        required=False,
        default="",
    )


class PurchaseItemInputSerializer(StrictSerializer):
    productId = serializers.IntegerField(
        source="product_id",
        min_value=1,
        max_value=MAX_MONEY,
    )

    quantity = serializers.IntegerField(
        min_value=1,
        max_value=MAX_STOCK,
    )

    unitCost = serializers.IntegerField(
        source="unit_cost",
        min_value=1,
        max_value=MAX_PRICE,
    )


class PurchaseInputSerializer(StrictSerializer):
    idempotencyKey = serializers.UUIDField(
        source="idempotency_key",
    )

    supplierId = serializers.IntegerField(
        source="supplier_id",
        min_value=1,
        max_value=MAX_MONEY,
    )

    invoiceReference = serializers.CharField(
        source="invoice_reference",
        max_length=100,
        allow_blank=True,
        required=False,
        default="",
    )

    items = PurchaseItemInputSerializer(
        many=True,
        allow_empty=False,
        max_length=100,
    )

    amountPaid = serializers.IntegerField(
        source="amount_paid",
        min_value=0,
        max_value=MAX_MONEY,
        required=False,
        default=0,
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

        reference = attrs["invoice_reference"].strip().upper()

        if len(reference) > 100:
            raise serializers.ValidationError({
                "invoiceReference": "Invoice reference is too long.",
            })

        attrs["invoice_reference"] = reference

        return attrs


class PaymentInputSerializer(StrictSerializer):
    idempotencyKey = serializers.UUIDField(
        source="idempotency_key",
    )

    amount = serializers.IntegerField(
        min_value=1,
        max_value=MAX_MONEY,
    )


class PurchaseItemSerializer(serializers.ModelSerializer):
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

    unitCost = serializers.IntegerField(
        source="unit_cost",
        read_only=True,
    )

    previousBuyingPrice = serializers.IntegerField(
        source="previous_buying_price",
        read_only=True,
    )

    newBuyingPrice = serializers.IntegerField(
        source="new_buying_price",
        read_only=True,
    )

    stockMovementId = serializers.IntegerField(
        source="stock_movement_id",
        read_only=True,
    )

    class Meta:
        model = PurchaseItem

        fields = (
            "productId",
            "productName",
            "productSku",
            "quantity",
            "unitCost",
            "subtotal",
            "previousBuyingPrice",
            "newBuyingPrice",
            "stockMovementId",
        )

        read_only_fields = fields


class PurchasePaymentSerializer(serializers.ModelSerializer):
    employeeId = serializers.IntegerField(
        source="employee_id",
        read_only=True,
    )

    employeeName = serializers.CharField(
        source="employee_name",
        read_only=True,
    )

    createdAt = serializers.DateTimeField(
        source="created_at",
        read_only=True,
    )

    class Meta:
        model = PurchasePayment

        fields = (
            "id",
            "amount",
            "employeeId",
            "employeeName",
            "createdAt",
        )

        read_only_fields = fields


class PurchaseSerializer(serializers.ModelSerializer):
    purchaseNumber = serializers.CharField(
        source="purchase_number",
        read_only=True,
    )

    supplierId = serializers.IntegerField(
        source="supplier_id",
        read_only=True,
    )

    supplierName = serializers.CharField(
        source="supplier_name",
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

    invoiceReference = serializers.CharField(
        source="invoice_reference",
        read_only=True,
    )

    items = PurchaseItemSerializer(
        many=True,
        read_only=True,
    )

    payments = PurchasePaymentSerializer(
        many=True,
        read_only=True,
    )

    amountPaid = serializers.SerializerMethodField()
    outstanding = serializers.SerializerMethodField()
    status = serializers.SerializerMethodField()

    createdAt = serializers.DateTimeField(
        source="created_at",
        read_only=True,
    )

    def get_amountPaid(self, obj):
        return sum(
            payment.amount
            for payment in obj.payments.all()
        )

    def get_outstanding(self, obj):
        return obj.total - self.get_amountPaid(obj)

    def get_status(self, obj):
        paid = self.get_amountPaid(obj)

        if paid == 0:
            return "Unpaid"

        if paid == obj.total:
            return "Paid"

        return "Partially Paid"

    class Meta:
        model = Purchase

        fields = (
            "id",
            "purchaseNumber",
            "supplierId",
            "supplierName",
            "employeeId",
            "employeeName",
            "invoiceReference",
            "items",
            "payments",
            "total",
            "amountPaid",
            "outstanding",
            "status",
            "createdAt",
        )

        read_only_fields = fields


class PurchaseFilterSerializer(serializers.Serializer):
    search = serializers.CharField(
        max_length=200,
        required=False,
        allow_blank=True,
    )

    supplierId = serializers.IntegerField(
        source="supplier_id",
        min_value=1,
        max_value=MAX_MONEY,
        required=False,
    )

    paymentStatus = serializers.ChoiceField(
        choices=["all", "paid", "outstanding"],
        required=False,
        default="all",
    )