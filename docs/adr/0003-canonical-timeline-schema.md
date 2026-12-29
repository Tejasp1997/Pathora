# ADR 0003: Canonical Timeline Schema v1.0

- **Status:** Accepted
- **Date:** 2026-12-29

## Context

Google Timeline exports exist in multiple versions (`semanticSegments`, legacy `timelineObjects`, raw `locations` E7 records). Downstream map, analytics, animation, and export modules should not depend on raw export formats.

## Decision

Define a versioned `CanonicalTimeline` contract (`schemaVersion: "1.0"`) with distinct segment kinds (`activity`, `path`, `visit`, `stationary`, `unknown`), explicit distance provenance (`source_reported`, `calculated`, `unknown`), preserved original timestamps and timezone offsets, UTC ordering fields, and a structured `importReport`.

## Consequences

- Adding a new Google export version only requires adding an adapter implementing the canonical output contract.
- Visits, activities, and GPS paths remain semantically distinct throughout the product.
