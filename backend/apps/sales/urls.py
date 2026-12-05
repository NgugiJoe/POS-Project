from django.urls import path

from .views import (
    CheckoutView,
    SaleListView,
    SaleDetailView,
    SaleReceiptView,
)


urlpatterns = [
    path(
        "",
        SaleListView.as_view(),
        name="sale-list",
    ),

    path(
        "checkout/",
        CheckoutView.as_view(),
        name="sale-checkout",
    ),

    path(
        "<int:sale_id>/",
        SaleDetailView.as_view(),
        name="sale-detail",
    ),

    path(
        "<int:sale_id>/receipt/",
        SaleReceiptView.as_view(),
        name="sale-receipt",
    ),
]