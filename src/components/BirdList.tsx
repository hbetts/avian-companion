"use client";
import { motion, useReducedMotion } from "motion/react";
import type { SpeciesSummary } from "@/lib/model";
import { BirdArt } from "./BirdArt";
import { StatusBadge } from "./ui";
import { fmtGrams, fmtMonoDate } from "./BirdCard";

/** One row per bird: sticker, names, weight, calls, status and when it was first heard. */
export function BirdList({
  species,
  sciNames,
  selected,
  onSelect,
}: {
  species: SpeciesSummary[];
  sciNames: boolean;
  selected: string | null;
  onSelect: (slug: string, rect: DOMRect) => void;
}) {
  const reduced = useReducedMotion();
  return (
    <ul className="w-full" role="list">
      {species.map((s, i) => (
        <motion.li
          key={s.slug}
          layout={reduced ? false : "position"}
          initial={reduced ? false : { opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ type: "spring", bounce: 0, duration: 0.35, delay: reduced ? 0 : Math.min(0.25, i * 0.012) }}
          className="border-b hairline"
        >
          <button
            type="button"
            onClick={(e) => onSelect(s.slug, e.currentTarget.getBoundingClientRect())}
            className="w-full grid items-center gap-x-4 px-2 py-2 text-left rounded-lg transition-colors duration-150 hover:bg-[var(--surface)] active:scale-[0.995] grid-cols-[52px_1fr_auto] sm:grid-cols-[56px_minmax(0,2.2fr)_70px_70px_minmax(0,1fr)_110px]"
            style={{ background: selected === s.slug ? "var(--surface)" : undefined }}
          >
            <span className="block h-11 w-full">
              <BirdArt species={s} pose={s.art.best ?? "perched"} />
            </span>
            <span className="min-w-0">
              <span className="block font-bold text-[15px] leading-tight truncate" style={{ fontStyle: sciNames ? "italic" : undefined }}>
                {sciNames ? s.sci : s.com}
              </span>
              <span className="block text-[13px] truncate" style={{ color: "var(--muted)", fontStyle: sciNames ? undefined : "italic" }}>
                {sciNames ? s.com : s.sci}
              </span>
            </span>
            <span className="mono hidden sm:block" style={{ color: "var(--muted)", textTransform: "none" }}>{fmtGrams(s.mass)}</span>
            <span className="mono hidden sm:block" style={{ color: "var(--muted)" }} title="calls in this range">×{s.n.toLocaleString()}</span>
            <span className="hidden sm:flex items-center gap-2 min-w-0 text-[13px] truncate" style={{ color: "var(--muted)" }}>
              <StatusBadge code={s.iucn} />
              <span className="truncate">{s.familyEn}</span>
            </span>
            <span className="mono text-right" style={{ color: "var(--muted)" }}>
              <span className="sm:hidden block" style={{ textTransform: "none" }}>{fmtGrams(s.mass)}</span>
              {fmtMonoDate(s.since ?? s.first)}
            </span>
          </button>
        </motion.li>
      ))}
    </ul>
  );
}
