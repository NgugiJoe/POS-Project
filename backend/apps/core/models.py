from django.db import models


class BusinessSettings(models.Model):
    id = models.PositiveSmallIntegerField(
        primary_key=True,
        default=1,
        editable=False,
    )

    business_name = models.CharField(
        max_length=100,
        default="RetailShop",
    )

    phone = models.CharField(
        max_length=30,
        blank=True,
        default="",
    )

    address = models.CharField(
        max_length=200,
        blank=True,
        default="",
    )

    receipt_footer = models.CharField(
        max_length=200,
        blank=True,
        default="Thank you for shopping with us.",
    )

    updated_at = models.DateTimeField(
        auto_now=True,
    )

    class Meta:
        verbose_name = "Business Settings"
        verbose_name_plural = "Business Settings"

        constraints = [
            models.CheckConstraint(
                condition=models.Q(id=1),
                name="core_single_business_settings",
            ),
        ]

    def __str__(self):
        return self.business_name