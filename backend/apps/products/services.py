from django.db import IntegrityError, transaction
from django.shortcuts import get_object_or_404

from rest_framework.exceptions import ValidationError

from apps.inventory.models import MovementType

from apps.inventory.services import record_locked_movement

from .models import (
    Category,
    Product,
)


def get_category(name: str) -> Category:
    name = name.strip()

    if not name or len(name) > 100:
        raise ValidationError({
            "category": "Enter a valid category name.",
        })

    category, _ = Category.objects.get_or_create(
        name__iexact=name,
        defaults={"name": name},
    )

    return category


def save_product_record(product: Product):
    try:
        with transaction.atomic():
            product.save()

    except IntegrityError as exc:
        diagnostics = getattr(exc.__cause__, "diag", None)

        constraint = getattr(
            diagnostics,
            "constraint_name",
            None,
        )

        errors = {
            "products_sku_ci_unique": {
                "sku": "A product with this SKU already exists.",
            },

            "products_barcode_ci_unique": {
                "barcode": (
                    "A product with this barcode already exists."
                ),
            },
        }

        if constraint in errors:
            raise ValidationError(
                errors[constraint],
            ) from exc

        raise


def normalize_sku(value: str) -> str:
    value = value.strip().upper()

    if not value or len(value) > 64:
        raise ValidationError({
            "sku": "Enter a valid SKU.",
        })

    return value


@transaction.atomic
def create_product(
    *,
    employee,
    category: str,
    opening_stock: int = 0,
    **fields,
) -> Product:

    fields["sku"] = normalize_sku(fields["sku"])

    product = Product(
        category=get_category(category),
        stock_quantity=0,
        is_active=True,
        **fields,
    )

    save_product_record(product)

    if opening_stock > 0:
        record_locked_movement(
            product=product,
            employee=employee,
            movement_type=MovementType.OPENING,
            quantity=opening_stock,
            notes="Opening stock at product creation.",
        )

    return product


@transaction.atomic
def update_product(
    product_id: int,
    changes: dict,
) -> Product:

    product = get_object_or_404(
        Product.objects.select_for_update(),
        pk=product_id,
    )

    changes = dict(changes)

    # Protect the weighted average buying cost.
    if (
        product.stock_quantity > 0
        and "buying_price" in changes
        and changes["buying_price"] != product.buying_price
    ):
        raise ValidationError({
            "buyingPrice": (
                "Buying costs for existing stock are "
                "managed through supplier purchases."
            ),
        })

    if "category" in changes:
        product.category = get_category(
            changes.pop("category"),
        )

    if "sku" in changes:
        changes["sku"] = normalize_sku(changes["sku"])

    editable_fields = (
        "name",
        "sku",
        "barcode",
        "unit",
        "buying_price",
        "selling_price",
        "reorder_level",
        "is_active",
    )

    for field, value in changes.items():
        if field not in editable_fields:
            raise ValidationError({
                field: "This field cannot be modified.",
            })

        setattr(product, field, value)

    save_product_record(product)

    return product


@transaction.atomic
def rename_category(
    category_id: int,
    name: str,
) -> Category:

    category = get_object_or_404(
        Category.objects.select_for_update(),
        pk=category_id,
    )

    category.name = name.strip()

    try:
        with transaction.atomic():
            category.save(update_fields=["name"])

    except IntegrityError as exc:
        diagnostics = getattr(exc.__cause__, "diag", None)

        if getattr(
            diagnostics,
            "constraint_name",
            None,
        ) == "products_category_name_ci_unique":
            raise ValidationError({
                "name": "This category already exists.",
            }) from exc

        raise

    return category