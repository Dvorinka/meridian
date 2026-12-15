import { useEffect, useRef } from "react";
import { isLand } from "../lib/land";
import { CITY_LIGHTS, midnightLng, subsolarPoint } from "../lib/sun";

const D = Math.PI / 180;
const ROW_STEP = 2;
const LATS = Array.from({ length: Math.floor(176 / ROW_STEP) + 1 }, (_, k) => -88 + k * ROW_STEP);
const COLS = 360;
// Precomputed trig and land flags for every scan sample (row x 1-degree column).
const rowCos = LATS.map((l) => Math.cos(l * D));
const rowSin = LATS.map((l) => Math.sin(l * D));
const colCos = Array.from({ length: COLS }, (_, c) => Math.cos((c - 180) * D));
const colSin = Array.from({ length: COLS }, (_, c) => Math.sin((c - 180) * D));
const LAND = LATS.map((lat) => Array.from({ length: COLS }, (_, c) => isLand(lat, c - 180 + 0.5)));

type Bucket = 0 | 1 | 2 | 3 | 4; // water-day, water-night, land-day, land-night, dusk
interface Palette { ocean: string; water: string; land: string; night: string; signal: string; ink: string; muted: string; rim: string; dark: boolean }

function readPalette(el: Element, dark: boolean): Palette {
  const s = getComputedStyle(el);
  const v = (n: string) => s.getPropertyValue(n).trim();
  return { ocean: v("--globe-ocean"), water: v("--globe-water"), land: v("--globe-land"), night: v("--globe-night"), signal: v("--signal"), ink: v("--ink"), muted: v("--muted"), rim: v("--globe-rim"), dark };
}

/** Scan-line Earth with the real terminator, city lights on the night side, Greenwich and the midnight meridian.
 *  Drag to turn it. Pure canvas, no map library, so the homepage stays light. */
export default function Globe({ dark, className, label }: { dark: boolean; className?: string; label: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const paletteRef = useRef<Palette | null>(null);
  const dirty = useRef(true);

  useEffect(() => {
    if (ref.current) { paletteRef.current = readPalette(ref.current, dark); dirty.current = true; }
  }, [dark]);

  useEffect(() => {
    const canvas = ref.current; if (!canvas) return;
    const ctx = canvas.getContext("2d"); if (!ctx) return;
    paletteRef.current ??= readPalette(canvas, dark);
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

    const view = { lng: -new Date().getTimezoneOffset() / 4 - 25, lat: 22, vel: 0, drag: false, idleAt: 0 };
    let sun = subsolarPoint(); let mid = midnightLng(); let sunDot: Float32Array = new Float32Array(LATS.length * COLS);
    const computeSun = () => {
      sun = subsolarPoint(); mid = midnightLng();
      const sx = Math.cos(sun.lat * D) * Math.cos(sun.lng * D), sy = Math.cos(sun.lat * D) * Math.sin(sun.lng * D), sz = Math.sin(sun.lat * D);
      const arr = new Float32Array(LATS.length * COLS);
      for (let r = 0; r < LATS.length; r++) for (let c = 0; c < COLS; c++)
        arr[r * COLS + c] = rowCos[r] * colCos[c] * sx + rowCos[r] * colSin[c] * sy + rowSin[r] * sz;
      sunDot = arr; dirty.current = true;
    };
    computeSun();
    const sunTimer = window.setInterval(computeSun, 30_000);

    let w = 0, h = 0, dpr = 1;
    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      dpr = Math.min(2, window.devicePixelRatio || 1);
      w = rect.width; h = rect.height;
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
      dirty.current = true;
    };
    resize();
    const ro = new ResizeObserver(resize); ro.observe(canvas);

    const draw = () => {
      const p = paletteRef.current!; const R = Math.min(w, h) / 2 - 6; if (R <= 0) return;
      const cx = w / 2, cy = h / 2;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      if (p.dark) {
        const g = ctx.createRadialGradient(cx, cy, R * 0.96, cx, cy, R * 1.1);
        g.addColorStop(0, "rgba(111,195,255,0.16)"); g.addColorStop(1, "rgba(111,195,255,0)");
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, R * 1.1, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = p.ocean; ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.fill();

      const c0 = Math.cos(view.lng * D), s0 = Math.sin(view.lng * D), cp = Math.cos(view.lat * D), sp = Math.sin(view.lat * D);
      const paths: Path2D[] = [new Path2D(), new Path2D(), new Path2D(), new Path2D(), new Path2D()];
      for (let r = 0; r < LATS.length; r++) {
        const cf = rowCos[r], sf = rowSin[r];
        let open: Bucket | -1 = -1;
        for (let c = 0; c <= COLS; c++) {
          const cc = c % COLS;
          const cosd = colCos[cc] * c0 + colSin[cc] * s0, sind = colSin[cc] * c0 - colCos[cc] * s0;
          const z = sp * sf + cp * cf * cosd;
          if (z <= 0.02) { open = -1; continue; }
          const x = cx + R * cf * sind, y = cy - R * (cp * sf - sp * cf * cosd);
          const d = sunDot[r * COLS + cc];
          const land = LAND[r][cc];
          const b: Bucket = d > -0.035 && d < 0.025 ? 4 : land ? (d > 0 ? 2 : 3) : d > 0 ? 0 : 1;
          if (b !== open) { if (open !== -1) paths[open].lineTo(x, y); paths[b].moveTo(x, y); open = b; }
          else paths[b].lineTo(x, y);
        }
      }
      const lw = Math.max(1.1, R / 190);
      ctx.lineCap = "round";
      const stroke = (path: Path2D, color: string, width: number, alpha = 1) => { ctx.globalAlpha = alpha; ctx.strokeStyle = color; ctx.lineWidth = width; ctx.stroke(path); };
      stroke(paths[0], p.water, lw * 1.2, 1);
      stroke(paths[1], p.water, lw * 1.2, 0.55);
      stroke(paths[3], p.night, lw * 1.5);
      stroke(paths[2], p.land, lw * 1.5, 0.92);
      stroke(paths[4], p.signal, lw * 1.5, 0.7);
      ctx.globalAlpha = 1;

      // City lights on the night side.
      const sx = Math.cos(sun.lat * D) * Math.cos(sun.lng * D), sy = Math.cos(sun.lat * D) * Math.sin(sun.lng * D), sz = Math.sin(sun.lat * D);
      ctx.fillStyle = p.signal;
      for (const [la, lo, wt] of CITY_LIGHTS) {
        const cf = Math.cos(la * D), sf = Math.sin(la * D), cl = Math.cos(lo * D), sl = Math.sin(lo * D);
        if (cf * cl * sx + cf * sl * sy + sf * sz > -0.05) continue;
        const cosd = cl * c0 + sl * s0, sind = sl * c0 - cl * s0;
        const z = sp * sf + cp * cf * cosd; if (z <= 0.05) continue;
        const x = cx + R * cf * sind, y = cy - R * (cp * sf - sp * cf * cosd);
        const rad = (0.8 + wt * 1.8) * (R / 260);
        ctx.globalAlpha = 0.22; ctx.beginPath(); ctx.arc(x, y, rad * 2.6, 0, Math.PI * 2); ctx.fill();
        ctx.globalAlpha = 0.95; ctx.beginPath(); ctx.arc(x, y, rad, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = 1;

      // Meridians: Greenwich (where the day changes) and the midnight line travelling toward it.
      const meridian = (lng: number, color: string, width: number, dash: number[], text: string) => {
        const cl = Math.cos(lng * D), sl = Math.sin(lng * D);
        const cosd = cl * c0 + sl * s0, sind = sl * c0 - cl * s0;
        ctx.beginPath(); let pen = false; let labelAt: [number, number] | null = null;
        for (let la = -84; la <= 84; la += 2) {
          const cf = Math.cos(la * D), sf = Math.sin(la * D);
          const z = sp * sf + cp * cf * cosd;
          if (z <= 0) { pen = false; continue; }
          const x = cx + R * cf * sind, y = cy - R * (cp * sf - sp * cf * cosd);
          if (pen) ctx.lineTo(x, y); else ctx.moveTo(x, y);
          pen = true;
          if (la === 50 && z > 0.2) labelAt = [x, y];
        }
        ctx.setLineDash(dash); ctx.strokeStyle = color; ctx.lineWidth = width; ctx.stroke(); ctx.setLineDash([]);
        if (labelAt) {
          ctx.font = `500 ${Math.max(11, R / 30)}px "Geologica Variable", system-ui, sans-serif`;
          ctx.lineWidth = 4; ctx.lineJoin = "round"; ctx.strokeStyle = p.ocean; ctx.strokeText(text, labelAt[0] + 7, labelAt[1]);
          ctx.fillStyle = color; ctx.fillText(text, labelAt[0] + 7, labelAt[1]);
        }
      };
      meridian(mid, p.ink, 1.2, [3, 4], "Midnight");
      meridian(0, p.signal, 1.8, [], "Greenwich");
      ctx.strokeStyle = p.rim; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.stroke();
    };

    let raf = 0, last = performance.now(), visible = true;
    const loop = (now: number) => {
      const dt = Math.min(64, now - last) / 1000; last = now;
      if (!view.drag) {
        if (Math.abs(view.vel) > 0.01) { view.lng -= view.vel; view.vel *= 0.93; dirty.current = true; }
        else if (!reduce && now - view.idleAt > 2500) { view.lng -= 3 * dt; dirty.current = true; }
      }
      if (dirty.current && visible) { draw(); dirty.current = false; }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) dirty.current = true; });
    io.observe(canvas);

    let px = 0, py = 0;
    const R = () => Math.max(60, Math.min(w, h) / 2);
    const down = (e: PointerEvent) => { view.drag = true; view.vel = 0; px = e.clientX; py = e.clientY; canvas.setPointerCapture(e.pointerId); };
    const move = (e: PointerEvent) => {
      if (!view.drag) return;
      const dx = e.clientX - px, dy = e.clientY - py; px = e.clientX; py = e.clientY;
      const dl = (dx / R()) / D;
      view.lng -= dl; view.vel = dl; view.lat = Math.max(-70, Math.min(70, view.lat + (dy / R()) / D));
      dirty.current = true;
    };
    const up = () => { view.drag = false; view.idleAt = performance.now(); };
    const key = (e: KeyboardEvent) => {
      const step = { ArrowLeft: [10, 0], ArrowRight: [-10, 0], ArrowUp: [0, -8], ArrowDown: [0, 8] }[e.key];
      if (!step) return;
      e.preventDefault(); view.lng += step[0]; view.lat = Math.max(-70, Math.min(70, view.lat + step[1])); view.idleAt = performance.now(); dirty.current = true;
    };
    canvas.addEventListener("pointerdown", down); canvas.addEventListener("pointermove", move);
    canvas.addEventListener("pointerup", up); canvas.addEventListener("pointercancel", up); canvas.addEventListener("keydown", key);
    return () => {
      cancelAnimationFrame(raf); clearInterval(sunTimer); ro.disconnect(); io.disconnect();
      canvas.removeEventListener("pointerdown", down); canvas.removeEventListener("pointermove", move);
      canvas.removeEventListener("pointerup", up); canvas.removeEventListener("pointercancel", up); canvas.removeEventListener("keydown", key);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return <canvas ref={ref} className={className} role="img" aria-label={label} tabIndex={0} style={{ touchAction: "pan-y", cursor: "grab" }} data-testid="globe" />;
}
