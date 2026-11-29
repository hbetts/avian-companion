"use client";
import { motion } from "motion/react";
import { artUrl } from "@/lib/species";

type Art = { perched?: { w: number; h: number; v?: string }; flight?: { w: number; h: number; v?: string } };

/** The bird's sticker (or cut-out painting), or a quiet placeholder when there is none yet. */
export function BirdArt({
  species,
  pose = "perched",
  layoutId,
  className = "",
  eager = false,
}: {
  species: { slug: string; com: string; art: Art };
  pose?: "perched" | "flight";
  layoutId?: string;
  className?: string;
  eager?: boolean;
}) {
  const p = species.art[pose] ? pose : species.art.perched ? "perched" : species.art.flight ? "flight" : null;
  if (!p) {
    const initials = species.com
      .split(/[\s-]+/)
      .slice(0, 2)
      .map((w) => w[0])
      .join("");
    return (
      <motion.div
        layoutId={layoutId}
        className={`w-full h-full flex items-center justify-center ${className}`}
        aria-hidden
      >
        <div
          className="title rounded-full flex items-center justify-center"
          style={{
            width: "80%",
            maxHeight: "100%",
            aspectRatio: "1",
            background: "var(--surface)",
            color: "var(--faint)",
            fontSize: "clamp(12px, 30%, 48px)",
            boxShadow: "inset 0 0 0 1px var(--hairline)",
          }}
        >
          {initials}
        </div>
      </motion.div>
    );
  }
  return (
    <motion.img
      layoutId={layoutId}
      src={artUrl(species.slug, p, species.art[p]?.v)}
      alt=""
      draggable={false}
      className={`w-full h-full object-contain pointer-events-none ${className}`}
      style={{ filter: "var(--sticker-shadow)" }}
      loading={eager ? "eager" : "lazy"}
      decoding="async"
    />
  );
}
