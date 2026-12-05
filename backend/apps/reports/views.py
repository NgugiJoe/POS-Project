from django.utils.decorators import method_decorator
from django.views.decorators.cache import never_cache

from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.permissions import IsOwner

from .serializers import ReportFilterSerializer

from .services import (
    report_snapshot,
    build_financial_report,
    build_dashboard,
)


@method_decorator(never_cache, name="dispatch")
class FinancialReportView(APIView):
    permission_classes = [IsOwner]

    def get(self, request):
        serializer = ReportFilterSerializer(
            data=request.query_params,
        )

        serializer.is_valid(
            raise_exception=True,
        )

        data = serializer.validated_data

        with report_snapshot():
            report = build_financial_report(
                start_date=data["start_date"],
                end_date=data["end_date"],
            )

        report["period"] = data["period"]

        return Response(report)


@method_decorator(never_cache, name="dispatch")
class DashboardView(APIView):
    permission_classes = [IsOwner]

    def get(self, request):
        with report_snapshot():
            dashboard = build_dashboard()

        return Response(dashboard)