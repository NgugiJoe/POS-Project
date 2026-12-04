from django.conf import settings
from django.db import models
from django.db.models import F, Q

from apps.products.models import (
    MAX_STOCK,
    MAX_PRICE,
)


class MovementType(models.TextChoices):
    OPENING = "opening", "Opening Stock"
    RESTOCK = "restock", "Restocking"
    DAMAGE = "damage", "Damaged Goods"
    EXPIRED = "expired", "Expired Goods"
    LOSS = "loss", "Lost or Missing Stock"

    ADJUSTMENT_IN = (
        "adjustment-in",
        "Stock Correction (Increase)",
    )

    ADJUSTMENT_OUT = (
        "adjustment-out",
        "Stock Correction (Decrease)",
    )

    SALE = "sale", "Customer Sale"
    PURCHASE = "purchase", "Supplier Purchase"


INCREASE_TYPES = (
    MovementType.OPENING,
    MovementType.RESTOCK,
    MovementType.ADJUSTMENT_IN,
    MovementType.PURCHASE,
)

DECREASE_TYPES = (
    MovementType.DAMAGE,
    MovementType.EXPIRED,
    MovementType.LOSS,
    MovementType.ADJUSTMENT_OUT,
    MovementType.SALE,
)

MANUAL_ADJUSTMENT_TYPES = (
    MovementType.RESTOCK,
    MovementType.DAMAGE,
    MovementType.EXPIRED,
    MovementType.LOSS,
    MovementType.ADJUSTMENT_IN,
    MovementType.ADJUSTMENT_OUT,
)


class StockMovement(models.Model):
    product = models.ForeignKey(
        "products.Product",
        on_delete=models.PROTECT,
        related_name="stock_movements",
    )

    employee = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="stock_movements",
    )

    # Preserve historical names.
    product_name = models.CharField(max_length=150)
    product_sku = models.CharField(max_length=64)
    employee_name = models.CharField(max_length=320)

    movement_type = models.CharField(
        max_length=20,
        choices=MovementType.choices,
    )

    quantity = models.PositiveIntegerField()

    previous_stock = models.PositiveIntegerField()
    new_stock = models.PositiveIntegerField()

    # Unit cost at the time of the movement, in cents.
    unit_cost = models.PositiveBigIntegerField()

    notes = models.CharField(max_length=500)

    created_at = models.DateTimeField(
        auto_now_add=True,
        db_index=True,
    )

    class Meta:
        ordering = ["-created_at", "-id"]

        constraints = [
            models.CheckConstraint(
                condition=Q(
                    quantity__gt=0,
                    quantity__lte=MAX_STOCK,
                ),
                name="inventory_positive_quantity",
            ),

            models.CheckConstraint(
                condition=Q(
                    previous_stock__gte=0,
                    previous_stock__lte=MAX_STOCK,
                    new_stock__gte=0,
                    new_stock__lte=MAX_STOCK,
                ),
                name="inventory_valid_balances",
            ),

            models.CheckConstraint(
                condition=Q(
                    unit_cost__gte=0,
                    unit_cost__lte=MAX_PRICE,
                ),
                name="inventory_valid_unit_cost",
            ),

            models.CheckConstraint(
                condition=(
                    Q(
                        movement_type__in=INCREASE_TYPES,
                        new_stock=F("previous_stock") + F("quantity"),
                    )
                    |
                    Q(
                        movement_type__in=DECREASE_TYPES,
                        new_stock=F("previous_stock") - F("quantity"),
                    )
                ),
                name="inventory_valid_movement_math",
            ),

            models.CheckConstraint(
                condition=(
                    ~Q(movement_type=MovementType.OPENING)
                    | Q(previous_stock=0)
                ),
                name="inventory_valid_opening_stock",
            ),
        ]

    def __str__(self):
        return (
            f"{self.product_name} - "
            f"{self.get_movement_type_display()} "
            f"({self.quantity})"
        )