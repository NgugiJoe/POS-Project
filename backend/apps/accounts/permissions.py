from rest_framework.permissions import (
    BasePermission,
    SAFE_METHODS,
)

from .models import User


class IsActiveEmployee(BasePermission):
    message = "An active employee account is required."

    def has_permission(self, request, view):
        user = request.user

        return bool(
            user
            and user.is_authenticated
            and user.is_active
            and user.role in User.Role.values
        )


class IsOwner(IsActiveEmployee):
    message = "Owner access is required."

    def has_permission(self, request, view):
        return (
            super().has_permission(request, view)
            and request.user.role == User.Role.OWNER
        )


class IsOwnerOrManager(IsActiveEmployee):
    message = "Owner or manager access is required."

    def has_permission(self, request, view):
        return (
            super().has_permission(request, view)
            and request.user.role in (
                User.Role.OWNER,
                User.Role.MANAGER,
            )
        )


class IsOwnerOrReadOnly(IsActiveEmployee):
    message = "Only the owner can modify this information."

    def has_permission(self, request, view):
        if not super().has_permission(request, view):
            return False

        return (
            request.method in SAFE_METHODS
            or request.user.role == User.Role.OWNER
        )