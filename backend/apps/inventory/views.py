from django.db.models import (
    BigIntegerField,
    Count,
    F,
    Q,
    Sum,
)

from django.utils.decorators import method_decorator
from django.views.decorators.cache import never_cache

from rest_framework import status
from rest_framework.pagination import PageNumberPagination
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.permissions import IsOwnerOrManager

from apps.products.models import Product

from .models import StockMovement

from .serializers import (
    StockMovementSerializer,
    StockAdjustmentSerializer,
    MovementFilterSerializer,
)

from .services import adjust_stock


@method_decorator(never_cache, name="dispatch")
class InventorySummaryView(APIView):
    permission_classes = [IsOwnerOrManager]

    def get(self, request):
        totals = Product.objects.aggregate(
            totalProducts=Count("id"),

            totalStockUnits=Sum(
                "stock_quantity",
                default=0,
            ),

            costValue=Sum(
                F("buying_price") * F("stock_quantity"),
                output_field=BigIntegerField(),
                default=0,
            ),

            retailValue=Sum(
                F("selling_price") * F("stock_quantity"),
                output_field=BigIntegerField(),
                default=0,
            ),

            lowStockCount=Count(
                "id",
                filter=Q(
                    is_active=True,
                    stock_quantity__lte=F("reorder_level"),
                ),
            ),

            outOfStockCount=Count(
                "id",
                filter=Q(
                    is_active=True,
                    stock_quantity=0,
                ),
            ),
        )

        result = {
            key: int(value)
            for key, value in totals.items()
        }

        result["potentialProfit"] = (
            result["retailValue"] - result["costValue"]
        )

        return Response(result)


@method_decorator(never_cache, name="dispatch")
class StockMovementListView(APIView):
    permission_classes = [IsOwnerOrManager]

    def get(self, request):
        filters = MovementFilterSerializer(
            data=request.query_params,
        )

        filters.is_valid(raise_exception=True)

        data = filters.validated_data

        queryset = StockMovement.objects.all()

        if "productId" in data:
            queryset = queryset.filter(
                product_id=data["productId"],
            )

        if "type" in data:
            queryset = queryset.filter(
                movement_type=data["type"],
            )

        search = data.get("search", "").strip()

        if search:
            queryset = queryset.filter(
                Q(product_name__icontains=search)
                | Q(product_sku__icontains=search)
                | Q(employee_name__icontains=search)
                | Q(notes__icontains=search)
                | Q(movement_type__icontains=search)
            )

        paginator = PageNumberPagination()

        page = paginator.paginate_queryset(
            queryset,
            request,
            view=self,
        )

        serializer = StockMovementSerializer(
            page,
            many=True,
        )

        return paginator.get_paginated_response(
            serializer.data,
        )


@method_decorator(never_cache, name="dispatch")
class StockAdjustmentView(APIView):
    permission_classes = [IsOwnerOrManager]

    def post(self, request):
        serializer = StockAdjustmentSerializer(
            data=request.data,
        )

        serializer.is_valid(raise_exception=True)

        movement = adjust_stock(
            employee=request.user,
            **serializer.validated_data,
        )

        return Response(
            StockMovementSerializer(movement).data,
            status=status.HTTP_201_CREATED,
        )