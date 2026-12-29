"""GeoJSON FeatureCollection generator using strict [longitude, latitude] ordering."""
from __future__ import annotations

from typing import Any

from .grouping import GapDetector
from .schema import CanonicalTimeline, ParserOptions


class GeoJSONGenerator:
    """Converts canonical segments into GeoJSON without bridging gaps or separate segments."""

    @staticmethod
    def to_feature_collection(
        timeline: CanonicalTimeline, options: ParserOptions | None = None
    ) -> dict[str, Any]:
        opts = options or ParserOptions()
        features: list[dict[str, Any]] = []

        for seg in timeline.segments:
            if seg.kind == "path" and seg.points:
                runs = GapDetector.split_runs(seg.points, opts)
                for run_idx, run in enumerate(runs):
                    if len(run) >= 2:
                        features.append(
                            {
                                "type": "Feature",
                                "id": f"{seg.id}:run:{run_idx}",
                                "geometry": {
                                    "type": "LineString",
                                    "coordinates": [[p.longitude, p.latitude] for p in run],
                                },
                                "properties": {
                                    "segmentId": seg.id,
                                    "kind": seg.kind,
                                    "runIndex": run_idx,
                                    "pointCount": len(run),
                                    "startTime": run[0].timestamp,
                                    "endTime": run[-1].timestamp,
                                    "distanceMeters": seg.distance_meters if len(runs) == 1 else None,
                                    "distanceSource": seg.distance_source if len(runs) == 1 else "unknown",
                                },
                            }
                        )
                    elif len(run) == 1:
                        pt = run[0]
                        features.append(
                            {
                                "type": "Feature",
                                "id": f"{seg.id}:pt:{pt.sequence}",
                                "geometry": {
                                    "type": "Point",
                                    "coordinates": [pt.longitude, pt.latitude],
                                },
                                "properties": {
                                    "segmentId": seg.id,
                                    "kind": seg.kind,
                                    "timestamp": pt.timestamp,
                                },
                            }
                        )
            elif seg.kind == "visit" and seg.start_coordinate is not None:
                lat, lng = seg.start_coordinate
                features.append(
                    {
                        "type": "Feature",
                        "id": f"{seg.id}:visit",
                        "geometry": {
                            "type": "Point",
                            "coordinates": [lng, lat],
                        },
                        "properties": {
                            "segmentId": seg.id,
                            "kind": "visit",
                            "startTime": seg.start_time,
                            "endTime": seg.end_time,
                        },
                    }
                )
            elif seg.kind == "activity":
                if seg.start_coordinate is not None:
                    lat, lng = seg.start_coordinate
                    features.append(
                        {
                            "type": "Feature",
                            "id": f"{seg.id}:start",
                            "geometry": {"type": "Point", "coordinates": [lng, lat]},
                            "properties": {
                                "segmentId": seg.id,
                                "kind": "activity",
                                "role": "start",
                                "activityType": seg.activity_type,
                                "timestamp": seg.start_time,
                                "distanceMeters": seg.distance_meters,
                                "distanceSource": seg.distance_source,
                            },
                        }
                    )
                if seg.end_coordinate is not None:
                    lat, lng = seg.end_coordinate
                    features.append(
                        {
                            "type": "Feature",
                            "id": f"{seg.id}:end",
                            "geometry": {"type": "Point", "coordinates": [lng, lat]},
                            "properties": {
                                "segmentId": seg.id,
                                "kind": "activity",
                                "role": "end",
                                "activityType": seg.activity_type,
                                "timestamp": seg.end_time,
                                "distanceMeters": seg.distance_meters,
                                "distanceSource": seg.distance_source,
                            },
                        }
                    )

        return {"type": "FeatureCollection", "features": features}
