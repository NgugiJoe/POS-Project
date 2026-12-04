from django.urls import path

from .views import (
    csrf_token,
    login_view,
    logout_view,
    current_employee,
)


urlpatterns = [
    path(
        "csrf/",
        csrf_token,
        name="csrf-token",
    ),

    path(
        "login/",
        login_view,
        name="employee-login",
    ),

    path(
        "me/",
        current_employee,
        name="current-employee",
    ),

    path(
        "logout/",
        logout_view,
        name="employee-logout",
    ),
]