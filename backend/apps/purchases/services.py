import hashlib
import json

from django.db import IntegrityError, transaction
from django.db.models import Sum
from django.shortcuts import get_object_or_404

from rest_framework.exceptions import (
    APIException,
    PermissionDenied,
    ValidationError,
)

from apps.accounts.models import User

from apps.products.models import (
    Product,
    MAX_STOCK,
    MAX_PRICE,
)

from apps.inventory.models import MovementType
from apps.inventory.services import record_locked_movement

from apps.sales.models import MAX_MONEY

from .models import (
    Supplier,
    Purchase,
    PurchaseItem,
    PurchasePayment,
)


class PurchaseConflict(APIException):
    status_code = 409
    default_detail = "Purchase information conflicts with an existing record."
    default_code = "purchase_conflict"


def constraint_name(exc):
    diagnostics = getattr(exc.__cause__, "diag", None)

    return getattr(
        diagnostics,
        "constraint_name",
        None,
    )


def lock_management_employee(employee: User) -> User:
    current_employee = (
        User.objects
        .select_for_update(no_key=True)
        .filter(pk=employee.pk)
        .first()
    )

    if (
        current_employee is None
        or not current_employee.is_active
        or current_employee.role not in (
            User.Role.OWNER,
            User.Role.MANAGER,
        )
        or current_employee.session_revision
            != employee.session_revision
    ):
        raise PermissionDenied(
            "An active owner or manager account is required."
        )

    return current_employee


@transaction.atomic
def save_supplier(
    *,
    employee: User,
    changes: dict,
    supplier_id: int | None = None,
) -> Supplier:

    lock_management_employee(employee)

    if supplier_id is None:
        supplier = Supplier()
    else:
        supplier = get_object_or_404(
            Supplier.objects.select_for_update(),
            pk=supplier_id,
        )

    for field, value in changes.items():
        if field not in ("name", "phone"):
            raise ValidationError({
                field: "This field cannot be modified.",
            })

        setattr(supplier, field, value.strip())

    if not supplier.name or len(supplier.name) > 150:
        raise ValidationError({
            "name": "Enter a valid supplier name.",
        })

    try:
        with transaction.atomic():
            supplier.save()

    except IntegrityError as exc:
        if (
            constraint_name(exc)
            == "purchases_supplier_name_ci_unique"
        ):
            raise ValidationError({
                "name": "A supplier with this name already exists.",
            }) from exc

        raise

    return supplier

def calculate_weighted_average(
    *,
    current_quantity: int,
    current_cost: int,
    received_quantity: int,
    received_cost: int,
) -> int:

    if (
        current_quantity < 0
        or received_quantity <= 0
        or not 0 <= current_cost <= MAX_PRICE
        or not 1 <= received_cost <= MAX_PRICE
    ):
        raise ValidationError(
            "Invalid inventory costing information."
        )

    new_quantity = (
        current_quantity + received_quantity
    )

    if new_quantity > MAX_STOCK:
        raise ValidationError({
            "quantity": "The resulting stock is too large.",
        })

    combined_cost = (
        current_quantity * current_cost
        + received_quantity * received_cost
    )

    # Integer arithmetic with half-up rounding.
    return (
        combined_cost + new_quantity // 2
    ) // new_quantity


def purchase_fingerprint(
    *,
    supplier_id,
    invoice_reference,
    items,
    amount_paid,
):
    payload = {
        "supplier_id": supplier_id,
        "invoice_reference": invoice_reference,

        "items": sorted(
            items,
            key=lambda item: item["product_id"],
        ),

        "amount_paid": amount_paid,
    }

    encoded = json.dumps(
        payload,
        sort_keys=True,
        separators=(",", ":"),
    ).encode("utf-8")

    return hashlib.sha256(encoded).hexdigest()


@transaction.atomic
def receive_purchase(
    *,
    employee: User,
    idempotency_key,
    supplier_id: int,
    invoice_reference: str,
    items: list[dict],
    amount_paid: int,
) -> tuple[Purchase, bool]:
    """
    Input must pass PurchaseInputSerializer validation.

    Returns:
        (purchase, True)  - new purchase
        (purchase, False) - identical request already processed
    """

    employee = lock_management_employee(employee)

    invoice_reference = (
        invoice_reference.strip().upper()
    )

    fingerprint = purchase_fingerprint(
        supplier_id=supplier_id,
        invoice_reference=invoice_reference,
        items=items,
        amount_paid=amount_paid,
    )

    existing = Purchase.objects.filter(
        employee=employee,
        idempotency_key=idempotency_key,
    ).first()

    if existing is not None:
        if existing.request_fingerprint != fingerprint:
            raise PurchaseConflict(
                "This purchase key was already used "
                "with different transaction details."
            )

        return existing, False

    supplier = get_object_or_404(
        Supplier,
        pk=supplier_id,
    )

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

    # Lock products in the same order as Sales.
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
            "items": "One or more products do not exist.",
        })

    total = 0
    prepared_items = []

    # Validate every product before modifying inventory.
    for item in items:
        product = products[item["product_id"]]

        quantity = item["quantity"]
        unit_cost = item["unit_cost"]

        if not product.is_active:
            raise ValidationError({
                "items": (
                    f"{product.name} is inactive. "
                    "Reactivate it before purchasing stock."
                ),
            })

        if not 1 <= quantity <= MAX_STOCK:
            raise ValidationError({
                "quantity": "Invalid purchase quantity.",
            })

        if not 1 <= unit_cost <= MAX_PRICE:
            raise ValidationError({
                "unitCost": "Invalid purchase unit cost.",
            })

        new_buying_price = calculate_weighted_average(
            current_quantity=product.stock_quantity,
            current_cost=product.buying_price,
            received_quantity=quantity,
            received_cost=unit_cost,
        )

        subtotal = quantity * unit_cost

        total += subtotal

        if total > MAX_MONEY:
            raise ValidationError({
                "items": "Purchase amount is too large.",
            })

        prepared_items.append({
            "product": product,
            "quantity": quantity,
            "unit_cost": unit_cost,
            "subtotal": subtotal,

            "previous_buying_price": product.buying_price,
            "new_buying_price": new_buying_price,
        })

    if not 0 <= amount_paid <= total:
        raise ValidationError({
            "amountPaid": (
                "The initial payment cannot exceed "
                "the purchase total."
            ),
        })

    # Create the invoice before increasing stock.
    try:
        with transaction.atomic():
            purchase = Purchase.objects.create(
                supplier=supplier,
                supplier_name=supplier.name,

                employee=employee,
                employee_name=employee.display_name,

                invoice_reference=invoice_reference,

                total=total,

                idempotency_key=idempotency_key,
                request_fingerprint=fingerprint,
            )

    except IntegrityError as exc:
        if (
            constraint_name(exc)
            == "purchases_unique_supplier_invoice"
        ):
            raise PurchaseConflict(
                "This invoice reference has already "
                "been recorded for this supplier."
            ) from exc

        raise

    purchase_items = []

    for item in prepared_items:
        product = item["product"]

        movement = record_locked_movement(
            product=product,
            employee=employee,
            movement_type=MovementType.PURCHASE,
            quantity=item["quantity"],
            notes=(
                f"Supplier purchase "
                f"{purchase.purchase_number}."
            ),
            unit_cost=item["unit_cost"],
        )

        # Update the weighted average buying cost.
        # Do not modify the product selling price.
        product.buying_price = item["new_buying_price"]

        product.save(
            update_fields=[
                "buying_price",
                "updated_at",
            ],
        )

        purchase_items.append(
            PurchaseItem(
                purchase=purchase,

                product=product,
                stock_movement=movement,

                product_name=product.name,
                product_sku=product.sku,

                quantity=item["quantity"],
                unit_cost=item["unit_cost"],
                subtotal=item["subtotal"],

                previous_buying_price=(
                    item["previous_buying_price"]
                ),

                new_buying_price=(
                    item["new_buying_price"]
                ),
            )
        )

    PurchaseItem.objects.bulk_create(
        purchase_items,
    )

    # Record the initial payment, if one was made.
    if amount_paid > 0:
        PurchasePayment.objects.create(
            purchase=purchase,

            employee=employee,
            employee_name=employee.display_name,

            amount=amount_paid,
        )

    return purchase, True

@transaction.atomic
def record_purchase_payment(
    *,
    employee: User,
    purchase_id: int,
    idempotency_key,
    amount: int,
) -> tuple[Purchase, bool]:

    employee = lock_management_employee(employee)

    # Serialize payments made against the same purchase.
    purchase = get_object_or_404(
        Purchase.objects.select_for_update(),
        pk=purchase_id,
    )

    existing = PurchasePayment.objects.filter(
        purchase=purchase,
        idempotency_key=idempotency_key,
    ).first()

    if existing is not None:
        if (
            existing.amount != amount
            or existing.employee_id != employee.pk
        ):
            raise PurchaseConflict(
                "This payment key was already used "
                "with different payment details."
            )

        return purchase, False

    paid = PurchasePayment.objects.filter(
        purchase=purchase,
    ).aggregate(
        total=Sum("amount", default=0),
    )["total"]

    balance = purchase.total - paid

    if amount <= 0:
        raise ValidationError({
            "amount": "Enter a positive payment amount.",
        })

    if amount > balance:
        raise ValidationError({
            "amount": (
                "The payment exceeds the outstanding balance."
            ),
        })

    PurchasePayment.objects.create(
        purchase=purchase,

        employee=employee,
        employee_name=employee.display_name,

        amount=amount,
        idempotency_key=idempotency_key,
    )

    return purchase, True