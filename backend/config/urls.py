from django.contrib import admin
from django.urls import include, path


urlpatterns = [
    path("admin/", admin.site.urls),

    path(
        "api/",
        include("apps.core.urls"),
    ),

    path(
        "api/auth/",
        include("apps.accounts.urls"),
    ),

    path(
        "api/employees/",
        include("apps.accounts.employee_urls"),
    ),

    path(
        "api/",
        include("apps.products.urls"),
    ),

    path(
        "api/inventory/",
        include("apps.inventory.urls"),
    ),

    path(
        "api/sales/",
        include("apps.sales.urls"),
    ),

    path(
        "api/",
        include("apps.purchases.urls"),
    ),

    path(
        "api/expenses/",
        include("apps.expenses.urls"),
    ),

    path(
        "api/reports/",
        include("apps.reports.urls"),
    ),
]