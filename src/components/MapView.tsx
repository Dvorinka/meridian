import { useEffect, useRef } from "react";
import maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import type { LatLng, ViewKind } from "../engine/types";
import { useDark } from "./ui";

export interface MapPin { at: LatLng; id: string; kind: "guess" | "true" | "pick" }
/** Clue views plus "guess": the labelled world map players pin on. */
export type MapKind = ViewKind | "guess";

const ESRI = "https://server.arcgisonline.com/ArcGIS/rest/services";
const CANVAS_ATTR = "Esri, HERE, Garmin, © OpenStreetMap contributors";

function styleFor(kind: MapKind, dark: boolean): maplibregl.StyleSpecification {
  const raster = (id: string, tiles: string[], attribution: string, opts: { maxzoom?: number; bg?: string; labels?: string; opacity?: number } = {}): maplibregl.StyleSpecification => ({
    version: 8, name: id,
    sources: {
      [id]: { type: "raster", tiles, tileSize: 256, maxzoom: opts.maxzoom ?? 19, attribution },
      ...(opts.labels ? { labels: { type: "raster" as const, tiles: [opts.labels], tileSize: 256, maxzoom: 16 } } : {}),
    },
    layers: [
      { id: "bg", type: "background", paint: { "background-color": opts.bg ?? "#0a1626" } },
      { id, type: "raster", source: id, paint: opts.opacity ? { "raster-opacity": opts.opacity } : {} },
      ...(opts.labels ? [{ id: "labels", type: "raster" as const, source: "labels" }] : []),
    ],
  });
  if (kind === "night") return raster("night", ["https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/VIIRS_CityLights_2012/default/2012-01-01/GoogleMapsCompatible_Level8/{z}/{x}/{y}.jpg"], "NASA GIBS VIIRS City Lights 2012", { maxzoom: 8, bg: "#04060a" });
  // Street geometry without place names: the clue is the road network, not a label.
  if (kind === "street") return raster("street", [`${ESRI}/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}`], CANVAS_ATTR, { maxzoom: 16, bg: "#e6e6e6" });
  if (kind === "guess") {
    const tone = dark ? "Dark" : "Light";
    return raster("guess", [`${ESRI}/Canvas/World_${tone}_Gray_Base/MapServer/tile/{z}/{y}/{x}`], CANVAS_ATTR, { maxzoom: 16, bg: dark ? "#0e2038" : "#e3e3e3", opacity: dark ? 0.72 : undefined, labels: `${ESRI}/Canvas/World_${tone}_Gray_Reference/MapServer/tile/{z}/{y}/{x}` });
  }
  return raster("sat", [`${ESRI}/World_Imagery/MapServer/tile/{z}/{y}/{x}`], "Esri World Imagery", { bg: "#0a1626" });
}

export const VIEW_ZOOM: Record<ViewKind, number> = { satellite: 11, night: 5, street: 12 };
export const VIEW_LABEL: Record<ViewKind, string> = { satellite: "Satellite", night: "Night lights", street: "Streets" };

/** Great-circle path, longitudes unwrapped so the line never jumps across the map. */
function geodesic(a: LatLng, b: LatLng, n = 96): [number, number][] {
  const D = Math.PI / 180;
  const v = (p: LatLng) => [Math.cos(p.lat * D) * Math.cos(p.lng * D), Math.cos(p.lat * D) * Math.sin(p.lng * D), Math.sin(p.lat * D)];
  const [p, q] = [v(a), v(b)];
  const w = Math.acos(Math.min(1, Math.max(-1, p[0] * q[0] + p[1] * q[1] + p[2] * q[2])));
  const out: [number, number][] = [];
  for (let k = 0; k <= n; k++) {
    const t = k / n;
    const s = w < 1e-6 ? [1 - t, t] : [Math.sin((1 - t) * w) / Math.sin(w), Math.sin(t * w) / Math.sin(w)];
    const x = s[0] * p[0] + s[1] * q[0], y = s[0] * p[1] + s[1] * q[1], z = s[0] * p[2] + s[1] * q[2];
    let lng = Math.atan2(y, x) / D;
    const lat = Math.atan2(z, Math.hypot(x, y)) / D;
    if (out.length) { const prev = out[out.length - 1][0]; while (lng - prev > 180) lng -= 360; while (lng - prev < -180) lng += 360; }
    out.push([lng, lat]);
  }
  return out;
}

interface Props {
  view: MapKind;
  center: LatLng;
  zoom: number;
  pins?: MapPin[];
  arc?: [LatLng, LatLng] | null;
  interactivePin?: boolean;
  onPin?: (at: LatLng) => void;
  className?: string;
  testId?: string;
  label?: string;
  /** Clue maps stop zooming out a little below their start, so a clue cannot be solved by zooming out to a continent. */
  minZoom?: number;
  /** Extra room at the bottom when framing the reveal, for a card that overlaps the map. */
  padBottom?: number;
}

const PIN_COLOR: Record<MapPin["kind"], string> = { guess: "var(--signal)", true: "var(--good)", pick: "var(--mode)" };

/** MapLibre wrapper. Map is rebuilt when the view or theme changes; pins and the reveal arc update in place.
 *  shortcut: rebuild on style change, upgrade to setStyle if profiling shows churn. */
export default function MapView({ view, center, zoom, pins = [], arc, interactivePin, onPin, className, testId, label, minZoom = 0.6, padBottom = 90 }: Props) {
  const dark = useDark();
  const ref = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markersRef = useRef<maplibregl.Marker[]>([]);
  const onPinRef = useRef(onPin); onPinRef.current = onPin;

  useEffect(() => {
    if (!ref.current) return;
    const map = new maplibregl.Map({
      container: ref.current, style: styleFor(view, dark), center: [center.lng, center.lat], zoom,
      attributionControl: { compact: true }, maxZoom: view === "night" ? 8 : view === "satellite" ? 18 : 16, minZoom,
      renderWorldCopies: view === "guess", dragRotate: false, pitchWithRotate: false, touchPitch: false,
    });
    map.touchZoomRotate.disableRotation();
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");
    if (interactivePin) map.on("click", (e) => onPinRef.current?.({ lat: e.lngLat.lat, lng: ((e.lngLat.lng + 540) % 360) - 180 }));
    map.getCanvas().style.cursor = interactivePin ? "crosshair" : "";
    mapRef.current = map;
    const ro = new ResizeObserver(() => map.resize()); ro.observe(ref.current);
    return () => { ro.disconnect(); map.remove(); mapRef.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, dark]);

  useEffect(() => {
    const map = mapRef.current; if (!map) return;
    if (interactivePin) map.getCanvas().style.cursor = "crosshair";
    markersRef.current.forEach((m) => m.remove()); markersRef.current = [];
    for (const p of pins) {
      const el = document.createElement("div");
      el.className = "mk"; el.dataset.kind = p.kind; el.style.setProperty("--pin", PIN_COLOR[p.kind]);
      markersRef.current.push(new maplibregl.Marker({ element: el }).setLngLat([p.at.lng, p.at.lat]).addTo(map));
    }
  }, [pins, view, dark, interactivePin]);

  useEffect(() => {
    const map = mapRef.current; if (!map) return;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0;
    const apply = () => {
      const src = map.getSource("arc") as maplibregl.GeoJSONSource | undefined;
      if (!arc) { src?.setData({ type: "FeatureCollection", features: [] }); return; }
      const line = geodesic(arc[0], arc[1]);
      const signal = getComputedStyle(document.documentElement).getPropertyValue("--signal").trim() || "#ffb347";
      if (!src) {
        map.addSource("arc", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
        map.addLayer({ id: "arc-case", type: "line", source: "arc", layout: { "line-cap": "round" }, paint: { "line-color": "#06101c", "line-width": 5, "line-opacity": 0.45 } });
        map.addLayer({ id: "arc", type: "line", source: "arc", layout: { "line-cap": "round" }, paint: { "line-color": signal, "line-width": 2.4 } });
      }
      const b = line.reduce((bb, c) => bb.extend(c as [number, number]), new maplibregl.LngLatBounds(line[0], line[0]));
      map.fitBounds(b, { padding: { top: 70, bottom: padBottom, left: 60, right: 60 }, maxZoom: 7, duration: reduce ? 0 : 1100 });
      const start = performance.now();
      const step = (now: number) => {
        const t = reduce ? 1 : Math.min(1, (now - start - 350) / 900);
        const k = Math.max(2, Math.ceil((1 - Math.pow(1 - Math.max(0, t), 3)) * line.length));
        (map.getSource("arc") as maplibregl.GeoJSONSource).setData({ type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: line.slice(0, k) } });
        if (t < 1) raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
    };
    if (map.isStyleLoaded()) apply(); else map.once("load", apply);
    return () => cancelAnimationFrame(raf);
  }, [arc, view, dark]); // eslint-disable-line react-hooks/exhaustive-deps

  // Inline position wins over maplibre's own `.maplibregl-map { position: relative }`; parents give the size.
  return <div ref={ref} className={className} data-testid={testId} aria-label={label} role={label ? "region" : undefined} style={{ position: "absolute", inset: 0 }} />;
}
