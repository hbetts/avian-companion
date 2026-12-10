import { ImageResponse } from "next/og";
import { speciesBySlug } from "@/lib/species";
import { ogFonts, stickerData } from "@/lib/ogArt";

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt = "A bird heard in the garden, from Betts’ Birds";

/** The link preview for one bird: its sticker and its name on warm paper. */
export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const s = speciesBySlug(slug);
  const [art, fonts] = await Promise.all([s ? stickerData(s, 520) : null, ogFonts()]);
  const long = (s?.com.length ?? 0) > 18;
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", background: "#f6f4ef", padding: "0 72px", gap: 56, fontFamily: "Satoshi" }}>
        <div style={{ width: 520, height: 520, display: "flex", alignItems: "center", justifyContent: "center" }}>
          {art && <img src={art.src} width={art.w} height={art.h} alt="" />}
        </div>
        <div style={{ display: "flex", flexDirection: "column", flex: 1 }}>
          <div style={{ fontFamily: "Cabinet", fontSize: 30, color: "#92140c", letterSpacing: 1 }}>BETTS’ BIRDS</div>
          <div style={{ fontFamily: "Cabinet", fontSize: long ? 64 : 80, color: "#1e1e24", lineHeight: 1.02, marginTop: 18, letterSpacing: -1 }}>{s?.com ?? "A bird"}</div>
          {s && <div style={{ fontSize: 36, color: "#5f5f69", fontStyle: "italic", fontWeight: 400, marginTop: 16 }}>{s.sci}</div>}
          <div style={{ fontSize: 30, color: "#5f5f69", fontWeight: 500, marginTop: 40 }}>Heard in the garden</div>
        </div>
      </div>
    ),
    { ...size, fonts },
  );
}
