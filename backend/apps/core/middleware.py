from django.http import JsonResponse


class ExpectedEmployeeMiddleware:
    """Prevent a stale browser tab from acting under a different session."""
    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        expected = request.headers.get("X-RetailShop-Employee")
        if request.path.startswith("/api/") and expected is not None:
            user = request.user
            role = request.headers.get("X-RetailShop-Role")
            if (not user.is_authenticated or str(user.pk) != expected
                    or (role is not None and user.role != role)):
                response = JsonResponse({"detail": "Employee session changed. Sign in again."}, status=403)
                response["Cache-Control"] = "no-store"
                return response
        return self.get_response(request)
