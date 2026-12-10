import { ImageResponse } from "next/og";
import { speciesBySlug } from "@/lib/species";
import { ogFonts, stickerData } from "@/lib/ogArt";

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt = "Betts’ Birds: stickers of birds heard in the garden";

// a few familiar garden birds, the big ones in the middle
const PICKS: [string, number][] = [
  ["cinnyris-chloropygius", 130],
  ["pycnonotus-barbatus", 165],
  ["bostrychia-hagedash", 250],
  ["balearica-regulorum", 290],
  ["milvus-migrans", 210],
  ["upupa-epops", 150],
];

/** The site's link preview: its name over a row of stickers. */
export default async function Image() {
  const [fonts, ...arts] = await Promise.all([ogFonts(), ...PICKS.map(([slug, box]) => (speciesBySlug(slug) ? stickerData(speciesBySlug(slug)!, box) : null))]);
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", background: "#f6f4ef", padding: "60px 64px 48px", fontFamily: "Satoshi" }}>
        <div style={{ fontFamily: "Cabinet", fontSize: 104, color: "#1e1e24", lineHeight: 1, letterSpacing: -2 }}>Betts’ Birds</div>
        <div style={{ fontSize: 38, color: "#5f5f69", fontWeight: 500, marginTop: 16 }}>Every bird heard in the garden</div>
        <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", flex: 1 }}>
          {arts.filter((a) => !!a).map((a, i) => (
            <img key={i} src={a!.src} width={a!.w} height={a!.h} alt="" />
          ))}
        </div>
      </div>
    ),
    { ...size, fonts },
  );
}
