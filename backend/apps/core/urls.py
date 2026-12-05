from django.urls import path

from .views import (
    health_check,
    BusinessSettingsView,
)


from .recovery import RecoveryView

urlpatterns = [
    path("integration/recovery/", RecoveryView.as_view(), name="integration-recovery"),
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