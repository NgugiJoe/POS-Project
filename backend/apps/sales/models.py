from django.conf import settings
from django.db import models
from django.db.models import F, Q

from apps.products.models import MAX_PRICE, MAX_STOCK


# Maximum safe integer for JavaScript monetary values.
MAX_MONEY = 9_007_199_254_740_991


class PaymentMethod(models.TextChoices):
    CASH = "cash", "Cash"
    MPESA = "mpesa", "M-Pesa"


class Sale(models.Model):
    employee = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="sales",
    )

    employee_name = models.CharField(max_length=320)

    # Prevent duplicate checkout requests.
    idempotency_key = models.UUIDField(editable=False)

    request_fingerprint = models.CharField(
        max_length=64,
        editable=False,
    )

    # All monetary values are stored in cents.
    total = models.PositiveBigIntegerField()
    cost_total = models.PositiveBigIntegerField()

    payment_method = models.CharField(
        max_length=10,
        choices=PaymentMethod.choices,
    )

    amount_received = models.PositiveBigIntegerField()
    change = models.PositiveBigIntegerField(default=0)

    payment_reference = models.CharField(
        max_length=100,
        blank=True,
        default="",
    )

    # Business information at the time of sale.
    business_name = models.CharField(max_length=100)

    business_phone = models.CharField(
        max_length=30,
        blank=True,
    )

    business_address = models.CharField(
        max_length=200,
        blank=True,
    )

    receipt_footer = models.CharField(
        max_length=200,
        blank=True,
    )

    created_at = models.DateTimeField(
        auto_now_add=True,
        db_index=True,
    )

    class Meta:
        ordering = ["-created_at", "-id"]

        constraints = [
            models.UniqueConstraint(
                fields=["employee", "idempotency_key"],
                name="sales_unique_employee_checkout",
            ),

            models.UniqueConstraint(
                fields=["payment_reference"],
                condition=(
                    Q(payment_method=PaymentMethod.MPESA)
                    & ~Q(payment_reference="")
                ),
                name="sales_unique_mpesa_reference",
            ),

            models.CheckConstraint(
                condition=Q(
                    total__gt=0,
                    total__lte=MAX_MONEY,
                    cost_total__gte=0,
                    cost_total__lte=MAX_MONEY,
                    amount_received__lte=MAX_MONEY,
                    change__lte=MAX_MONEY,
                ),
                name="sales_valid_amounts",
            ),

            models.CheckConstraint(
                condition=(
                    Q(
                        payment_method=PaymentMethod.CASH,
                        payment_reference="",
                        amount_received=F("total") + F("change"),
                    )
                    |
                    Q(
                        payment_method=PaymentMethod.MPESA,
                        amount_received=F("total"),
                        change=0,
                    )
                ),
                name="sales_valid_payment_math",
            ),
        ]

    @property
    def receipt_number(self):
        return f"SALE-{self.pk:06d}"

    @property
    def gross_profit(self):
        return self.total - self.cost_total

    def __str__(self):
        return self.receipt_number


class SaleItem(models.Model):
    sale = models.ForeignKey(
        Sale,
        on_delete=models.PROTECT,
        related_name="items",
    )

    product = models.ForeignKey(
        "products.Product",
        on_delete=models.PROTECT,
        related_name="sale_items",
    )

    stock_movement = models.OneToOneField(
        "inventory.StockMovement",
        on_delete=models.PROTECT,
        related_name="sale_item",
    )

    product_name = models.CharField(max_length=150)
    product_sku = models.CharField(max_length=64)

    quantity = models.PositiveIntegerField()

    unit_price = models.PositiveBigIntegerField()
    unit_cost = models.PositiveBigIntegerField()

    subtotal = models.PositiveBigIntegerField()

    class Meta:
        ordering = ["id"]

        constraints = [
            models.UniqueConstraint(
                fields=["sale", "product"],
                name="sales_unique_product_per_sale",
            ),

            models.CheckConstraint(
                condition=Q(
                    quantity__gt=0,
                    quantity__lte=MAX_STOCK,
                ),
                name="sales_valid_item_quantity",
            ),

            models.CheckConstraint(
                condition=Q(
                    unit_price__gt=0,
                    unit_price__lte=MAX_PRICE,
                    unit_cost__gte=0,
                    unit_cost__lte=MAX_PRICE,
                ),
                name="sales_valid_item_prices",
            ),

            models.CheckConstraint(
                condition=Q(
                    subtotal=F("quantity") * F("unit_price"),
                ),
                name="sales_valid_item_subtotal",
            ),
        ]

    def __str__(self):
        return (
            f"{self.sale.receipt_number} - "
            f"{self.product_name} x {self.quantity}"
        )