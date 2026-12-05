from django.urls import path

from .views import (
    SupplierListView,
    SupplierDetailView,
    PurchaseListView,
    PurchaseDetailView,
    PurchasePaymentView,
    PurchaseSummaryView,
)


urlpatterns = [
    path(
        "suppliers/",
        SupplierListView.as_view(),
        name="supplier-list",
    ),

    path(
        "suppliers/<int:supplier_id>/",
        SupplierDetailView.as_view(),
        name="supplier-detail",
    ),

    path(
        "purchases/",
        PurchaseListView.as_view(),
        name="purchase-list",
    ),

    path(
        "purchases/summary/",
        PurchaseSummaryView.as_view(),
        name="purchase-summary",
    ),

    path(
        "purchases/<int:purchase_id>/",
        PurchaseDetailView.as_view(),
        name="purchase-detail",
    ),

    path(
        "purchases/<int:purchase_id>/payments/",
        PurchasePaymentView.as_view(),
        name="purchase-payment",
    ),
]