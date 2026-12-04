from django.urls import path

from .views import (
    health_check,
    BusinessSettingsView,
)


urlpatterns = [
    path(
        "health/",
        health_check,
        name="health-check",
    ),

    path(
        "settings/",
        BusinessSettingsView.as_view(),
        name="business-settings",
    ),
]