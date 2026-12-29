# ADR 0001: Hybrid Browser-First Processing

- **Status:** Accepted
- **Date:** 2026-12-29

## Context

Google Maps Timeline exports contain highly sensitive personal location history. Users should be able to validate, inspect, and preview their data without uploading raw GPS files to a server. However, deterministic MP4/GIF video rendering via Playwright and FFmpeg requires server-side workers.

## Decision

Adopt a hybrid processing model:
1. Perform file selection, JSON parsing, validation, normalization, GeoJSON generation, and preview locally in the browser using a Web Worker.
2. Require explicit user consent before uploading data to the backend for persistence or rendering.
3. Re-validate and re-parse uploaded data on the server using the same canonical schema.

## Consequences

- Better privacy by default and instant local preview UX.
- Parser logic must be kept in sync across TypeScript and Python, enforced through shared synthetic test fixtures and canonical schema versioning.
