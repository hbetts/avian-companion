"use client";
import { motion, useReducedMotion } from "motion/react";
import type { SpeciesSummary } from "@/lib/model";
import { BirdArt } from "./BirdArt";
import { IUCN_ORDER, StatusBadge } from "./ui";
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
  const statuses = IUCN_ORDER.filter((c) => species.some((s) => (s.iucn ?? "NE") === c));
  return (
    <div className="w-full">
    {/* column labels, laid out on the same grid as the rows */}
    <div aria-hidden className={`${COLS} eyebrow px-2 pb-2 border-b hairline`} style={{ color: "var(--muted)" }}>
      <span />
      <span>Bird</span>
      <span className="hidden sm:block">Weight</span>
      <span className="hidden sm:block">Calls</span>
      <span className="hidden sm:block">Status · family</span>
      <span className="text-right"><span className="sm:hidden">Weight · </span>first heard</span>
    </div>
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
            data-slug={s.slug}
            onClick={(e) => onSelect(s.slug, e.currentTarget.getBoundingClientRect())}
            className={`${COLS} w-full px-2 py-2 text-left rounded-lg transition-colors duration-150 hover:bg-[var(--surface)] active:scale-[0.995]`}
            style={{ background: selected === s.slug ? "var(--surface)" : undefined }}
          >
            <span className="block h-11 w-full">
              <BirdArt species={s} pose={s.art.best ?? "perched"} />
            </span>
            <span className="min-w-0">
              <span className="block font-bold text-[15px] leading-tight truncate" title={sciNames ? s.sci : s.com} style={{ fontStyle: sciNames ? "italic" : undefined }}>
                {sciNames ? s.sci : s.com}
              </span>
              <span className="block text-[13px] truncate" style={{ color: "var(--muted)", fontStyle: sciNames ? undefined : "italic" }}>
                {sciNames ? s.com : s.sci}
              </span>
            </span>
            <span className="mono hidden sm:block" style={{ color: "var(--muted)", textTransform: "none" }}>
              <span className="sr-only">Weight </span>{fmtGrams(s.mass)}
            </span>
            <span className="mono hidden sm:block" style={{ color: "var(--muted)" }} title="Calls in this time range">
              ×{s.n.toLocaleString()}<span className="sr-only"> calls</span>
            </span>
            <span className="hidden sm:flex items-center gap-2 min-w-0 text-[13px]" style={{ color: "var(--muted)" }}>
              <StatusBadge code={s.iucn} />
              <span className="truncate" title={s.familyEn}>{s.familyEn}</span>
            </span>
            <span className="mono text-right" style={{ color: "var(--muted)" }}>
              <span className="sm:hidden block" style={{ textTransform: "none" }}>{fmtGrams(s.mass)}</span>
              <span className="sr-only">First heard </span>{fmtMonoDate(s.since ?? s.first)}
            </span>
          </button>
        </motion.li>
      ))}
    </ul>
    {/* what the coloured status codes mean, for the ones on screen */}
    {statuses.length > 0 && (
      <div className="hidden sm:flex flex-wrap gap-x-5 gap-y-2 pt-4 text-[13px]" style={{ color: "var(--muted)" }}>
        <span className="eyebrow">IUCN Red List</span>
        {statuses.map((c) => (
          <StatusBadge key={c} code={c} full />
        ))}
      </div>
    )}
    </div>
  );
}

const COLS = "grid items-center gap-x-4 grid-cols-[52px_minmax(0,1fr)_auto] sm:grid-cols-[56px_minmax(0,2.2fr)_70px_70px_minmax(0,1fr)_110px]";
