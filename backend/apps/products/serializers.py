from collections.abc import Mapping

from rest_framework import serializers

from .models import (
    Category,
    Product,
    MAX_PRICE,
    MAX_STOCK,
)


class StrictSerializer(serializers.Serializer):
    def to_internal_value(self, data):
        if isinstance(data, Mapping):
            unknown = set(data.keys()) - set(self.fields.keys())

            if unknown:
                raise serializers.ValidationError({
                    field: "This field is not accepted."
                    for field in sorted(unknown)
                })

        return super().to_internal_value(data)


class CategorySerializer(serializers.ModelSerializer):
    class Meta:
        model = Category
        fields = ("id", "name")


class CategoryInputSerializer(StrictSerializer):
    name = serializers.CharField(
        max_length=100,
        allow_blank=False,
    )


class CashierProductSerializer(serializers.ModelSerializer):
    category = serializers.CharField(
        source="category.name",
        read_only=True,
    )

    sellingPrice = serializers.IntegerField(
        source="selling_price",
        read_only=True,
    )

    stockQuantity = serializers.IntegerField(
        source="stock_quantity",
        read_only=True,
    )

    isActive = serializers.BooleanField(
        source="is_active",
        read_only=True,
    )

    class Meta:
        model = Product

        fields = (
            "id",
            "name",
            "sku",
            "barcode",
            "category",
            "unit",
            "sellingPrice",
            "stockQuantity",
            "isActive",
        )


class ProductSerializer(CashierProductSerializer):
    buyingPrice = serializers.IntegerField(
        source="buying_price",
        read_only=True,
    )

    reorderLevel = serializers.IntegerField(
        source="reorder_level",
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

    class Meta(CashierProductSerializer.Meta):
        fields = CashierProductSerializer.Meta.fields + (
            "buyingPrice",
            "reorderLevel",
            "createdAt",
            "updatedAt",
        )


class ProductInputSerializer(StrictSerializer):
    name = serializers.CharField(max_length=150)

    sku = serializers.CharField(max_length=64)

    barcode = serializers.CharField(
        max_length=100,
        required=False,
        allow_blank=True,
        default="",
    )

    category = serializers.CharField(max_length=100)

    unit = serializers.CharField(max_length=30)

    buyingPrice = serializers.IntegerField(
        source="buying_price",
        min_value=0,
        max_value=MAX_PRICE,
    )

    sellingPrice = serializers.IntegerField(
        source="selling_price",
        min_value=1,
        max_value=MAX_PRICE,
    )

    reorderLevel = serializers.IntegerField(
        source="reorder_level",
        min_value=0,
        max_value=MAX_STOCK,
    )

    def validate_sku(self, value):
        return value.strip().upper()


class ProductCreateSerializer(ProductInputSerializer):
    openingStock = serializers.IntegerField(
        source="opening_stock",
        min_value=0,
        max_value=MAX_STOCK,
        required=False,
        default=0,
    )


class ProductUpdateSerializer(ProductInputSerializer):
    isActive = serializers.BooleanField(
        source="is_active",
        required=False,
    )