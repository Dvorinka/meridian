import { useEffect, useRef } from "react";
import maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import type { LatLng, ViewKind } from "../engine/types";

export interface MapPin { at: LatLng; color: string; id: string }

function styleFor(view: ViewKind): maplibregl.StyleSpecification {
  if (view === "night") return {
    version: 8, name: "night",
    sources: { night: { type: "raster", tiles: ["https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/VIIRS_CityLights_2012/default/2012-01-01/GoogleMapsCompatible_Level8/{z}/{x}/{y}.jpg"], tileSize: 256, maxzoom: 8, attribution: "NASA GIBS VIIRS City Lights 2012" } },
    layers: [
      { id: "bg", type: "background", paint: { "background-color": "#04060a" } },
      { id: "night", type: "raster", source: "night", paint: { "raster-opacity": 0.95 } },
    ],
  };
  if (view === "street") return {
    version: 8, name: "street",
    sources: { osm: { type: "raster", tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"], tileSize: 256, attribution: "© OpenStreetMap contributors" } },
    layers: [{ id: "osm", type: "raster", source: "osm" }],
  };
  return {
    version: 8, name: "satellite",
    sources: { sat: { type: "raster", tiles: ["https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"], tileSize: 256, attribution: "Esri World Imagery" } },
    layers: [{ id: "sat", type: "raster", source: "sat" }],
  };
}

export const VIEW_ZOOM: Record<ViewKind, number> = { satellite: 11, night: 5, street: 12 };
export const VIEW_LABEL: Record<ViewKind, string> = { satellite: "Satellite", night: "Night lights", street: "Streets" };

interface Props {
  view: ViewKind;
  center: LatLng;
  zoom: number;
  pins?: MapPin[];
  line?: [LatLng, LatLng] | null;
  interactivePin?: boolean;
  onPin?: (at: LatLng) => void;
  className?: string;
  testId?: string;
}

/** MapLibre wrapper. ponytail: recreate map on view change - simplest correct, upgrade to style swap if profiling shows churn. */
export default function MapView({ view, center, zoom, pins = [], line, interactivePin, onPin, className, testId }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markersRef = useRef<maplibregl.Marker[]>([]);
  const onPinRef = useRef(onPin); onPinRef.current = onPin;

  useEffect(() => {
    if (!ref.current) return;
    const map = new maplibregl.Map({
      container: ref.current,
      style: styleFor(view),
      center: [center.lng, center.lat],
      zoom,
      attributionControl: { compact: true },
      maxZoom: view === "night" ? 8 : 18,
      minZoom: 1,
    });
    map.addControl(new maplibregl.NavigationControl({ visualizePitch: false }), "top-right");
    if (interactivePin) map.on("click", (e) => onPinRef.current?.({ lat: e.lngLat.lat, lng: e.lngLat.lng }));
    mapRef.current = map;
    return () => { map.remove(); mapRef.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view]);

  useEffect(() => {
    const map = mapRef.current; if (!map) return;
    markersRef.current.forEach((m) => m.remove()); markersRef.current = [];
    for (const p of pins) {
      const el = document.createElement("div");
      el.className = "meridian-pin"; el.style.background = p.color;
      markersRef.current.push(new maplibregl.Marker({ element: el }).setLngLat([p.at.lng, p.at.lat]).addTo(map));
    }
    if (line) {
      const b = new maplibregl.LngLatBounds([line[0].lng, line[0].lat], [line[1].lng, line[1].lat]);
      map.fitBounds(b, { padding: 48, maxZoom: 6, duration: 0 });
    }
    const src = "reveal-line";
    const existing = map.getSource(src) as maplibregl.GeoJSONSource | undefined;
    const data = line ? { type: "Feature" as const, geometry: { type: "LineString" as const, coordinates: line.map((p) => [p.lng, p.lat]) }, properties: {} } : null;
    if (existing) existing.setData(data ?? { type: "FeatureCollection", features: [] });
    else if (data) {
      map.on("load", () => {
        if (!map.getSource(src)) map.addSource(src, { type: "geojson", data });
        if (!map.getLayer(src)) map.addLayer({ id: src, type: "line", source: src, paint: { "line-color": "#ffffff", "line-width": 2, "line-dasharray": [2, 1.5] } });
      });
    }
  }, [pins, line, view]);

  return <div ref={ref} className={className} data-testid={testId} style={{ minHeight: 280 }} />;
}
