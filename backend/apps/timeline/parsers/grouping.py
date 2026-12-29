"""Duplicate handling, gap detection, and segment correlation helpers."""
from __future__ import annotations

from .normalizers import haversine_meters
from .schema import CanonicalPoint, CanonicalSegment, ImportReport, ParserOptions, WarningItem


class DuplicatePointHandler:
    """Removes exact duplicate (coord + UTC timestamp) points within a single segment.

    Repeated coordinates with DIFFERENT timestamps are preserved because they may
    represent genuine stationary periods.
    """

    @staticmethod
    def deduplicate(
        segment: CanonicalSegment, options: ParserOptions, report: ImportReport
    ) -> None:
        if len(segment.points) < 2:
            return

        seen: list[CanonicalPoint] = []
        unique: list[CanonicalPoint] = []
        eps = options.duplicate_coord_epsilon

        for pt in segment.points:
            is_dup = False
            for prev in reversed(seen):
                if (
                    prev.timestamp_utc_ms == pt.timestamp_utc_ms
                    and prev.timestamp == pt.timestamp
                    and abs(prev.latitude - pt.latitude) <= eps
                    and abs(prev.longitude - pt.longitude) <= eps
                ):
                    is_dup = True
                    break
            if is_dup:
                report.duplicate_points += 1
            else:
                seen.append(pt)
                unique.append(pt)

        if len(unique) != len(segment.points):
            segment.warnings.append(
                WarningItem(
                    code="duplicate_points_removed",
                    message=f"Removed {len(segment.points) - len(unique)} exact duplicate point(s).",
                    severity="info",
                    segment_id=segment.id,
                )
            )
            for idx, pt in enumerate(unique):
                pt.sequence = idx
            segment.points = unique


class GapDetector:
    """Splits a segment's points into contiguous runs without joining across large gaps."""

    @staticmethod
    def split_runs(
        points: list[CanonicalPoint], options: ParserOptions
    ) -> list[list[CanonicalPoint]]:
        if not points:
            return []

        runs: list[list[CanonicalPoint]] = [[points[0]]]
        for prev, curr in zip(points, points[1:]):
            gap_break = False

            if prev.timestamp_utc_ms is not None and curr.timestamp_utc_ms is not None:
                dt_sec = (curr.timestamp_utc_ms - prev.timestamp_utc_ms) / 1000.0
                if dt_sec > options.max_time_gap_seconds or dt_sec < 0:
                    gap_break = True

            if not gap_break:
                jump = haversine_meters(
                    prev.latitude, prev.longitude, curr.latitude, curr.longitude
                )
                if jump > options.max_jump_meters:
                    gap_break = True

            if gap_break:
                runs.append([curr])
            else:
                runs[-1].append(curr)

        return runs

    @classmethod
    def annotate_gaps(cls, segment: CanonicalSegment, options: ParserOptions) -> None:
        if len(segment.points) < 2:
            return
        runs = cls.split_runs(segment.points, options)
        if len(runs) > 1:
            segment.warnings.append(
                WarningItem(
                    code="segment_gap_detected",
                    message=(
                        f"Detected {len(runs) - 1} gap(s) exceeding time/distance thresholds; "
                        "route lines will not be joined across gaps."
                    ),
                    severity="warning",
                    segment_id=segment.id,
                )
            )


class JourneyGrouper:
    """Orders segments deterministically in UTC while never joining separate segments."""

    @staticmethod
    def order_and_warn(segments: list[CanonicalSegment], report: ImportReport) -> list[CanonicalSegment]:
        ordered = sorted(
            segments,
            key=lambda s: (
                s.start_time_utc_ms is None,
                s.start_time_utc_ms or 0,
                s.id,
            ),
        )

        # Warn on overlapping path + activity segments without silently merging them.
        paths = [s for s in ordered if s.kind == "path" and s.start_time_utc_ms is not None and s.end_time_utc_ms is not None]
        activities = [s for s in ordered if s.kind == "activity" and s.start_time_utc_ms is not None and s.end_time_utc_ms is not None]
        for path in paths:
            for act in activities:
                assert path.start_time_utc_ms is not None and path.end_time_utc_ms is not None
                assert act.start_time_utc_ms is not None and act.end_time_utc_ms is not None
                if path.start_time_utc_ms <= act.end_time_utc_ms and act.start_time_utc_ms <= path.end_time_utc_ms:
                    report.warnings.append(
                        WarningItem(
                            code="overlapping_path_and_activity",
                            message=(
                                f"Path segment '{path.id}' overlaps in time with activity segment '{act.id}'. "
                                "Both are preserved separately to avoid assuming equivalence."
                            ),
                            severity="info",
                            segment_id=path.id,
                        )
                    )

        return ordered
