"""Truthful, provenance-aware analytics computed from CanonicalTimeline (schema v1.0).

Rules (per timeline.md Milestone 3 & §11.5):
- Never mix source-reported and GPS-calculated distances into a single unlabelled sum.
- Never fabricate city/country counts or road distances.
- Report partial-data warnings explicitly (missing timestamps, unknown distances,
  overlapping path + activity segments).
"""
from __future__ import annotations

from collections import defaultdict
from dataclasses import asdict, dataclass, field
from typing import Any

from apps.timeline.parsers.schema import CanonicalSegment, CanonicalTimeline


@dataclass
class MonthlyStat:
    month: str  # YYYY-MM
    segment_count: int = 0
    activity_count: int = 0
    path_count: int = 0
    visit_count: int = 0
    source_reported_distance_meters: float = 0.0
    calculated_distance_meters: float = 0.0
    duration_seconds: float = 0.0

    def to_dict(self) -> dict[str, Any]:
        return {
            "month": self.month,
            "segmentCount": self.segment_count,
            "activityCount": self.activity_count,
            "pathCount": self.path_count,
            "visitCount": self.visit_count,
            "sourceReportedDistanceMeters": round(self.source_reported_distance_meters, 2),
            "calculatedDistanceMeters": round(self.calculated_distance_meters, 2),
            "durationSeconds": round(self.duration_seconds, 2),
        }


@dataclass
class ActivityStat:
    activity_type: str
    count: int = 0
    source_reported_distance_meters: float = 0.0
    duration_seconds: float = 0.0

    def to_dict(self) -> dict[str, Any]:
        return {
            "activityType": self.activity_type,
            "count": self.count,
            "sourceReportedDistanceMeters": round(self.source_reported_distance_meters, 2),
            "durationSeconds": round(self.duration_seconds, 2),
        }


@dataclass
class LongestJourneyStat:
    segment_id: str
    kind: str
    distance_meters: float
    distance_source: str
    activity_type: str | None
    start_time: str | None
    end_time: str | None

    def to_dict(self) -> dict[str, Any]:
        return {
            "segmentId": self.segment_id,
            "kind": self.kind,
            "distanceMeters": round(self.distance_meters, 2),
            "distanceSource": self.distance_source,
            "activityType": self.activity_type,
            "startTime": self.start_time,
            "endTime": self.end_time,
        }


@dataclass
class TimelineAnalytics:
    year_filter: str | None
    total_segments: int
    activity_segments: int
    path_segments: int
    visit_segments: int
    total_points: int
    source_reported_distance_meters: float
    calculated_distance_meters: float
    total_activity_duration_seconds: float
    total_visit_duration_seconds: float
    date_range_start: str | None
    date_range_end: str | None
    is_partial: bool
    warnings: list[str] = field(default_factory=list)
    monthly_stats: list[MonthlyStat] = field(default_factory=list)
    activity_breakdown: list[ActivityStat] = field(default_factory=list)
    longest_source_journey: LongestJourneyStat | None = None
    longest_calculated_journey: LongestJourneyStat | None = None

    def to_dict(self) -> dict[str, Any]:
        return {
            "yearFilter": self.year_filter,
            "totalSegments": self.total_segments,
            "activitySegments": self.activity_segments,
            "pathSegments": self.path_segments,
            "visitSegments": self.visit_segments,
            "totalPoints": self.total_points,
            "sourceReportedDistanceMeters": round(self.source_reported_distance_meters, 2),
            "calculatedDistanceMeters": round(self.calculated_distance_meters, 2),
            "totalActivityDurationSeconds": round(self.total_activity_duration_seconds, 2),
            "totalVisitDurationSeconds": round(self.total_visit_duration_seconds, 2),
            "dateRangeStart": self.date_range_start,
            "dateRangeEnd": self.date_range_end,
            "isPartial": self.is_partial,
            "warnings": list(self.warnings),
            "monthlyStats": [m.to_dict() for m in self.monthly_stats],
            "activityBreakdown": [a.to_dict() for a in self.activity_breakdown],
            "longestSourceJourney": (
                self.longest_source_journey.to_dict() if self.longest_source_journey else None
            ),
            "longestCalculatedJourney": (
                self.longest_calculated_journey.to_dict() if self.longest_calculated_journey else None
            ),
        }


def _segment_duration_seconds(seg: CanonicalSegment) -> float | None:
    if seg.start_time_utc_ms is None or seg.end_time_utc_ms is None:
        return None
    if seg.end_time_utc_ms < seg.start_time_utc_ms:
        return None
    return (seg.end_time_utc_ms - seg.start_time_utc_ms) / 1000.0


def _segment_month_key(seg: CanonicalSegment) -> str | None:
    candidate = seg.start_time or seg.end_time
    if candidate and len(candidate) >= 7 and candidate[:4].isdigit() and candidate[4] == "-" and candidate[5:7].isdigit():
        return candidate[:7]
    return None


def compute_analytics(
    timeline: CanonicalTimeline,
    year: str | None = None,
) -> TimelineAnalytics:
    """Compute provenance-preserving statistics for all segments or a single year."""
    year_filter = year if (year and year != "all") else None
    segments = [
        s
        for s in timeline.segments
        if (
            year_filter is None
            or ((s.start_time or s.end_time or "").startswith(year_filter))
        )
    ]

    activity_count = 0
    path_count = 0
    visit_count = 0
    total_points = 0
    source_dist = 0.0
    calc_dist = 0.0
    activity_duration = 0.0
    visit_duration = 0.0
    missing_timestamp_count = 0
    unknown_distance_count = 0

    monthly: dict[str, MonthlyStat] = {}
    activities: dict[str, ActivityStat] = {}
    longest_source: LongestJourneyStat | None = None
    longest_calc: LongestJourneyStat | None = None

    for seg in segments:
        total_points += len(seg.points)
        dur = _segment_duration_seconds(seg)
        if seg.start_time_utc_ms is None or seg.end_time_utc_ms is None:
            missing_timestamp_count += 1

        month_key = _segment_month_key(seg)
        m_stat: MonthlyStat | None = None
        if month_key:
            if month_key not in monthly:
                monthly[month_key] = MonthlyStat(month=month_key)
            m_stat = monthly[month_key]
            m_stat.segment_count += 1
            if dur is not None:
                m_stat.duration_seconds += dur

        if seg.kind == "activity":
            activity_count += 1
            if m_stat:
                m_stat.activity_count += 1
            if dur is not None:
                activity_duration += dur
            act_key = seg.activity_type or "UNKNOWN"
            if act_key not in activities:
                activities[act_key] = ActivityStat(activity_type=act_key)
            a_stat = activities[act_key]
            a_stat.count += 1
            if dur is not None:
                a_stat.duration_seconds += dur
            if seg.distance_source == "source_reported" and seg.distance_meters is not None:
                a_stat.source_reported_distance_meters += seg.distance_meters
        elif seg.kind == "path":
            path_count += 1
            if m_stat:
                m_stat.path_count += 1
        elif seg.kind == "visit":
            visit_count += 1
            if m_stat:
                m_stat.visit_count += 1
            if dur is not None:
                visit_duration += dur

        if seg.distance_source == "source_reported" and seg.distance_meters is not None:
            source_dist += seg.distance_meters
            if m_stat:
                m_stat.source_reported_distance_meters += seg.distance_meters
            if longest_source is None or seg.distance_meters > longest_source.distance_meters:
                longest_source = LongestJourneyStat(
                    segment_id=seg.id,
                    kind=seg.kind,
                    distance_meters=seg.distance_meters,
                    distance_source="source_reported",
                    activity_type=seg.activity_type,
                    start_time=seg.start_time,
                    end_time=seg.end_time,
                )
        elif seg.distance_source == "calculated" and seg.distance_meters is not None:
            calc_dist += seg.distance_meters
            if m_stat:
                m_stat.calculated_distance_meters += seg.distance_meters
            if longest_calc is None or seg.distance_meters > longest_calc.distance_meters:
                longest_calc = LongestJourneyStat(
                    segment_id=seg.id,
                    kind=seg.kind,
                    distance_meters=seg.distance_meters,
                    distance_source="calculated",
                    activity_type=seg.activity_type,
                    start_time=seg.start_time,
                    end_time=seg.end_time,
                )
        elif seg.kind in {"activity", "path"}:
            unknown_distance_count += 1

    warnings: list[str] = []
    if source_dist > 0 and calc_dist > 0:
        warnings.append(
            "Source-reported and GPS-calculated distances are displayed separately to avoid "
            "double-counting overlapping path and activity segments."
        )
    if missing_timestamp_count > 0:
        warnings.append(
            f"{missing_timestamp_count} segment(s) are missing valid timestamps and were excluded "
            "from duration or monthly totals."
        )
    if unknown_distance_count > 0:
        warnings.append(
            f"{unknown_distance_count} activity/path segment(s) have no reported or calculable distance."
        )
    if timeline.import_report.invalid_points > 0:
        warnings.append(
            f"Import skipped {timeline.import_report.invalid_points} invalid coordinate point(s); "
            "calculated distances may be understated."
        )
    if timeline.import_report.unsupported_records > 0:
        warnings.append(
            f"Import contained {timeline.import_report.unsupported_records} unsupported record(s) "
            "that are excluded from these statistics."
        )

    is_partial = bool(
        missing_timestamp_count > 0
        or unknown_distance_count > 0
        or timeline.import_report.invalid_points > 0
        or timeline.import_report.unsupported_records > 0
    )

    timed_start = [s for s in segments if s.start_time_utc_ms is not None]
    date_start = min(timed_start, key=lambda s: s.start_time_utc_ms or 0).start_time if timed_start else None
    timed_end = [s for s in segments if s.end_time_utc_ms is not None]
    date_end = max(timed_end, key=lambda s: s.end_time_utc_ms or 0).end_time if timed_end else None

    return TimelineAnalytics(
        year_filter=year_filter,
        total_segments=len(segments),
        activity_segments=activity_count,
        path_segments=path_count,
        visit_segments=visit_count,
        total_points=total_points,
        source_reported_distance_meters=round(source_dist, 2),
        calculated_distance_meters=round(calc_dist, 2),
        total_activity_duration_seconds=round(activity_duration, 2),
        total_visit_duration_seconds=round(visit_duration, 2),
        date_range_start=date_start,
        date_range_end=date_end,
        is_partial=is_partial,
        warnings=warnings,
        monthly_stats=[monthly[k] for k in sorted(monthly.keys())],
        activity_breakdown=sorted(
            activities.values(),
            key=lambda a: (-a.count, -a.source_reported_distance_meters, a.activity_type),
        ),
        longest_source_journey=longest_source,
        longest_calculated_journey=longest_calc,
    )
