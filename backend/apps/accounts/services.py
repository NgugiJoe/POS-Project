from django.contrib.auth.password_validation import (
    validate_password,
)

from django.core.exceptions import (
    ValidationError as DjangoValidationError,
)

from django.db import IntegrityError, transaction
from django.shortcuts import get_object_or_404

from rest_framework.exceptions import (
    PermissionDenied,
    ValidationError,
)

from .models import User


def set_employee_name(user: User, name: str):
    parts = name.strip().split(maxsplit=1)

    user.first_name = parts[0]
    user.last_name = parts[1] if len(parts) > 1 else ""


def check_username(
    username: str,
    employee_id: int | None = None,
):
    queryset = User.objects.filter(
        username__iexact=username,
    )

    if employee_id is not None:
        queryset = queryset.exclude(pk=employee_id)

    if queryset.exists():
        raise ValidationError({
            "username": "This username is already in use.",
        })


def check_password_strength(
    password: str,
    user: User,
    field: str = "password",
):
    try:
        validate_password(password, user=user)

    except DjangoValidationError as exc:
        raise ValidationError({
            field: exc.messages,
        }) from exc


def save_user_record(
    user: User,
    *,
    creating: bool = False,
):
    try:
        with transaction.atomic():
            user.save(force_insert=creating)

    except IntegrityError as exc:
        cause = exc.__cause__
        diagnostics = getattr(cause, "diag", None)

        constraint = getattr(
            diagnostics,
            "constraint_name",
            None,
        )

        if constraint == "accounts_username_ci_unique":
            raise ValidationError({
                "username": "This username is already in use.",
            }) from exc

        # Handle a concurrent collision on the original
        # Django username uniqueness constraint as well.
        if User.objects.filter(
            username__iexact=user.username,
        ).exclude(pk=user.pk).exists():
            raise ValidationError({
                "username": "This username is already in use.",
            }) from exc

        raise


def get_editable_employee(employee_id: int) -> User:
    user = get_object_or_404(
        User.objects.select_for_update(),
        pk=employee_id,
    )

    if (
        user.role == User.Role.OWNER
        or user.is_superuser
        or user.is_staff
    ):
        raise PermissionDenied(
            "Protected administrator accounts "
            "cannot be modified through this endpoint."
        )

    return user


@transaction.atomic
def create_employee(
    *,
    name: str,
    username: str,
    role: str,
    password: str,
) -> User:

    username = username.strip().lower()

    if role not in (
        User.Role.MANAGER,
        User.Role.CASHIER,
    ):
        raise ValidationError({
            "role": "Select a valid employee role.",
        })

    check_username(username)

    user = User(
        username=username,
        role=role,
        is_active=True,
        is_staff=False,
        is_superuser=False,
    )

    set_employee_name(user, name)

    check_password_strength(password, user)

    user.set_password(password)

    save_user_record(user, creating=True)

    return user


@transaction.atomic
def update_employee(
    employee_id: int,
    changes: dict,
) -> User:

    user = get_editable_employee(employee_id)

    previous_role = user.role
    previous_status = user.is_active

    if "name" in changes:
        set_employee_name(
            user,
            changes["name"],
        )

    if "username" in changes:
        username = changes["username"].strip().lower()

        check_username(
            username,
            employee_id=user.pk,
        )

        user.username = username

    if "role" in changes:
        role = changes["role"]

        if role not in (
            User.Role.MANAGER,
            User.Role.CASHIER,
        ):
            raise ValidationError({
                "role": "Select a valid employee role.",
            })

        user.role = role

    if "isActive" in changes:
        user.is_active = changes["isActive"]

    if (
        user.role != previous_role
        or user.is_active != previous_status
    ):
        user.session_revision += 1

    save_user_record(user)

    return user


@transaction.atomic
def reset_employee_password(
    employee_id: int,
    new_password: str,
) -> None:

    user = get_editable_employee(employee_id)

    check_password_strength(
        new_password,
        user,
        field="newPassword",
    )

    user.set_password(new_password)

    user.session_revision += 1

    user.save(
        update_fields=[
            "password",
            "session_revision",
        ],
    )


@transaction.atomic
def change_own_password(
    employee_id: int,
    current_password: str,
    new_password: str,
) -> User:

    user = get_object_or_404(
        User.objects.select_for_update(),
        pk=employee_id,
    )

    if not user.is_active:
        raise PermissionDenied(
            "This employee account is inactive."
        )

    if not user.check_password(current_password):
        raise ValidationError({
            "currentPassword": (
                "The current password is incorrect."
            ),
        })

    if user.check_password(new_password):
        raise ValidationError({
            "newPassword": (
                "Choose a different password."
            ),
        })

    check_password_strength(
        new_password,
        user,
        field="newPassword",
    )

    user.set_password(new_password)

    user.session_revision += 1

    user.save(
        update_fields=[
            "password",
            "session_revision",
        ],
    )

    return user