import type { CanonicalSegment, GeoJSONFeatureCollection } from "../../upload/parser/types.ts";

export interface SegmentFilters {
  year: string; // "all" or "2022", etc.
  startDate: string; // YYYY-MM-DD or ""
  endDate: string; // YYYY-MM-DD or ""
  kind: "all" | "path" | "activity" | "visit";
}

export function extractAvailableYears(segments: CanonicalSegment[]): string[] {
  const years = new Set<string>();
  for (const seg of segments) {
    const candidate = seg.startTime ?? seg.endTime;
    if (candidate && /^\d{4}/.test(candidate)) {
      years.add(candidate.slice(0, 4));
    }
  }
  return Array.from(years).sort((a, b) => b.localeCompare(a));
}

export function filterSegments(
  segments: CanonicalSegment[],
  filters: SegmentFilters,
): CanonicalSegment[] {
  return segments.filter((seg) => {
    if (filters.kind !== "all" && seg.kind !== filters.kind) {
      return false;
    }

    const isoStart = seg.startTime ?? seg.endTime ?? "";
    const datePart = isoStart.slice(0, 10);

    if (filters.year !== "all") {
      if (!datePart.startsWith(filters.year)) {
        return false;
      }
    }

    if (filters.startDate && datePart && datePart < filters.startDate) {
      return false;
    }

    if (filters.endDate && datePart && datePart > filters.endDate) {
      return false;
    }

    return true;
  });
}

export function computeFeatureCollectionBounds(
  fc: GeoJSONFeatureCollection,
): [[number, number], [number, number]] | null {
  let minLng = Infinity;
  let minLat = Infinity;
  let maxLng = -Infinity;
  let maxLat = -Infinity;
  let found = false;

  const visitCoord = (lng: number, lat: number) => {
    if (!Number.isFinite(lng) || !Number.isFinite(lat)) return;
    found = true;
    if (lng < minLng) minLng = lng;
    if (lat < minLat) minLat = lat;
    if (lng > maxLng) maxLng = lng;
    if (lat > maxLat) maxLat = lat;
  };

  for (const feature of fc.features) {
    if (feature.geometry.type === "Point") {
      visitCoord(feature.geometry.coordinates[0], feature.geometry.coordinates[1]);
    } else if (feature.geometry.type === "LineString") {
      for (const [lng, lat] of feature.geometry.coordinates) {
        visitCoord(lng, lat);
      }
    }
  }

  if (!found) return null;
  return [
    [minLng, minLat],
    [maxLng, maxLat],
  ];
}

export function formatDistance(
  meters: number | null,
  source: CanonicalSegment["distanceSource"],
): string {
  if (meters === null || !Number.isFinite(meters)) {
    return "Not reported";
  }
  const value = meters >= 1000 ? `${(meters / 1000).toFixed(2)} km` : `${Math.round(meters)} m`;
  if (source === "source_reported") return `${value} (source-reported)`;
  if (source === "calculated") return `${value} (estimated from GPS)`;
  return value;
}

export function formatDuration(startUtcMs: number | null, endUtcMs: number | null): string {
  if (startUtcMs === null || endUtcMs === null || endUtcMs < startUtcMs) {
    return "Unknown";
  }
  const totalMinutes = Math.round((endUtcMs - startUtcMs) / 60000);
  if (totalMinutes < 60) return `${totalMinutes} min`;
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  return mins > 0 ? `${hours}h ${mins}m` : `${hours}h`;
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
