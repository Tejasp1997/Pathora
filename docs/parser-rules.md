# Timeline Parser Rules

Canonical schema version: `1.0`  
Parser version: `1.0.0`

## Supported Input Formats

| Format ID | Trigger | Status |
|---|---|---|
| `google_timeline_semantic_segments` | Root object has array `semanticSegments` | Full adapter (`timelinePath`, `activity`, `visit`) |
| `google_timeline_records` | Root object has array `locations` (Takeout `Records.json`) | Adapter for raw E7 latitude/longitude records |
| `google_timeline_semantic_objects` | Root object has array `timelineObjects` (legacy Takeout) | Adapter for `activitySegment` & `placeVisit` |
| `unknown` | Unrecognized shape | Reported in `importReport.warnings`, 0 segments created |

## Coordinate Normalization

- Accepts strings like `"21.3711984°, 74.2437204°"` or `"-33.8688, 151.2093"` (optional degree symbols and whitespace).
- Also supports `{ latitudeE7, longitudeE7 }` and `{ latitude, longitude }` objects where encountered in legacy formats.
- Latitude must be finite and in `[-90, 90]`.
- Longitude must be finite and in `[-180, 180]`.
- GeoJSON output strictly uses `[longitude, latitude]`.
- Invalid coordinates are rejected, counted in `importReport.invalidPoints`, and never silently swapped.

## Timestamp Normalization

- Accepts ISO-8601 strings (`Z`, `+HH:MM`, `-HH:MM`, or naive with warning).
- Preserves the original timestamp string and timezone offset in minutes (`startTimeTimezoneUtcOffsetMinutes` / parsed offset).
- Computes UTC epoch milliseconds internally for deterministic sorting and gap comparison.
- Missing or invalid timestamps generate warnings and are never invented.

## Duplicate Handling

- Repeated coordinates with **different timestamps** are preserved (they may represent a real stationary period).
- A point is treated as a duplicate only when it has the exact same `(latitude, longitude)` (within `1e-7` degrees) **and** exact same UTC timestamp within the same segment.
- Duplicate counts are recorded in `importReport.duplicatePoints`.

## Gap Detection & Journey Grouping

- Default max time gap: `1800` seconds (30 minutes).
- Default max point-to-point jump: `50000` meters (50 km) unless activity distance/type indicates air travel.
- Separate semantic segments are **never** joined automatically.
- When a `timelinePath` segment and an `activity` segment overlap in time, both are preserved with an informational warning noting potential correlation rather than silently merging or deleting either record.
- GeoJSON emits separate `LineString` features per contiguous point run inside a segment so long gaps never produce false lines.

## Distance Provenance

- Source-reported `activity.distanceMeters` is preserved with `distanceSource: "source_reported"`.
- Geodesic Haversine distance calculated from GPS points is labeled `distanceSource: "calculated"`.
- Missing distance is labeled `distanceSource: "unknown"`.
