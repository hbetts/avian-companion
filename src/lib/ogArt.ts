import { readFile } from "node:fs/promises";
import { join } from "node:path";
import sharp from "sharp";
import { artUrl, type Species } from "./species";

/**
 * Where the server can fetch the stickers from while drawing a link preview at
 * request time: the production site on Vercel (servers resolve it fine; only
 * some Ugandan phone networks can't), or the dev server.
 */
function origin(): string {
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`;
  return `http://localhost:${process.env.PORT ?? 3000}`;
}

async function stickerBytes(slug: string, pose: "perched" | "flight"): Promise<Buffer | null> {
  const file = `${slug}${pose === "flight" ? "-2" : ""}.webp`;
  // at build time and in dev the file is on disk; a deployed function only has the network
  try {
    return await readFile(join(process.cwd(), "public", "birds", file));
  } catch {}
  try {
    const res = await fetch(new URL(artUrl(slug, pose), origin()));
    return res.ok ? Buffer.from(await res.arrayBuffer()) : null;
  } catch {
    return null;
  }
}

/**
 * A bird's sticker as a PNG data URL for ImageResponse (which can't draw WebP),
 * at most `max` px on its long side; null if it has none or it can't be read.
 */
export async function stickerData(s: Pick<Species, "slug" | "art">, max = 520): Promise<{ src: string; w: number; h: number } | null> {
  const pose = s.art.best ?? (s.art.perched ? "perched" : s.art.flight ? "flight" : null);
  if (!pose || !s.art[pose]) return null;
  const webp = await stickerBytes(s.slug, pose);
  if (!webp) return null;
  try {
    const { data, info } = await sharp(webp).resize(max, max, { fit: "inside" }).png().toBuffer({ resolveWithObject: true });
    return { src: `data:image/png;base64,${data.toString("base64")}`, w: info.width, h: info.height };
  } catch {
    return null;
  }
}

/** The site's own type for link previews (TTF copies of the web fonts: ImageResponse can't read WOFF2). */
export async function ogFonts() {
  const [bold, medium, italic] = await Promise.all([
    readFile(join(process.cwd(), "src/app/fonts/og/CabinetGrotesk-Bold.ttf")),
    readFile(join(process.cwd(), "src/app/fonts/og/Satoshi-Medium.ttf")),
    readFile(join(process.cwd(), "src/app/fonts/og/Satoshi-Italic.ttf")),
  ]);
  return [
    { name: "Cabinet", data: bold, weight: 700 as const, style: "normal" as const },
    { name: "Satoshi", data: medium, weight: 500 as const, style: "normal" as const },
    { name: "Satoshi", data: italic, weight: 400 as const, style: "italic" as const },
  ];
}
