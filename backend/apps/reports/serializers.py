from datetime import timedelta

from django.utils import timezone

from rest_framework import serializers


class ReportFilterSerializer(serializers.Serializer):
    period = serializers.ChoiceField(
        choices=[
            "today",
            "last7",
            "month",
            "custom",
        ],
        required=False,
        default="today",
    )

    startDate = serializers.DateField(
        source="start_date",
        required=False,
    )

    endDate = serializers.DateField(
        source="end_date",
        required=False,
    )

    def validate(self, attrs):
        today = timezone.localdate(
            timezone=timezone.get_default_timezone(),
        )

        period = attrs["period"]

        if period == "custom":
            start_date = attrs.get("start_date")
            end_date = attrs.get("end_date")

            if start_date is None or end_date is None:
                raise serializers.ValidationError(
                    "Provide both startDate and endDate "
                    "for a custom reporting period."
                )

        else:
            if (
                "start_date" in attrs
                or "end_date" in attrs
            ):
                raise serializers.ValidationError(
                    "Use period=custom when providing dates."
                )

            end_date = today

            if period == "today":
                start_date = today

            elif period == "last7":
                start_date = today - timedelta(days=6)

            else:
                start_date = today.replace(day=1)

        if start_date > end_date:
            raise serializers.ValidationError({
                "endDate": (
                    "End date must not be before start date."
                ),
            })

        if end_date > today:
            raise serializers.ValidationError({
                "endDate": (
                    "The reporting period cannot end "
                    "in the future."
                ),
            })

        if (end_date - start_date).days >= 366:
            raise serializers.ValidationError(
                "A reporting period cannot exceed 366 days."
            )

        return {
            "period": period,
            "start_date": start_date,
            "end_date": end_date,
        }