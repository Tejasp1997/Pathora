"""Adapters converting raw Google Timeline structures into canonical segments."""
from __future__ import annotations

import hashlib
from typing import Any

from .normalizers import CoordinateNormalizer, TimestampNormalizer, haversine_meters
from .schema import CanonicalPoint, CanonicalSegment, ImportReport, WarningItem


def _stable_segment_id(prefix: str, index: int, start_time: str | None, end_time: str | None) -> str:
    seed = f"{prefix}:{index}:{start_time or ''}:{end_time or ''}"
    digest = hashlib.sha256(seed.encode("utf-8")).hexdigest()[:12]
    return f"{prefix}_{index}_{digest}"


def _int_or_none(value: Any) -> int | None:
    if isinstance(value, bool):
        return None
    if isinstance(value, (int, float)):
        return int(value)
    return None


def _float_or_none(value: Any) -> float | None:
    if isinstance(value, bool):
        return None
    if isinstance(value, (int, float)):
        return float(value)
    return None


class ActivityParser:
    """Parses `activity` objects inside semanticSegments or legacy `activitySegment`."""

    @staticmethod
    def parse_semantic_activity(
        record: dict[str, Any], index: int, report: ImportReport
    ) -> CanonicalSegment:
        start_off = _int_or_none(record.get("startTimeTimezoneUtcOffsetMinutes"))
        end_off = _int_or_none(record.get("endTimeTimezoneUtcOffsetMinutes"))
        start_str, start_ms, parsed_start_off, start_warn = TimestampNormalizer.parse(
            record.get("startTime"), start_off
        )
        end_str, end_ms, parsed_end_off, end_warn = TimestampNormalizer.parse(
            record.get("endTime"), end_off
        )

        seg_id = _stable_segment_id("act", index, start_str, end_str)
        warnings: list[WarningItem] = []

        if start_warn:
            warnings.append(
                WarningItem(
                    code="invalid_or_missing_start_time",
                    message="Activity segment has a missing, naive, or invalid startTime.",
                    segment_id=seg_id,
                    record_index=index,
                )
            )
        if end_warn:
            warnings.append(
                WarningItem(
                    code="invalid_or_missing_end_time",
                    message="Activity segment has a missing, naive, or invalid endTime.",
                    segment_id=seg_id,
                    record_index=index,
                )
            )

        activity = record.get("activity") if isinstance(record.get("activity"), dict) else {}
        start_coord = CoordinateNormalizer.normalize(activity.get("start"))
        end_coord = CoordinateNormalizer.normalize(activity.get("end"))

        if activity.get("start") is not None and start_coord is None:
            report.invalid_points += 1
            warnings.append(
                WarningItem(
                    code="invalid_start_coordinate",
                    message="Activity start coordinate could not be normalized.",
                    segment_id=seg_id,
                    record_index=index,
                )
            )
        if activity.get("end") is not None and end_coord is None:
            report.invalid_points += 1
            warnings.append(
                WarningItem(
                    code="invalid_end_coordinate",
                    message="Activity end coordinate could not be normalized.",
                    segment_id=seg_id,
                    record_index=index,
                )
            )

        top = activity.get("topCandidate") if isinstance(activity.get("topCandidate"), dict) else {}
        activity_type = top.get("type") if isinstance(top.get("type"), str) else None
        activity_prob = _float_or_none(top.get("probability"))

        raw_dist = _float_or_none(activity.get("distanceMeters"))
        if raw_dist is not None and raw_dist >= 0:
            distance_meters: float | None = raw_dist
            distance_source = "source_reported"
        else:
            distance_meters = None
            distance_source = "unknown"

        known_keys = {
            "startTime",
            "endTime",
            "startTimeTimezoneUtcOffsetMinutes",
            "endTimeTimezoneUtcOffsetMinutes",
            "activity",
        }
        extra = {k: v for k, v in record.items() if k not in known_keys}

        report.activity_segments += 1
        return CanonicalSegment(
            id=seg_id,
            kind="activity",
            start_time=start_str,
            end_time=end_str,
            start_time_utc_ms=start_ms,
            end_time_utc_ms=end_ms,
            timezone_offset_minutes=parsed_start_off,
            end_timezone_offset_minutes=parsed_end_off,
            activity_type=activity_type,
            activity_probability=activity_prob,
            distance_meters=distance_meters,
            distance_source=distance_source,
            start_coordinate=start_coord,
            end_coordinate=end_coord,
            points=[],
            warnings=warnings,
            metadata={"extraFields": extra} if extra else {},
        )


class VisitParser:
    """Parses `visit` records inside semanticSegments or legacy `placeVisit`."""

    @staticmethod
    def parse_semantic_visit(
        record: dict[str, Any], index: int, report: ImportReport
    ) -> CanonicalSegment:
        start_off = _int_or_none(record.get("startTimeTimezoneUtcOffsetMinutes"))
        end_off = _int_or_none(record.get("endTimeTimezoneUtcOffsetMinutes"))
        start_str, start_ms, parsed_start_off, start_warn = TimestampNormalizer.parse(
            record.get("startTime"), start_off
        )
        end_str, end_ms, parsed_end_off, end_warn = TimestampNormalizer.parse(
            record.get("endTime"), end_off
        )
        seg_id = _stable_segment_id("visit", index, start_str, end_str)
        warnings: list[WarningItem] = []

        if start_warn or end_warn:
            warnings.append(
                WarningItem(
                    code="invalid_or_missing_timestamp",
                    message="Visit segment has missing, naive, or invalid timestamps.",
                    segment_id=seg_id,
                    record_index=index,
                )
            )

        visit = record.get("visit") if isinstance(record.get("visit"), dict) else {}
        top = visit.get("topCandidate") if isinstance(visit.get("topCandidate"), dict) else {}
        place_loc = top.get("placeLocation")
        coord = CoordinateNormalizer.normalize(place_loc)

        points: list[CanonicalPoint] = []
        if coord is not None:
            points.append(
                CanonicalPoint(
                    latitude=coord[0],
                    longitude=coord[1],
                    timestamp=start_str,
                    timestamp_utc_ms=start_ms,
                    sequence=0,
                    source="visit",
                )
            )
            report.valid_points += 1
        elif place_loc is not None:
            report.invalid_points += 1
            warnings.append(
                WarningItem(
                    code="invalid_visit_coordinate",
                    message="Visit placeLocation coordinate could not be normalized.",
                    segment_id=seg_id,
                    record_index=index,
                )
            )

        metadata: dict[str, Any] = {}
        if isinstance(top.get("placeId"), str):
            metadata["placeId"] = top["placeId"]
        if isinstance(top.get("semanticType"), str):
            metadata["semanticType"] = top["semanticType"]

        report.visit_segments += 1
        return CanonicalSegment(
            id=seg_id,
            kind="visit",
            start_time=start_str,
            end_time=end_str,
            start_time_utc_ms=start_ms,
            end_time_utc_ms=end_ms,
            timezone_offset_minutes=parsed_start_off,
            end_timezone_offset_minutes=parsed_end_off,
            activity_probability=_float_or_none(top.get("probability")),
            distance_meters=None,
            distance_source="unknown",
            start_coordinate=coord,
            end_coordinate=coord,
            points=points,
            warnings=warnings,
            metadata=metadata,
        )


class SemanticSegmentParser:
    """Parses items from the `semanticSegments` array."""

    @staticmethod
    def parse_timeline_path(
        record: dict[str, Any], index: int, report: ImportReport
    ) -> CanonicalSegment:
        start_off = _int_or_none(record.get("startTimeTimezoneUtcOffsetMinutes"))
        end_off = _int_or_none(record.get("endTimeTimezoneUtcOffsetMinutes"))
        start_str, start_ms, parsed_start_off, start_warn = TimestampNormalizer.parse(
            record.get("startTime"), start_off
        )
        end_str, end_ms, parsed_end_off, end_warn = TimestampNormalizer.parse(
            record.get("endTime"), end_off
        )

        seg_id = _stable_segment_id("path", index, start_str, end_str)
        warnings: list[WarningItem] = []

        if start_warn or end_warn:
            warnings.append(
                WarningItem(
                    code="invalid_or_missing_timestamp",
                    message="timelinePath segment has missing, naive, or invalid timestamps.",
                    segment_id=seg_id,
                    record_index=index,
                )
            )

        raw_points = record.get("timelinePath")
        points: list[CanonicalPoint] = []
        if isinstance(raw_points, list):
            for p_idx, item in enumerate(raw_points):
                if not isinstance(item, dict):
                    report.invalid_points += 1
                    continue
                coord = CoordinateNormalizer.normalize(item.get("point"))
                if coord is None:
                    report.invalid_points += 1
                    warnings.append(
                        WarningItem(
                            code="invalid_point_coordinate",
                            message=f"Skipped invalid timelinePath coordinate at index {p_idx}.",
                            segment_id=seg_id,
                            record_index=index,
                        )
                    )
                    continue
                ts_str, ts_ms, _ts_off, ts_warn = TimestampNormalizer.parse(
                    item.get("time"), parsed_start_off
                )
                if ts_warn:
                    warnings.append(
                        WarningItem(
                            code="invalid_or_missing_point_timestamp",
                            message=f"Point {p_idx} has missing, naive, or invalid timestamp.",
                            severity="info",
                            segment_id=seg_id,
                            record_index=index,
                        )
                    )
                points.append(
                    CanonicalPoint(
                        latitude=coord[0],
                        longitude=coord[1],
                        timestamp=ts_str,
                        timestamp_utc_ms=ts_ms,
                        sequence=p_idx,
                        source="timelinePath",
                    )
                )
                report.valid_points += 1

        start_coord = (points[0].latitude, points[0].longitude) if points else None
        end_coord = (points[-1].latitude, points[-1].longitude) if points else None

        calculated_dist: float | None = None
        distance_source = "unknown"
        if len(points) >= 2:
            total = 0.0
            for i in range(1, len(points)):
                total += haversine_meters(
                    points[i - 1].latitude,
                    points[i - 1].longitude,
                    points[i].latitude,
                    points[i].longitude,
                )
            calculated_dist = round(total, 2)
            distance_source = "calculated"

        report.path_segments += 1
        return CanonicalSegment(
            id=seg_id,
            kind="path",
            start_time=start_str,
            end_time=end_str,
            start_time_utc_ms=start_ms,
            end_time_utc_ms=end_ms,
            timezone_offset_minutes=parsed_start_off,
            end_timezone_offset_minutes=parsed_end_off,
            distance_meters=calculated_dist,
            distance_source=distance_source,
            start_coordinate=start_coord,
            end_coordinate=end_coord,
            points=points,
            warnings=warnings,
        )

    @classmethod
    def parse_record(
        cls, record: Any, index: int, report: ImportReport
    ) -> CanonicalSegment | None:
        if not isinstance(record, dict):
            report.unsupported_records += 1
            report.warnings.append(
                WarningItem(
                    code="non_object_record",
                    message=f"Skipped non-object record at index {index}.",
                    record_index=index,
                )
            )
            return None

        report.semantic_segments += 1
        if "timelinePath" in record:
            return cls.parse_timeline_path(record, index, report)
        if "activity" in record:
            return ActivityParser.parse_semantic_activity(record, index, report)
        if "visit" in record:
            return VisitParser.parse_semantic_visit(record, index, report)

        report.unsupported_records += 1
        seg_id = _stable_segment_id("unknown", index, record.get("startTime"), record.get("endTime"))
        report.warnings.append(
            WarningItem(
                code="unsupported_semantic_segment",
                message=f"Record at index {index} has no recognized timelinePath, activity, or visit field.",
                record_index=index,
                segment_id=seg_id,
            )
        )
        return None


class RawLocationParser:
    """Adapter for Takeout `Records.json` (`locations` array with E7 coordinates)."""

    @staticmethod
    def parse_all(records: list[Any], report: ImportReport) -> list[CanonicalSegment]:
        points: list[CanonicalPoint] = []
        for idx, rec in enumerate(records):
            if not isinstance(rec, dict):
                report.invalid_points += 1
                continue
            coord = CoordinateNormalizer.normalize(rec)
            if coord is None:
                report.invalid_points += 1
                continue
            ts_str, ts_ms, _off, _warn = TimestampNormalizer.parse(rec.get("timestamp"))
            points.append(
                CanonicalPoint(
                    latitude=coord[0],
                    longitude=coord[1],
                    timestamp=ts_str,
                    timestamp_utc_ms=ts_ms,
                    sequence=len(points),
                    source="rawLocations",
                )
            )
            report.valid_points += 1

        if not points:
            return []

        points.sort(key=lambda p: (p.timestamp_utc_ms is None, p.timestamp_utc_ms or 0, p.sequence))
        for i, pt in enumerate(points):
            pt.sequence = i

        report.path_segments += 1
        return [
            CanonicalSegment(
                id=_stable_segment_id("raw", 0, points[0].timestamp, points[-1].timestamp),
                kind="path",
                start_time=points[0].timestamp,
                end_time=points[-1].timestamp,
                start_time_utc_ms=points[0].timestamp_utc_ms,
                end_time_utc_ms=points[-1].timestamp_utc_ms,
                start_coordinate=(points[0].latitude, points[0].longitude),
                end_coordinate=(points[-1].latitude, points[-1].longitude),
                distance_meters=None,
                distance_source="unknown",
                points=points,
                warnings=[],
            )
        ]
