from rest_framework import serializers

from .models import BusinessSettings


class BusinessSettingsSerializer(
    serializers.ModelSerializer,
):
    businessName = serializers.CharField(
        source="business_name",
        max_length=100,
        allow_blank=False,
    )

    receiptFooter = serializers.CharField(
        source="receipt_footer",
        max_length=200,
        allow_blank=True,
    )

    class Meta:
        model = BusinessSettings

        fields = (
            "businessName",
            "phone",
            "address",
            "receiptFooter",
        )