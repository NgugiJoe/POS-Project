from django.urls import path

from .views import (
    InventorySummaryView,
    StockMovementListView,
    StockAdjustmentView,
)


urlpatterns = [
    path(
        "summary/",
        InventorySummaryView.as_view(),
        name="inventory-summary",
    ),

    path(
        "movements/",
        StockMovementListView.as_view(),
        name="stock-movement-list",
    ),

    path(
        "adjustments/",
        StockAdjustmentView.as_view(),
        name="stock-adjustment",
    ),
]