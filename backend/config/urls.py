from django.contrib import admin
from django.urls import include, path


urlpatterns = [
    # Django administration
    path(
        "admin/",
        admin.site.urls,
    ),

    # Health check and business settings
    path(
        "api/",
        include("apps.core.urls"),
    ),

    # Authentication
    path(
        "api/auth/",
        include("apps.accounts.urls"),
    ),

    # Employee management
    path(
        "api/employees/",
        include("apps.accounts.employee_urls"),
    ),
]