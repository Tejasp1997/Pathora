"""Format detector for supported Google Timeline export structures."""
from __future__ import annotations

from typing import Any


class FormatDetector:
    """Detects export format without inventing assumptions about unknown schemas."""

    @staticmethod
    def detect(payload: Any) -> tuple[str, str | None]:
        if not isinstance(payload, dict):
            return ("unknown", None)

        if isinstance(payload.get("semanticSegments"), list):
            return ("google_timeline_semantic_segments", "semanticSegments")

        if isinstance(payload.get("locations"), list):
            return ("google_timeline_records", "locations")

        if isinstance(payload.get("timelineObjects"), list):
            return ("google_timeline_semantic_objects", "timelineObjects")

        return ("unknown", None)
