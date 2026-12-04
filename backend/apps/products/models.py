from django.db import models
from django.db.models import Q
from django.db.models.functions import Lower


MAX_STOCK = 1_000_000
MAX_PRICE = 999_999_999


class Category(models.Model):
    name = models.CharField(max_length=100)

    created_at = models.DateTimeField(
        auto_now_add=True,
    )

    class Meta:
        verbose_name_plural = "Categories"
        ordering = ["name"]

        constraints = [
            models.UniqueConstraint(
                Lower("name"),
                name="products_category_name_ci_unique",
            ),
        ]

    def __str__(self):
        return self.name


class Product(models.Model):
    category = models.ForeignKey(
        Category,
        on_delete=models.PROTECT,
        related_name="products",
    )

    name = models.CharField(max_length=150)

    sku = models.CharField(max_length=64)

    barcode = models.CharField(
        max_length=100,
        blank=True,
        default="",
    )

    unit = models.CharField(max_length=30)

    # Monetary amounts are stored in cents.
    buying_price = models.PositiveBigIntegerField()

    selling_price = models.PositiveBigIntegerField()

    stock_quantity = models.PositiveIntegerField(
        default=0,
    )

    reorder_level = models.PositiveIntegerField(
        default=0,
    )

    is_active = models.BooleanField(
        default=True,
        db_index=True,
    )

    created_at = models.DateTimeField(
        auto_now_add=True,
    )

    updated_at = models.DateTimeField(
        auto_now=True,
    )

    class Meta:
        ordering = ["name", "id"]

        constraints = [
            models.UniqueConstraint(
                Lower("sku"),
                name="products_sku_ci_unique",
            ),

            models.UniqueConstraint(
                Lower("barcode"),
                condition=~Q(barcode=""),
                name="products_barcode_ci_unique",
            ),

            models.CheckConstraint(
                condition=Q(
                    buying_price__gte=0,
                    buying_price__lte=MAX_PRICE,
                ),
                name="products_valid_buying_price",
            ),

            models.CheckConstraint(
                condition=Q(
                    selling_price__gt=0,
                    selling_price__lte=MAX_PRICE,
                ),
                name="products_valid_selling_price",
            ),

            models.CheckConstraint(
                condition=Q(
                    stock_quantity__gte=0,
                    stock_quantity__lte=MAX_STOCK,
                ),
                name="products_valid_stock",
            ),

            models.CheckConstraint(
                condition=Q(
                    reorder_level__gte=0,
                    reorder_level__lte=MAX_STOCK,
                ),
                name="products_valid_reorder_level",
            ),
        ]

    @property
    def is_low_stock(self):
        return self.stock_quantity <= self.reorder_level

    def __str__(self):
        return f"{self.name} ({self.sku})"