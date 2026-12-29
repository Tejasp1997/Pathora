"""Coordinate, timestamp, and geodesic distance normalizers."""
from __future__ import annotations

from datetime import datetime, timezone
import math
import re
from typing import Any

_COORD_PATTERN = re.compile(
    r"^\s*([+-]?\d+(?:\.\d+)?)\s*°?\s*,\s*([+-]?\d+(?:\.\d+)?)\s*°?\s*$"
)
EARTH_RADIUS_METERS = 6_371_000.0


def haversine_meters(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Calculate great-circle distance between two (lat, lon) points in meters."""
    phi1 = math.radians(lat1)
    phi2 = math.radians(lat2)
    dphi = math.radians(lat2 - lat1)
    dlambda = math.radians(lon2 - lon1)
    a = (
        math.sin(dphi / 2.0) ** 2
        + math.cos(phi1) * math.cos(phi2) * math.sin(dlambda / 2.0) ** 2
    )
    c = 2.0 * math.atan2(math.sqrt(a), math.sqrt(max(0.0, 1.0 - a)))
    return EARTH_RADIUS_METERS * c


class CoordinateNormalizer:
    """Validates and normalizes coordinates to (latitude, longitude) floats."""

    @staticmethod
    def _validate(lat: Any, lng: Any) -> tuple[float, float] | None:
        if isinstance(lat, bool) or isinstance(lng, bool):
            return None
        try:
            lat_f = float(lat)
            lng_f = float(lng)
        except (TypeError, ValueError):
            return None
        if not (math.isfinite(lat_f) and math.isfinite(lng_f)):
            return None
        if lat_f < -90.0 or lat_f > 90.0:
            return None
        if lng_f < -180.0 or lng_f > 180.0:
            return None
        return (lat_f, lng_f)

    @classmethod
    def normalize(cls, raw: Any) -> tuple[float, float] | None:
        """Accepts '21.37°, 74.24°', {'latLng': ...}, {'latitudeE7', 'longitudeE7'}, or {'latitude', 'longitude'}."""
        if isinstance(raw, str):
            match = _COORD_PATTERN.match(raw)
            if not match:
                return None
            return cls._validate(match.group(1), match.group(2))

        if isinstance(raw, dict):
            if "latLng" in raw:
                return cls.normalize(raw.get("latLng"))
            if "latitudeE7" in raw and "longitudeE7" in raw:
                lat_e7 = raw.get("latitudeE7")
                lng_e7 = raw.get("longitudeE7")
                if isinstance(lat_e7, bool) or isinstance(lng_e7, bool):
                    return None
                if isinstance(lat_e7, (int, float)) and isinstance(lng_e7, (int, float)):
                    return cls._validate(lat_e7 / 1e7, lng_e7 / 1e7)
                return None
            if "latitude" in raw and "longitude" in raw:
                return cls._validate(raw.get("latitude"), raw.get("longitude"))

        return None


class TimestampNormalizer:
    """Parses ISO-8601 timestamps while preserving original text and offset."""

    @staticmethod
    def parse(raw: Any, fallback_offset_minutes: int | None = None) -> tuple[str | None, int | None, int | None, bool]:
        """Returns (original_str, utc_ms, offset_minutes, had_warning)."""
        if not isinstance(raw, str) or not raw.strip():
            return (None, None, fallback_offset_minutes, True)

        original = raw.strip()
        iso_candidate = original[:-1] + "+00:00" if original.endswith("Z") else original
        try:
            dt = datetime.fromisoformat(iso_candidate)
        except ValueError:
            return (original, None, fallback_offset_minutes, True)

        had_warning = False
        offset_minutes = fallback_offset_minutes
        if dt.tzinfo is not None:
            utcoff = dt.utcoffset()
            if utcoff is not None:
                offset_minutes = int(utcoff.total_seconds() // 60)
            dt_utc = dt.astimezone(timezone.utc)
        else:
            had_warning = True
            dt_utc = dt.replace(tzinfo=timezone.utc)

        utc_ms = int(round(dt_utc.timestamp() * 1000))
        return (original, utc_ms, offset_minutes, had_warning)
