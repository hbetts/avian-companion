"use client";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import type { SpeciesSummary } from "@/lib/model";
import type { Arrangement } from "./prefs";
import { BirdArt } from "./BirdArt";

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0) / 4294967295;
}

type Pose = "perched" | "flight";
const poseFor = (s: SpeciesSummary): Pose => {
  const best = s.art.best;
  if (best && s.art[best]) return best;
  return s.art.perched ? "perched" : s.art.flight ? "flight" : "perched";
};

/* ------------------------------------------------------------- shapes */

/** Distance from the centre to the shape's edge along angle θ, for a shape of half-height 1 and half-width a. */
type Edge = (theta: number) => number;

function rectEdge(a: number): Edge {
  return (t) => Math.min(a / Math.max(1e-6, Math.abs(Math.cos(t))), 1 / Math.max(1e-6, Math.abs(Math.sin(t))));
}
function ovalEdge(a: number): Edge {
  return (t) => 1 / Math.sqrt((Math.cos(t) / a) ** 2 + Math.sin(t) ** 2);
}
/** A cumulus: a big dome, smaller puffs either side, a flatter base. Ray-marched once into a lookup table. */
function cloudEdge(a: number): Edge {
  // [x, y, r]; y grows downward, the base is cut flat
  const puffs: [number, number, number][] = [
    [0.08 * a, -0.28, 0.72],
    [-0.42 * a, -0.08, 0.56],
    [0.6 * a, 0.02, 0.5],
    [-0.82 * a, 0.24, 0.36],
    [0.9 * a, 0.28, 0.32],
    [-0.3 * a, 0.3, 0.42],
    [0.3 * a, 0.3, 0.42],
  ];
  const inside = (x: number, y: number) => y <= 0.6 && puffs.some(([cx, cy, r]) => (x - cx) ** 2 + (y - cy) ** 2 <= r * r);
  const N = 360;
  const table = new Float64Array(N);
  for (let i = 0; i < N; i++) {
    const t = (i / N) * Math.PI * 2;
    let r = 0;
    while (r < 4 && inside(Math.cos(t) * r, Math.sin(t) * r)) r += 0.01;
    table[i] = Math.max(0.2, r);
  }
  return (t) => {
    const u = ((t / (Math.PI * 2)) % 1 + 1) % 1;
    return table[Math.round(u * N) % N];
  };
}

const SHAPE_ASPECT: Record<Arrangement, number> = { rect: 1.55, oval: 1.45, cloud: 1.5 };

/* ------------------------------------------------------------- packing */

export type Tile = SpeciesSummary & { x: number; y: number; w: number; h: number; pose: Pose; d: number; z: number };

const CELL = 4; // packing grid, layout units
const GAP = 4; // clear space between neighbouring birds, layout units
const BASE = 64; // typical bird size, layout units

/**
 * Lays the birds out like stickers on a page: the biggest first, near the
 * middle, then each one in the free spot closest to the centre of the chosen
 * shape. Pictures are cropped to the bird, and no two pictures' boxes overlap. Positions are ranked by how far out they sit relative to the shape's
 * own edge, so the pile grows as a scaled copy of the rectangle, oval or cloud.
 */
export function pack(species: SpeciesSummary[], arrangement: Arrangement, trueSize: boolean, aspect: number): { tiles: Tile[]; w: number; h: number } {
  if (!species.length) return { tiles: [], w: 0, h: 0 };
  const masses = species.map((s) => s.mass).filter((m): m is number => !!m).sort((a, b) => a - b);
  const medMass = masses[Math.floor(masses.length / 2)] ?? 30;

  // linear size: cube root of body mass (true size) or a gentle curve of calls
  let sized = species.map((s) => {
    const L = trueSize ? Math.cbrt(s.mass ?? medMass) : Math.pow(Math.max(1, s.n), 0.3);
    const pose = poseFor(s);
    const dims = s.art[pose] ?? s.art.perched ?? s.art.flight;
    const ar = dims ? dims.w / dims.h : 1.15;
    return { s, L, ar, pose, r: hash(s.slug) };
  });
  const Lmax = Math.max(...sized.map((t) => t.L));
  sized = sized.map((t) => ({ ...t, L: Math.max(t.L, Lmax / 7) }));
  const geo = Math.exp(sized.reduce((a, t) => a + Math.log(t.L), 0) / sized.length);
  const k = BASE / geo;
  const boxes = sized
    .map((t) => {
      const L = t.L * k;
      return { ...t, bw: L * Math.sqrt(t.ar), bh: L / Math.sqrt(t.ar) };
    })
    .sort((a, b) => b.L - a.L || a.r - b.r);

  const edge = arrangement === "rect" ? rectEdge(aspect) : arrangement === "oval" ? ovalEdge(aspect) : cloudEdge(aspect);
  // each bird reserves its whole picture plus a gap, rounded up, so no two ever touch
  const foot = boxes.map((b) => ({ fw: Math.ceil((b.bw + GAP) / CELL), fh: Math.ceil((b.bh + GAP) / CELL) }));
  const need = foot.reduce((a, f) => a + f.fw * f.fh, 0);
  // area of the shape at scale 1, in cells: ½∮R²dθ
  let shapeArea = 0;
  for (let i = 0; i < 180; i++) shapeArea += 0.5 * edge((i / 180) * Math.PI * 2) ** 2 * ((Math.PI * 2) / 180);

  for (let grow = 1.5; grow < 6; grow *= 1.3) {
    const scale = Math.sqrt((need * grow) / shapeArea); // half-height of the shape, cells
    const gw = Math.ceil(scale * aspect * 2.6) + 40;
    const gh = Math.ceil(scale * 2.6) + 40;
    const ox = gw / 2, oy = gh / 2;
    // candidate centres, nearest the middle (in shape terms) first; a little jitter keeps rings from showing
    const cands: { i: number; d: number }[] = [];
    for (let y = 0; y < gh; y++) {
      for (let x = 0; x < gw; x++) {
        const dx = x - ox, dy = y - oy;
        const d = Math.hypot(dx, dy) / (edge(Math.atan2(dy, dx)) * scale);
        if (d < 1.25) cands.push({ i: y * gw + x, d: d + hash(`${x},${y}`) * 0.035 });
      }
    }
    cands.sort((a, b) => a.d - b.d);
    const occ = new Uint8Array(gw * gh);
    const fits = (x0: number, y0: number, fw: number, fh: number) => {
      if (x0 < 0 || y0 < 0 || x0 + fw > gw || y0 + fh > gh) return false;
      for (let y = y0; y < y0 + fh; y++) for (let x = x0; x < x0 + fw; x++) if (occ[y * gw + x]) return false;
      return true;
    };
    const placed: Tile[] = [];
    let start = 0;
    let ok = true;
    for (let b = 0; b < boxes.length; b++) {
      const { fw, fh } = foot[b];
      while (start < cands.length && occ[cands[start].i]) start++;
      let spot = -1;
      for (let c = start; c < cands.length; c++) {
        const ci = cands[c].i;
        if (occ[ci]) continue;
        const cx = ci % gw, cy = (ci - cx) / gw;
        if (fits(cx - (fw >> 1), cy - (fh >> 1), fw, fh)) {
          spot = c;
          break;
        }
      }
      if (spot < 0) {
        ok = false;
        break;
      }
      const ci = cands[spot].i;
      const cx = ci % gw, cy = (ci - cx) / gw;
      for (let y = cy - (fh >> 1); y < cy - (fh >> 1) + fh; y++) for (let x = cx - (fw >> 1); x < cx - (fw >> 1) + fw; x++) occ[y * gw + x] = 1;
      const bx = boxes[b];
      placed.push({
        ...bx.s,
        pose: bx.pose,
        w: bx.bw,
        h: bx.bh,
        // centred in the cells it reserved
        x: (cx - (fw >> 1)) * CELL + (fw * CELL - bx.bw) / 2,
        y: (cy - (fh >> 1)) * CELL + (fh * CELL - bx.bh) / 2,
        d: cands[spot].d,
        z: b,
      });
    }
    if (!ok) continue;
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const t of placed) {
      minX = Math.min(minX, t.x);
      minY = Math.min(minY, t.y);
      maxX = Math.max(maxX, t.x + t.w);
      maxY = Math.max(maxY, t.y + t.h);
    }
    for (const t of placed) {
      t.x -= minX;
      t.y -= minY;
    }
    return { tiles: placed, w: maxX - minX, h: maxY - minY };
  }
  return { tiles: [], w: 0, h: 0 };
}

/* ------------------------------------------------------------ component */

export function Collage({
  species,
  arrangement,
  trueSize,
  sciNames,
  onSelect,
  selected,
}: {
  species: SpeciesSummary[];
  arrangement: Arrangement;
  trueSize: boolean;
  sciNames: boolean;
  onSelect: (slug: string, rect: DOMRect) => void;
  selected: string | null;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(0);
  const reduced = useReducedMotion();

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => setW(el.clientWidth);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const aspect = W && W < 640 ? 0.95 : SHAPE_ASPECT[arrangement];
  const layout = useMemo(() => pack(species, arrangement, trueSize, aspect), [species, arrangement, trueSize, aspect]);

  // fit the width; never blow a handful of birds up past a comfortable size
  const pad = 8;
  const s = layout.w ? Math.min((W - pad * 2) / layout.w, W < 640 ? 1.25 : 1.9) : 1;
  const H = layout.h * s;
  const left = (W - layout.w * s) / 2;
  const dMax = layout.tiles.reduce((m, t) => Math.max(m, t.d), 0);
  const fadeEdge = layout.tiles.length > 40;
  const spring = reduced ? { duration: 0.15 } : { type: "spring" as const, bounce: 0, duration: 0.55 };

  // Small birds are small targets on a phone. A tap that lands between birds
  // picks the nearest one within reach, so nobody has to aim at a 20px sunbird.
  const REACH = 30;
  const tapNear = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.target !== e.currentTarget) return; // a bird was hit directly
    const box = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - box.left, py = e.clientY - box.top;
    let best: string | null = null, bestD = REACH;
    for (const t of layout.tiles) {
      // distance from the tap to the bird's box (0 inside it)
      const x0 = left + t.x * s, y0 = pad + t.y * s, x1 = x0 + t.w * s, y1 = y0 + t.h * s;
      const d = Math.hypot(Math.max(x0 - px, 0, px - x1), Math.max(y0 - py, 0, py - y1));
      if (d < bestD) {
        best = t.slug;
        bestD = d;
      }
    }
    const btn = best ? e.currentTarget.querySelector<HTMLElement>(`[data-slug="${best}"]`) : null;
    if (best && btn) onSelect(best, btn.getBoundingClientRect());
  };

  return (
    // isolate: the birds' z-indexes (up to 600 on hover) only order them among themselves,
    // so the header, toolbar panels and bird card always stay on top of the collage.
    // overflow-x clip: a name label under a bird at the edge must never widen the page.
    <div
      ref={ref}
      onClick={tapNear}
      className="relative isolate w-full overflow-x-clip"
      style={{ height: W ? H + pad * 2 : 360, transition: reduced ? undefined : "height 400ms cubic-bezier(.16,1,.3,1)", touchAction: "manipulation" }}
    >
      <AnimatePresence initial={false}>
        {W > 0 &&
          layout.tiles.map((t, i) => {
            const u = dMax ? t.d / dMax : 0;
            const fade = fadeEdge ? 1 - 0.55 * Math.min(1, Math.max(0, (u - 0.8) / 0.2)) ** 1.5 : 1;
            const name = sciNames ? t.sci : t.com;
            // keep the name label inside the collage: birds near an edge hang it inwards
            const cx = left + (t.x + t.w / 2) * s;
            const labelSide = cx < 90 ? "left-0" : cx > W - 90 ? "right-0" : "left-1/2 -translate-x-1/2";
            // on hover every bird grows by about 16px, so a sunbird pops as clearly as a stork
            const lift = 1 + Math.min(0.35, Math.max(0.07, 16 / (Math.max(t.w, t.h) * s)));
            return (
              <motion.button
                key={t.slug}
                data-slug={t.slug}
                type="button"
                aria-label={`${t.com}, heard ${t.n} ${t.n === 1 ? "time" : "times"}`}
                onClick={(e) => onSelect(t.slug, e.currentTarget.getBoundingClientRect())}
                initial={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.6, x: left + t.x * s, y: pad + t.y * s, width: t.w * s, height: t.h * s }}
                animate={{ opacity: fade, scale: 1, x: left + t.x * s, y: pad + t.y * s, width: t.w * s, height: t.h * s }}
                exit={reduced ? { opacity: 0, transition: { duration: 0.12 } } : { opacity: 0, scale: 0.6, transition: { type: "spring", bounce: 0, duration: 0.3 } }}
                transition={{ ...spring, opacity: { duration: 0.25 }, delay: reduced ? 0 : Math.min(0.35, i * 0.006) }}
                whileHover={{ opacity: 1, transition: { duration: 0.15 } }}
                whileTap={{ scale: 0.95 }}
                className="group absolute left-0 top-0 select-none hover:!z-[600] focus-visible:!z-[600]"
                style={{ zIndex: selected === t.slug ? 500 : 1 + (layout.tiles.length - t.z), "--lift": lift.toFixed(3) } as React.CSSProperties}
              >
                <BirdArt species={t} pose={t.pose} eager={i < 80} />
                <span
                  className={`pointer-events-none absolute top-full ${labelSide} mt-1 whitespace-nowrap rounded-md px-2 py-0.5 text-[12px] font-medium opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity duration-150`}
                  style={{ background: "var(--ink)", color: "var(--paper)", fontStyle: sciNames ? "italic" : undefined }}
                >
                  {name}
                </span>
              </motion.button>
            );
          })}
      </AnimatePresence>
    </div>
  );
}
