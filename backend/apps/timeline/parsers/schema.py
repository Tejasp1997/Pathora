"""Canonical Timeline data model (schema v1.0)."""
from __future__ import annotations

from dataclasses import asdict, dataclass, field
from typing import Any, Literal

CANONICAL_SCHEMA_VERSION = "1.0"
PARSER_VERSION = "1.0.0"

SegmentKind = Literal["activity", "path", "visit", "stationary", "unknown"]
DistanceSource = Literal["source_reported", "calculated", "unknown"]
WarningSeverity = Literal["info", "warning", "error"]


@dataclass(frozen=True)
class ParserOptions:
    max_time_gap_seconds: int = 1800
    max_jump_meters: float = 50_000.0
    max_nesting_depth: int = 20
    duplicate_coord_epsilon: float = 1e-7


@dataclass
class WarningItem:
    code: str
    message: str
    severity: WarningSeverity = "warning"
    segment_id: str | None = None
    record_index: int | None = None

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


@dataclass
class SourceInfo:
    format: str
    detected_version: str | None = None
    parser_version: str = PARSER_VERSION

    def to_dict(self) -> dict[str, Any]:
        return {
            "format": self.format,
            "detectedVersion": self.detected_version,
            "parserVersion": self.parser_version,
        }


@dataclass
class CanonicalPoint:
    latitude: float
    longitude: float
    timestamp: str | None
    timestamp_utc_ms: int | None
    sequence: int
    source: str

    def to_dict(self) -> dict[str, Any]:
        return {
            "latitude": self.latitude,
            "longitude": self.longitude,
            "timestamp": self.timestamp,
            "timestampUtcMs": self.timestamp_utc_ms,
            "sequence": self.sequence,
            "source": self.source,
        }


@dataclass
class CanonicalSegment:
    id: str
    kind: SegmentKind
    start_time: str | None = None
    end_time: str | None = None
    start_time_utc_ms: int | None = None
    end_time_utc_ms: int | None = None
    timezone_offset_minutes: int | None = None
    end_timezone_offset_minutes: int | None = None
    activity_type: str | None = None
    activity_probability: float | None = None
    distance_meters: float | None = None
    distance_source: DistanceSource = "unknown"
    start_coordinate: tuple[float, float] | None = None  # (lat, lng)
    end_coordinate: tuple[float, float] | None = None  # (lat, lng)
    points: list[CanonicalPoint] = field(default_factory=list)
    warnings: list[WarningItem] = field(default_factory=list)
    metadata: dict[str, Any] = field(default_factory=dict)

    def to_dict(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "kind": self.kind,
            "startTime": self.start_time,
            "endTime": self.end_time,
            "startTimeUtcMs": self.start_time_utc_ms,
            "endTimeUtcMs": self.end_time_utc_ms,
            "timezoneOffsetMinutes": self.timezone_offset_minutes,
            "endTimezoneOffsetMinutes": self.end_timezone_offset_minutes,
            "activityType": self.activity_type,
            "activityProbability": self.activity_probability,
            "distanceMeters": self.distance_meters,
            "distanceSource": self.distance_source,
            "startCoordinate": (
                {"latitude": self.start_coordinate[0], "longitude": self.start_coordinate[1]}
                if self.start_coordinate
                else None
            ),
            "endCoordinate": (
                {"latitude": self.end_coordinate[0], "longitude": self.end_coordinate[1]}
                if self.end_coordinate
                else None
            ),
            "points": [p.to_dict() for p in self.points],
            "warnings": [w.to_dict() for w in self.warnings],
            "metadata": self.metadata,
        }


@dataclass
class ImportReport:
    total_records: int = 0
    semantic_segments: int = 0
    activity_segments: int = 0
    visit_segments: int = 0
    path_segments: int = 0
    valid_points: int = 0
    invalid_points: int = 0
    duplicate_points: int = 0
    unsupported_records: int = 0
    date_range_start: str | None = None
    date_range_end: str | None = None
    warnings: list[WarningItem] = field(default_factory=list)

    def to_dict(self) -> dict[str, Any]:
        return {
            "totalRecords": self.total_records,
            "semanticSegments": self.semantic_segments,
            "activitySegments": self.activity_segments,
            "visitSegments": self.visit_segments,
            "pathSegments": self.path_segments,
            "validPoints": self.valid_points,
            "invalidPoints": self.invalid_points,
            "duplicatePoints": self.duplicate_points,
            "unsupportedRecords": self.unsupported_records,
            "dateRangeStart": self.date_range_start,
            "dateRangeEnd": self.date_range_end,
            "warnings": [w.to_dict() for w in self.warnings],
        }


@dataclass
class CanonicalTimeline:
    source: SourceInfo
    segments: list[CanonicalSegment] = field(default_factory=list)
    import_report: ImportReport = field(default_factory=ImportReport)
    schema_version: str = CANONICAL_SCHEMA_VERSION

    def to_dict(self) -> dict[str, Any]:
        return {
            "schemaVersion": self.schema_version,
            "source": self.source.to_dict(),
            "segments": [s.to_dict() for s in self.segments],
            "importReport": self.import_report.to_dict(),
        }
