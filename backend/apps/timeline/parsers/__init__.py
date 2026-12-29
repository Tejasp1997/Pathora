"""Canonical Timeline Parser package (schema v1.0)."""
from .geojson import GeoJSONGenerator
from .parser import TimelineParser
from .schema import (
    CANONICAL_SCHEMA_VERSION,
    PARSER_VERSION,
    CanonicalPoint,
    CanonicalSegment,
    CanonicalTimeline,
    ImportReport,
    ParserOptions,
    SourceInfo,
    WarningItem,
)

__all__ = [
    "CANONICAL_SCHEMA_VERSION",
    "PARSER_VERSION",
    "CanonicalPoint",
    "CanonicalSegment",
    "CanonicalTimeline",
    "GeoJSONGenerator",
    "ImportReport",
    "ParserOptions",
    "SourceInfo",
    "TimelineParser",
    "WarningItem",
]
