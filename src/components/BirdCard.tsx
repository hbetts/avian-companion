"use client";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import type { SpeciesSummary } from "@/lib/model";
import { relTime } from "@/lib/format";
import { BirdArt } from "./BirdArt";
import { Icon, IUCN, StatusBadge } from "./ui";

const TZ = process.env.NEXT_PUBLIC_STATION_TZ || "Africa/Kampala";
export const STICKER_CREDIT = "https://github.com/alchaincyf/huashu-bird-sticker";

export function fmtGrams(g?: number): string {
  if (g === undefined) return "";
  if (g >= 1000) return `${(g / 1000).toFixed(g >= 10000 ? 0 : 1)} kg`;
  return `${g < 10 ? g.toFixed(1).replace(/\.0$/, "") : Math.round(g)} g`;
}
export function fmtMonoDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  return new Intl.DateTimeFormat("en-GB", { timeZone: TZ, day: "numeric", month: "short", year: "numeric" }).format(new Date(iso)).toUpperCase();
}

export type CardTarget = { slug: string; rect: DOMRect };

const CARD_W = 272;

/**
 * The quick look at a bird: sticker, weight, status and when it was first
 * heard. It grows out of the bird that was tapped and leads on to the full page.
 */
export function BirdCard({
  bird,
  target,
  sciNames,
  onClose,
  onOpen,
}: {
  bird: SpeciesSummary | undefined;
  target: CardTarget | null;
  sciNames: boolean;
  onClose: () => void;
  onOpen: (slug: string) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  const [pos, setPos] = useState<{ left: number; top: number; origin: string } | null>(null);
  const [mounted, setMounted] = useState(false);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- portals need the document
  useEffect(() => setMounted(true), []);

  useLayoutEffect(() => {
    if (!target) return;
    const r = target.rect;
    const vw = window.innerWidth, vh = window.innerHeight;
    const h = ref.current?.offsetHeight ?? 380;
    const sx = window.scrollX, sy = window.scrollY;
    // never open under the sticky header
    const ceiling = (document.querySelector("header")?.getBoundingClientRect().bottom ?? 0) + 8;
    let left: number, top: number, origin: string;
    if (vw < 600) {
      // narrow screens: below (or above) the bird, centred
      left = Math.max(12, Math.min(vw - CARD_W - 12, r.left + r.width / 2 - CARD_W / 2));
      const below = r.bottom + 8;
      top = below + h < vh - 8 ? below : Math.max(ceiling, r.top - h - 8);
      origin = `${r.left + r.width / 2 - left}px ${top > r.top ? 0 : h}px`;
    } else {
      const right = r.right + 10;
      left = right + CARD_W < vw - 12 ? right : Math.max(12, r.left - CARD_W - 10);
      top = Math.max(ceiling, Math.min(vh - h - 12, r.top + r.height / 2 - h / 2));
      origin = `${left > r.left ? 0 : CARD_W}px ${r.top + r.height / 2 - top}px`;
    }
    setPos({ left: left + sx, top: top + sy, origin });
  }, [target, bird]);

  // Focus moves into the card when it opens, so screen readers announce it and
  // Tab reaches its buttons; it goes back to the bird that opened it on close.
  const slug = target?.slug;
  useEffect(() => {
    if (!slug) return;
    // the bird that opened the card (phones don't focus a tapped button, so find it by slug)
    const opener =
      document.querySelector<HTMLElement>(`[data-slug="${slug}"]`) ??
      (document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : null);
    const raf = requestAnimationFrame(() => ref.current?.focus({ preventScroll: true }));
    const card = ref;
    return () => {
      cancelAnimationFrame(raf);
      const a = document.activeElement;
      if (opener?.isConnected && (!a || a === document.body || card.current?.contains(a))) opener.focus({ preventScroll: true });
    };
  }, [slug]);

  useEffect(() => {
    if (!target) return;
    const down = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) onClose();
    };
    const key = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    // let the tap that opened the card finish first
    const id = setTimeout(() => document.addEventListener("pointerdown", down), 0);
    document.addEventListener("keydown", key);
    return () => {
      clearTimeout(id);
      document.removeEventListener("pointerdown", down);
      document.removeEventListener("keydown", key);
    };
  }, [target, onClose]);

  if (!mounted) return null;
  const primary = bird ? (sciNames ? bird.sci : bird.com) : "";
  const secondary = bird ? (sciNames ? bird.com : bird.sci) : "";

  // z-25: above the collage and toolbar (20), below the sticky header (30), so it scrolls under the header like the page does
  return createPortal(
    <AnimatePresence>
      {target && bird && (
        <motion.div
          key={target.slug}
          ref={ref}
          role="dialog"
          aria-label={bird.com}
          tabIndex={-1}
          className="popover absolute z-[25] overflow-hidden focus:outline-none"
          style={{ width: CARD_W, left: pos?.left ?? -9999, top: pos?.top ?? 0, transformOrigin: pos?.origin ?? "center" }}
          initial={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.85 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.9, transition: { type: "spring", bounce: 0, duration: 0.2 } }}
          transition={reduced ? { duration: 0.12 } : { type: "spring", bounce: 0, duration: 0.32 }}
        >
          <button type="button" onClick={() => onOpen(bird.slug)} className="block w-full px-5 pt-5 pb-2 [--lift:1.06]" aria-label={`More about the ${bird.com}`}>
            <div style={{ height: 170 }}>
              <BirdArt species={bird} pose={bird.art.best ?? "perched"} eager />
            </div>
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="tap absolute top-2 right-2 w-8 h-8 rounded-full flex items-center justify-center"
            style={{ background: "var(--surface)", color: "var(--muted)" }}
          >
            <Icon.close size={14} />
          </button>
          <div className="px-5 pb-3">
            <div className="flex items-baseline justify-between gap-3">
              <h3 className="title text-[17px] leading-tight" style={{ fontStyle: sciNames ? "italic" : undefined }}>{primary}</h3>
              {bird.mass !== undefined && <span className="mono shrink-0" style={{ color: "var(--muted)", textTransform: "none" }}>{fmtGrams(bird.mass)}</span>}
            </div>
            <div className="flex items-center justify-between gap-3 mt-0.5">
              <span className="text-[13px] truncate" style={{ color: "var(--muted)", fontStyle: sciNames ? undefined : "italic" }}>{secondary}</span>
              <StatusBadge code={bird.iucn} />
            </div>
            <dl className="mono mt-3 space-y-1" style={{ color: "var(--muted)" }}>
              <div className="flex justify-between gap-2"><dt>First heard</dt><dd style={{ color: "var(--ink)" }}>{fmtMonoDate(bird.since ?? bird.first)}</dd></div>
              <div className="flex justify-between gap-2"><dt>Last heard</dt><dd style={{ color: "var(--ink)" }}>{relTime(bird.last).toUpperCase()}</dd></div>
              <div className="flex justify-between gap-2"><dt>Calls</dt><dd style={{ color: "var(--ink)" }}>{bird.n.toLocaleString()}</dd></div>
              {bird.iucn && IUCN[bird.iucn] && (
                <div className="flex justify-between gap-2"><dt>Status</dt><dd style={{ color: "var(--ink)" }}>{IUCN[bird.iucn].label}</dd></div>
              )}
            </dl>
            {(bird.familyEn || bird.orderEn) && (
              <p className="text-[12px] mt-2.5 leading-snug" style={{ color: "var(--muted)" }}>
                {[...new Set([bird.familyEn, bird.orderEn])].filter(Boolean).join(" · ")}
              </p>
            )}
          </div>
          <div className="flex items-center justify-between gap-2 px-2 pb-3">
            <button type="button" onClick={() => onOpen(bird.slug)} className="btn !px-3 whitespace-nowrap" style={{ color: "var(--accent)" }}>
              Sounds, map &amp; more <Icon.arrow size={14} />
            </button>
            <a href={STICKER_CREDIT} target="_blank" rel="noreferrer" className="tap shrink-0 text-[12px] underline underline-offset-2 px-3 inline-flex items-center gap-1" style={{ color: "var(--muted)" }}>
              Illustration <Icon.external size={10} />
            </a>
          </div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
