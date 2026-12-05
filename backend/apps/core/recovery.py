from rest_framework import serializers
from rest_framework.response import Response
from rest_framework.views import APIView
from django.utils.decorators import method_decorator
from django.views.decorators.cache import never_cache
from apps.accounts.permissions import IsActiveEmployee
from apps.accounts.models import User
from apps.sales.models import Sale
from apps.purchases.models import Purchase, PurchasePayment
from apps.expenses.models import Expense
from rest_framework.exceptions import PermissionDenied


class RecoveryFilter(serializers.Serializer):
    kind = serializers.ChoiceField(choices=["sale", "purchase", "payment", "expense"])
    key = serializers.UUIDField()
    target = serializers.IntegerField(min_value=1, required=False)


@method_decorator(never_cache, name="dispatch")
class RecoveryView(APIView):
    permission_classes = [IsActiveEmployee]

    def get(self, request):
        filters = RecoveryFilter(data=request.query_params)
        filters.is_valid(raise_exception=True)
        data = filters.validated_data
        kind = data["kind"]
        if kind != "sale" and request.user.role not in (User.Role.OWNER, User.Role.MANAGER):
            raise PermissionDenied("Management access is required.")
        model = {"sale": Sale, "purchase": Purchase, "payment": PurchasePayment, "expense": Expense}[kind]
        records = model.objects.filter(employee=request.user, idempotency_key=data["key"])
        if kind == "payment":
            if "target" not in data:
                raise serializers.ValidationError({"target": "Purchase ID is required."})
            records = records.filter(purchase_id=data["target"])
        record = records.first()
        return Response({"found": record is not None, **({"id": record.pk} if record is not None else {})})
