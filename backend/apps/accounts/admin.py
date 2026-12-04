from django.contrib import admin
from django.contrib.auth.admin import (
    UserAdmin as DjangoUserAdmin,
)

from .models import User


@admin.register(User)
class UserAdmin(DjangoUserAdmin):

    list_display = (
        "username",
        "first_name",
        "last_name",
        "role",
        "is_active",
        "is_staff",
        "last_login",
    )

    list_filter = (
        "role",
        "is_active",
        "is_staff",
        "is_superuser",
    )

    search_fields = (
        "username",
        "first_name",
        "last_name",
        "email",
    )

    ordering = ("username",)

    readonly_fields = (
        "role",
        "last_login",
        "date_joined",
    )

    fieldsets = DjangoUserAdmin.fieldsets + (
        (
            "RetailShop Access",
            {
                "fields": ("role",),
            },
        ),
    )


admin.site.site_header = "RetailShop Administration"
admin.site.site_title = "RetailShop Admin"
admin.site.index_title = "Business Management"