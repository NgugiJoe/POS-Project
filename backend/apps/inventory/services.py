from django.db import connection, transaction
from django.shortcuts import get_object_or_404

from rest_framework.exceptions import ValidationError

from apps.products.models import (
    Product,
    MAX_STOCK,
    MAX_PRICE,
)

from .models import (
    StockMovement,
    MovementType,
    INCREASE_TYPES,
    DECREASE_TYPES,
    MANUAL_ADJUSTMENT_TYPES,
)


def record_locked_movement(
    *,
    product: Product,
    employee,
    movement_type: str,
    quantity: int,
    notes: str,
    unit_cost: int | None = None,
) -> StockMovement:
    """
    Record a movement for a product already locked
    by the calling transaction.

    The caller must either hold a row lock or have
    created the product within the same transaction.
    """

    if not connection.in_atomic_block:
        raise RuntimeError(
            "Stock movements require a database transaction."
        )

    if movement_type not in (
        *INCREASE_TYPES,
        *DECREASE_TYPES,
    ):
        raise ValidationError({
            "type": "Invalid stock movement type.",
        })

    if (
        type(quantity) is not int
        or quantity <= 0
        or quantity > MAX_STOCK
    ):
        raise ValidationError({
            "quantity": "Enter a valid positive quantity.",
        })

    notes = notes.strip()

    if not notes or len(notes) > 500:
        raise ValidationError({
            "notes": "Enter valid movement notes.",
        })

    if (
        not product.is_active
        and movement_type in (
            MovementType.RESTOCK,
            MovementType.PURCHASE,
            MovementType.SALE,
        )
    ):
        raise ValidationError({
            "productId": "This product is inactive.",
        })

    previous_stock = product.stock_quantity

    if (
        movement_type == MovementType.OPENING
        and previous_stock != 0
    ):
        raise ValidationError({
            "type": "Opening stock requires a zero balance.",
        })

    if movement_type in INCREASE_TYPES:
        new_stock = previous_stock + quantity
    else:
        new_stock = previous_stock - quantity

    if new_stock < 0:
        raise ValidationError({
            "quantity": (
                f"Insufficient stock for {product.name}. "
                f"Only {previous_stock} available."
            ),
        })

    if new_stock > MAX_STOCK:
        raise ValidationError({
            "quantity": "The resulting stock is too large.",
        })

    movement_cost = (
        product.buying_price
        if unit_cost is None
        else unit_cost
    )

    if (
        type(movement_cost) is not int
        or not 0 <= movement_cost <= MAX_PRICE
    ):
        raise ValidationError({
            "unitCost": "Invalid movement unit cost.",
        })

    # Update the available stock.
    product.stock_quantity = new_stock

    product.save(
        update_fields=[
            "stock_quantity",
            "updated_at",
        ],
    )

    # Record the corresponding movement.
    return StockMovement.objects.create(
        product=product,
        employee=employee,

        product_name=product.name,
        product_sku=product.sku,
        employee_name=employee.display_name,

        movement_type=movement_type,
        quantity=quantity,

        previous_stock=previous_stock,
        new_stock=new_stock,

        unit_cost=movement_cost,
        notes=notes,
    )


@transaction.atomic
def adjust_stock(
    *,
    employee,
    product_id: int,
    movement_type: str,
    quantity: int,
    notes: str,
) -> StockMovement:

    if movement_type not in MANUAL_ADJUSTMENT_TYPES:
        raise ValidationError({
            "type": "This adjustment type is not allowed.",
        })

    # Lock this product until the transaction finishes.
    product = get_object_or_404(
        Product.objects.select_for_update(),
        pk=product_id,
    )

    return record_locked_movement(
        product=product,
        employee=employee,
        movement_type=movement_type,
        quantity=quantity,
        notes=notes,
    )