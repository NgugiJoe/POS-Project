from rest_framework import serializers

from .models import User


class EmployeeSerializer(serializers.ModelSerializer):
    name = serializers.CharField(
        source="display_name",
        read_only=True,
    )

    isActive = serializers.BooleanField(
        source="is_active",
        read_only=True,
    )

    class Meta:
        model = User

        fields = (
            "id",
            "name",
            "username",
            "role",
            "isActive",
        )

        read_only_fields = fields


class EmployeeInputSerializer(serializers.Serializer):
    name = serializers.CharField(
        min_length=1,
        max_length=100,
    )

    username = serializers.RegexField(
        regex=r"^[A-Za-z0-9._-]{3,30}$",
        max_length=30,
        error_messages={
            "invalid": (
                "Use 3–30 letters, numbers, "
                "dots, underscores or hyphens."
            ),
        },
    )

    role = serializers.ChoiceField(
        choices=[
            User.Role.MANAGER,
            User.Role.CASHIER,
        ],
    )

    def validate_username(self, value):
        return value.strip().lower()


class EmployeeCreateSerializer(EmployeeInputSerializer):
    password = serializers.CharField(
        write_only=True,
        trim_whitespace=False,
        min_length=10,
        max_length=4096,
        style={"input_type": "password"},
    )


class EmployeeUpdateSerializer(EmployeeInputSerializer):
    isActive = serializers.BooleanField(
        required=False,
    )


class ResetPasswordSerializer(serializers.Serializer):
    newPassword = serializers.CharField(
        write_only=True,
        trim_whitespace=False,
        min_length=10,
        max_length=4096,
        style={"input_type": "password"},
    )


class ChangePasswordSerializer(ResetPasswordSerializer):
    currentPassword = serializers.CharField(
        write_only=True,
        trim_whitespace=False,
        max_length=4096,
        style={"input_type": "password"},
    )