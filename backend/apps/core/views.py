"""Minimal health check views exposing no secrets or user data."""
from django.db import connection
from django.http import JsonResponse


def live(_request) -> JsonResponse:
    return JsonResponse({"status": "ok"})


def ready(_request) -> JsonResponse:
    try:
        with connection.cursor() as cursor:
            cursor.execute("SELECT 1")
            cursor.fetchone()
    except Exception:
        return JsonResponse({"status": "error", "database": "unavailable"}, status=503)
    return JsonResponse({"status": "ok", "database": "ok"})
