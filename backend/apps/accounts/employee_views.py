from django.contrib.auth import update_session_auth_hash
from django.shortcuts import get_object_or_404
from django.utils.decorators import method_decorator
from django.views.decorators.cache import never_cache

from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import User

from .permissions import (
    IsOwner,
    IsActiveEmployee,
)

from .serializers import (
    EmployeeSerializer,
    EmployeeCreateSerializer,
    EmployeeUpdateSerializer,
    ResetPasswordSerializer,
    ChangePasswordSerializer,
)

from .services import (
    create_employee,
    update_employee,
    reset_employee_password,
    change_own_password,
)


@method_decorator(never_cache, name="dispatch")
class EmployeeListView(APIView):
    permission_classes = [IsOwner]

    def get(self, request):
        employees = User.objects.all()

        serializer = EmployeeSerializer(
            employees,
            many=True,
        )

        return Response(serializer.data)

    def post(self, request):
        serializer = EmployeeCreateSerializer(
            data=request.data,
        )

        serializer.is_valid(
            raise_exception=True,
        )

        employee = create_employee(
            **serializer.validated_data,
        )

        return Response(
            EmployeeSerializer(employee).data,
            status=status.HTTP_201_CREATED,
        )


@method_decorator(never_cache, name="dispatch")
class EmployeeDetailView(APIView):
    permission_classes = [IsOwner]

    def get(self, request, employee_id):
        employee = get_object_or_404(
            User,
            pk=employee_id,
        )

        return Response(
            EmployeeSerializer(employee).data,
        )

    def patch(self, request, employee_id):
        serializer = EmployeeUpdateSerializer(
            data=request.data,
            partial=True,
        )

        serializer.is_valid(
            raise_exception=True,
        )

        employee = update_employee(
            employee_id,
            serializer.validated_data,
        )

        return Response(
            EmployeeSerializer(employee).data,
        )


@method_decorator(never_cache, name="dispatch")
class EmployeeResetPasswordView(APIView):
    permission_classes = [IsOwner]

    def post(self, request, employee_id):
        serializer = ResetPasswordSerializer(
            data=request.data,
        )

        serializer.is_valid(
            raise_exception=True,
        )

        reset_employee_password(
            employee_id,
            serializer.validated_data["newPassword"],
        )

        return Response({
            "detail": "Employee password reset successfully.",
        })


@method_decorator(never_cache, name="dispatch")
class ChangePasswordView(APIView):
    permission_classes = [IsActiveEmployee]

    def post(self, request):
        serializer = ChangePasswordSerializer(
            data=request.data,
        )

        serializer.is_valid(
            raise_exception=True,
        )

        user = change_own_password(
            request.user.pk,
            serializer.validated_data["currentPassword"],
            serializer.validated_data["newPassword"],
        )

        update_session_auth_hash(
            request,
            user,
        )

        return Response({
            "detail": "Password changed successfully.",
        })