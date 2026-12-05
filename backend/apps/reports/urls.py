from django.urls import path

from .views import (
    FinancialReportView,
    DashboardView,
)


urlpatterns = [
    path(
        "financial/",
        FinancialReportView.as_view(),
        name="financial-report",
    ),

    path(
        "dashboard/",
        DashboardView.as_view(),
        name="dashboard-report",
    ),
]