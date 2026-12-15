import sharp, { type Sharp } from "sharp";
import { CROP, FOCUS, H, LAKES, OTHER, W } from "@/lib/eastAfricaMap";
import rangeNames from "@/data/range-names.json";

export const runtime = "nodejs";

/*
 * A bird's range on the East Africa map, drawn the way a field guide does: one
 * green area over the land. It comes from GBIF's records rather than an expert's
 * drawing: every spot with a record counts as a small dot, then the dots are
 * smoothed into an area (lone records far from the rest drop out) and trimmed
 * to the land. Returns a transparent PNG the size of the map, or 204 when the
 * bird has no records in East Africa. The CDN keeps each one for a month.
 *
 * Tiles: GBIF EPSG:4326 density tiles, zoom 4, x 18..19 and y 7..9, the same
 * pixel grid as src/lib/eastAfricaMap.ts (scripts/east_africa_map.py).
 *
 * Renamed birds: GBIF files records sent in under a recent name (Tachyspiza
 * badia, the Shikra) by genus only, so the species' own tiles miss them, and a
 * retired name's key has few records of its own. src/data/range-names.json
 * (scripts/range_names.py) lists the keys to draw for those birds and the
 * records to add as dots.
 */
const Z = 4, X0 = 18, X1 = 19, Y0 = 7, Y1 = 9, TILE = 512;
const GREEN = [0x6f, 0xae, 0x3f];
const SIGMA = 10; // smoothing, in map pixels (~45 per degree)
const T0 = 0.075, T1 = 0.1; // smoothed presence at which the green starts / is solid

/** Keys to draw in place of the bird's own, and dots to add (pixel n % COLUMNS, n / COLUMNS of the mosaic). */
const RENAMED: Record<string, { keys: number[]; dots?: number[] }> = rangeNames;
const COLUMNS = TILE * (X1 - X0 + 1);

const tileUrl = (x: number, y: number, key: string | number) =>
  `https://api.gbif.org/v2/map/occurrence/density/${Z}/${x}/${y}@1x.png?srs=EPSG:4326&taxonKey=${key}&bin=square&squareSize=8&style=classic.poly`;

async function tile(x: number, y: number, key: string | number): Promise<Buffer | null> {
  const res = await fetch(tileUrl(x, y, key), { signal: AbortSignal.timeout(15_000) });
  if (res.status === 204 || res.status === 404) return null; // no records in this tile
  if (!res.ok) throw new Error(`GBIF ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  return buf.length ? buf : null;
}

/** One channel of a sharp pipeline as a plain W x H byte array. */
async function channel(img: Sharp, c = 0): Promise<Uint8Array> {
  const { data, info } = await img.raw().toBuffer({ resolveWithObject: true });
  const out = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) out[i] = data[i * info.channels + c];
  return out;
}

// land without the lakes, 0..255; the same for every bird, so drawn once per server
let landMask: Promise<Uint8Array> | null = null;
const land = () =>
  (landMask ??= channel(
    sharp(
      Buffer.from(
        `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><rect width="${W}" height="${H}" fill="#000"/><path d="${FOCUS}${OTHER}" fill="#fff"/><path d="${LAKES}" fill="#000"/></svg>`,
      ),
    ),
  ));

export async function GET(_req: Request, ctx: { params: Promise<{ key: string }> }) {
  const { key } = await ctx.params;
  if (!/^\d{1,10}$/.test(key)) return new Response("bad taxon key", { status: 400 });

  const { keys, dots = [] } = RENAMED[key] ?? { keys: [key] };
  const cells: { x: number; y: number; key: string | number }[] = [];
  for (const k of keys) for (let y = Y0; y <= Y1; y++) for (let x = X0; x <= X1; x++) cells.push({ x, y, key: k });
  let tiles: (Buffer | null)[];
  try {
    tiles = await Promise.all(cells.map((c) => tile(c.x, c.y, c.key)));
  } catch {
    return new Response("records unavailable", { status: 502, headers: { "Cache-Control": "no-store" } });
  }

  const cache = { "Cache-Control": "public, max-age=604800, s-maxage=2592000, stale-while-revalidate=604800" };
  if (tiles.every((t) => !t) && !dots.length) return new Response(null, { status: 204, headers: cache });

  const mosaic = await sharp({
    create: { width: TILE * (X1 - X0 + 1), height: TILE * (Y1 - Y0 + 1), channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
  })
    .composite(cells.flatMap((c, i) => (tiles[i] ? [{ input: tiles[i]!, left: (c.x - X0) * TILE, top: (c.y - Y0) * TILE }] : [])))
    .png()
    .toBuffer();

  // GBIF draws squares with few records almost transparent: any record at all counts
  const alpha = await channel(sharp(mosaic).extract({ left: CROP.left, top: CROP.top, width: W, height: H }).extractChannel(3));
  const presence = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) presence[i] = alpha[i] > 0 ? 255 : 0;
  for (const n of dots) {
    const cx = (n % COLUMNS) - CROP.left, cy = Math.floor(n / COLUMNS) - CROP.top;
    // 3 x 3 pixels, the size GBIF draws a record in its tiles
    for (let y = Math.max(0, cy - 1); y <= Math.min(H - 1, cy + 1); y++)
      for (let x = Math.max(0, cx - 1); x <= Math.min(W - 1, cx + 1); x++) presence[y * W + x] = 255;
  }
  const smooth = await channel(sharp(Buffer.from(presence), { raw: { width: W, height: H, channels: 1 } }).blur(SIGMA));

  const ground = await land();
  const rgba = Buffer.alloc(W * H * 4);
  let solid = 0;
  for (let i = 0; i < W * H; i++) {
    const a = Math.min(1, Math.max(0, (smooth[i] / 255 - T0) / (T1 - T0))) * (ground[i] / 255);
    if (a > 0.5) solid++;
    rgba[i * 4] = GREEN[0];
    rgba[i * 4 + 1] = GREEN[1];
    rgba[i * 4 + 2] = GREEN[2];
    rgba[i * 4 + 3] = Math.round(a * 255);
  }
  if (solid === 0) return new Response(null, { status: 204, headers: cache });

  const png = await sharp(rgba, { raw: { width: W, height: H, channels: 4 } }).png({ palette: true, colours: 16, compressionLevel: 9 }).toBuffer();
  return new Response(new Uint8Array(png), { headers: { "Content-Type": "image/png", ...cache } });
}
