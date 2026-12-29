"""Main TimelineParser orchestrating format detection, validation, and normalization."""
from __future__ import annotations

import json
from typing import Any

from .adapters import RawLocationParser, SemanticSegmentParser
from .detector import FormatDetector
from .grouping import DuplicatePointHandler, GapDetector, JourneyGrouper
from .schema import (
    CanonicalSegment,
    CanonicalTimeline,
    ImportReport,
    ParserOptions,
    SourceInfo,
    WarningItem,
)


def _check_nesting_depth(value: Any, max_depth: int, _current: int = 0) -> None:
    if _current > max_depth:
        raise ValueError(f"JSON nesting depth exceeds maximum allowed ({max_depth}).")
    if isinstance(value, dict):
        for v in value.values():
            _check_nesting_depth(v, max_depth, _current + 1)
    elif isinstance(value, list):
        for item in value:
            _check_nesting_depth(item, max_depth, _current + 1)


class TimelineParser:
    """Version-tolerant canonical parser for Google Maps Timeline exports."""

    def __init__(self, options: ParserOptions | None = None) -> None:
        self.options = options or ParserOptions()

    def parse_json_text(self, text: str) -> CanonicalTimeline:
        try:
            payload = json.loads(text)
        except json.JSONDecodeError as exc:
            report = ImportReport(
                warnings=[
                    WarningItem(
                        code="malformed_json",
                        message=f"Malformed JSON input: {exc.msg} (line {exc.lineno}, column {exc.colno}).",
                        severity="error",
                    )
                ]
            )
            return CanonicalTimeline(source=SourceInfo(format="invalid_json"), segments=[], import_report=report)

        return self.parse(payload)

    def parse(self, payload: Any) -> CanonicalTimeline:
        try:
            _check_nesting_depth(payload, self.options.max_nesting_depth)
        except ValueError as exc:
            report = ImportReport(
                warnings=[
                    WarningItem(
                        code="nesting_depth_exceeded",
                        message=str(exc),
                        severity="error",
                    )
                ]
            )
            return CanonicalTimeline(source=SourceInfo(format="invalid_json"), segments=[], import_report=report)

        fmt, version = FormatDetector.detect(payload)
        report = ImportReport()
        segments: list[CanonicalSegment] = []

        if fmt == "google_timeline_semantic_segments":
            raw_list = payload.get("semanticSegments", [])
            report.total_records = len(raw_list)
            for idx, rec in enumerate(raw_list):
                seg = SemanticSegmentParser.parse_record(rec, idx, report)
                if seg is not None:
                    DuplicatePointHandler.deduplicate(seg, self.options, report)
                    GapDetector.annotate_gaps(seg, self.options)
                    segments.append(seg)
        elif fmt == "google_timeline_records":
            raw_list = payload.get("locations", [])
            report.total_records = len(raw_list)
            segments = RawLocationParser.parse_all(raw_list, report)
            for seg in segments:
                DuplicatePointHandler.deduplicate(seg, self.options, report)
                GapDetector.annotate_gaps(seg, self.options)
        else:
            report.unsupported_records = 1
            report.warnings.append(
                WarningItem(
                    code="unsupported_format",
                    message="Input JSON does not match a supported Google Timeline format.",
                    severity="warning",
                )
            )

        ordered = JourneyGrouper.order_and_warn(segments, report)

        # Compute aggregate date range from valid UTC timestamps.
        timed = [s for s in ordered if s.start_time_utc_ms is not None]
        if timed:
            earliest = min(timed, key=lambda s: s.start_time_utc_ms or 0)
            report.date_range_start = earliest.start_time
        timed_end = [s for s in ordered if s.end_time_utc_ms is not None]
        if timed_end:
            latest = max(timed_end, key=lambda s: s.end_time_utc_ms or 0)
            report.date_range_end = latest.end_time

        return CanonicalTimeline(
            source=SourceInfo(format=fmt, detected_version=version),
            segments=ordered,
            import_report=report,
        )
