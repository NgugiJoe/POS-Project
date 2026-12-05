import hashlib
import json

from django.db import transaction
from django.shortcuts import get_object_or_404

from rest_framework.exceptions import (
    APIException,
    ValidationError,
)

from apps.purchases.services import lock_management_employee

from .models import Expense


class ExpenseConflict(APIException):
    status_code = 409
    default_detail = "Expense request conflicts with an existing record."
    default_code = "expense_conflict"


def expense_fingerprint(
    *,
    category,
    description,
    amount,
    expense_date,
):
    payload = {
        "category": category,
        "description": description,
        "amount": amount,
        "expense_date": expense_date.isoformat(),
    }

    encoded = json.dumps(
        payload,
        sort_keys=True,
        separators=(",", ":"),
    ).encode("utf-8")

    return hashlib.sha256(encoded).hexdigest()


@transaction.atomic
def create_expense(
    *,
    employee,
    idempotency_key,
    category,
    description,
    amount,
    expense_date,
):
    """
    Input must pass ExpenseCreateSerializer validation.

    Returns:
        (expense, True)  - new expense
        (expense, False) - previously processed request
    """

    employee = lock_management_employee(employee)

    category = category.strip()
    description = description.strip()

    fingerprint = expense_fingerprint(
        category=category,
        description=description,
        amount=amount,
        expense_date=expense_date,
    )

    existing = Expense.objects.filter(
        employee=employee,
        idempotency_key=idempotency_key,
    ).first()

    if existing is not None:
        if existing.request_fingerprint != fingerprint:
            raise ExpenseConflict(
                "This expense key was already used "
                "with different expense details."
            )

        return existing, False

    expense = Expense.objects.create(
        category=category,
        description=description,
        amount=amount,
        expense_date=expense_date,

        employee=employee,
        employee_name=employee.display_name,

        updated_by=employee,

        idempotency_key=idempotency_key,
        request_fingerprint=fingerprint,
    )

    return expense, True


@transaction.atomic
def update_expense(
    *,
    employee,
    expense_id,
    changes,
):
    employee = lock_management_employee(employee)

    expense = get_object_or_404(
        Expense.objects.select_for_update(),
        pk=expense_id,
    )

    editable_fields = {
        "category",
        "description",
        "amount",
        "expense_date",
    }

    for field, value in changes.items():
        if field not in editable_fields:
            raise ValidationError({
                field: "This field cannot be modified.",
            })

        setattr(expense, field, value)

    expense.updated_by = employee

    expense.save()

    return expense