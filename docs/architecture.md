# Journey Studio Architecture

## Overview

Journey Studio uses a **hybrid processing architecture**:

1. **Browser-first local preview:** Selected Timeline JSON files are validated, format-detected, parsed, normalized, and converted to GeoJSON inside a Web Worker. No file leaves the user's device during preview.
2. **Explicit server-side processing (later milestones):** Users may explicitly opt in to uploading normalized or project data for persistence, authoritative validation, and headless rendering (Playwright + FFmpeg via Celery).

## Canonical Data Flow

```text
Timeline JSON (local file)
    │
    ▼
FormatDetector (semanticSegments | records | timelineObjects | unknown)
    │
    ▼
Adapters (SemanticSegmentParser, ActivityParser, VisitParser, RawLocationParser)
    │
    ▼
Normalizers (CoordinateNormalizer, TimestampNormalizer)
    │
    ▼
DuplicatePointHandler & GapDetector & JourneyGrouper
    │
    ▼
CanonicalTimeline (schemaVersion: "1.0") + ImportReport + GeoJSON FeatureCollection
```

Both the TypeScript frontend parser (`frontend/src/features/upload/parser/`) and the Python backend parser (`backend/apps/timeline/parsers/`) implement this identical contract so preview and server export remain consistent.

## Privacy & Logging Boundaries

- Raw coordinates and GPS histories must never be written to logs, URLs, or telemetry.
- Import reports contain aggregate counts and sanitized warning messages only.
- Health endpoints (`/health/live/`, `/health/ready/`) return minimal status JSON without secrets or user data.
