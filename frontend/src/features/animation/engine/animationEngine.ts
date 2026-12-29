import type { CanonicalSegment, GeoJSONFeature, GeoJSONFeatureCollection } from "../../upload/parser/types.ts";
import { splitGapRuns } from "../../upload/parser/timelineParser.ts";
import { DEFAULT_PARSER_OPTIONS } from "../../upload/parser/types.ts";
import { haversineMeters } from "../../upload/parser/normalizers.ts";

export type AnimationStyle = "minimal" | "cinematic";
export type CameraMode = "fixed" | "fit_route" | "follow_route" | "cinematic_transition";
export type PlaybackMode = "chronological" | "selected_journey" | "geographic_overview";

export interface AnimationConfig {
  schemaVersion: "1.0";
  animationStyle: AnimationStyle;
  cameraMode: CameraMode;
  playbackMode: PlaybackMode;
  durationSeconds: number;
  routeColor: string;
  routeWidth: number;
  showDateLabels: boolean;
  showStatistics: boolean;
  reducedMotion: boolean;
}

export const DEFAULT_ANIMATION_CONFIG: AnimationConfig = {
  schemaVersion: "1.0",
  animationStyle: "cinematic",
  cameraMode: "follow_route",
  playbackMode: "chronological",
  durationSeconds: 20,
  routeColor: "#FF8A00",
  routeWidth: 5,
  showDateLabels: true,
  showStatistics: true,
  reducedMotion: false,
};

export interface AnimationRun {
  segmentId: string;
  runIndex: number;
  coordinates: Array<[number, number]>; // [lng, lat]
  timestamps: Array<string | null>;
  cumulativeLengths: number[]; // meters from run start
  totalLength: number;
  startWeight: number; // normalized [0, 1]
  endWeight: number; // normalized [0, 1]
  activityType: string | null;
}

export interface AnimationTimeline {
  runs: AnimationRun[];
  totalLengthMeters: number;
  allBounds: [[number, number], [number, number]] | null;
}

export interface AnimationFrame {
  progress: number; // [0, 1]
  revealedFeatures: GeoJSONFeatureCollection;
  markerCoordinate: [number, number] | null;
  activeSegmentId: string | null;
  activeTimestamp: string | null;
  activeRunIndex: number | null;
  distanceRevealedMeters: number;
}

/**
 * Builds a deterministic, gap-safe animation timeline from canonical segments.
 * Separate semantic segments and gap-split runs are NEVER joined with false lines.
 */
export function buildAnimationTimeline(
  segments: CanonicalSegment[],
  selectedSegmentId?: string | null,
): AnimationTimeline {
  const sourceSegments = selectedSegmentId
    ? segments.filter((s) => s.id === selectedSegmentId)
    : segments;

  const rawRuns: Omit<AnimationRun, "startWeight" | "endWeight">[] = [];
  let minLng = Infinity;
  let minLat = Infinity;
  let maxLng = -Infinity;
  let maxLat = -Infinity;

  for (const seg of sourceSegments) {
    if (seg.kind !== "path" || seg.points.length < 2) continue;

    const runs = splitGapRuns(seg.points, DEFAULT_PARSER_OPTIONS);
    runs.forEach((pts, runIndex) => {
      if (pts.length < 2) return;
      const coordinates: Array<[number, number]> = [];
      const timestamps: Array<string | null> = [];
      const cumulativeLengths: number[] = [0];
      let total = 0;

      for (let i = 0; i < pts.length; i++) {
        const pt = pts[i];
        coordinates.push([pt.longitude, pt.latitude]);
        timestamps.push(pt.timestamp);

        if (pt.longitude < minLng) minLng = pt.longitude;
        if (pt.latitude < minLat) minLat = pt.latitude;
        if (pt.longitude > maxLng) maxLng = pt.longitude;
        if (pt.latitude > maxLat) maxLat = pt.latitude;

        if (i > 0) {
          const prev = pts[i - 1];
          total += haversineMeters(prev.latitude, prev.longitude, pt.latitude, pt.longitude);
          cumulativeLengths.push(total);
        }
      }

      if (total > 0) {
        rawRuns.push({
          segmentId: seg.id,
          runIndex,
          coordinates,
          timestamps,
          cumulativeLengths,
          totalLength: total,
          activityType: seg.activityType,
        });
      }
    });
  }

  const totalLengthMeters = rawRuns.reduce((sum, r) => sum + r.totalLength, 0);
  let cursor = 0;

  const runs: AnimationRun[] = rawRuns.map((r) => {
    const startWeight = totalLengthMeters > 0 ? cursor / totalLengthMeters : 0;
    cursor += r.totalLength;
    const endWeight = totalLengthMeters > 0 ? cursor / totalLengthMeters : 0;
    return { ...r, startWeight, endWeight };
  });

  const allBounds: [[number, number], [number, number]] | null =
    Number.isFinite(minLng) && Number.isFinite(minLat)
      ? [
          [minLng, minLat],
          [maxLng, maxLat],
        ]
      : null;

  return { runs, totalLengthMeters, allBounds };
}

function interpolateRun(
  run: AnimationRun,
  localT: number,
): {
  coords: Array<[number, number]>;
  marker: [number, number];
  timestamp: string | null;
  revealedMeters: number;
} {
  const clamped = Math.max(0, Math.min(1, localT));
  const targetDist = clamped * run.totalLength;
  const coords: Array<[number, number]> = [run.coordinates[0]];

  for (let i = 1; i < run.coordinates.length; i++) {
    const segStartDist = run.cumulativeLengths[i - 1];
    const segEndDist = run.cumulativeLengths[i];

    if (targetDist >= segEndDist) {
      coords.push(run.coordinates[i]);
      if (i === run.coordinates.length - 1) {
        return {
          coords,
          marker: run.coordinates[i],
          timestamp: run.timestamps[i],
          revealedMeters: run.totalLength,
        };
      }
    } else {
      const span = segEndDist - segStartDist;
      const frac = span > 0 ? (targetDist - segStartDist) / span : 0;
      const [lng1, lat1] = run.coordinates[i - 1];
      const [lng2, lat2] = run.coordinates[i];
      const interp: [number, number] = [
        lng1 + (lng2 - lng1) * frac,
        lat1 + (lat2 - lat1) * frac,
      ];
      coords.push(interp);
      return {
        coords,
        marker: interp,
        timestamp: frac < 0.5 ? run.timestamps[i - 1] : run.timestamps[i],
        revealedMeters: targetDist,
      };
    }
  }

  return {
    coords,
    marker: run.coordinates[run.coordinates.length - 1],
    timestamp: run.timestamps[run.timestamps.length - 1],
    revealedMeters: targetDist,
  };
}

/**
 * Samples the deterministic animation state for normalized progress t in [0, 1].
 */
export function sampleAnimationFrame(
  timeline: AnimationTimeline,
  progress: number,
): AnimationFrame {
  const t = Math.max(0, Math.min(1, progress));
  if (timeline.runs.length === 0) {
    return {
      progress: t,
      revealedFeatures: { type: "FeatureCollection", features: [] },
      markerCoordinate: null,
      activeSegmentId: null,
      activeTimestamp: null,
      activeRunIndex: null,
      distanceRevealedMeters: 0,
    };
  }

  const features: GeoJSONFeature[] = [];
  let markerCoordinate: [number, number] | null = null;
  let activeSegmentId: string | null = null;
  let activeTimestamp: string | null = null;
  let activeRunIndex: number | null = null;
  let distanceRevealedMeters = 0;

  for (let idx = 0; idx < timeline.runs.length; idx++) {
    const run = timeline.runs[idx];
    if (t >= run.endWeight) {
      features.push({
        type: "Feature",
        id: `${run.segmentId}:anim:${run.runIndex}`,
        geometry: { type: "LineString", coordinates: run.coordinates },
        properties: { segmentId: run.segmentId, runIndex: run.runIndex },
      });
      distanceRevealedMeters += run.totalLength;
      markerCoordinate = run.coordinates[run.coordinates.length - 1];
      activeSegmentId = run.segmentId;
      activeTimestamp = run.timestamps[run.timestamps.length - 1];
      activeRunIndex = idx;
    } else if (t > run.startWeight) {
      const span = run.endWeight - run.startWeight;
      const localT = span > 0 ? (t - run.startWeight) / span : 0;
      const partial = interpolateRun(run, localT);
      if (partial.coords.length >= 2) {
        features.push({
          type: "Feature",
          id: `${run.segmentId}:anim:${run.runIndex}`,
          geometry: { type: "LineString", coordinates: partial.coords },
          properties: { segmentId: run.segmentId, runIndex: run.runIndex },
        });
      }
      distanceRevealedMeters += partial.revealedMeters;
      markerCoordinate = partial.marker;
      activeSegmentId = run.segmentId;
      activeTimestamp = partial.timestamp;
      activeRunIndex = idx;
      break;
    } else if (t === 0 && idx === 0) {
      markerCoordinate = run.coordinates[0];
      activeSegmentId = run.segmentId;
      activeTimestamp = run.timestamps[0];
      activeRunIndex = 0;
      break;
    }
  }

  return {
    progress: t,
    revealedFeatures: { type: "FeatureCollection", features },
    markerCoordinate,
    activeSegmentId,
    activeTimestamp,
    activeRunIndex,
    distanceRevealedMeters,
  };
}
