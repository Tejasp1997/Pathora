import type { CanonicalSegment, CanonicalTimeline } from "../upload/parser/types.ts";

export interface MonthlyStat {
  month: string; // YYYY-MM
  segmentCount: number;
  activityCount: number;
  pathCount: number;
  visitCount: number;
  sourceReportedDistanceMeters: number;
  calculatedDistanceMeters: number;
  durationSeconds: number;
}

export interface ActivityStat {
  activityType: string;
  count: number;
  sourceReportedDistanceMeters: number;
  durationSeconds: number;
}

export interface LongestJourneyStat {
  segmentId: string;
  kind: CanonicalSegment["kind"];
  distanceMeters: number;
  distanceSource: CanonicalSegment["distanceSource"];
  activityType: string | null;
  startTime: string | null;
  endTime: string | null;
}

export interface TimelineAnalytics {
  yearFilter: string | null;
  totalSegments: number;
  activitySegments: number;
  pathSegments: number;
  visitSegments: number;
  totalPoints: number;
  sourceReportedDistanceMeters: number;
  calculatedDistanceMeters: number;
  totalActivityDurationSeconds: number;
  totalVisitDurationSeconds: number;
  dateRangeStart: string | null;
  dateRangeEnd: string | null;
  isPartial: boolean;
  warnings: string[];
  monthlyStats: MonthlyStat[];
  activityBreakdown: ActivityStat[];
  longestSourceJourney: LongestJourneyStat | null;
  longestCalculatedJourney: LongestJourneyStat | null;
}

function segmentDurationSeconds(seg: CanonicalSegment): number | null {
  if (seg.startTimeUtcMs === null || seg.endTimeUtcMs === null) return null;
  if (seg.endTimeUtcMs < seg.startTimeUtcMs) return null;
  return (seg.endTimeUtcMs - seg.startTimeUtcMs) / 1000;
}

function segmentMonthKey(seg: CanonicalSegment): string | null {
  const candidate = seg.startTime ?? seg.endTime;
  if (candidate && /^\d{4}-\d{2}/.test(candidate)) {
    return candidate.slice(0, 7);
  }
  return null;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

export function computeAnalytics(
  timeline: CanonicalTimeline,
  year: string | null = null,
): TimelineAnalytics {
  const yearFilter = year && year !== "all" ? year : null;
  const segments = timeline.segments.filter((s) => {
    if (!yearFilter) return true;
    return (s.startTime ?? s.endTime ?? "").startsWith(yearFilter);
  });

  let activityCount = 0;
  let pathCount = 0;
  let visitCount = 0;
  let totalPoints = 0;
  let sourceDist = 0;
  let calcDist = 0;
  let activityDuration = 0;
  let visitDuration = 0;
  let missingTimestampCount = 0;
  let unknownDistanceCount = 0;

  const monthlyMap = new Map<string, MonthlyStat>();
  const activityMap = new Map<string, ActivityStat>();
  let longestSource: LongestJourneyStat | null = null;
  let longestCalc: LongestJourneyStat | null = null;

  for (const seg of segments) {
    totalPoints += seg.points.length;
    const dur = segmentDurationSeconds(seg);
    if (seg.startTimeUtcMs === null || seg.endTimeUtcMs === null) {
      missingTimestampCount += 1;
    }

    const monthKey = segmentMonthKey(seg);
    let mStat: MonthlyStat | undefined;
    if (monthKey) {
      mStat = monthlyMap.get(monthKey);
      if (!mStat) {
        mStat = {
          month: monthKey,
          segmentCount: 0,
          activityCount: 0,
          pathCount: 0,
          visitCount: 0,
          sourceReportedDistanceMeters: 0,
          calculatedDistanceMeters: 0,
          durationSeconds: 0,
        };
        monthlyMap.set(monthKey, mStat);
      }
      mStat.segmentCount += 1;
      if (dur !== null) mStat.durationSeconds += dur;
    }

    if (seg.kind === "activity") {
      activityCount += 1;
      if (mStat) mStat.activityCount += 1;
      if (dur !== null) activityDuration += dur;
      const actKey = seg.activityType ?? "UNKNOWN";
      let aStat = activityMap.get(actKey);
      if (!aStat) {
        aStat = {
          activityType: actKey,
          count: 0,
          sourceReportedDistanceMeters: 0,
          durationSeconds: 0,
        };
        activityMap.set(actKey, aStat);
      }
      aStat.count += 1;
      if (dur !== null) aStat.durationSeconds += dur;
      if (seg.distanceSource === "source_reported" && seg.distanceMeters !== null) {
        aStat.sourceReportedDistanceMeters += seg.distanceMeters;
      }
    } else if (seg.kind === "path") {
      pathCount += 1;
      if (mStat) mStat.pathCount += 1;
    } else if (seg.kind === "visit") {
      visitCount += 1;
      if (mStat) mStat.visitCount += 1;
      if (dur !== null) visitDuration += dur;
    }

    if (seg.distanceSource === "source_reported" && seg.distanceMeters !== null) {
      sourceDist += seg.distanceMeters;
      if (mStat) mStat.sourceReportedDistanceMeters += seg.distanceMeters;
      if (!longestSource || seg.distanceMeters > longestSource.distanceMeters) {
        longestSource = {
          segmentId: seg.id,
          kind: seg.kind,
          distanceMeters: seg.distanceMeters,
          distanceSource: "source_reported",
          activityType: seg.activityType,
          startTime: seg.startTime,
          endTime: seg.endTime,
        };
      }
    } else if (seg.distanceSource === "calculated" && seg.distanceMeters !== null) {
      calcDist += seg.distanceMeters;
      if (mStat) mStat.calculatedDistanceMeters += seg.distanceMeters;
      if (!longestCalc || seg.distanceMeters > longestCalc.distanceMeters) {
        longestCalc = {
          segmentId: seg.id,
          kind: seg.kind,
          distanceMeters: seg.distanceMeters,
          distanceSource: "calculated",
          activityType: seg.activityType,
          startTime: seg.startTime,
          endTime: seg.endTime,
        };
      }
    } else if (seg.kind === "activity" || seg.kind === "path") {
      unknownDistanceCount += 1;
    }
  }

  const warnings: string[] = [];
  if (sourceDist > 0 && calcDist > 0) {
    warnings.push(
      "Source-reported and GPS-calculated distances are displayed separately to avoid double-counting overlapping path and activity segments.",
    );
  }
  if (missingTimestampCount > 0) {
    warnings.push(
      `${missingTimestampCount} segment(s) are missing valid timestamps and were excluded from duration or monthly totals.`,
    );
  }
  if (unknownDistanceCount > 0) {
    warnings.push(
      `${unknownDistanceCount} activity/path segment(s) have no reported or calculable distance.`,
    );
  }
  if (timeline.importReport.invalidPoints > 0) {
    warnings.push(
      `Import skipped ${timeline.importReport.invalidPoints} invalid coordinate point(s); calculated distances may be understated.`,
    );
  }
  if (timeline.importReport.unsupportedRecords > 0) {
    warnings.push(
      `Import contained ${timeline.importReport.unsupportedRecords} unsupported record(s) that are excluded from these statistics.`,
    );
  }

  const isPartial =
    missingTimestampCount > 0 ||
    unknownDistanceCount > 0 ||
    timeline.importReport.invalidPoints > 0 ||
    timeline.importReport.unsupportedRecords > 0;

  const timedStart = segments.filter((s) => s.startTimeUtcMs !== null);
  const dateRangeStart =
    timedStart.length > 0
      ? timedStart.reduce((min, s) => (s.startTimeUtcMs! < min.startTimeUtcMs! ? s : min))
          .startTime
      : null;
  const timedEnd = segments.filter((s) => s.endTimeUtcMs !== null);
  const dateRangeEnd =
    timedEnd.length > 0
      ? timedEnd.reduce((max, s) => (s.endTimeUtcMs! > max.endTimeUtcMs! ? s : max)).endTime
      : null;

  const monthlyStats = Array.from(monthlyMap.values())
    .sort((a, b) => a.month.localeCompare(b.month))
    .map((m) => ({
      ...m,
      sourceReportedDistanceMeters: round2(m.sourceReportedDistanceMeters),
      calculatedDistanceMeters: round2(m.calculatedDistanceMeters),
      durationSeconds: round2(m.durationSeconds),
    }));

  const activityBreakdown = Array.from(activityMap.values())
    .sort(
      (a, b) =>
        b.count - a.count ||
        b.sourceReportedDistanceMeters - a.sourceReportedDistanceMeters ||
        a.activityType.localeCompare(b.activityType),
    )
    .map((a) => ({
      ...a,
      sourceReportedDistanceMeters: round2(a.sourceReportedDistanceMeters),
      durationSeconds: round2(a.durationSeconds),
    }));

  return {
    yearFilter,
    totalSegments: segments.length,
    activitySegments: activityCount,
    pathSegments: pathCount,
    visitSegments: visitCount,
    totalPoints,
    sourceReportedDistanceMeters: round2(sourceDist),
    calculatedDistanceMeters: round2(calcDist),
    totalActivityDurationSeconds: round2(activityDuration),
    totalVisitDurationSeconds: round2(visitDuration),
    dateRangeStart,
    dateRangeEnd,
    isPartial,
    warnings,
    monthlyStats,
    activityBreakdown,
    longestSourceJourney: longestSource,
    longestCalculatedJourney: longestCalc,
  };
}

export function formatSeconds(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return "0 min";
  const totalMinutes = Math.round(seconds / 60);
  if (totalMinutes < 60) return `${totalMinutes} min`;
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  return mins > 0 ? `${hours}h ${mins}m` : `${hours}h`;
}

export function formatKm(meters: number): string {
  if (!Number.isFinite(meters) || meters <= 0) return "0.00 km";
  return `${(meters / 1000).toFixed(2)} km`;
}
