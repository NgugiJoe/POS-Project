from django.db.models import Q
from django.shortcuts import get_object_or_404
from django.utils.decorators import method_decorator
from django.views.decorators.cache import never_cache

from rest_framework import status
from rest_framework.permissions import SAFE_METHODS
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.models import User

from apps.accounts.permissions import (
    IsActiveEmployee,
    IsOwnerOrManager,
)

from .models import Category, Product

from .serializers import (
    CategorySerializer,
    CategoryInputSerializer,
    ProductSerializer,
    CashierProductSerializer,
    ProductCreateSerializer,
    ProductUpdateSerializer,
)

from .services import (
    get_category,
    rename_category,
    create_product,
    update_product,
)


@method_decorator(never_cache, name="dispatch")
class CategoryListView(APIView):
    permission_classes = [IsOwnerOrManager]

    def get(self, request):
        categories = Category.objects.all()

        return Response(
            CategorySerializer(
                categories,
                many=True,
            ).data,
        )

    def post(self, request):
        serializer = CategoryInputSerializer(
            data=request.data,
        )

        serializer.is_valid(raise_exception=True)

        category = get_category(
            serializer.validated_data["name"],
        )

        return Response(
            CategorySerializer(category).data,
        )


@method_decorator(never_cache, name="dispatch")
class CategoryDetailView(APIView):
    permission_classes = [IsOwnerOrManager]

    def patch(self, request, category_id):
        serializer = CategoryInputSerializer(
            data=request.data,
        )

        serializer.is_valid(raise_exception=True)

        category = rename_category(
            category_id,
            serializer.validated_data["name"],
        )

        return Response(
            CategorySerializer(category).data,
        )


class ProductAccessView(APIView):

    def get_permissions(self):
        if self.request.method in SAFE_METHODS:
            return [IsActiveEmployee()]

        return [IsOwnerOrManager()]

    def get_queryset(self):
        queryset = Product.objects.select_related(
            "category",
        )

        if self.request.user.role == User.Role.CASHIER:
            queryset = queryset.filter(
                is_active=True,
            )

        return queryset

    def get_response_serializer(self):
        if self.request.user.role == User.Role.CASHIER:
            return CashierProductSerializer

        return ProductSerializer


@method_decorator(never_cache, name="dispatch")
class ProductListView(ProductAccessView):

    def get(self, request):
        queryset = self.get_queryset()

        search = request.query_params.get(
            "search", "",
        ).strip()

        category = request.query_params.get(
            "category", "",
        ).strip()

        if search:
            queryset = queryset.filter(
                Q(name__icontains=search)
                | Q(sku__icontains=search)
                | Q(barcode__icontains=search)
                | Q(category__name__icontains=search)
            )

        if category:
            queryset = queryset.filter(
                category__name__iexact=category,
            )

        serializer_class = self.get_response_serializer()

        return Response(
            serializer_class(
                queryset,
                many=True,
            ).data,
        )

    def post(self, request):
        serializer = ProductCreateSerializer(
            data=request.data,
        )

        serializer.is_valid(raise_exception=True)

        product = create_product(
            employee=request.user,
            **serializer.validated_data,
        )

        return Response(
            ProductSerializer(product).data,
            status=status.HTTP_201_CREATED,
        )


@method_decorator(never_cache, name="dispatch")
class ProductDetailView(ProductAccessView):

    def get(self, request, product_id):
        product = get_object_or_404(
            self.get_queryset(),
            pk=product_id,
        )

        serializer_class = self.get_response_serializer()

        return Response(
            serializer_class(product).data,
        )

    def patch(self, request, product_id):
        serializer = ProductUpdateSerializer(
            data=request.data,
            partial=True,
        )

        serializer.is_valid(raise_exception=True)

        product = update_product(
            product_id,
            serializer.validated_data,
        )

        return Response(
            ProductSerializer(product).data,
        )