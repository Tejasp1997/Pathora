export const CANONICAL_SCHEMA_VERSION = "1.0" as const;
export const PARSER_VERSION = "1.0.0" as const;

export type SegmentKind = "activity" | "path" | "visit" | "stationary" | "unknown";
export type DistanceSource = "source_reported" | "calculated" | "unknown";
export type WarningSeverity = "info" | "warning" | "error";

export interface ParserOptions {
  maxTimeGapSeconds: number;
  maxJumpMeters: number;
  maxNestingDepth: number;
  duplicateCoordEpsilon: number;
}

export const DEFAULT_PARSER_OPTIONS: ParserOptions = {
  maxTimeGapSeconds: 1800,
  maxJumpMeters: 50_000,
  maxNestingDepth: 20,
  duplicateCoordEpsilon: 1e-7,
};

export interface WarningItem {
  code: string;
  message: string;
  severity: WarningSeverity;
  segmentId?: string | null;
  recordIndex?: number | null;
}

export interface SourceInfo {
  format: string;
  detectedVersion: string | null;
  parserVersion: string;
}

export interface Coordinate {
  latitude: number;
  longitude: number;
}

export interface CanonicalPoint {
  latitude: number;
  longitude: number;
  timestamp: string | null;
  timestampUtcMs: number | null;
  sequence: number;
  source: string;
}

export interface CanonicalSegment {
  id: string;
  kind: SegmentKind;
  startTime: string | null;
  endTime: string | null;
  startTimeUtcMs: number | null;
  endTimeUtcMs: number | null;
  timezoneOffsetMinutes: number | null;
  endTimezoneOffsetMinutes: number | null;
  activityType: string | null;
  activityProbability: number | null;
  distanceMeters: number | null;
  distanceSource: DistanceSource;
  startCoordinate: Coordinate | null;
  endCoordinate: Coordinate | null;
  points: CanonicalPoint[];
  warnings: WarningItem[];
  metadata: Record<string, unknown>;
}

export interface ImportReport {
  totalRecords: number;
  semanticSegments: number;
  activitySegments: number;
  visitSegments: number;
  pathSegments: number;
  validPoints: number;
  invalidPoints: number;
  duplicatePoints: number;
  unsupportedRecords: number;
  dateRangeStart: string | null;
  dateRangeEnd: string | null;
  warnings: WarningItem[];
}

export interface CanonicalTimeline {
  schemaVersion: typeof CANONICAL_SCHEMA_VERSION;
  source: SourceInfo;
  segments: CanonicalSegment[];
  importReport: ImportReport;
}

export interface GeoJSONFeature {
  type: "Feature";
  id: string;
  geometry:
    | { type: "LineString"; coordinates: Array<[number, number]> }
    | { type: "Point"; coordinates: [number, number] };
  properties: Record<string, unknown>;
}

export interface GeoJSONFeatureCollection {
  type: "FeatureCollection";
  features: GeoJSONFeature[];
}
