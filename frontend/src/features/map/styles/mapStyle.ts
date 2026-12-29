import type { StyleSpecification } from "maplibre-gl";

export interface ResolvedMapStyle {
  style: string | StyleSpecification;
  isOfflineCanvas: boolean;
  attributionText: string;
}

const OFFLINE_CANVAS_STYLE: StyleSpecification = {
  version: 8,
  name: "Journey Studio Offline Canvas",
  sources: {},
  layers: [
    {
      id: "background",
      type: "background",
      paint: {
        "background-color": "#0d1321",
      },
    },
  ],
};

/**
 * Resolves the MapLibre style from environment configuration.
 * Never scrapes or hard-codes public OpenStreetMap standard tile servers.
 */
export function resolveMapStyle(): ResolvedMapStyle {
  const configuredUrl = (import.meta.env.VITE_MAP_STYLE_URL ?? "").trim();
  const configuredAttribution = (import.meta.env.VITE_MAP_ATTRIBUTION ?? "").trim();

  if (configuredUrl) {
    return {
      style: configuredUrl,
      isOfflineCanvas: false,
      attributionText: configuredAttribution || "Map tiles via configured provider",
    };
  }

  return {
    style: OFFLINE_CANVAS_STYLE,
    isOfflineCanvas: true,
    attributionText: "Offline vector canvas — configure VITE_MAP_STYLE_URL for licensed map tiles",
  };
}
