from django.contrib import admin
from django.urls import include, path


urlpatterns = [
    # Django administration
    path(
        "admin/",
        admin.site.urls,
    ),

    # System health
    path(
        "api/",
        include("apps.core.urls"),
    ),

    # Employee authentication
    path(
        "api/auth/",
        include("apps.accounts.urls"),
    ),
]