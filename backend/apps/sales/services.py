import hashlib
import json

from django.db import IntegrityError, transaction

from rest_framework.exceptions import (
    APIException,
    PermissionDenied,
    ValidationError,
)

from apps.accounts.models import User
from apps.core.models import BusinessSettings
from apps.products.models import Product

from apps.inventory.models import MovementType
from apps.inventory.services import record_locked_movement

from .models import (
    Sale,
    SaleItem,
    PaymentMethod,
    MAX_MONEY,
)


class CheckoutConflict(APIException):
    status_code = 409
    default_detail = "Checkout information has changed."
    default_code = "checkout_conflict"


def checkout_fingerprint(
    *,
    items,
    payment_method,
    amount_received,
    payment_reference,
    payment_confirmed,
):
    """
    Produce a stable identifier for the checkout contents.
    Reordering identical cart items does not change it.
    """

    payload = {
        "items": sorted(
            items,
            key=lambda item: item["product_id"],
        ),

        "payment_method": payment_method,
        "amount_received": amount_received,
        "payment_reference": payment_reference,
        "payment_confirmed": payment_confirmed,
    }

    encoded = json.dumps(
        payload,
        sort_keys=True,
        separators=(",", ":"),
    ).encode("utf-8")

    return hashlib.sha256(encoded).hexdigest()


@transaction.atomic
def complete_sale(
    *,
    employee: User,
    idempotency_key,
    items: list[dict],
    payment_method: str,
    amount_received: int,
    payment_reference: str = "",
    payment_confirmed: bool = False,
) -> tuple[Sale, bool]:
    """
    Returns:
        (sale, True)  - new completed sale
        (sale, False) - previously completed checkout

    Input must first pass CheckoutSerializer validation.
    """

    # Lock the employee account to serialize checkout
    # attempts made by the same employee.
    current_employee = (
        User.objects
        .select_for_update(no_key=True)
        .filter(pk=employee.pk)
        .first()
    )

    if (
        current_employee is None
        or not current_employee.is_active
        or current_employee.role not in User.Role.values
        or current_employee.session_revision
            != employee.session_revision
    ):
        raise PermissionDenied(
            "Your employee session is no longer valid."
        )

    employee = current_employee

    # Identify the exact contents of this checkout.
    fingerprint = checkout_fingerprint(
        items=items,
        payment_method=payment_method,
        amount_received=amount_received,
        payment_reference=payment_reference,
        payment_confirmed=payment_confirmed,
    )

    # Check for a completed request BEFORE checking stock.
    existing_sale = Sale.objects.filter(
        employee=employee,
        idempotency_key=idempotency_key,
    ).first()

    if existing_sale is not None:
        if existing_sale.request_fingerprint != fingerprint:
            raise CheckoutConflict(
                "This checkout key was already used "
                "with different transaction details."
            )

        return existing_sale, False

    if not items or len(items) > 100:
        raise ValidationError({
            "items": "Add between 1 and 100 products.",
        })

    product_ids = [
        item["product_id"]
        for item in items
    ]

    if len(product_ids) != len(set(product_ids)):
        raise ValidationError({
            "items": "Duplicate products are not allowed.",
        })

    # Lock all required products in a consistent order.
    locked_products = list(
        Product.objects
        .select_for_update()
        .filter(pk__in=product_ids)
        .order_by("pk")
    )

    products = {
        product.pk: product
        for product in locked_products
    }

    if len(products) != len(product_ids):
        raise ValidationError({
            "items": "One or more products no longer exist.",
        })

    prepared_items = []

    total = 0
    cost_total = 0

    # Validate all products before modifying stock.
    for item in items:
        product = products[item["product_id"]]

        quantity = item["quantity"]

        if not product.is_active:
            raise ValidationError({
                "items": f"{product.name} is inactive.",
            })

        if quantity <= 0:
            raise ValidationError({
                "items": "Quantity must be positive.",
            })

        if quantity > product.stock_quantity:
            raise ValidationError({
                "items": (
                    f"Insufficient stock for {product.name}. "
                    f"Only {product.stock_quantity} available."
                ),
            })

        if (
            item["expected_unit_price"]
            != product.selling_price
        ):
            raise CheckoutConflict(
                f"The selling price of {product.name} "
                "has changed. Refresh the product "
                "catalogue before completing this sale."
            )

        subtotal = quantity * product.selling_price
        item_cost = quantity * product.buying_price

        total += subtotal
        cost_total += item_cost

        if total > MAX_MONEY or cost_total > MAX_MONEY:
            raise ValidationError({
                "items": "Transaction amount is too large.",
            })

        prepared_items.append({
            "product": product,
            "quantity": quantity,
            "unit_price": product.selling_price,
            "unit_cost": product.buying_price,
            "subtotal": subtotal,
        })

    # Calculate payment information on the server.
    if payment_method == PaymentMethod.CASH:
        if amount_received < total:
            raise ValidationError({
                "amountReceived": (
                    "Cash received is less than the sale total."
                ),
            })

        change = amount_received - total

    elif payment_method == PaymentMethod.MPESA:
        if not payment_confirmed:
            raise ValidationError({
                "paymentConfirmed": (
                    "M-Pesa payment must be confirmed."
                ),
            })

        if amount_received != total:
            raise ValidationError({
                "amountReceived": (
                    "M-Pesa payment must equal the sale total."
                ),
            })

        change = 0

    else:
        raise ValidationError({
            "paymentMethod": "Invalid payment method.",
        })

    # Preserve the business details on this receipt.
    settings, _ = BusinessSettings.objects.get_or_create(
        pk=1,
    )

    try:
        with transaction.atomic():
            sale = Sale.objects.create(
                employee=employee,
                employee_name=employee.display_name,

                idempotency_key=idempotency_key,
                request_fingerprint=fingerprint,

                total=total,
                cost_total=cost_total,

                payment_method=payment_method,
                amount_received=amount_received,
                change=change,
                payment_reference=payment_reference,

                business_name=settings.business_name,
                business_phone=settings.phone,
                business_address=settings.address,
                receipt_footer=settings.receipt_footer,
            )

    except IntegrityError as exc:
        diagnostics = getattr(exc.__cause__, "diag", None)

        constraint = getattr(
            diagnostics,
            "constraint_name",
            None,
        )

        if constraint == "sales_unique_mpesa_reference":
            raise CheckoutConflict(
                "This M-Pesa reference has already "
                "been recorded on another sale."
            ) from exc

        raise

    # Deduct stock and create each sale item.
    sale_items = []

    for item in prepared_items:
        product = item["product"]

        movement = record_locked_movement(
            product=product,
            employee=employee,
            movement_type=MovementType.SALE,
            quantity=item["quantity"],
            notes=f"Customer sale {sale.receipt_number}.",
            unit_cost=item["unit_cost"],
        )

        sale_items.append(
            SaleItem(
                sale=sale,
                product=product,
                stock_movement=movement,

                product_name=product.name,
                product_sku=product.sku,

                quantity=item["quantity"],
                unit_price=item["unit_price"],
                unit_cost=item["unit_cost"],
                subtotal=item["subtotal"],
            )
        )

    SaleItem.objects.bulk_create(sale_items)

    return sale, True