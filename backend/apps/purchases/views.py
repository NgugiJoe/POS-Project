from django.db.models import Exists, F, OuterRef, Q, Sum
from django.shortcuts import get_object_or_404
from django.utils.decorators import method_decorator
from django.views.decorators.cache import never_cache

from rest_framework import status
from rest_framework.pagination import PageNumberPagination
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.permissions import IsOwnerOrManager
from apps.sales.models import MAX_MONEY

from .models import Supplier, Purchase, PurchaseItem

from .serializers import (
    SupplierSerializer,
    SupplierInputSerializer,
    PurchaseSerializer,
    PurchaseInputSerializer,
    PaymentInputSerializer,
    PurchaseFilterSerializer,
)

from .services import (
    save_supplier,
    receive_purchase,
    record_purchase_payment,
)


def purchase_queryset():
    return Purchase.objects.prefetch_related(
        "items",
        "payments",
    )


def purchases_with_balances():
    return Purchase.objects.annotate(
        paid_amount=Sum(
            "payments__amount",
            default=0,
        ),
    )


def purchase_response(purchase):
    # Fetch items and payments together for serialization.
    purchase = purchase_queryset().get(
        pk=purchase.pk,
    )

    return PurchaseSerializer(purchase).data


@method_decorator(never_cache, name="dispatch")
class SupplierListView(APIView):
    permission_classes = [IsOwnerOrManager]

    def get(self, request):
        queryset = Supplier.objects.all()

        search = request.query_params.get(
            "search", "",
        ).strip()

        if search:
            queryset = queryset.filter(
                Q(name__icontains=search)
                | Q(phone__icontains=search)
            )

        return Response(
            SupplierSerializer(
                queryset,
                many=True,
            ).data,
        )

    def post(self, request):
        serializer = SupplierInputSerializer(
            data=request.data,
        )

        serializer.is_valid(raise_exception=True)

        supplier = save_supplier(
            employee=request.user,
            changes=serializer.validated_data,
        )

        return Response(
            SupplierSerializer(supplier).data,
            status=status.HTTP_201_CREATED,
        )


@method_decorator(never_cache, name="dispatch")
class SupplierDetailView(APIView):
    permission_classes = [IsOwnerOrManager]

    def get(self, request, supplier_id):
        supplier = get_object_or_404(
            Supplier,
            pk=supplier_id,
        )

        return Response(
            SupplierSerializer(supplier).data,
        )

    def patch(self, request, supplier_id):
        serializer = SupplierInputSerializer(
            data=request.data,
            partial=True,
        )

        serializer.is_valid(raise_exception=True)

        supplier = save_supplier(
            employee=request.user,
            supplier_id=supplier_id,
            changes=serializer.validated_data,
        )

        return Response(
            SupplierSerializer(supplier).data,
        )


@method_decorator(never_cache, name="dispatch")
class PurchaseListView(APIView):
    permission_classes = [IsOwnerOrManager]

    def get(self, request):
        filters = PurchaseFilterSerializer(
            data=request.query_params,
        )

        filters.is_valid(raise_exception=True)

        data = filters.validated_data

        queryset = purchases_with_balances()

        if "supplier_id" in data:
            queryset = queryset.filter(
                supplier_id=data["supplier_id"],
            )

        payment_status = data["paymentStatus"]

        if payment_status == "paid":
            queryset = queryset.filter(
                paid_amount=F("total"),
            )

        elif payment_status == "outstanding":
            queryset = queryset.filter(
                paid_amount__lt=F("total"),
            )

        search = data.get("search", "").strip()

        if search:
            matching_items = PurchaseItem.objects.filter(
                purchase_id=OuterRef("pk"),
            ).filter(
                Q(product_name__icontains=search)
                | Q(product_sku__icontains=search)
            )

            query = (
                Q(supplier_name__icontains=search)
                | Q(invoice_reference__icontains=search)
                | Q(employee_name__icontains=search)
                | Q(Exists(matching_items))
            )

            if search.upper().startswith("PUR-"):
                purchase_id = search[4:]

                if (
                    purchase_id.isascii()
                    and purchase_id.isdigit()
                    and len(purchase_id) <= 16
                    and int(purchase_id) <= MAX_MONEY
                ):
                    query |= Q(pk=int(purchase_id))

            queryset = queryset.filter(query)

        queryset = queryset.prefetch_related(
            "items",
            "payments",
        )

        paginator = PageNumberPagination()

        page = paginator.paginate_queryset(
            queryset,
            request,
            view=self,
        )

        serializer = PurchaseSerializer(
            page,
            many=True,
        )

        return paginator.get_paginated_response(
            serializer.data,
        )

    def post(self, request):
        serializer = PurchaseInputSerializer(
            data=request.data,
        )

        serializer.is_valid(raise_exception=True)

        purchase, created = receive_purchase(
            employee=request.user,
            **serializer.validated_data,
        )

        return Response(
            purchase_response(purchase),

            status=(
                status.HTTP_201_CREATED
                if created
                else status.HTTP_200_OK
            ),
        )


@method_decorator(never_cache, name="dispatch")
class PurchaseDetailView(APIView):
    permission_classes = [IsOwnerOrManager]

    def get(self, request, purchase_id):
        purchase = get_object_or_404(
            purchase_queryset(),
            pk=purchase_id,
        )

        return Response(
            PurchaseSerializer(purchase).data,
        )


@method_decorator(never_cache, name="dispatch")
class PurchasePaymentView(APIView):
    permission_classes = [IsOwnerOrManager]

    def post(self, request, purchase_id):
        serializer = PaymentInputSerializer(
            data=request.data,
        )

        serializer.is_valid(raise_exception=True)

        purchase, created = record_purchase_payment(
            employee=request.user,
            purchase_id=purchase_id,
            **serializer.validated_data,
        )

        return Response(
            purchase_response(purchase),

            status=(
                status.HTTP_201_CREATED
                if created
                else status.HTTP_200_OK
            ),
        )


@method_decorator(never_cache, name="dispatch")
class PurchaseSummaryView(APIView):
    permission_classes = [IsOwnerOrManager]

    def get(self, request):
        filters = PurchaseFilterSerializer(
            data=request.query_params,
        )

        filters.is_valid(raise_exception=True)

        queryset = purchases_with_balances()

        supplier_id = filters.validated_data.get(
            "supplier_id",
        )

        if supplier_id is not None:
            get_object_or_404(
                Supplier,
                pk=supplier_id,
            )

            queryset = queryset.filter(
                supplier_id=supplier_id,
            )

        totals = queryset.aggregate(
            totalPurchases=Sum(
                "total",
                default=0,
            ),

            totalPaid=Sum(
                "paid_amount",
                default=0,
            ),
        )

        total = int(totals["totalPurchases"])
        paid = int(totals["totalPaid"])

        return Response({
            "totalPurchases": total,
            "totalPaid": paid,
            "outstanding": total - paid,
        })