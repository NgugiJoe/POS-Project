from django.urls import path

from .employee_views import (
    EmployeeListView,
    EmployeeDetailView,
    EmployeeResetPasswordView,
)


urlpatterns = [
    path(
        "",
        EmployeeListView.as_view(),
        name="employee-list",
    ),

    path(
        "<int:employee_id>/",
        EmployeeDetailView.as_view(),
        name="employee-detail",
    ),

    path(
        "<int:employee_id>/reset-password/",
        EmployeeResetPasswordView.as_view(),
        name="employee-reset-password",
    ),
]