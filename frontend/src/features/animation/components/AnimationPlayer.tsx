import { useEffect, useMemo, useRef, useState } from "react";
import * as maplibregl from "maplibre-gl";
import type { GeoJSONSource, Map as MapLibreMap } from "maplibre-gl";
import { formatKm } from "../../analytics/analytics.ts";
import { resolveMapStyle } from "../../map/styles/mapStyle.ts";
import type { CanonicalTimeline } from "../../upload/parser/types.ts";
import {
  buildAnimationTimeline,
  DEFAULT_ANIMATION_CONFIG,
  sampleAnimationFrame,
} from "../engine/animationEngine.ts";
import type { AnimationConfig, AnimationStyle, CameraMode } from "../engine/animationEngine.ts";

interface AnimationPlayerProps {
  timeline: CanonicalTimeline;
}

const SOURCE_REVEALED = "anim-revealed";
const SOURCE_MARKER = "anim-marker";
const LAYER_GLOW = "anim-route-glow";
const LAYER_LINE = "anim-route-line";
const LAYER_MARKER = "anim-moving-marker";

function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || !window.matchMedia) return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function AnimationPlayer({ timeline }: AnimationPlayerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastFrameTimeRef = useRef<number | null>(null);

  const [mapReady, setMapReady] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [config, setConfig] = useState<AnimationConfig>(() => ({
    ...DEFAULT_ANIMATION_CONFIG,
    reducedMotion: prefersReducedMotion(),
  }));

  const resolvedStyle = useMemo(() => resolveMapStyle(), []);
  const animTimeline = useMemo(
    () => buildAnimationTimeline(timeline.segments),
    [timeline.segments],
  );
  const currentFrame = useMemo(
    () => sampleAnimationFrame(animTimeline, progress),
    [animTimeline, progress],
  );

  // Initialize MapLibre once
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
      map.addSource(SOURCE_REVEALED, {
        type: "geojson",
        data: { type: "FeatureCollection", features: [] },
      });
      map.addSource(SOURCE_MARKER, {
        type: "geojson",
        data: { type: "FeatureCollection", features: [] },
      });

      map.addLayer({
        id: LAYER_GLOW,
        type: "line",
        source: SOURCE_REVEALED,
        layout: { "line-join": "round", "line-cap": "round" },
        paint: {
          "line-color": config.routeColor,
          "line-width": 14,
          "line-opacity": config.animationStyle === "cinematic" ? 0.28 : 0,
          "line-blur": 8,
        },
      });

      map.addLayer({
        id: LAYER_LINE,
        type: "line",
        source: SOURCE_REVEALED,
        layout: { "line-join": "round", "line-cap": "round" },
        paint: {
          "line-color": config.animationStyle === "cinematic" ? config.routeColor : "#38bdf8",
          "line-width": config.animationStyle === "cinematic" ? config.routeWidth : 3,
          "line-opacity": 0.95,
        },
      });

      map.addLayer({
        id: LAYER_MARKER,
        type: "circle",
        source: SOURCE_MARKER,
        paint: {
          "circle-radius": config.animationStyle === "cinematic" ? 9 : 6,
          "circle-color": "#ffffff",
          "circle-stroke-width": 3,
          "circle-stroke-color":
            config.animationStyle === "cinematic" ? config.routeColor : "#38bdf8",
        },
      });

      if (animTimeline.allBounds) {
        map.fitBounds(animTimeline.allBounds, { padding: 64, maxZoom: 13, duration: 0 });
      }

      setMapReady(true);
    });

    mapRef.current = map;
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      map.remove();
      mapRef.current = null;
      setMapReady(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resolvedStyle]);

  // Apply style changes (Minimal vs Cinematic) dynamically without recreating map
  useEffect(() => {
    const map = mapRef.current;
    if (!mapReady || !map) return;
    const isCinematic = config.animationStyle === "cinematic";
    if (map.getLayer(LAYER_GLOW)) {
      map.setPaintProperty(LAYER_GLOW, "line-opacity", isCinematic ? 0.28 : 0);
      map.setPaintProperty(LAYER_GLOW, "line-color", config.routeColor);
    }
    if (map.getLayer(LAYER_LINE)) {
      map.setPaintProperty(LAYER_LINE, "line-color", isCinematic ? config.routeColor : "#38bdf8");
      map.setPaintProperty(LAYER_LINE, "line-width", isCinematic ? config.routeWidth : 3);
    }
    if (map.getLayer(LAYER_MARKER)) {
      map.setPaintProperty(LAYER_MARKER, "circle-radius", isCinematic ? 9 : 6);
      map.setPaintProperty(
        LAYER_MARKER,
        "circle-stroke-color",
        isCinematic ? config.routeColor : "#38bdf8",
      );
    }
  }, [mapReady, config.animationStyle, config.routeColor, config.routeWidth]);

  // Sync revealed route, moving marker, and camera mode
  useEffect(() => {
    const map = mapRef.current;
    if (!mapReady || !map) return;

    const revealedSrc = map.getSource(SOURCE_REVEALED) as GeoJSONSource | undefined;
    if (revealedSrc) revealedSrc.setData(currentFrame.revealedFeatures);

    const markerSrc = map.getSource(SOURCE_MARKER) as GeoJSONSource | undefined;
    if (markerSrc) {
      markerSrc.setData({
        type: "FeatureCollection",
        features: currentFrame.markerCoordinate
          ? [
              {
                type: "Feature",
                id: "moving-marker",
                geometry: { type: "Point", coordinates: currentFrame.markerCoordinate },
                properties: {},
              },
            ]
          : [],
      });
    }

    if (config.reducedMotion || config.cameraMode === "fixed") return;

    if (config.cameraMode === "follow_route" && currentFrame.markerCoordinate) {
      map.jumpTo({ center: currentFrame.markerCoordinate });
    } else if (config.cameraMode === "cinematic_transition" && currentFrame.markerCoordinate) {
      map.easeTo({ center: currentFrame.markerCoordinate, duration: 180 });
    }
  }, [mapReady, currentFrame, config.cameraMode, config.reducedMotion]);

  // Animation loop driven by requestAnimationFrame
  useEffect(() => {
    if (!isPlaying || animTimeline.runs.length === 0) {
      lastFrameTimeRef.current = null;
      return;
    }

    const tick = (now: number) => {
      if (lastFrameTimeRef.current === null) {
        lastFrameTimeRef.current = now;
      }
      const deltaSec = (now - lastFrameTimeRef.current) / 1000;
      lastFrameTimeRef.current = now;

      setProgress((prev) => {
        const next = prev + deltaSec / Math.max(1, config.durationSeconds);
        if (next >= 1) {
          setIsPlaying(false);
          return 1;
        }
        return next;
      });

      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, [isPlaying, config.durationSeconds, animTimeline.runs.length]);

  const handleTogglePlay = () => {
    if (animTimeline.runs.length === 0) return;
    if (progress >= 1) {
      setProgress(0);
    }
    setIsPlaying((p) => !p);
  };

  const handleRestart = () => {
    setIsPlaying(false);
    setProgress(0);
    if (mapRef.current && animTimeline.allBounds) {
      mapRef.current.fitBounds(animTimeline.allBounds, { padding: 64, maxZoom: 13, duration: 300 });
    }
  };

  return (
    <section className="animation-section" aria-labelledby="animation-heading">
      <div className="card toolbar">
        <div>
          <h2 id="animation-heading" className="section-title">
            Journey Animation Preview
          </h2>
          <p className="muted small">
            Deterministic chronological playback using the canonical schema. Gap-separated runs are
            never bridged.
          </p>
        </div>

        <div className="toolbar-group">
          <label className="field">
            <span>Visual Mode</span>
            <select
              value={config.animationStyle}
              onChange={(e) =>
                setConfig((c) => ({ ...c, animationStyle: e.target.value as AnimationStyle }))
              }
            >
              <option value="cinematic">Cinematic</option>
              <option value="minimal">Minimal</option>
            </select>
          </label>

          <label className="field">
            <span>Camera</span>
            <select
              value={config.cameraMode}
              onChange={(e) =>
                setConfig((c) => ({ ...c, cameraMode: e.target.value as CameraMode }))
              }
            >
              <option value="fit_route">Fit route</option>
              <option value="follow_route">Follow route</option>
              <option value="cinematic_transition">Cinematic transition</option>
              <option value="fixed">Fixed</option>
            </select>
          </label>

          <label className="field">
            <span>Duration</span>
            <select
              value={config.durationSeconds}
              onChange={(e) =>
                setConfig((c) => ({ ...c, durationSeconds: Number(e.target.value) }))
              }
            >
              <option value={10}>10s</option>
              <option value={20}>20s</option>
              <option value={30}>30s</option>
              <option value={60}>60s</option>
            </select>
          </label>

          <label className="checkbox-label">
            <input
              type="checkbox"
              checked={config.reducedMotion}
              onChange={(e) => setConfig((c) => ({ ...c, reducedMotion: e.target.checked }))}
            />
            Reduced motion
          </label>
        </div>
      </div>

      {animTimeline.runs.length === 0 ? (
        <div className="card empty-state">
          No drawable GPS path segments (with at least 2 points) were found in this timeline.
        </div>
      ) : (
        <div className="map-container-wrap card anim-stage">
          <div
            ref={containerRef}
            className="map-canvas"
            role="application"
            aria-label="Animated journey preview map"
          />

          <div className="anim-hud small" aria-live="off">
            <span>
              <strong>Mode:</strong> {config.animationStyle}
            </span>
            {config.showStatistics && (
              <span>
                <strong>Revealed (GPS est.):</strong> {formatKm(currentFrame.distanceRevealedMeters)}
              </span>
            )}
            {config.showDateLabels && currentFrame.activeTimestamp && (
              <span>
                <strong>Time:</strong> {currentFrame.activeTimestamp}
              </span>
            )}
          </div>

          <div className="playback-bar">
            <button type="button" className="btn btn-primary btn-sm" onClick={handleTogglePlay}>
              {isPlaying ? "Pause" : progress >= 1 ? "Replay" : "Play"}
            </button>
            <button type="button" className="btn btn-secondary btn-sm" onClick={handleRestart}>
              Restart
            </button>
            <label className="scrubber-label">
              <span className="sr-only">Playback progress</span>
              <input
                type="range"
                min={0}
                max={1}
                step={0.002}
                value={progress}
                onChange={(e) => {
                  setIsPlaying(false);
                  setProgress(Number(e.target.value));
                }}
              />
            </label>
            <span className="small muted">{Math.round(progress * 100)}%</span>
          </div>
        </div>
      )}
    </section>
  );
}
