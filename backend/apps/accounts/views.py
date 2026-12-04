import json

from django.contrib.auth import authenticate, login, logout
from django.http import HttpRequest, JsonResponse
from django.middleware.csrf import get_token
from django.views.decorators.cache import never_cache
from django.views.decorators.csrf import csrf_protect
from django.views.decorators.http import (
    require_GET,
    require_POST,
)

from .models import User


def employee_data(user: User) -> dict:
    return {
        "id": user.pk,
        "name": user.display_name,
        "username": user.username,
        "role": user.role,
        "isActive": user.is_active,
    }


@never_cache
@require_GET
def csrf_token(request: HttpRequest) -> JsonResponse:

    return JsonResponse(
        {
            "csrfToken": get_token(request),
        }
    )


@never_cache
@require_POST
@csrf_protect
def login_view(request: HttpRequest) -> JsonResponse:

    if request.content_type != "application/json":
        return JsonResponse(
            {
                "detail": "Content-Type must be application/json.",
            },
            status=415,
        )

    try:
        data = json.loads(request.body)

    except (json.JSONDecodeError, UnicodeDecodeError):
        return JsonResponse(
            {
                "detail": "Invalid request data.",
            },
            status=400,
        )

    if not isinstance(data, dict):
        return JsonResponse(
            {
                "detail": "Invalid request data.",
            },
            status=400,
        )

    username = data.get("username")
    password = data.get("password")

    if (
        not isinstance(username, str)
        or not isinstance(password, str)
        or not username.strip()
        or not password
        or len(username) > 150
        or len(password) > 4096
    ):
        return JsonResponse(
            {
                "detail": "Enter a valid username and password.",
            },
            status=400,
        )

    user = authenticate(
        request,
        username=username.strip(),
        password=password,
    )

    if user is None or not user.is_active:
        return JsonResponse(
            {
                "detail": "Invalid username or password.",
            },
            status=401,
        )

    login(request, user)

    return JsonResponse(
        {
            "employee": employee_data(user),
            "csrfToken": get_token(request),
        }
    )


@never_cache
@require_GET
def current_employee(request: HttpRequest) -> JsonResponse:

    user = request.user

    if not user.is_authenticated or not user.is_active:
        return JsonResponse(
            {
                "detail": "Authentication required.",
            },
            status=401,
        )

    return JsonResponse(
        {
            "employee": employee_data(user),
        }
    )


@never_cache
@require_POST
@csrf_protect
def logout_view(request: HttpRequest) -> JsonResponse:

    logout(request)

    return JsonResponse(
        {
            "detail": "Signed out successfully.",
        }
    )