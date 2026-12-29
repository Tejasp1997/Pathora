# Journey Studio — Product, Architecture & Delivery Specification

**Document:** `timeline.md`  
**Project:** Journey Studio — Google Timeline Journey Visualizer  
**Document purpose:** Source of truth for the AI coding agent and all developers  
**Status:** Approved product direction; implementation to proceed in phases  
**Primary stack:** React + TypeScript + Django REST Framework + PostgreSQL  
**Processing model:** Hybrid browser-first preview + explicit server-side processing/rendering  
**Visual modes:** Minimal and Cinematic  
**Export formats:** MP4, GIF, PNG, JPG  
**API version:** `/api/v1/`

---

## 0. Instructions to the AI coding agent — READ FIRST

You are the lead full-stack engineer responsible for designing and implementing Journey Studio. Treat this document as the product requirements document, technical architecture, engineering rules, security baseline, and delivery plan.

### 0.1 Non-negotiable working rules

1. **Inspect before changing.** If a repository already exists, inspect its structure, dependencies, conventions, environment files, tests, and current git status before modifying anything. Do not overwrite existing work blindly.
2. **Work in small, verifiable phases.** Implement one milestone at a time. After each milestone, run formatting, linting, type checks, unit tests, integration tests where applicable, and a build. Fix failures before moving on.
3. **Do not create fake functionality.** No buttons that do nothing, fake upload success, fabricated statistics, hard-coded user data presented as real, or export links for files that were not generated. If a feature is not implemented, show it as unavailable or clearly mark it as a demo.
4. **Do not invent the input schema.** Google Timeline exports vary by export version and may include semantic segments, activity segments, visits, timeline paths, raw location records, or other structures. Build format detection and version-tolerant adapters. Preserve unknown fields safely where useful.
5. **Do not assume all segments are journeys.** A visit, stationary period, activity, and GPS path have different meanings. Keep them distinct in the canonical data model.
6. **Do not join unrelated points.** Never draw a line across a long time gap, missing path, different journey, or unrelated semantic segment. Apply configurable gap and distance checks and show warnings where data is incomplete.
7. **Do not silently discard data.** Report invalid records, skipped points, duplicates, unsupported structures, and assumptions in an import report. Preserve original timestamps and source metadata.
8. **Protect location data.** GPS history is sensitive personal data. Browser preview must work without uploading the original file. Server upload must require an explicit user action and clear explanation.
9. **No public-by-default journeys.** Projects, raw data, rendered files, and download URLs must be private unless the user explicitly chooses otherwise in a future sharing feature.
10. **No secrets in source code.** Use environment variables and secret management. Never commit API keys, passwords, signing keys, or production credentials.
11. **Use real, licensed map tiles and assets.** Do not scrape tile servers or bypass provider limits. Do not use copyrighted music, fonts, icons, or images without appropriate rights.
12. **Keep preview and export consistent.** The same canonical journey data and animation configuration must drive both browser preview and server-side rendering. Document any unavoidable rendering differences.
13. **Design for accessibility and mobile.** The core upload, map exploration, editor, and export workflows must be usable on desktop, tablet, and mobile. Provide keyboard support and accessible labels.
14. **Do not expose raw location data in logs, analytics, error trackers, or URLs.**
15. **Ask before destructive or irreversible actions.** Deleting a project, raw upload, or export must require confirmation and must explain what will be deleted.
16. **Never claim compliance certification.** Implement privacy and security controls, document the legal review points, and do not claim GDPR, India DPDP Act, or other regulatory compliance has been certified without a qualified review.
17. **Use migrations.** All database schema changes must be represented by Django migrations.
18. **Keep the project runnable.** Maintain `.env.example`, setup instructions, health checks, and deterministic local development steps.
19. **Use UTC internally for comparisons and ordering**, while retaining source timezone/offset and displaying dates in the user's selected timezone.
20. **Record decisions.** For meaningful architecture changes, update this document or add an Architecture Decision Record (ADR) under `docs/adr/`.

### 0.2 Required response after each agent task

At the end of every implementation task, report:

- What was implemented.
- Files created or modified.
- Commands run.
- Tests and build results.
- Known limitations.
- Security/privacy considerations.
- The next recommended milestone.

Do not report a test as passed unless it was actually executed and passed.

---

# 1. Product vision

Journey Studio lets a user import their Google Maps Timeline export, explore where they travelled over a selected period, and turn their location history into an attractive animated journey story.

The product experience should feel like a combination of:

- A personal travel-history explorer.
- An interactive map.
- A year-in-review / “wrapped” experience.
- A simple video and poster creation studio.

The user should be able to:

1. Select a `timeline.json` or supported Timeline export file.
2. Preview and validate the data locally in their browser.
3. Select a year, date range, or individual journey.
4. See routes, visits, stops, and available activity information on a map.
5. Explore travel statistics and a chronological timeline.
6. Choose a Minimal or Cinematic visual style.
7. Customize route colors, markers, labels, camera movement, duration, aspect ratio, and overlays.
8. Preview the animation.
9. Export MP4, GIF, PNG, or JPG.
10. Save a project only when they choose to do so.
11. Delete their data and exports.

## 1.1 Product principles

- **Privacy first:** Local preview by default; explicit opt-in for server processing.
- **Truthful data:** Show only statistics that can be derived from source data. Label estimates.
- **Beautiful by default:** A high-quality default template should look good without editing.
- **Simple for beginners:** A guided upload-to-export flow with sensible defaults.
- **Powerful for creators:** Advanced controls should be available without overwhelming new users.
- **Reliable exports:** Show progress, errors, retry options, and actual output dimensions.
- **Inclusive design:** Responsive, accessible, readable, and usable on slower devices.
- **Transparent processing:** Explain file size, processing location, retention, and deletion.

## 1.2 Product naming and third-party branding

Use “Journey Studio” as the working product name. Do not imply that this is an official Google product or is endorsed by Google. “Google Maps Timeline” may be used descriptively to explain compatible user-provided exports. Do not use Google logos or other protected branding as the product identity without permission.

---

# 2. Scope

## 2.1 MVP — must-have

- Responsive public landing page.
- Drag-and-drop JSON file upload.
- Local JSON validation and parsing in a Web Worker.
- Format detection and parser warnings.
- Support for the supplied `semanticSegments` example.
- Support for `timelinePath` GPS points.
- Support for activity start/end coordinates, timestamps, distance, and activity type.
- Normalized canonical data model.
- Year and date-range filtering.
- MapLibre map with a licensed tile provider.
- GeoJSON route display.
- Start/end markers and journey separation.
- Basic statistics with transparent calculation rules.
- Minimal and Cinematic map modes.
- Play/pause/seek route animation.
- Animation preview.
- MP4, GIF, PNG, and JPG export workflow.
- Export job status and progress.
- User-controlled server save/upload.
- Private project and export access.
- Delete project and data.
- Automated tests and setup documentation.

## 2.2 Post-MVP features

- Account registration, login, and saved projects.
- Multiple export templates.
- Custom titles, captions, fonts, and text overlays.
- User-uploaded music with rights confirmation.
- Optional licensed music library.
- Monthly recap and individual-trip videos.
- Custom location labels and user annotations.
- Exclusion zones and privacy masking around home/work.
- Shareable public pages with explicit opt-in and privacy warnings.
- More export resolutions and advanced camera paths.
- Optional geocoding/place-name enrichment.
- Optional 3D terrain or globe experience.
- Usage plans, quotas, and billing if the product becomes SaaS.

Do not delay the core MVP to build post-MVP features.

## 2.3 Out of scope unless separately approved

- Automatically accessing a user's Google account.
- Scraping Google Maps or third-party services.
- Inferring a person's home, workplace, identity, religion, health, or other sensitive traits.
- Selling or sharing user location histories.
- Making a journey public automatically.
- Claiming that a GPS-derived path is a verified road route.
- Reconstructing missing GPS points as if they were recorded facts.
- AI-generated descriptions that state unverified facts about a person's journey.

---

# 3. User journeys and UX requirements

## 3.1 First-time visitor flow

1. User lands on the homepage.
2. Homepage explains the product and privacy model.
3. User clicks “Create my journey”.
4. User sees accepted file types, maximum file size, and local-preview explanation.
5. User selects a JSON file.
6. Browser validates and parses the file in a Web Worker.
7. User sees import summary and warnings.
8. User selects year/date range.
9. User sees the map and statistics.
10. User opens Animation Studio.
11. User chooses a template and customizes settings.
12. User previews the animation.
13. User chooses an export format.
14. If server rendering is needed, user is clearly asked to upload the required normalized data or project data.
15. User sees export progress and downloads the completed file.

## 3.2 Upload experience

The upload screen must include:

- Drag-and-drop zone.
- Browse file button.
- Supported format explanation.
- Maximum file size from server configuration.
- File name and size after selection.
- Clear parsing progress.
- Cancel/reset action.
- Error messages that explain how to fix the issue.
- Privacy note: preview is performed locally before any optional server upload.
- No automatic upload on file selection.

Do not show a generic “100% complete” unless processing has actually completed.

## 3.3 Import result screen

Display:

- Detected format/version if known.
- Detected date range.
- Number of semantic segments.
- Number of activity segments.
- Number of visits if available.
- Number of valid GPS points.
- Number of skipped/invalid points.
- Number of duplicate points.
- Number of journeys or route groups.
- Warnings and assumptions.
- A “View on map” action.

Do not display invented city or country counts. Place-name resolution is optional and may require an external provider.

## 3.4 Map explorer

Provide:

- Year selector.
- Month/date-range filter.
- Journey list.
- Map style selector.
- Start and end markers.
- Route lines separated by journey.
- Optional visit/stay markers.
- Fit-to-bounds control.
- Zoom controls.
- Layer visibility controls.
- Journey detail panel.
- Playback control.
- Accessible list alternative for map-only information.

A map must never be the only way to access important information. Provide a chronological journey list for screen readers and keyboard users.

## 3.5 Animation Studio

Use a three-panel layout on desktop:

- Left: templates, map style, visual mode.
- Center: large preview.
- Right: settings and controls.
- Bottom: playback timeline and export controls.

On mobile, panels should become tabs or drawers. Avoid making a tiny, unusable desktop editor on mobile.

The user should be able to change a setting and see the preview update without submitting an export job.

## 3.6 Export experience

Display:

- Format.
- Resolution.
- Aspect ratio.
- Duration.
- Estimated processing class (not a fabricated ETA).
- File size estimate only if based on a real estimate.
- Progress state.
- Cancel action when supported.
- Failure reason and retry action.
- Completed file dimensions and actual file size.
- Expiry date if download is temporary.

---

# 4. Hybrid processing architecture

Hybrid processing is a core product requirement.

## 4.1 Browser responsibilities

The browser should handle:

- File selection.
- File-size pre-check.
- JSON syntax validation.
- Format detection.
- Initial schema validation.
- Parsing and normalization for preview.
- Web Worker processing.
- GeoJSON generation.
- Map rendering.
- Statistics preview.
- Animation preview.
- Small static image export where practical.

Use a Web Worker so large files do not freeze the UI. Use streaming or chunked parsing only if needed and after measuring real memory behavior. Do not assume `JSON.parse` is safe for arbitrarily large files.

## 4.2 Server responsibilities

The backend should handle:

- Explicitly requested upload.
- Authoritative server-side validation.
- Re-parsing uploaded data using the same canonical schema.
- Project persistence.
- Journey and point persistence when needed.
- Analytics recalculation.
- Export job creation.
- Playwright/Chromium rendering.
- FFmpeg encoding.
- Private media storage.
- Job status and progress.
- Expiration and cleanup.
- Per-user resource quotas.

The server must not trust browser-calculated statistics or browser-supplied ownership fields.

## 4.3 User consent and upload rules

- Selecting a file must not upload it.
- Preview must work without login if technically feasible.
- Before server upload, show what will be sent and why.
- Provide an explicit confirmation action.
- Do not upload the raw JSON if a normalized representation is sufficient for the requested operation.
- If raw upload is required for parser compatibility, explain this and allow the user to choose.
- Provide a delete action and describe the retention policy.
- Do not retain the raw file indefinitely by default.
- Do not send GPS data to analytics or telemetry providers.

## 4.4 Preview/export parity

Define one versioned animation configuration schema and one canonical journey schema. The browser and rendering service must consume these same contracts.

The browser preview may use real-time rendering while server export uses deterministic frame rendering. Keep:

- Same journey selection.
- Same route ordering.
- Same interpolation logic.
- Same animation duration.
- Same camera settings.
- Same colors and marker types.
- Same text overlays.
- Same aspect ratio and framing rules.

Add visual regression tests for representative routes.

---

# 5. Technology stack

## 5.1 Frontend

- React 19 with TypeScript.
- Vite.
- Tailwind CSS.
- shadcn/ui or an equivalent accessible component library.
- React Router.
- Zustand for editor/application state.
- TanStack Query for server state.
- MapLibre GL JS.
- Turf.js for geospatial operations.
- Framer Motion for UI transitions.
- Zod for runtime validation of app-owned schemas.
- React Hook Form where forms are required.
- Web Workers for parsing and CPU-intensive browser work.

Do not put large raw timeline data into global React state. Keep it in a worker or dedicated data store and expose only the required view model.

## 5.2 Backend

- Python 3.12 or a supported project Python version.
- Django 5.2 LTS.
- Django REST Framework.
- PostgreSQL.
- Celery.
- Redis.
- Pydantic for structured parsing/validation where useful.
- Shapely for geometry operations.
- Pillow for image processing.
- Playwright with Chromium for rendering.
- FFmpeg for encoding.
- Gunicorn for WSGI API deployment; ASGI only where needed.
- Nginx as reverse proxy.

Pin dependencies and use lock files. Avoid unbounded dependency upgrades.

## 5.3 Map tiles and geocoding

MapLibre is a renderer, not a tile provider. Select a tile provider whose license, attribution, rate limits, caching rules, and production usage terms are understood.

Rules:

- Show required map attribution in the map and exported media where the provider/license requires it.
- Do not scrape public tile servers.
- Do not use the public OpenStreetMap standard tile service as an unlimited production backend.
- Do not assume that map tiles can be embedded in exported media without checking provider terms.
- Avoid sending raw GPS points to geocoding services unless the user explicitly enables the feature and the provider terms/privacy policy are suitable.
- Cache only when permitted by the provider.
- Make the provider configurable through environment/configuration rather than hard-coding it into components.

---

# 6. Canonical timeline data model and parsing

## 6.1 Supported input concepts

The parser must be adapter-based and version-tolerant.

Recognize, when present:

- `semanticSegments`
- `timelinePath`
- `startTime`
- `endTime`
- `startTimeTimezoneUtcOffsetMinutes`
- `endTimeTimezoneUtcOffsetMinutes`
- `activity`
- `activity.start.latLng`
- `activity.end.latLng`
- `activity.distanceMeters`
- `activity.topCandidate.type`
- `activity.topCandidate.probability`
- Visit/location records where supported by the detected format.
- Raw location records where supported by the detected format.

The sample input includes a segment with `timelinePath` and a separate activity segment. The parser must not assume that the two are automatically the same record merely because their times and endpoints are similar. Use timestamps, coordinates, and documented matching rules; preserve ambiguity in warnings.

## 6.2 Parser adapter design

Implement:

```text
TimelineParser
├── FormatDetector
├── SemanticSegmentParser
├── ActivityParser
├── VisitParser
├── RawLocationParser
├── CoordinateNormalizer
├── TimestampNormalizer
├── JourneyGrouper
├── DuplicatePointHandler
├── GapDetector
├── ValidationReporter
└── GeoJSONGenerator
```

Each adapter should return the same canonical internal representation.

## 6.3 Canonical internal representation

Suggested TypeScript/Python-equivalent contract:

```json
{
  "schemaVersion": "1.0",
  "source": {
    "format": "google_timeline",
    "detectedVersion": null,
    "parserVersion": "1.0.0"
  },
  "segments": [
    {
      "id": "stable-segment-id",
      "kind": "activity",
      "startTime": "2022-12-01T05:34:30+05:30",
      "endTime": "2022-12-01T07:26:22+05:30",
      "timezoneOffsetMinutes": 330,
      "activityType": "IN_PASSENGER_VEHICLE",
      "activityProbability": 0.0,
      "distanceMeters": 67056,
      "points": [
        {
          "latitude": 21.3711984,
          "longitude": 74.2437204,
          "timestamp": "2022-12-01T05:35:00+05:30",
          "sequence": 0,
          "source": "timelinePath"
        }
      ],
      "warnings": []
    }
  ],
  "importReport": {
    "totalRecords": 0,
    "validPoints": 0,
    "invalidPoints": 0,
    "duplicatePoints": 0,
    "unsupportedRecords": 0,
    "warnings": []
  }
}
```

The values above are illustrative. Never hard-code them as actual imported results.

## 6.4 Coordinate parsing

Accept coordinate strings such as:

`21.3711984°, 74.2437204°`

Normalize to:

```json
{
  "latitude": 21.3711984,
  "longitude": 74.2437204
}
```

Rules:

- Validate latitude between -90 and 90.
- Validate longitude between -180 and 180.
- Support optional degree symbols and whitespace.
- Reject non-finite numbers.
- Preserve source text for diagnostics when appropriate.
- GeoJSON coordinates must be `[longitude, latitude]`, not `[latitude, longitude]`.
- Do not silently swap coordinates based on guesswork.
- Add tests for negative values and edge cases.

## 6.5 Timestamp rules

- Parse ISO-8601 timestamps, including `Z` and explicit offsets.
- Preserve original timestamp/offset.
- Normalize to UTC for comparisons and sorting.
- Display in the user's chosen timezone or the source timezone, with the choice visible.
- Handle missing or invalid timestamps as warnings.
- Never invent a timestamp.
- Handle daylight-saving transitions correctly where relevant.

## 6.6 Journey grouping and gaps

Do not connect every point in the file into one line.

Group route points by source segment and journey relationship. Define configurable rules for:

- Maximum allowed time gap.
- Maximum plausible point-to-point jump.
- Missing GPS path.
- Different semantic segments.
- Stationary visits.
- Duplicate timestamps.
- Repeated coordinates.

Keep the original segment boundaries. Any merge must be explainable and testable.

## 6.7 Duplicate handling

Do not remove a point only because its coordinates match another point. Repeated coordinates with different timestamps may represent a real stationary period. Deduplicate only according to a documented rule, such as exact duplicate coordinate and timestamp within the same segment, while retaining counts in the import report.

## 6.8 Distance calculations

Prefer source-provided `distanceMeters` where valid, and label it as source-reported. If calculating distance from GPS points, use a geodesic/geographic calculation and label it as an estimate. Do not add straight-line distances between separate journeys. Do not claim road distance unless a routing service was actually used.

---

# 7. Map and visualization requirements

## 7.1 Map engine

Use MapLibre GL JS with GeoJSON sources and layers.

Expected layers:

- Route line.
- Route glow/halo in Cinematic mode.
- Route progress line.
- GPS point layer where useful.
- Start marker.
- End marker.
- Moving marker.
- Visit/stay marker.
- Labels/annotations.
- Optional privacy exclusion overlay.

## 7.2 Minimal mode

- Clean, readable map.
- Thin route line.
- Subtle markers.
- Clear start/end markers.
- Minimal overlays.
- High contrast and legible labels.
- No unnecessary visual effects.

## 7.3 Cinematic mode

- Dark or satellite map, subject to tile license.
- Glowing route line.
- Animated route reveal.
- Moving vehicle/plane/train marker when activity is known or user-selected.
- Smooth camera tracking.
- Zoom transitions between journeys.
- Title and year overlays.
- Optional statistics overlay.
- Start/end transition.
- Optional licensed music.

Do not automatically infer a vehicle type if the source data is unknown. Use a neutral location marker as fallback.

## 7.4 Camera modes

Support:

- `fixed`
- `fit_route`
- `follow_route`
- `cinematic_transition`

Camera movement must not cause motion sickness. Provide a reduced-motion option and avoid abrupt or excessive zooming.

## 7.5 Route animation time model

A year of location history cannot be played at original wall-clock speed in a short video.

Support:

- **Chronological recap:** journeys are shown in chronological order, with configurable compressed gaps.
- **Selected journey:** a single trip is animated independently.
- **Geographic overview:** selected journeys are shown with camera transitions; clearly distinguish this from true chronological playback if reordering is enabled.

Use a deterministic mapping from source journey timestamps to video timeline. Preserve the order by default. Do not imply that the animation duration represents actual time elapsed.

---

# 8. Animation configuration contract

Use a versioned JSON schema. Example:

```json
{
  "schemaVersion": "1.0",
  "animationStyle": "cinematic",
  "mapStyle": "dark",
  "cameraMode": "follow_route",
  "playbackMode": "chronological",
  "durationSeconds": 60,
  "aspectRatio": "9:16",
  "resolution": "1080p",
  "frameRate": 30,
  "routeColor": "#FF8A00",
  "routeWidth": 5,
  "markerType": "auto",
  "showStartEndLabels": true,
  "showCityLabels": true,
  "showStatistics": true,
  "showDateLabels": true,
  "musicEnabled": false,
  "musicAssetId": null,
  "title": "My Year in Travel",
  "subtitle": "2025",
  "reducedMotion": false,
  "privacyMasking": {
    "enabled": false,
    "radiusMeters": 500
  }
}
```

Validate every field on both client and server. The server is authoritative.

Supported initial values:

- `animationStyle`: `minimal`, `cinematic`
- `cameraMode`: `fixed`, `fit_route`, `follow_route`, `cinematic_transition`
- `playbackMode`: `chronological`, `selected_journey`, `geographic_overview`
- `aspectRatio`: `9:16`, `16:9`, `1:1`
- `resolution`: `720p`, `1080p`, `1440p`, `4k` (only enable resolutions that infrastructure can support)
- `markerType`: `auto`, `pin`, `car`, `plane`, `train`, `bicycle`, `walking`

The `auto` marker must use source activity only when reliable; otherwise use `pin`.

---

# 9. Export and rendering system

## 9.1 Export formats

### MP4

- H.264 video.
- `yuv420p` pixel format for broad compatibility.
- Configurable frame rate.
- 9:16, 16:9, and 1:1 layouts.
- 720p/1080p initially; higher resolutions only after capacity validation.
- Optional audio track only when user provides or selects licensed audio.

### GIF

- Optimized palette.
- Configurable frame rate and dimensions.
- Short duration limits to protect resources.
- Warn that GIF does not provide MP4-level visual quality or file efficiency.

### PNG/JPG

- Render a final route overview or selected frame.
- Correct attribution where required.
- High-resolution output.
- PNG for lossless output; JPG for smaller file size.

## 9.2 Rendering pipeline

1. User requests export.
2. Backend verifies project ownership and export limits.
3. Backend validates the configuration.
4. Backend creates an export job with an idempotency key.
5. Celery enqueues the job.
6. Worker loads canonical journey data.
7. Worker loads the versioned animation configuration.
8. Playwright opens the rendering application.
9. Map tiles and assets load and are verified.
10. The renderer produces deterministic frames.
11. FFmpeg encodes MP4/GIF or image output is written.
12. Output is validated for dimensions, duration, codec, and file size.
13. File is uploaded to private storage.
14. Job status becomes completed.
15. User receives a download action.
16. Temporary frames are deleted.

## 9.3 Rendering reliability

- Use separate queues for data processing and rendering.
- Add task timeouts.
- Add bounded retries for transient failures.
- Do not retry permanent invalid-input errors indefinitely.
- Ensure retries do not create duplicate export files.
- Clean up partial frame directories after failure.
- Support cancellation where safe.
- Limit concurrent renders per user and globally.
- Validate available disk space before rendering.
- Limit frame count, duration, resolution, and file size.
- Do not let user-provided text or filenames become shell commands.
- Invoke FFmpeg using safe argument arrays, not shell string concatenation.
- Sanitize text overlays and escape HTML.
- Run rendering workers with least privilege and no unnecessary network access.
- Do not expose Chromium debugging ports publicly.

## 9.4 Map tile rendering

The renderer must wait for required map tiles and fonts to load, with a timeout and an explicit error if required resources cannot be loaded. Do not silently export a blank or partially rendered map. Respect tile provider terms and rate limits. Avoid excessive parallel tile requests.

## 9.5 Export job states

Use:

- `queued`
- `validating`
- `preparing`
- `rendering`
- `encoding`
- `uploading`
- `completed`
- `failed`
- `cancel_requested`
- `cancelled`
- `expired`

Progress must be monotonic within a job unless the job is restarted with an explicit new attempt. Report stage and progress honestly. Do not fabricate precise remaining-time estimates.

---

# 10. Database design

Use PostgreSQL and UUID primary keys. Use Django migrations. Use database constraints and indexes, not only application validation.

## 10.1 Core entities

### User

Use a custom Django user model from the start.

Suggested fields:

- `id` UUID primary key.
- `email` unique.
- `password` managed by Django.
- `first_name`.
- `is_active`.
- `created_at`.
- `updated_at`.

### Project

- `id` UUID.
- `user_id` FK.
- `name`.
- `year` nullable.
- `description` nullable.
- `status`.
- `created_at`.
- `updated_at`.

### TimelineUpload

- `id` UUID.
- `project_id` FK.
- `original_filename`.
- `file_hash`.
- `file_size`.
- `total_records`.
- `total_points`.
- `parser_version`.
- `source_format`.
- `processing_status`.
- `uploaded_at`.
- `deleted_at` nullable.

Store file metadata separately from the actual object-storage key. Do not store raw JSON in a normal database text field for large uploads.

### Journey

- `id` UUID.
- `project_id` FK.
- `source_segment_id`.
- `kind` (activity, path, visit, stationary, unknown).
- `start_time`.
- `end_time`.
- `start_latitude`.
- `start_longitude`.
- `end_latitude`.
- `end_longitude`.
- `distance_meters`.
- `distance_source` (source_reported, calculated, unknown).
- `activity_type`.
- `activity_probability`.
- `duration_seconds`.
- `created_at`.

### LocationPoint

- `id` UUID.
- `journey_id` FK.
- `sequence`.
- `latitude`.
- `longitude`.
- `recorded_at`.
- `source_type`.
- `created_at`.

Constraints and indexes:

- Unique `(journey_id, sequence)`.
- Index `(journey_id, sequence)`.
- Index `recorded_at`.
- Coordinate range constraints where supported.
- Consider PostGIS geography/geometry for spatial querying at scale.

### AnimationConfig

- `id` UUID.
- `project_id` FK.
- `schema_version`.
- `animation_style`.
- `map_style`.
- `duration_seconds`.
- `aspect_ratio`.
- `resolution`.
- `route_color`.
- `marker_type`.
- `camera_mode`.
- `settings` JSONField.
- `created_at`.
- `updated_at`.

### ExportJob

- `id` UUID.
- `project_id` FK.
- `requested_by` FK.
- `format`.
- `status`.
- `progress`.
- `stage`.
- `idempotency_key`.
- `error_code`.
- `error_message_safe`.
- `attempt_count`.
- `created_at`.
- `started_at`.
- `completed_at`.
- `cancel_requested_at`.

### MediaFile

- `id` UUID.
- `export_job_id` FK.
- `storage_key`.
- `format`.
- `mime_type`.
- `file_size`.
- `width`.
- `height`.
- `duration_seconds`.
- `expires_at`.
- `created_at`.

### Optional entities

- `Template`
- `ProjectTemplate`
- `UserPreference`
- `Notification`
- `MusicAsset`
- `PrivacyMask`
- `ProjectAnnotation`
- `AuditEvent`

Do not add optional tables until their feature is being implemented.

## 10.2 Data deletion

Deleting a project must:

1. Mark it as pending deletion or otherwise prevent new work.
2. Cancel or invalidate queued jobs where possible.
3. Delete related journey and point records.
4. Delete original upload objects.
5. Delete export files.
6. Delete derived temporary files.
7. Record a minimal non-location deletion audit event if required.
8. Confirm completion to the user only after the deletion workflow reports success.

Use a reliable cleanup task and handle storage/database partial failures. Do not leave orphaned private files indefinitely.

---

# 11. REST API specification

Base path: `/api/v1/`

Use consistent response envelopes and a consistent error format. Document APIs using OpenAPI/Swagger.

## 11.1 Authentication

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/auth/register/` | Register |
| POST | `/auth/login/` | Login |
| POST | `/auth/logout/` | Logout |
| POST | `/auth/refresh/` | Refresh if using JWT |
| GET | `/auth/me/` | Current user |

Prefer secure HttpOnly cookies with CSRF protection for a same-site React/Django deployment. If JWT is selected, do not store long-lived tokens in localStorage. Document the selected strategy and threat model.

## 11.2 Projects

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/projects/` | List owned projects |
| POST | `/projects/` | Create project |
| GET | `/projects/{id}/` | Read project |
| PATCH | `/projects/{id}/` | Update project |
| DELETE | `/projects/{id}/` | Delete project |

## 11.3 Timeline

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/timeline/validate/` | Server-side validation |
| POST | `/timeline/preview/` | Optional server preview |
| POST | `/timeline/upload/` | Explicit server upload |
| GET | `/timeline/{id}/status/` | Processing status |
| GET | `/timeline/{id}/summary/` | Import summary |
| DELETE | `/timeline/{id}/` | Delete upload |

For browser-only preview, do not call the upload endpoint. The local parser should return the preview model directly.

## 11.4 Journeys

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/projects/{id}/journeys/` | List journeys |
| GET | `/journeys/{id}/` | Journey details |
| GET | `/journeys/{id}/route/` | Journey GeoJSON |
| GET | `/projects/{id}/routes/` | Project route collection |
| GET | `/projects/{id}/calendar/` | Calendar summary |
| GET | `/projects/{id}/points/` | Paginated points |

Supported filters may include:

- `year`
- `month`
- `start_date`
- `end_date`
- `activity_type`
- `kind`
- `page`
- `page_size`

Never return an unbounded number of GPS points by default.

## 11.5 Analytics

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/projects/{id}/statistics/` | Year summary |
| GET | `/projects/{id}/monthly-stats/` | Monthly summary |
| GET | `/projects/{id}/activity-stats/` | Activity breakdown |
| GET | `/projects/{id}/top-locations/` | Repeated locations, only if computed |
| GET | `/projects/{id}/longest-journey/` | Longest source/calculated journey |

Statistics must include provenance where relevant:

- Source-reported distance versus calculated distance.
- Number of journeys based on parser grouping rules.
- Missing-data warnings.
- Date range covered by the export.
- Whether the data is partial.

## 11.6 Animation configuration

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/projects/{id}/animation-config/` | Get configuration |
| PUT | `/projects/{id}/animation-config/` | Save configuration |
| POST | `/projects/{id}/animation-preview/` | Get preview parameters |

## 11.7 Exports

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/projects/{id}/exports/` | Create export job |
| GET | `/exports/{id}/` | Job status |
| GET | `/exports/{id}/download/` | Download completed file |
| POST | `/exports/{id}/cancel/` | Request cancellation |
| GET | `/projects/{id}/exports/` | Export history |

Example request:

```json
{
  "format": "mp4",
  "resolution": "1080p",
  "aspect_ratio": "9:16",
  "duration_seconds": 60,
  "animation_style": "cinematic"
}
```

Example queued response:

```json
{
  "id": "export-uuid",
  "status": "queued",
  "stage": "queued",
  "progress": 0
}
```

The UUID and values are illustrative.

## 11.8 API rules

- Enforce object-level ownership on every endpoint.
- Validate request bodies with serializers.
- Apply pagination to large lists.
- Use consistent HTTP status codes.
- Use rate limits on upload and export endpoints.
- Use idempotency keys for export creation.
- Do not reveal internal stack traces to users.
- Do not put coordinates in URL query strings unless strictly necessary.
- Do not return raw uploaded JSON in normal API responses.
- Use signed, expiring download URLs or an authorized download proxy.
- Add request IDs for support/debugging without exposing personal data.
- Use OpenAPI schema and keep it synchronized with implementation.

---

# 12. Frontend folder structure

```text
journey-studio/
├── frontend/
│   ├── public/
│   │   ├── icons/
│   │   ├── images/
│   │   └── templates/
│   ├── src/
│   │   ├── app/
│   │   │   ├── App.tsx
│   │   │   ├── router.tsx
│   │   │   └── providers.tsx
│   │   ├── components/
│   │   │   ├── common/
│   │   │   ├── layout/
│   │   │   └── ui/
│   │   ├── features/
│   │   │   ├── auth/
│   │   │   ├── dashboard/
│   │   │   ├── upload/
│   │   │   │   ├── components/
│   │   │   │   ├── parser/
│   │   │   │   ├── workers/
│   │   │   │   └── hooks/
│   │   │   ├── journeys/
│   │   │   ├── map/
│   │   │   │   ├── components/
│   │   │   │   ├── layers/
│   │   │   │   └── styles/
│   │   │   ├── analytics/
│   │   │   ├── animation/
│   │   │   │   ├── engine/
│   │   │   │   ├── camera/
│   │   │   │   ├── interpolation/
│   │   │   │   └── overlays/
│   │   │   ├── templates/
│   │   │   └── exports/
│   │   ├── services/
│   │   ├── store/
│   │   ├── hooks/
│   │   ├── types/
│   │   ├── utils/
│   │   └── main.tsx
│   ├── package.json
│   └── vite.config.ts
├── backend/
│   ├── config/
│   │   ├── settings/
│   │   ├── urls.py
│   │   ├── celery.py
│   │   └── asgi.py
│   ├── apps/
│   │   ├── accounts/
│   │   ├── projects/
│   │   ├── timeline/
│   │   │   ├── parsers/
│   │   │   ├── validators/
│   │   │   ├── normalizers/
│   │   │   └── services/
│   │   ├── journeys/
│   │   ├── analytics/
│   │   ├── map_engine/
│   │   ├── animation/
│   │   ├── templates/
│   │   ├── exports/
│   │   │   ├── tasks.py
│   │   │   ├── renderers/
│   │   │   ├── encoders/
│   │   │   └── storage.py
│   │   └── notifications/
│   ├── tests/
│   ├── manage.py
│   └── requirements/
├── rendering/
│   ├── browser/
│   ├── scenes/
│   ├── scripts/
│   └── Dockerfile
├── deployment/
│   ├── docker-compose.yml
│   ├── nginx/
│   ├── postgres/
│   └── redis/
├── docs/
│   ├── architecture.md
│   ├── database-design.md
│   ├── api-specification.md
│   ├── deployment-guide.md
│   └── adr/
├── .env.example
├── .gitignore
├── README.md
└── timeline.md
```

Keep mock/demo data separate from real API data, for example under `src/features/.../mocks/`. Never allow mock data to silently appear as a real user journey.

---

# 13. UI and design system

## 13.1 Visual direction

Build a polished, modern travel-creator experience.

- Default app theme: premium dark or neutral dark with strong contrast.
- Provide a light theme where appropriate.
- Use consistent spacing, typography, radii, shadows, and component states.
- Keep the map as the visual focus.
- Use restrained animation; avoid excessive visual effects.
- Provide skeletons for loading, useful empty states, and clear error states.
- Use responsive layouts rather than simply shrinking desktop content.
- Keep primary actions obvious.

## 13.2 Main navigation

- Dashboard
- Upload Timeline
- Explore Map
- Journey Timeline
- Travel Statistics
- Animation Studio
- Templates
- My Exports
- Settings

Do not show authenticated-only navigation as if the user were logged in.

## 13.3 Empty, loading, and error states

Every data-driven screen must support:

- Initial loading.
- Empty state.
- Partial data.
- Invalid input.
- Network error.
- Permission denied.
- Expired export.
- Failed render.
- Retry.
- Cancellation.
- Offline state where practical.

Messages must be actionable and written in plain language.

## 13.4 Accessibility

Target WCAG 2.2 AA as an engineering goal, subject to testing.

- Keyboard-accessible controls.
- Visible focus state.
- Semantic headings and labels.
- Sufficient color contrast.
- Do not use color as the only status indicator.
- Respect `prefers-reduced-motion`.
- Provide text alternatives for map content.
- Announce upload/export status changes to assistive technologies.
- Ensure controls have accessible names.
- Captions/transcripts for any instructional video content.
- Avoid flashing or rapid motion.

---

# 14. Privacy, security, legal and regulatory requirements

This section is mandatory. The product handles highly sensitive location history.

## 14.1 Privacy by design

- Local preview first.
- Explicit consent before upload.
- Private storage.
- Least-privilege access.
- No public default sharing.
- Data minimization.
- Retention limits.
- User-controlled deletion.
- No sale of location data.
- No advertising profile built from GPS history.
- No raw GPS in application logs.
- No third-party analytics containing GPS or exact journey paths.

## 14.2 Data protection laws

The product owner must obtain appropriate legal review for the markets where the service is offered. Consider, as applicable:

- India's Digital Personal Data Protection Act, 2023 and rules/commencement requirements in force at launch.
- GDPR and relevant EU/EEA data protection requirements if serving people in those jurisdictions.
- UK GDPR and Data Protection Act where applicable.
- CCPA/CPRA and other US state privacy laws where applicable.
- Children's privacy rules if the service is made available to children.

Do not assume one privacy policy or consent screen automatically satisfies all jurisdictions.

Provide a privacy notice explaining:

- What data is processed.
- Why it is processed.
- Whether processing occurs locally or on the server.
- Which service providers receive data.
- Storage region where relevant.
- Retention duration.
- How to delete data.
- How to contact the operator.
- User rights and complaint/contact process applicable to the jurisdiction.

## 14.3 Security controls

- HTTPS only in production.
- Secure cookies and CSRF protection where cookie authentication is used.
- Strong password hashing through Django.
- Rate limiting.
- File-size and request-body limits.
- JSON parsing resource limits.
- Content-type and extension checks; never trust extension alone.
- Prevent path traversal.
- Prevent unsafe deserialization.
- Prevent shell injection.
- Validate all user-controlled rendering configuration.
- Restrict outbound network access from rendering workers where practical.
- Keep dependencies patched.
- Back up database with encryption and access controls.
- Separate development, staging, and production secrets.
- Use security headers and a suitable Content Security Policy.
- Keep object storage private.
- Use short-lived signed URLs.
- Use per-user quotas and abuse controls.

## 14.4 Uploaded file handling

Treat uploaded files as untrusted input.

- Enforce configurable maximum file size.
- Limit JSON nesting depth and processing time.
- Reject malformed JSON with useful errors.
- Guard against huge arrays and memory exhaustion.
- Never execute or import code from uploaded files.
- Do not trust filenames.
- Generate server-side storage names.
- Scan/validate files according to the deployment threat model.
- Delete temporary files after processing.
- Never render user-supplied HTML directly.
- Escape text overlays and labels.

## 14.5 Home/work privacy

Offer an optional privacy feature allowing users to mask or omit selected areas or date ranges from exports.

- User defines the area; do not infer home/work automatically.
- Explain whether masking hides points, blurs an area, or removes a route section.
- Apply masking to the final rendered media, not only the UI preview.
- Ensure the export does not reveal masked GPS points in metadata or downloadable sidecar files.
- Warn that route endpoints and labels can reveal sensitive locations.

## 14.6 Third-party service and licensing compliance

Maintain a `THIRD_PARTY_NOTICES.md` file covering:

- Map renderer.
- Tile provider.
- Fonts.
- Icons.
- Image assets.
- Music/audio.
- Open-source dependencies.
- Any geocoding/routing provider.

For every tile provider, verify attribution, caching, export/print use, rate limits, and commercial use conditions. For music, use only user-owned or properly licensed tracks. Do not assume that a track available online is licensed for use in generated videos.

---

# 15. Performance and scalability

## 15.1 Browser performance

- Parse in Web Workers.
- Avoid storing large arrays in React component state.
- Use typed arrays or compact representations where beneficial.
- Render only visible/selected journeys.
- Use GeoJSON clustering or vector approaches when appropriate.
- Simplify geometry for display at low zoom while preserving source data.
- Keep full-resolution points for export where needed.
- Debounce expensive filters.
- Avoid re-creating MapLibre instances on every React render.
- Dispose workers, map instances, object URLs, and listeners on unmount.
- Show progress for expensive processing.

## 15.2 Backend performance

- Paginate GPS point endpoints.
- Bulk insert point records.
- Add indexes.
- Avoid N+1 queries.
- Use background jobs for long operations.
- Cache derived summaries only where invalidation is clear.
- Apply resource quotas.
- Separate rendering queue from normal processing queue.
- Monitor worker memory and disk use.
- Use object storage for large files.
- Use PostGIS only when its spatial querying benefits justify the additional operational complexity.

## 15.3 Initial resource planning

Initial planning estimates only; benchmark before setting production limits.

Development:
- 4 vCPU.
- 8 GB RAM.
- 50 GB disk.

Initial production:
- 8 vCPU.
- 16 GB RAM.
- 200 GB+ storage or object storage.
- Separate rendering worker recommended.

Rendering needs depend on video duration, resolution, frame rate, map style, tile availability, and concurrency.

---

# 16. Testing strategy

## 16.1 Parser test fixtures

Create sanitized test fixtures:

1. Supplied December 2022 sample.
2. One-day journey.
3. Multi-month timeline.
4. Multi-year timeline.
5. Large file with tens of thousands of points.
6. Visits and activities without `timelinePath`.
7. Invalid coordinates.
8. Missing timestamps.
9. Duplicate coordinates with different timestamps.
10. Same coordinate and timestamp repeated.
11. Multiple timezone offsets.
12. Very long gaps between segments.
13. Activity endpoints without route points.
14. Unsupported or partially recognized structure.

Do not commit real personal location history. Use synthetic or sanitized fixtures.

## 16.2 Unit tests

Test:

- Coordinate parser.
- Timestamp parser.
- Format detector.
- Semantic segment adapter.
- Activity adapter.
- Visit adapter.
- Duplicate handler.
- Gap detection.
- Journey grouping.
- Distance calculation.
- GeoJSON output.
- Animation interpolation.
- Animation timeline mapping.
- Configuration validation.
- Export state transitions.

## 16.3 Integration tests

Test:

- Upload validation endpoint.
- Project ownership.
- Project deletion.
- Timeline persistence.
- Journey pagination.
- Export creation.
- Celery task lifecycle.
- Render failure and retry.
- Download authorization.
- Expiry and cleanup.

## 16.4 End-to-end tests

Use Playwright to test:

1. Open homepage.
2. Upload a test Timeline JSON.
3. Review validation summary.
4. Select a year.
5. View the map.
6. Select a journey.
7. Play and pause animation.
8. Change Minimal/Cinematic mode.
9. Change aspect ratio.
10. Request an export.
11. Observe progress.
12. Download the generated file.
13. Delete project and confirm deletion.

## 16.5 Export validation

After rendering, verify:

- File exists.
- File is not empty.
- Correct MIME type.
- Correct dimensions.
- Correct duration.
- Correct video codec.
- Audio track only when requested.
- No blank map due to unloaded tiles.
- No missing route segments.
- No accidental connection across unrelated journeys.
- Correct attribution where required.

---

# 17. Observability and operations

Implement structured logs and metrics without personal GPS information.

Monitor:

- API request latency.
- API error rate.
- Upload validation failures.
- Parser duration.
- Number of valid/invalid points, aggregated without storing coordinates in telemetry.
- Celery queue depth.
- Job wait time.
- Render duration.
- Render failures by safe error code.
- Worker CPU/RAM.
- Temporary disk usage.
- Object storage usage.
- Expired-file cleanup failures.

Provide:

- `/health/live/`
- `/health/ready/`

Health endpoints must not expose secrets, detailed configuration, or user data.

Use Prometheus/Grafana if appropriate for deployment scale. Keep audit events separate from diagnostic logs. Do not log complete request bodies for Timeline endpoints.

---

# 18. Deployment and environments

## 18.1 Environments

Maintain:

- Local development.
- Test/CI.
- Staging.
- Production.

Use separate databases, storage buckets, secrets, and map provider credentials as appropriate.

## 18.2 Docker Compose services

Initial local services:

- `frontend`
- `backend`
- `postgres`
- `redis`
- `celery-worker`
- `render-worker`
- `nginx` (optional for local integration)

The render worker must have FFmpeg and Playwright browser dependencies. Do not install unnecessary rendering packages in the normal Django API container.

## 18.3 Environment variables

Provide `.env.example` with placeholders, including:

```dotenv
DJANGO_SECRET_KEY=replace-me
DJANGO_DEBUG=false
DJANGO_ALLOWED_HOSTS=localhost,127.0.0.1

DATABASE_URL=postgresql://journey:journey@postgres:5432/journey
REDIS_URL=redis://redis:6379/0

FRONTEND_ORIGIN=http://localhost:5173
API_BASE_URL=http://localhost:8000

MAP_STYLE_URL=
MAP_TILE_PROVIDER_NAME=
MAP_ATTRIBUTION=

MEDIA_STORAGE_BACKEND=local
MEDIA_STORAGE_BUCKET=
MEDIA_STORAGE_REGION=

MAX_TIMELINE_UPLOAD_MB=100
MAX_EXPORT_DURATION_SECONDS=180
MAX_EXPORT_RESOLUTION=1080p
EXPORT_RETENTION_DAYS=7

CELERY_BROKER_URL=redis://redis:6379/0
```

These are example settings, not production credentials. The agent must not commit a populated `.env`.

## 18.4 Deployment requirements

- Nginx reverse proxy.
- HTTPS certificates.
- Secure headers.
- Database migrations.
- Static files.
- Private media storage.
- Celery workers.
- Scheduled cleanup.
- Database backup.
- Restore procedure.
- Monitoring and alerting.
- Dependency update process.
- Rollback plan.

---

# 19. Development timeline and milestones

Work in this order. Each milestone must have a working demonstration and acceptance tests before proceeding.

## Milestone 0 — Repository discovery and project setup

Tasks:

- Inspect existing repository and git status.
- Confirm runtime versions.
- Create or verify frontend and backend.
- Configure linting, formatting, type checks, and tests.
- Create `.env.example`.
- Create README and architecture documentation.
- Configure Docker Compose.
- Configure PostgreSQL and Redis.
- Add health endpoints.

Acceptance criteria:

- Fresh developer setup works from documented commands.
- Frontend starts.
- Backend starts.
- Database migrations run.
- Health checks pass.
- No secrets are committed.

## Milestone 1 — Timeline parser

Tasks:

- Implement browser and backend canonical schema.
- Implement format detection.
- Implement semantic segment parsing.
- Implement timelinePath coordinate parsing.
- Implement activity parsing.
- Implement timestamp normalization.
- Implement validation report.
- Implement duplicate handling and gap detection.
- Create synthetic fixtures and tests.

Acceptance criteria:

- Supplied sample parses correctly.
- Coordinate order is correct.
- Source timestamps/offsets are retained.
- Invalid records are reported.
- No unrelated journeys are joined.
- Browser parser does not freeze the UI for supported test sizes.

## Milestone 2 — Map viewer

Tasks:

- Integrate MapLibre.
- Configure tile provider.
- Display separate route features.
- Add start/end markers.
- Add date and year filters.
- Add journey list.
- Add fit-to-bounds.
- Add attribution.
- Add accessible route list.

Acceptance criteria:

- Correct route appears for supplied sample.
- Multiple journeys remain separate.
- Missing route data does not create false lines.
- Map attribution is visible.
- Map works at desktop and mobile breakpoints.

## Milestone 3 — Analytics

Tasks:

- Calculate source-reported and estimated distances separately.
- Calculate journey count and duration.
- Generate monthly statistics.
- Generate activity breakdown where source data supports it.
- Add partial-data warnings.
- Add analytics tests.

Acceptance criteria:

- No fabricated values.
- Calculation provenance is visible.
- Date/time handling is correct.
- Statistics agree with test fixtures.

## Milestone 4 — Animation engine

Tasks:

- Implement deterministic timeline mapping.
- Implement route interpolation.
- Implement route reveal.
- Implement marker movement.
- Implement camera modes.
- Implement Minimal and Cinematic modes.
- Add playback controls.
- Add reduced-motion behavior.

Acceptance criteria:

- Play/pause/seek works.
- Route follows correct point order.
- No false lines across gaps.
- Both modes work.
- Preview settings update without full export.
- Animation is stable for representative large journeys.

## Milestone 5 — Export engine

Tasks:

- Create ExportJob lifecycle.
- Configure Celery queues.
- Create Playwright renderer.
- Create frame capture.
- Integrate FFmpeg.
- Generate MP4.
- Generate GIF.
- Generate PNG/JPG.
- Store output privately.
- Implement progress, failure, cancellation, and retry.

Acceptance criteria:

- Each format produces a valid file.
- Correct dimensions and duration are verified.
- Export job status is accurate.
- Failed jobs clean temporary files.
- Download is authorized and expires as configured.
- No blank export due to incomplete map loading.

## Milestone 6 — Animation Studio and templates

Tasks:

- Build three-panel editor.
- Add template selector.
- Add map style selector.
- Add route color and width.
- Add marker selector.
- Add camera mode.
- Add title/subtitle.
- Add duration and aspect ratio.
- Add optional music upload with rights confirmation.
- Add configuration save/load.

Acceptance criteria:

- All visible controls work.
- Preview reflects settings.
- Invalid combinations are prevented.
- Mobile editor is usable.
- User can return to saved configuration.

## Milestone 7 — Accounts and project persistence

Tasks:

- Implement registration/login/logout.
- Implement secure authentication.
- Implement project CRUD.
- Implement upload metadata and normalized data persistence.
- Implement ownership permissions.
- Implement export history.
- Implement deletion workflow.

Acceptance criteria:

- User A cannot access User B's project or export.
- Logout invalidates access.
- Project deletion removes associated data and files.
- Raw JSON is not retained beyond the documented policy.

## Milestone 8 — Security, performance and accessibility

Tasks:

- File size and parser resource limits.
- Rate limiting and export quotas.
- Security headers.
- CSRF/authentication review.
- Dependency audit.
- Privacy review.
- Keyboard and screen-reader testing.
- Reduced-motion support.
- Large-file performance testing.
- Render worker isolation.

Acceptance criteria:

- Security test suite passes.
- No GPS data in logs.
- Keyboard navigation works for primary flows.
- Reduced-motion setting is respected.
- Large file behavior is bounded and understandable.

## Milestone 9 — Production deployment

Tasks:

- Production Docker images.
- Nginx and HTTPS.
- Database migration deployment.
- Private object storage.
- Celery and render workers.
- Backups and restore testing.
- Monitoring and alerts.
- Retention cleanup.
- Deployment and rollback documentation.

Acceptance criteria:

- Staging deployment passes end-to-end tests.
- Backup restore is tested.
- Worker failure does not corrupt projects.
- User can complete upload-to-export flow.
- Operational runbook exists.

---

# 20. Definition of Done

A feature is not complete merely because its page looks finished.

A feature is done only when:

- Requirements are implemented.
- API validation and permissions exist where relevant.
- Loading, empty, success, and error states exist.
- Responsive behavior is tested.
- Accessibility has been considered.
- Unit/integration tests are added.
- Lint and type checks pass.
- No secrets or sensitive GPS values are exposed.
- Documentation is updated.
- The feature works with real test data.
- The agent reports actual test results.

## 20.1 MVP release acceptance criteria

The MVP is ready for a controlled release when a new user can:

1. Open the website.
2. Understand the privacy model.
3. Upload a supported Timeline JSON without automatic server upload.
4. Receive a clear import summary.
5. View the selected year's journeys on the map.
6. Filter by date/month.
7. View accurate, qualified statistics.
8. Play an animated journey.
9. Switch between Minimal and Cinematic.
10. Customize key visual settings.
11. Generate MP4, GIF, PNG, and JPG.
12. See actual export progress and errors.
13. Download a valid output.
14. Delete saved data and exports.

---

# 21. Initial implementation task order for the AI agent

Do not attempt to implement the entire product in one enormous code-generation step.

Start with these tasks in order:

### Task 1 — Inspect and scaffold

- Inspect repository.
- Create frontend and backend.
- Configure development environment.
- Configure PostgreSQL and Redis.
- Add health checks.
- Add README and `.env.example`.

### Task 2 — Build the parser first

- Implement canonical data contracts.
- Implement format detector.
- Implement the supplied `semanticSegments` format.
- Parse `timelinePath`.
- Parse activity start/end coordinates.
- Parse distance and activity candidate.
- Preserve timestamps and timezone offsets.
- Add warnings and tests.

### Task 3 — Browser upload and local preview

- Add drag/drop upload.
- Add file validation.
- Use Web Worker.
- Display import report.
- Keep all preview data in the browser.
- Do not upload automatically.

### Task 4 — MapLibre viewer

- Convert normalized points to GeoJSON.
- Display separate journeys.
- Add route and marker layers.
- Add date/year filtering.
- Add responsive map layout.

### Task 5 — Animation

- Implement chronological playback.
- Add route reveal and moving marker.
- Add Minimal and Cinematic modes.
- Add camera settings.
- Add preview controls.

### Task 6 — Export infrastructure

- Add Django export API.
- Add Celery jobs.
- Add Playwright rendering.
- Add FFmpeg.
- Add private storage.
- Generate and validate MP4/GIF/PNG/JPG.

Only after these tasks work should the agent expand into accounts, templates, sharing, and premium features.

---

# 22. Required documentation files

Maintain these files as the project develops:

```text
docs/
├── architecture.md
├── database-design.md
├── api-specification.md
├── timeline-format-support.md
├── parser-rules.md
├── animation-engine.md
├── rendering-pipeline.md
├── privacy-and-security.md
├── third-party-notices.md
├── deployment-guide.md
├── operations-runbook.md
├── testing-strategy.md
└── adr/
    ├── 0001-hybrid-processing.md
    ├── 0002-maplibre.md
    ├── 0003-canonical-timeline-schema.md
    └── 0004-server-rendering.md
```

Update `timeline.md` when approved requirements or architecture decisions change. Do not silently contradict this specification.

---

# 23. Final product quality rules

The product should make users feel that their personal travel history has been turned into something memorable, not merely plotted as a line on a map.

Prioritize:

- A beautiful first-run experience.
- Fast local preview.
- Accurate routes.
- Clear distinction between recorded facts and calculated estimates.
- Smooth animation.
- Good default templates.
- Reliable exports.
- Privacy and control.
- Helpful errors.
- No confusing or dead-end workflows.

A user should not need to understand JSON, GeoJSON, GPS, codecs, or rendering pipelines to create a beautiful journey video.

The technical system should handle that complexity for them.

**Primary MVP outcome:**

`Upload Timeline → Preview Journey → Explore Map → Customize Animation → Export Video/Image`

Build that experience reliably before expanding the product.
