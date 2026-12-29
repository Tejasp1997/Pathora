import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import * as maplibregl from "maplibre-gl";
import type { GeoJSONSource, Map as MapLibreMap } from "maplibre-gl";
import { timelineToGeoJSON } from "../../upload/parser/timelineParser.ts";
import type { CanonicalSegment, CanonicalTimeline } from "../../upload/parser/types.ts";
import { resolveMapStyle } from "../styles/mapStyle.ts";
import {
  computeFeatureCollectionBounds,
  extractAvailableYears,
  filterSegments,
} from "../utils/filterSegments.ts";
import type { SegmentFilters } from "../utils/filterSegments.ts";
import { JourneyList } from "./JourneyList.tsx";

interface MapExplorerProps {
  timeline: CanonicalTimeline;
}

const SOURCE_ID = "journey-features";
const LAYER_ROUTES = "journey-routes";
const LAYER_ROUTES_SELECTED = "journey-routes-selected";
const LAYER_ENDPOINTS = "journey-endpoints";
const LAYER_VISITS = "journey-visits";

export function MapExplorer({ timeline }: MapExplorerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const [mapReady, setMapReady] = useState(false);

  const [filters, setFilters] = useState<SegmentFilters>({
    year: "all",
    startDate: "",
    endDate: "",
    kind: "all",
  });
  const [selectedSegmentId, setSelectedSegmentId] = useState<string | null>(null);
  const [showRoutes, setShowRoutes] = useState(true);
  const [showEndpoints, setShowEndpoints] = useState(true);
  const [showVisits, setShowVisits] = useState(true);

  const resolvedStyle = useMemo(() => resolveMapStyle(), []);
  const availableYears = useMemo(
    () => extractAvailableYears(timeline.segments),
    [timeline.segments],
  );
  const filteredSegments = useMemo(
    () => filterSegments(timeline.segments, filters),
    [timeline.segments, filters],
  );

  const filteredGeoJSON = useMemo(() => {
    const syntheticTimeline: CanonicalTimeline = {
      ...timeline,
      segments: filteredSegments,
    };
    return timelineToGeoJSON(syntheticTimeline);
  }, [timeline, filteredSegments]);

  const fitToBounds = useCallback(
    (targetSegments?: CanonicalSegment[]) => {
      const map = mapRef.current;
      if (!map) return;
      const fc = targetSegments
        ? timelineToGeoJSON({ ...timeline, segments: targetSegments })
        : filteredGeoJSON;
      const bounds = computeFeatureCollectionBounds(fc);
      if (!bounds) return;

      const [[minLng, minLat], [maxLng, maxLat]] = bounds;
      if (minLng === maxLng && minLat === maxLat) {
        map.easeTo({ center: [minLng, minLat], zoom: 13, duration: 500 });
      } else {
        map.fitBounds(bounds, { padding: 64, maxZoom: 14, duration: 500 });
      }
    },
    [filteredGeoJSON, timeline],
  );

  // Initialize MapLibre instance once
  useEffect(() => {
    const container = containerRef.current;
    if (!container || mapRef.current) return;

    const map = new maplibregl.Map({
      container,
      style: resolvedStyle.style,
      center: [74.31, 21.45],
      zoom: 2,
      attributionControl: false,
    });

    map.addControl(new maplibregl.NavigationControl(), "top-right");
    map.addControl(
      new maplibregl.AttributionControl({
        compact: false,
        customAttribution: resolvedStyle.attributionText,
      }),
      "bottom-right",
    );

    map.on("load", () => {
      map.addSource(SOURCE_ID, {
        type: "geojson",
        data: { type: "FeatureCollection", features: [] },
      });

      map.addLayer({
        id: LAYER_ROUTES,
        type: "line",
        source: SOURCE_ID,
        filter: ["==", ["geometry-type"], "LineString"],
        layout: {
          "line-join": "round",
          "line-cap": "round",
        },
        paint: {
          "line-color": "#38bdf8",
          "line-width": 4,
          "line-opacity": 0.85,
        },
      });

      map.addLayer({
        id: LAYER_ROUTES_SELECTED,
        type: "line",
        source: SOURCE_ID,
        filter: ["all", ["==", ["geometry-type"], "LineString"], ["==", ["get", "segmentId"], ""]],
        layout: {
          "line-join": "round",
          "line-cap": "round",
        },
        paint: {
          "line-color": "#ff8a00",
          "line-width": 6,
          "line-opacity": 1,
        },
      });

      map.addLayer({
        id: LAYER_ENDPOINTS,
        type: "circle",
        source: SOURCE_ID,
        filter: [
          "all",
          ["==", ["geometry-type"], "Point"],
          ["==", ["get", "kind"], "activity"],
        ],
        paint: {
          "circle-radius": 7,
          "circle-color": [
            "match",
            ["get", "role"],
            "start",
            "#22c55e",
            "end",
            "#ef4444",
            "#f59e0b",
          ],
          "circle-stroke-width": 2,
          "circle-stroke-color": "#0d1321",
        },
      });

      map.addLayer({
        id: LAYER_VISITS,
        type: "circle",
        source: SOURCE_ID,
        filter: [
          "all",
          ["==", ["geometry-type"], "Point"],
          ["==", ["get", "kind"], "visit"],
        ],
        paint: {
          "circle-radius": 7,
          "circle-color": "#a855f7",
          "circle-stroke-width": 2,
          "circle-stroke-color": "#0d1321",
        },
      });

      setMapReady(true);
    });

    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      setMapReady(false);
    };
  }, [resolvedStyle]);

  // Sync GeoJSON data & auto-fit on filter change
  useEffect(() => {
    if (!mapReady || !mapRef.current) return;
    const source = mapRef.current.getSource(SOURCE_ID) as GeoJSONSource | undefined;
    if (source) {
      source.setData(filteredGeoJSON);
    }
    fitToBounds();
  }, [mapReady, filteredGeoJSON, fitToBounds]);

  // Sync selected highlight
  useEffect(() => {
    if (!mapReady || !mapRef.current) return;
    if (mapRef.current.getLayer(LAYER_ROUTES_SELECTED)) {
      mapRef.current.setFilter(LAYER_ROUTES_SELECTED, [
        "all",
        ["==", ["geometry-type"], "LineString"],
        ["==", ["get", "segmentId"], selectedSegmentId ?? ""],
      ]);
    }
  }, [mapReady, selectedSegmentId]);

  // Sync layer visibility toggles
  useEffect(() => {
    const map = mapRef.current;
    if (!mapReady || !map) return;
    const vis = (enabled: boolean) => (enabled ? "visible" : "none");
    if (map.getLayer(LAYER_ROUTES)) map.setLayoutProperty(LAYER_ROUTES, "visibility", vis(showRoutes));
    if (map.getLayer(LAYER_ROUTES_SELECTED)) {
      map.setLayoutProperty(LAYER_ROUTES_SELECTED, "visibility", vis(showRoutes));
    }
    if (map.getLayer(LAYER_ENDPOINTS)) {
      map.setLayoutProperty(LAYER_ENDPOINTS, "visibility", vis(showEndpoints));
    }
    if (map.getLayer(LAYER_VISITS)) map.setLayoutProperty(LAYER_VISITS, "visibility", vis(showVisits));
  }, [mapReady, showRoutes, showEndpoints, showVisits]);

  const handleSelectSegment = (seg: CanonicalSegment) => {
    setSelectedSegmentId(seg.id);
    fitToBounds([seg]);
  };

  return (
    <section className="explorer-section" aria-label="Map explorer">
      <div className="card toolbar">
        <div className="toolbar-group">
          <label className="field">
            <span>Year</span>
            <select
              value={filters.year}
              onChange={(e) => setFilters((f) => ({ ...f, year: e.target.value }))}
            >
              <option value="all">All years</option>
              {availableYears.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </label>

          <label className="field">
            <span>From</span>
            <input
              type="date"
              value={filters.startDate}
              onChange={(e) => setFilters((f) => ({ ...f, startDate: e.target.value }))}
            />
          </label>

          <label className="field">
            <span>To</span>
            <input
              type="date"
              value={filters.endDate}
              onChange={(e) => setFilters((f) => ({ ...f, endDate: e.target.value }))}
            />
          </label>

          <label className="field">
            <span>Type</span>
            <select
              value={filters.kind}
              onChange={(e) =>
                setFilters((f) => ({
                  ...f,
                  kind: e.target.value as SegmentFilters["kind"],
                }))
              }
            >
              <option value="all">All</option>
              <option value="path">GPS Paths</option>
              <option value="activity">Activities</option>
              <option value="visit">Visits</option>
            </select>
          </label>
        </div>

        <div className="toolbar-group">
          <label className="checkbox-label">
            <input
              type="checkbox"
              checked={showRoutes}
              onChange={(e) => setShowRoutes(e.target.checked)}
            />
            Routes
          </label>
          <label className="checkbox-label">
            <input
              type="checkbox"
              checked={showEndpoints}
              onChange={(e) => setShowEndpoints(e.target.checked)}
            />
            Start/End
          </label>
          <label className="checkbox-label">
            <input
              type="checkbox"
              checked={showVisits}
              onChange={(e) => setShowVisits(e.target.checked)}
            />
            Visits
          </label>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => fitToBounds()}
          >
            Fit to bounds
          </button>
        </div>
      </div>

      {resolvedStyle.isOfflineCanvas && (
        <div className="alert alert-info small">
          <strong>Offline canvas active:</strong> No external tile provider is configured. Set{" "}
          <code>VITE_MAP_STYLE_URL</code> and <code>VITE_MAP_ATTRIBUTION</code> in{" "}
          <code>.env</code> to enable licensed map tiles. Routes and markers render accurately on the
          coordinate canvas below.
        </div>
      )}

      <div className="explorer-grid">
        <div className="map-container-wrap card">
          <div
            ref={containerRef}
            className="map-canvas"
            role="application"
            aria-label="Interactive journey map"
          />
          <div className="map-legend small" aria-label="Map legend">
            <span><i className="dot dot-route" /> GPS Route</span>
            <span><i className="dot dot-start" /> Activity Start</span>
            <span><i className="dot dot-end" /> Activity End</span>
            <span><i className="dot dot-visit" /> Visit</span>
          </div>
        </div>

        <JourneyList
          segments={filteredSegments}
          selectedSegmentId={selectedSegmentId}
          onSelectSegment={handleSelectSegment}
        />
      </div>
    </section>
  );
}
