import { haversineMeters, normalizeCoordinate, parseTimestamp } from "./normalizers.ts";
import {
  CANONICAL_SCHEMA_VERSION,
  DEFAULT_PARSER_OPTIONS,
  PARSER_VERSION,
} from "./types.ts";
import type {
  CanonicalPoint,
  CanonicalSegment,
  CanonicalTimeline,
  GeoJSONFeature,
  GeoJSONFeatureCollection,
  ImportReport,
  ParserOptions,
} from "./types.ts";

function stableSegmentId(prefix: string, index: number, start: string | null, end: string | null): string {
  // Deterministic FNV-1a 32-bit hash for browser/Node compatibility without crypto dependency
  const seed = `${prefix}:${index}:${start ?? ""}:${end ?? ""}`;
  let hash = 0x811c9dc5;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  const hex = (hash >>> 0).toString(16).padStart(8, "0");
  return `${prefix}_${index}_${hex}`;
}

function emptyReport(): ImportReport {
  return {
    totalRecords: 0,
    semanticSegments: 0,
    activitySegments: 0,
    visitSegments: 0,
    pathSegments: 0,
    validPoints: 0,
    invalidPoints: 0,
    duplicatePoints: 0,
    unsupportedRecords: 0,
    dateRangeStart: null,
    dateRangeEnd: null,
    warnings: [],
  };
}

function checkNestingDepth(value: unknown, maxDepth: number, current = 0): void {
  if (current > maxDepth) {
    throw new Error(`JSON nesting depth exceeds maximum allowed (${maxDepth}).`);
  }
  if (Array.isArray(value)) {
    for (const item of value) checkNestingDepth(item, maxDepth, current + 1);
  } else if (value && typeof value === "object") {
    for (const v of Object.values(value as Record<string, unknown>)) {
      checkNestingDepth(v, maxDepth, current + 1);
    }
  }
}

export function detectFormat(payload: unknown): { format: string; detectedVersion: string | null } {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return { format: "unknown", detectedVersion: null };
  }
  const obj = payload as Record<string, unknown>;
  if (Array.isArray(obj.semanticSegments)) {
    return { format: "google_timeline_semantic_segments", detectedVersion: "semanticSegments" };
  }
  if (Array.isArray(obj.locations)) {
    return { format: "google_timeline_records", detectedVersion: "locations" };
  }
  if (Array.isArray(obj.timelineObjects)) {
    return { format: "google_timeline_semantic_objects", detectedVersion: "timelineObjects" };
  }
  return { format: "unknown", detectedVersion: null };
}

function numOrNull(v: unknown): number | null {
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}

function deduplicatePoints(
  segment: CanonicalSegment,
  options: ParserOptions,
  report: ImportReport,
): void {
  if (segment.points.length < 2) return;
  const eps = options.duplicateCoordEpsilon;
  const unique: CanonicalPoint[] = [];

  for (const pt of segment.points) {
    const isDup = unique.some(
      (prev) =>
        prev.timestampUtcMs === pt.timestampUtcMs &&
        prev.timestamp === pt.timestamp &&
        Math.abs(prev.latitude - pt.latitude) <= eps &&
        Math.abs(prev.longitude - pt.longitude) <= eps,
    );
    if (isDup) {
      report.duplicatePoints += 1;
    } else {
      unique.push(pt);
    }
  }

  if (unique.length !== segment.points.length) {
    segment.warnings.push({
      code: "duplicate_points_removed",
      message: `Removed ${segment.points.length - unique.length} exact duplicate point(s).`,
      severity: "info",
      segmentId: segment.id,
    });
    unique.forEach((pt, idx) => {
      pt.sequence = idx;
    });
    segment.points = unique;
  }
}

export function splitGapRuns(points: CanonicalPoint[], options: ParserOptions): CanonicalPoint[][] {
  if (points.length === 0) return [];
  const runs: CanonicalPoint[][] = [[points[0]]];

  for (let i = 1; i < points.length; i++) {
    const prev = points[i - 1];
    const curr = points[i];
    let gapBreak = false;

    if (prev.timestampUtcMs !== null && curr.timestampUtcMs !== null) {
      const dtSec = (curr.timestampUtcMs - prev.timestampUtcMs) / 1000;
      if (dtSec > options.maxTimeGapSeconds || dtSec < 0) {
        gapBreak = true;
      }
    }
    if (!gapBreak) {
      const jump = haversineMeters(prev.latitude, prev.longitude, curr.latitude, curr.longitude);
      if (jump > options.maxJumpMeters) gapBreak = true;
    }

    if (gapBreak) {
      runs.push([curr]);
    } else {
      runs[runs.length - 1].push(curr);
    }
  }
  return runs;
}

function parseTimelinePathSegment(
  record: Record<string, unknown>,
  index: number,
  report: ImportReport,
): CanonicalSegment {
  const start = parseTimestamp(record.startTime, numOrNull(record.startTimeTimezoneUtcOffsetMinutes));
  const end = parseTimestamp(record.endTime, numOrNull(record.endTimeTimezoneUtcOffsetMinutes));
  const id = stableSegmentId("path", index, start.original, end.original);
  const warnings: CanonicalSegment["warnings"] = [];

  if (start.hadWarning || end.hadWarning) {
    warnings.push({
      code: "invalid_or_missing_timestamp",
      message: "timelinePath segment has missing, naive, or invalid timestamps.",
      severity: "warning",
      segmentId: id,
      recordIndex: index,
    });
  }

  const rawPoints = Array.isArray(record.timelinePath) ? record.timelinePath : [];
  const points: CanonicalPoint[] = [];

  rawPoints.forEach((item, pIdx) => {
    if (!item || typeof item !== "object") {
      report.invalidPoints += 1;
      return;
    }
    const obj = item as Record<string, unknown>;
    const coord = normalizeCoordinate(obj.point);
    if (!coord) {
      report.invalidPoints += 1;
      warnings.push({
        code: "invalid_point_coordinate",
        message: `Skipped invalid timelinePath coordinate at index ${pIdx}.`,
        severity: "warning",
        segmentId: id,
        recordIndex: index,
      });
      return;
    }
    const ts = parseTimestamp(obj.time, start.offsetMinutes);
    if (ts.hadWarning) {
      warnings.push({
        code: "invalid_or_missing_point_timestamp",
        message: `Point ${pIdx} has missing, naive, or invalid timestamp.`,
        severity: "info",
        segmentId: id,
        recordIndex: index,
      });
    }
    points.push({
      latitude: coord.latitude,
      longitude: coord.longitude,
      timestamp: ts.original,
      timestampUtcMs: ts.utcMs,
      sequence: pIdx,
      source: "timelinePath",
    });
    report.validPoints += 1;
  });

  let distanceMeters: number | null = null;
  let distanceSource: CanonicalSegment["distanceSource"] = "unknown";
  if (points.length >= 2) {
    let total = 0;
    for (let i = 1; i < points.length; i++) {
      total += haversineMeters(
        points[i - 1].latitude,
        points[i - 1].longitude,
        points[i].latitude,
        points[i].longitude,
      );
    }
    distanceMeters = Math.round(total * 100) / 100;
    distanceSource = "calculated";
  }

  report.pathSegments += 1;
  return {
    id,
    kind: "path",
    startTime: start.original,
    endTime: end.original,
    startTimeUtcMs: start.utcMs,
    endTimeUtcMs: end.utcMs,
    timezoneOffsetMinutes: start.offsetMinutes,
    endTimezoneOffsetMinutes: end.offsetMinutes,
    activityType: null,
    activityProbability: null,
    distanceMeters,
    distanceSource,
    startCoordinate: points[0] ? { latitude: points[0].latitude, longitude: points[0].longitude } : null,
    endCoordinate: points[points.length - 1]
      ? { latitude: points[points.length - 1].latitude, longitude: points[points.length - 1].longitude }
      : null,
    points,
    warnings,
    metadata: {},
  };
}

function parseActivitySegment(
  record: Record<string, unknown>,
  index: number,
  report: ImportReport,
): CanonicalSegment {
  const start = parseTimestamp(record.startTime, numOrNull(record.startTimeTimezoneUtcOffsetMinutes));
  const end = parseTimestamp(record.endTime, numOrNull(record.endTimeTimezoneUtcOffsetMinutes));
  const id = stableSegmentId("act", index, start.original, end.original);
  const warnings: CanonicalSegment["warnings"] = [];

  if (start.hadWarning || end.hadWarning) {
    warnings.push({
      code: "invalid_or_missing_timestamp",
      message: "Activity segment has missing, naive, or invalid timestamps.",
      severity: "warning",
      segmentId: id,
      recordIndex: index,
    });
  }

  const activity =
    record.activity && typeof record.activity === "object"
      ? (record.activity as Record<string, unknown>)
      : {};
  const startCoord = normalizeCoordinate(activity.start);
  const endCoord = normalizeCoordinate(activity.end);

  if (activity.start !== undefined && !startCoord) {
    report.invalidPoints += 1;
    warnings.push({
      code: "invalid_start_coordinate",
      message: "Activity start coordinate could not be normalized.",
      severity: "warning",
      segmentId: id,
      recordIndex: index,
    });
  }
  if (activity.end !== undefined && !endCoord) {
    report.invalidPoints += 1;
    warnings.push({
      code: "invalid_end_coordinate",
      message: "Activity end coordinate could not be normalized.",
      severity: "warning",
      segmentId: id,
      recordIndex: index,
    });
  }

  const top =
    activity.topCandidate && typeof activity.topCandidate === "object"
      ? (activity.topCandidate as Record<string, unknown>)
      : {};
  const rawDist = numOrNull(activity.distanceMeters);

  report.activitySegments += 1;
  return {
    id,
    kind: "activity",
    startTime: start.original,
    endTime: end.original,
    startTimeUtcMs: start.utcMs,
    endTimeUtcMs: end.utcMs,
    timezoneOffsetMinutes: start.offsetMinutes,
    endTimezoneOffsetMinutes: end.offsetMinutes,
    activityType: typeof top.type === "string" ? top.type : null,
    activityProbability: numOrNull(top.probability),
    distanceMeters: rawDist !== null && rawDist >= 0 ? rawDist : null,
    distanceSource: rawDist !== null && rawDist >= 0 ? "source_reported" : "unknown",
    startCoordinate: startCoord,
    endCoordinate: endCoord,
    points: [],
    warnings,
    metadata: {},
  };
}

function parseVisitSegment(
  record: Record<string, unknown>,
  index: number,
  report: ImportReport,
): CanonicalSegment {
  const start = parseTimestamp(record.startTime, numOrNull(record.startTimeTimezoneUtcOffsetMinutes));
  const end = parseTimestamp(record.endTime, numOrNull(record.endTimeTimezoneUtcOffsetMinutes));
  const id = stableSegmentId("visit", index, start.original, end.original);
  const warnings: CanonicalSegment["warnings"] = [];

  if (start.hadWarning || end.hadWarning) {
    warnings.push({
      code: "invalid_or_missing_timestamp",
      message: "Visit segment has missing, naive, or invalid timestamps.",
      severity: "warning",
      segmentId: id,
      recordIndex: index,
    });
  }

  const visit =
    record.visit && typeof record.visit === "object" ? (record.visit as Record<string, unknown>) : {};
  const top =
    visit.topCandidate && typeof visit.topCandidate === "object"
      ? (visit.topCandidate as Record<string, unknown>)
      : {};
  const coord = normalizeCoordinate(top.placeLocation);

  const points: CanonicalPoint[] = [];
  if (coord) {
    points.push({
      latitude: coord.latitude,
      longitude: coord.longitude,
      timestamp: start.original,
      timestampUtcMs: start.utcMs,
      sequence: 0,
      source: "visit",
    });
    report.validPoints += 1;
  } else if (top.placeLocation !== undefined) {
    report.invalidPoints += 1;
    warnings.push({
      code: "invalid_visit_coordinate",
      message: "Visit placeLocation coordinate could not be normalized.",
      severity: "warning",
      segmentId: id,
      recordIndex: index,
    });
  }

  report.visitSegments += 1;
  return {
    id,
    kind: "visit",
    startTime: start.original,
    endTime: end.original,
    startTimeUtcMs: start.utcMs,
    endTimeUtcMs: end.utcMs,
    timezoneOffsetMinutes: start.offsetMinutes,
    endTimezoneOffsetMinutes: end.offsetMinutes,
    activityType: null,
    activityProbability: numOrNull(top.probability),
    distanceMeters: null,
    distanceSource: "unknown",
    startCoordinate: coord,
    endCoordinate: coord,
    points,
    warnings,
    metadata: {
      ...(typeof top.placeId === "string" ? { placeId: top.placeId } : {}),
      ...(typeof top.semanticType === "string" ? { semanticType: top.semanticType } : {}),
    },
  };
}

export function parseTimelinePayload(
  payload: unknown,
  overrides: Partial<ParserOptions> = {},
): CanonicalTimeline {
  const options: ParserOptions = { ...DEFAULT_PARSER_OPTIONS, ...overrides };
  const report = emptyReport();

  try {
    checkNestingDepth(payload, options.maxNestingDepth);
  } catch (err) {
    report.warnings.push({
      code: "nesting_depth_exceeded",
      message: err instanceof Error ? err.message : "JSON nesting depth exceeded.",
      severity: "error",
    });
    return {
      schemaVersion: CANONICAL_SCHEMA_VERSION,
      source: { format: "invalid_json", detectedVersion: null, parserVersion: PARSER_VERSION },
      segments: [],
      importReport: report,
    };
  }

  const { format, detectedVersion } = detectFormat(payload);
  const segments: CanonicalSegment[] = [];

  if (format === "google_timeline_semantic_segments") {
    const rawList = (payload as { semanticSegments: unknown[] }).semanticSegments;
    report.totalRecords = rawList.length;

    rawList.forEach((rec, idx) => {
      if (!rec || typeof rec !== "object" || Array.isArray(rec)) {
        report.unsupportedRecords += 1;
        report.warnings.push({
          code: "non_object_record",
          message: `Skipped non-object record at index ${idx}.`,
          severity: "warning",
          recordIndex: idx,
        });
        return;
      }
      const obj = rec as Record<string, unknown>;
      report.semanticSegments += 1;

      let seg: CanonicalSegment | null = null;
      if ("timelinePath" in obj) {
        seg = parseTimelinePathSegment(obj, idx, report);
      } else if ("activity" in obj) {
        seg = parseActivitySegment(obj, idx, report);
      } else if ("visit" in obj) {
        seg = parseVisitSegment(obj, idx, report);
      } else {
        report.unsupportedRecords += 1;
        report.warnings.push({
          code: "unsupported_semantic_segment",
          message: `Record at index ${idx} has no recognized timelinePath, activity, or visit field.`,
          severity: "warning",
          recordIndex: idx,
        });
      }

      if (seg) {
        deduplicatePoints(seg, options, report);
        const runs = splitGapRuns(seg.points, options);
        if (runs.length > 1) {
          seg.warnings.push({
            code: "segment_gap_detected",
            message: `Detected ${runs.length - 1} gap(s) exceeding time/distance thresholds; route lines will not be joined across gaps.`,
            severity: "warning",
            segmentId: seg.id,
          });
        }
        segments.push(seg);
      }
    });
  } else {
    report.unsupportedRecords = 1;
    report.warnings.push({
      code: "unsupported_format",
      message: "Input JSON does not match a supported Google Timeline format.",
      severity: "warning",
    });
  }

  segments.sort((a, b) => {
    if (a.startTimeUtcMs === null && b.startTimeUtcMs !== null) return 1;
    if (a.startTimeUtcMs !== null && b.startTimeUtcMs === null) return -1;
    if (a.startTimeUtcMs !== b.startTimeUtcMs) return (a.startTimeUtcMs ?? 0) - (b.startTimeUtcMs ?? 0);
    return a.id.localeCompare(b.id);
  });

  // Warn on overlapping path + activity segments without merging them.
  const paths = segments.filter((s) => s.kind === "path" && s.startTimeUtcMs !== null && s.endTimeUtcMs !== null);
  const activities = segments.filter(
    (s) => s.kind === "activity" && s.startTimeUtcMs !== null && s.endTimeUtcMs !== null,
  );
  for (const path of paths) {
    for (const act of activities) {
      if (path.startTimeUtcMs! <= act.endTimeUtcMs! && act.startTimeUtcMs! <= path.endTimeUtcMs!) {
        report.warnings.push({
          code: "overlapping_path_and_activity",
          message: `Path segment '${path.id}' overlaps in time with activity segment '${act.id}'. Both are preserved separately.`,
          severity: "info",
          segmentId: path.id,
        });
      }
    }
  }

  const timedStart = segments.filter((s) => s.startTimeUtcMs !== null);
  if (timedStart.length > 0) {
    report.dateRangeStart = timedStart.reduce((min, s) =>
      s.startTimeUtcMs! < min.startTimeUtcMs! ? s : min,
    ).startTime;
  }
  const timedEnd = segments.filter((s) => s.endTimeUtcMs !== null);
  if (timedEnd.length > 0) {
    report.dateRangeEnd = timedEnd.reduce((max, s) =>
      s.endTimeUtcMs! > max.endTimeUtcMs! ? s : max,
    ).endTime;
  }

  return {
    schemaVersion: CANONICAL_SCHEMA_VERSION,
    source: { format, detectedVersion, parserVersion: PARSER_VERSION },
    segments,
    importReport: report,
  };
}

export function parseTimelineJsonText(
  text: string,
  overrides: Partial<ParserOptions> = {},
): CanonicalTimeline {
  let payload: unknown;
  try {
    payload = JSON.parse(text);
  } catch (err) {
    const report = emptyReport();
    report.warnings.push({
      code: "malformed_json",
      message: err instanceof Error ? `Malformed JSON input: ${err.message}` : "Malformed JSON input.",
      severity: "error",
    });
    return {
      schemaVersion: CANONICAL_SCHEMA_VERSION,
      source: { format: "invalid_json", detectedVersion: null, parserVersion: PARSER_VERSION },
      segments: [],
      importReport: report,
    };
  }
  return parseTimelinePayload(payload, overrides);
}

export function timelineToGeoJSON(
  timeline: CanonicalTimeline,
  overrides: Partial<ParserOptions> = {},
): GeoJSONFeatureCollection {
  const options: ParserOptions = { ...DEFAULT_PARSER_OPTIONS, ...overrides };
  const features: GeoJSONFeature[] = [];

  for (const seg of timeline.segments) {
    if (seg.kind === "path" && seg.points.length > 0) {
      const runs = splitGapRuns(seg.points, options);
      runs.forEach((run, runIndex) => {
        if (run.length >= 2) {
          features.push({
            type: "Feature",
            id: `${seg.id}:run:${runIndex}`,
            geometry: {
              type: "LineString",
              coordinates: run.map((p) => [p.longitude, p.latitude]),
            },
            properties: {
              segmentId: seg.id,
              kind: seg.kind,
              runIndex,
              pointCount: run.length,
              startTime: run[0].timestamp,
              endTime: run[run.length - 1].timestamp,
            },
          });
        } else if (run.length === 1) {
          const pt = run[0];
          features.push({
            type: "Feature",
            id: `${seg.id}:pt:${pt.sequence}`,
            geometry: { type: "Point", coordinates: [pt.longitude, pt.latitude] },
            properties: { segmentId: seg.id, kind: seg.kind, timestamp: pt.timestamp },
          });
        }
      });
    } else if (seg.kind === "visit" && seg.startCoordinate) {
      features.push({
        type: "Feature",
        id: `${seg.id}:visit`,
        geometry: {
          type: "Point",
          coordinates: [seg.startCoordinate.longitude, seg.startCoordinate.latitude],
        },
        properties: { segmentId: seg.id, kind: "visit", startTime: seg.startTime, endTime: seg.endTime },
      });
    } else if (seg.kind === "activity") {
      if (seg.startCoordinate) {
        features.push({
          type: "Feature",
          id: `${seg.id}:start`,
          geometry: {
            type: "Point",
            coordinates: [seg.startCoordinate.longitude, seg.startCoordinate.latitude],
          },
          properties: { segmentId: seg.id, kind: "activity", role: "start", activityType: seg.activityType },
        });
      }
      if (seg.endCoordinate) {
        features.push({
          type: "Feature",
          id: `${seg.id}:end`,
          geometry: {
            type: "Point",
            coordinates: [seg.endCoordinate.longitude, seg.endCoordinate.latitude],
          },
          properties: { segmentId: seg.id, kind: "activity", role: "end", activityType: seg.activityType },
        });
      }
    }
  }

  return { type: "FeatureCollection", features };
}
