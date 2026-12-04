from django.contrib.auth.models import (
    AbstractUser,
    UserManager,
)
from django.db import models


class EmployeeManager(UserManager):

    def create_superuser(
        self,
        username,
        email=None,
        password=None,
        **extra_fields,
    ):
        extra_fields.setdefault("role", "owner")

        if extra_fields.get("role") != "owner":
            raise ValueError(
                "A superuser must have the owner role."
            )

        return super().create_superuser(
            username,
            email,
            password,
            **extra_fields,
        )


class User(AbstractUser):

    class Role(models.TextChoices):
        OWNER = "owner", "Owner"
        MANAGER = "manager", "Manager"
        CASHIER = "cashier", "Cashier"

    role = models.CharField(
        max_length=20,
        choices=Role.choices,
        default=Role.CASHIER,
        db_index=True,
    )

    objects = EmployeeManager()

    @property
    def display_name(self) -> str:
        return self.get_full_name() or self.username

    class Meta:
        verbose_name = "Employee"
        verbose_name_plural = "Employees"
        ordering = ["username"]

    def __str__(self) -> str:
        return f"{self.display_name} ({self.get_role_display()})"