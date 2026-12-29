import type { Coordinate } from "./types.ts";

const COORD_PATTERN = /^\s*([+-]?\d+(?:\.\d+)?)\s*°?\s*,\s*([+-]?\d+(?:\.\d+)?)\s*°?\s*$/;
const EARTH_RADIUS_METERS = 6_371_000;

export function haversineMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const phi1 = toRad(lat1);
  const phi2 = toRad(lat2);
  const dPhi = toRad(lat2 - lat1);
  const dLambda = toRad(lon2 - lon1);
  const a =
    Math.sin(dPhi / 2) ** 2 +
    Math.cos(phi1) * Math.cos(phi2) * Math.sin(dLambda / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a)));
  return EARTH_RADIUS_METERS * c;
}

function validateCoord(latRaw: unknown, lngRaw: unknown): Coordinate | null {
  if (typeof latRaw === "boolean" || typeof lngRaw === "boolean") return null;
  if (latRaw === null || lngRaw === null || latRaw === undefined || lngRaw === undefined) return null;
  if (latRaw === "" || lngRaw === "") return null;
  const latitude = Number(latRaw);
  const longitude = Number(lngRaw);
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
  if (latitude < -90 || latitude > 90) return null;
  if (longitude < -180 || longitude > 180) return null;
  return { latitude, longitude };
}

export function normalizeCoordinate(raw: unknown): Coordinate | null {
  if (typeof raw === "string") {
    const match = COORD_PATTERN.exec(raw);
    if (!match) return null;
    return validateCoord(match[1], match[2]);
  }
  if (raw && typeof raw === "object") {
    const obj = raw as Record<string, unknown>;
    if ("latLng" in obj) return normalizeCoordinate(obj.latLng);
    if ("latitudeE7" in obj && "longitudeE7" in obj) {
      if (typeof obj.latitudeE7 !== "number" || typeof obj.longitudeE7 !== "number") {
        return null;
      }
      return validateCoord(obj.latitudeE7 / 1e7, obj.longitudeE7 / 1e7);
    }
    if ("latitude" in obj && "longitude" in obj) {
      return validateCoord(obj.latitude, obj.longitude);
    }
  }
  return null;
}

export interface ParsedTimestamp {
  original: string | null;
  utcMs: number | null;
  offsetMinutes: number | null;
  hadWarning: boolean;
}

const TZ_OFFSET_PATTERN = /([Zz]|[+-]\d{2}:\d{2})$/;

export function parseTimestamp(
  raw: unknown,
  fallbackOffsetMinutes: number | null = null,
): ParsedTimestamp {
  if (typeof raw !== "string" || !raw.trim()) {
    return { original: null, utcMs: null, offsetMinutes: fallbackOffsetMinutes, hadWarning: true };
  }
  const original = raw.trim();
  const tzMatch = TZ_OFFSET_PATTERN.exec(original);
  let offsetMinutes = fallbackOffsetMinutes;
  let hadWarning = false;

  if (tzMatch) {
    const token = tzMatch[1];
    if (token === "Z" || token === "z") {
      offsetMinutes = 0;
    } else {
      const sign = token[0] === "-" ? -1 : 1;
      const hours = Number(token.slice(1, 3));
      const mins = Number(token.slice(4, 6));
      offsetMinutes = sign * (hours * 60 + mins);
    }
  } else {
    hadWarning = true;
  }

  const candidate = tzMatch ? original : `${original}Z`;
  const parsed = Date.parse(candidate);
  if (!Number.isFinite(parsed)) {
    return { original, utcMs: null, offsetMinutes: fallbackOffsetMinutes, hadWarning: true };
  }

  return { original, utcMs: parsed, offsetMinutes, hadWarning };
}
