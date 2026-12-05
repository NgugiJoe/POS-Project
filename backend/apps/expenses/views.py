from django.db.models import Q, Sum
from django.shortcuts import get_object_or_404
from django.utils.decorators import method_decorator
from django.views.decorators.cache import never_cache

from rest_framework import status
from rest_framework.pagination import PageNumberPagination
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.permissions import IsOwnerOrManager
from apps.sales.models import MAX_MONEY

from .models import Expense

from .serializers import (
    ExpenseSerializer,
    ExpenseCreateSerializer,
    ExpenseInputSerializer,
    ExpenseFilterSerializer,
)

from .services import (
    create_expense,
    update_expense,
)


@method_decorator(never_cache, name="dispatch")
class ExpenseListView(APIView):
    permission_classes = [IsOwnerOrManager]

    def get(self, request):
        filters = ExpenseFilterSerializer(
            data=request.query_params,
        )

        filters.is_valid(raise_exception=True)

        data = filters.validated_data

        queryset = Expense.objects.all()

        if "start_date" in data:
            queryset = queryset.filter(
                expense_date__gte=data["start_date"],
            )

        if "end_date" in data:
            queryset = queryset.filter(
                expense_date__lte=data["end_date"],
            )

        category = data.get("category", "").strip()

        if category:
            queryset = queryset.filter(
                category__iexact=category,
            )

        search = data.get("search", "").strip()

        if search:
            query = (
                Q(description__icontains=search)
                | Q(category__icontains=search)
                | Q(employee_name__icontains=search)
            )

            if search.upper().startswith("EXP-"):
                expense_id = search[4:]

                if (
                    expense_id.isascii()
                    and expense_id.isdigit()
                    and len(expense_id) <= 16
                    and int(expense_id) <= MAX_MONEY
                ):
                    query |= Q(pk=int(expense_id))

            queryset = queryset.filter(query)

        queryset = queryset.order_by(
            "-expense_date",
            "-id",
        )

        total_amount = queryset.aggregate(
            total=Sum("amount", default=0),
        )["total"]

        paginator = PageNumberPagination()

        page = paginator.paginate_queryset(
            queryset,
            request,
            view=self,
        )

        serializer = ExpenseSerializer(
            page,
            many=True,
        )

        response = paginator.get_paginated_response(
            serializer.data,
        )

        response.data["totalAmount"] = int(
            total_amount
        )

        return response

    def post(self, request):
        serializer = ExpenseCreateSerializer(
            data=request.data,
        )

        serializer.is_valid(raise_exception=True)

        expense, created = create_expense(
            employee=request.user,
            **serializer.validated_data,
        )

        return Response(
            ExpenseSerializer(expense).data,

            status=(
                status.HTTP_201_CREATED
                if created
                else status.HTTP_200_OK
            ),
        )


@method_decorator(never_cache, name="dispatch")
class ExpenseDetailView(APIView):
    permission_classes = [IsOwnerOrManager]

    def get(self, request, expense_id):
        expense = get_object_or_404(
            Expense,
            pk=expense_id,
        )

        return Response(
            ExpenseSerializer(expense).data,
        )

    def patch(self, request, expense_id):
        serializer = ExpenseInputSerializer(
            data=request.data,
            partial=True,
        )

        serializer.is_valid(raise_exception=True)

        expense = update_expense(
            employee=request.user,
            expense_id=expense_id,
            changes=serializer.validated_data,
        )

        return Response(
            ExpenseSerializer(expense).data,
        )