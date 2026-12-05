from django.db.models import Q
from django.shortcuts import get_object_or_404
from django.utils.decorators import method_decorator
from django.views.decorators.cache import never_cache

from rest_framework import status
from rest_framework.pagination import PageNumberPagination
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.models import User

from apps.accounts.permissions import (
    IsActiveEmployee,
    IsOwnerOrManager,
)

from .models import Sale, MAX_MONEY

from .serializers import (
    CheckoutSerializer,
    ReceiptSerializer,
    SaleSerializer,
    SaleFilterSerializer,
)

from .services import complete_sale


def sales_queryset():
    return Sale.objects.prefetch_related("items")


@method_decorator(never_cache, name="dispatch")
class CheckoutView(APIView):
    permission_classes = [IsActiveEmployee]

    def post(self, request):
        serializer = CheckoutSerializer(
            data=request.data,
        )

        serializer.is_valid(raise_exception=True)

        sale, created = complete_sale(
            employee=request.user,
            **serializer.validated_data,
        )

        return Response(
            ReceiptSerializer(sale).data,
            status=(
                status.HTTP_201_CREATED
                if created
                else status.HTTP_200_OK
            ),
        )


@method_decorator(never_cache, name="dispatch")
class SaleListView(APIView):
    permission_classes = [IsOwnerOrManager]

    def get(self, request):
        filters = SaleFilterSerializer(
            data=request.query_params,
        )

        filters.is_valid(raise_exception=True)

        data = filters.validated_data

        queryset = sales_queryset()

        if "payment_method" in data:
            queryset = queryset.filter(
                payment_method=data["payment_method"],
            )

        search = data.get("search", "").strip()

        if search:
            query = (
                Q(payment_reference__icontains=search)
                | Q(employee_name__icontains=search)
                | Q(items__product_name__icontains=search)
                | Q(items__product_sku__icontains=search)
            )

            # Support exact receipt-number searches.
            if search.upper().startswith("SALE-"):
                receipt_id = search[5:]

                if (
                    receipt_id.isascii()
                    and receipt_id.isdigit()
                    and len(receipt_id) <= 16
                ):
                    sale_id = int(receipt_id)

                    if sale_id <= MAX_MONEY:
                        query |= Q(pk=sale_id)

            queryset = queryset.filter(query).distinct()

        paginator = PageNumberPagination()

        page = paginator.paginate_queryset(
            queryset,
            request,
            view=self,
        )

        serializer = SaleSerializer(
            page,
            many=True,
        )

        return paginator.get_paginated_response(
            serializer.data,
        )


@method_decorator(never_cache, name="dispatch")
class SaleDetailView(APIView):
    permission_classes = [IsOwnerOrManager]

    def get(self, request, sale_id):
        sale = get_object_or_404(
            sales_queryset(),
            pk=sale_id,
        )

        return Response(
            SaleSerializer(sale).data,
        )


@method_decorator(never_cache, name="dispatch")
class SaleReceiptView(APIView):
    permission_classes = [IsActiveEmployee]

    def get(self, request, sale_id):
        queryset = sales_queryset()

        if request.user.role == User.Role.CASHIER:
            queryset = queryset.filter(
                employee=request.user,
            )

        sale = get_object_or_404(
            queryset,
            pk=sale_id,
        )

        return Response(
            ReceiptSerializer(sale).data,
        )