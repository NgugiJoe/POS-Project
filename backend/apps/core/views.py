from django.db import DatabaseError, connection
from django.http import JsonResponse
from django.views.decorators.cache import never_cache
from django.views.decorators.http import require_GET
from django.db import transaction
from django.utils.decorators import method_decorator

from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.permissions import IsOwnerOrReadOnly

from .models import BusinessSettings
from .serializers import BusinessSettingsSerializer

@never_cache
@require_GET
def health_check(request):

    try:
        with connection.cursor() as cursor:
            cursor.execute("SELECT 1")
            cursor.fetchone()

    except DatabaseError:
        return JsonResponse(
            {
                "status": "unavailable",
                "database": "disconnected",
            },
            status=503,
        )

    return JsonResponse(
        {
            "status": "ok",
            "application": "RetailShop",
            "database": "connected",
        }
    )

@method_decorator(never_cache, name="dispatch")
class BusinessSettingsView(APIView):
    permission_classes = [IsOwnerOrReadOnly]

    def get(self, request):
        settings, _ = BusinessSettings.objects.get_or_create(
            pk=1,
        )

        serializer = BusinessSettingsSerializer(
            settings,
        )

        return Response(serializer.data)

    @transaction.atomic
    def patch(self, request):
        BusinessSettings.objects.get_or_create(
            pk=1,
        )

        settings = (
            BusinessSettings.objects
            .select_for_update()
            .get(pk=1)
        )

        serializer = BusinessSettingsSerializer(
            settings,
            data=request.data,
            partial=True,
        )

        serializer.is_valid(
            raise_exception=True,
        )

        serializer.save()

        return Response(serializer.data)