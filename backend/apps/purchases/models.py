from django.conf import settings
from django.db import models
from django.db.models import F, Q
from django.db.models.functions import Lower

from apps.products.models import MAX_PRICE, MAX_STOCK
from apps.sales.models import MAX_MONEY


class Supplier(models.Model):
    name = models.CharField(max_length=150)

    phone = models.CharField(
        max_length=30,
        blank=True,
        default="",
    )

    created_at = models.DateTimeField(auto_now_add=True)

    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["name", "id"]

        constraints = [
            models.UniqueConstraint(
                Lower("name"),
                name="purchases_supplier_name_ci_unique",
            ),
        ]

    def __str__(self):
        return self.name


class Purchase(models.Model):
    supplier = models.ForeignKey(
        Supplier,
        on_delete=models.PROTECT,
        related_name="purchases",
    )

    employee = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="recorded_purchases",
    )

    # Preserve historical information.
    supplier_name = models.CharField(max_length=150)
    employee_name = models.CharField(max_length=320)

    invoice_reference = models.CharField(
        max_length=100,
        blank=True,
        default="",
    )

    total = models.PositiveBigIntegerField()

    idempotency_key = models.UUIDField(editable=False)

    request_fingerprint = models.CharField(
        max_length=64,
        editable=False,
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
                name="purchases_unique_employee_request",
            ),

            models.UniqueConstraint(
                "supplier",
                Lower("invoice_reference"),
                condition=~Q(invoice_reference=""),
                name="purchases_unique_supplier_invoice",
            ),

            models.CheckConstraint(
                condition=Q(
                    total__gt=0,
                    total__lte=MAX_MONEY,
                ),
                name="purchases_valid_total",
            ),
        ]

    @property
    def purchase_number(self):
        return f"PUR-{self.pk:06d}"

    def __str__(self):
        return self.purchase_number


class PurchaseItem(models.Model):
    purchase = models.ForeignKey(
        Purchase,
        on_delete=models.PROTECT,
        related_name="items",
    )

    product = models.ForeignKey(
        "products.Product",
        on_delete=models.PROTECT,
        related_name="purchase_items",
    )

    stock_movement = models.OneToOneField(
        "inventory.StockMovement",
        on_delete=models.PROTECT,
        related_name="purchase_item",
    )

    product_name = models.CharField(max_length=150)

    product_sku = models.CharField(max_length=64)

    quantity = models.PositiveIntegerField()

    unit_cost = models.PositiveBigIntegerField()

    subtotal = models.PositiveBigIntegerField()

    previous_buying_price = models.PositiveBigIntegerField()

    new_buying_price = models.PositiveBigIntegerField()

    class Meta:
        ordering = ["id"]

        constraints = [
            models.UniqueConstraint(
                fields=["purchase", "product"],
                name="purchases_unique_product_per_purchase",
            ),

            models.CheckConstraint(
                condition=Q(
                    quantity__gt=0,
                    quantity__lte=MAX_STOCK,
                ),
                name="purchases_valid_item_quantity",
            ),

            models.CheckConstraint(
                condition=Q(
                    unit_cost__gt=0,
                    unit_cost__lte=MAX_PRICE,

                    previous_buying_price__gte=0,
                    previous_buying_price__lte=MAX_PRICE,

                    new_buying_price__gte=0,
                    new_buying_price__lte=MAX_PRICE,
                ),
                name="purchases_valid_item_costs",
            ),

            models.CheckConstraint(
                condition=Q(
                    subtotal=F("quantity") * F("unit_cost"),
                ),
                name="purchases_valid_item_subtotal",
            ),
        ]

    def __str__(self):
        return (
            f"{self.purchase.purchase_number} - "
            f"{self.product_name} x {self.quantity}"
        )


class PurchasePayment(models.Model):
    purchase = models.ForeignKey(
        Purchase,
        on_delete=models.PROTECT,
        related_name="payments",
    )

    employee = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="supplier_payments",
    )

    employee_name = models.CharField(max_length=320)

    amount = models.PositiveBigIntegerField()

    # Initial purchase payments do not require
    # a separate payment idempotency key.
    idempotency_key = models.UUIDField(
        null=True,
        blank=True,
        editable=False,
    )

    created_at = models.DateTimeField(
        auto_now_add=True,
        db_index=True,
    )

    class Meta:
        ordering = ["created_at", "id"]

        constraints = [
            models.UniqueConstraint(
                fields=["purchase", "idempotency_key"],
                name="purchases_unique_payment_request",
            ),

            models.CheckConstraint(
                condition=Q(
                    amount__gt=0,
                    amount__lte=MAX_MONEY,
                ),
                name="purchases_valid_payment_amount",
            ),
        ]

    def __str__(self):
        return (
            f"{self.purchase.purchase_number} - "
            f"Payment {self.pk}"
        )