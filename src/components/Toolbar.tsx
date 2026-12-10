"use client";
import { useCallback, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { RANGES, RANGE_LABEL, type Range, type SpeciesSummary } from "@/lib/model";
import { fmtDay, plural } from "@/lib/format";
import type { DisplayPrefs, SortKey } from "./prefs";
import { Icon, IUCN, IUCN_ORDER, Panel, Segmented, StatusBadge, Switch } from "./ui";

export type View = "collage" | "list";
export type Taxa = { order: string | null; family: string | null };

const SORTS: { value: SortKey; label: string }[] = [
  { value: "newest", label: "Newest first" },
  { value: "oldest", label: "Oldest first" },
  { value: "most", label: "Most heard" },
  { value: "heaviest", label: "Heaviest" },
  { value: "lightest", label: "Lightest" },
  { value: "taxonomic", label: "Taxonomic" },
  { value: "az", label: "A to Z" },
];

const RANGE_SHORT: Record<Range, string> = { today: "Today", "24h": "24 h", week: "Week", month: "Month", all: "All" };

type Group = { key: string; label: string; n: number; seq: number };

/** Orders (or one order's families) present among these birds, in taxonomic order, with counts. */
export function groupsOf(species: SpeciesSummary[], order: string | null): Group[] {
  const m = new Map<string, Group>();
  for (const s of species) {
    const key = order ? s.family : s.order;
    if (!key || (order && s.order !== order)) continue;
    const label = (order ? s.familyEn : s.orderEn) ?? key;
    const g = m.get(key) ?? { key, label, n: 0, seq: s.seq ?? 1e9 };
    g.n += 1;
    g.seq = Math.min(g.seq, s.seq ?? 1e9);
    m.set(key, g);
  }
  return [...m.values()].sort((a, b) => a.seq - b.seq);
}

export function Toolbar({
  view,
  onView,
  prefs,
  setPref,
  taxa,
  onTaxa,
  pool,
  range,
  onRange,
  days,
  statuses,
  onStatuses,
  query,
  onQuery,
}: {
  view: View;
  onView: (v: View) => void;
  prefs: DisplayPrefs;
  setPref: <K extends keyof DisplayPrefs>(k: K, v: DisplayPrefs[K]) => void;
  taxa: Taxa;
  onTaxa: (t: Taxa) => void;
  pool: SpeciesSummary[]; // birds before the taxa filter, for counts
  range: Range;
  onRange: (r: Range) => void;
  days: { date: string; n: number }[];
  statuses: string[];
  onStatuses: (s: string[]) => void;
  query: string;
  onQuery: (q: string) => void;
}) {
  const [open, setOpen] = useState<null | "taxa" | "display" | "filters" | "sort">(null);
  const [searching, setSearching] = useState(!!query);
  const bar = useRef<HTMLDivElement>(null);
  const close = useCallback(() => setOpen(null), []);
  const toggle = (k: NonNullable<typeof open>) => setOpen((o) => (o === k ? null : k));
  const reduced = useReducedMotion();

  const orders = useMemo(() => groupsOf(pool, null), [pool]);
  const families = useMemo(() => (taxa.order ? groupsOf(pool, taxa.order) : []), [pool, taxa.order]);
  const orderLabel = orders.find((o) => o.key === taxa.order)?.label ?? taxa.order;
  const statusCounts = useMemo(() => {
    const m = new Map<string, number>();
    for (const s of pool) {
      const c = s.iucn && IUCN[s.iucn] ? s.iucn : "NE";
      m.set(c, (m.get(c) ?? 0) + 1);
    }
    return IUCN_ORDER.filter((c) => m.has(c)).map((c) => ({ code: c, n: m.get(c)! }));
  }, [pool]);

  const filtersActive = range !== "all" || statuses.length > 0;
  const sortLabel = SORTS.find((s) => s.value === prefs.sort)?.label;

  return (
    <div ref={bar} className="relative">
      <div className="flex items-center gap-1 rounded-[14px] border hairline p-[5px] min-h-[52px]" style={{ background: "var(--paper)" }}>
        <div className="flex items-center gap-0.5" role="radiogroup" aria-label="View">
          {(["collage", "list"] as View[]).map((v) => (
            <button
              key={v}
              type="button"
              role="radio"
              aria-checked={view === v}
              aria-label={v === "collage" ? "Collage" : "List"}
              title={v === "collage" ? "Collage" : "List"}
              onPointerDown={() => onView(v)}
              onClick={() => onView(v)}
              className="btn !px-0 w-10 justify-center"
              style={view === v ? { background: "var(--accent-soft)", color: "var(--accent)" } : undefined}
            >
              {v === "collage" ? <Icon.grid /> : <Icon.list />}
            </button>
          ))}
        </div>

        <AnimatePresence mode="popLayout" initial={false}>
          {searching ? (
            <motion.div
              key="search"
              className="flex-1 flex items-center gap-1 ml-2"
              initial={reduced ? { opacity: 0 } : { opacity: 0, x: 12 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0 }}
              transition={{ type: "spring", bounce: 0, duration: 0.3 }}
            >
              <span style={{ color: "var(--muted)" }}><Icon.search /></span>
              <input
                autoFocus
                value={query}
                onChange={(e) => onQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Escape") {
                    onQuery("");
                    setSearching(false);
                  }
                }}
                placeholder="Search birds, families…"
                aria-label="Search birds"
                className="flex-1 min-w-0 bg-transparent outline-none text-[16px] h-10 px-1"
              />
              <button
                type="button"
                aria-label="Close search"
                className="btn !px-0 w-10 justify-center"
                onClick={() => {
                  onQuery("");
                  setSearching(false);
                }}
              >
                <Icon.close />
              </button>
            </motion.div>
          ) : (
            <motion.div key="tools" className="flex-1 flex items-center justify-end gap-0.5 min-w-0" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }}>
              {view === "list" && (
                <>
                  <label className="hidden md:flex items-center gap-2 mr-2 text-[13px] italic" style={{ color: "var(--muted)" }}>
                    Scientific
                    <Switch checked={prefs.sciNames} onChange={(v) => setPref("sciNames", v)} label="Scientific names" />
                  </label>
                  <div className="relative">
                    <button type="button" className="btn" aria-expanded={open === "sort"} onClick={() => toggle("sort")}>
                      <span className="hidden sm:inline">{sortLabel}</span>
                      <span className="sm:hidden">Sort</span>
                      <Icon.chevron />
                    </button>
                    <Panel open={open === "sort"} onClose={close} label="Sort" className="right-0 top-full mt-2 w-48 p-1.5" ignore={bar}>
                      {SORTS.map((s) => (
                        <button
                          key={s.value}
                          type="button"
                          onClick={() => {
                            setPref("sort", s.value);
                            close();
                          }}
                          className="tap w-full text-left px-3 h-9 rounded-[8px] text-[14px] flex items-center justify-between hover:bg-[var(--surface)]"
                          style={{ color: prefs.sort === s.value ? "var(--accent)" : "var(--ink)", fontWeight: prefs.sort === s.value ? 700 : 500 }}
                        >
                          {s.label}
                          {prefs.sort === s.value && <span aria-hidden>✓</span>}
                        </button>
                      ))}
                    </Panel>
                  </div>
                </>
              )}
              <button type="button" className="btn" aria-expanded={open === "taxa"} data-active={!!taxa.order} onClick={() => toggle("taxa")}>
                Taxa <span className="hidden sm:inline-flex"><Icon.chevron /></span>
              </button>
              {view === "collage" && (
                <button type="button" className="btn" aria-expanded={open === "display"} onClick={() => toggle("display")}>
                  Display <span className="hidden sm:inline-flex"><Icon.chevron /></span>
                </button>
              )}
              <button type="button" className="btn" aria-expanded={open === "filters"} data-active={filtersActive} onClick={() => toggle("filters")}>
                <span className="hidden sm:inline-flex"><Icon.filter /></span>
                Filters <span className="hidden sm:inline-flex"><Icon.chevron /></span>
              </button>
              <button type="button" className="btn !px-0 w-10 justify-center" aria-label="Search" onClick={() => setSearching(true)}>
                <Icon.search />
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Taxa: orders, then one order's families */}
      <Panel open={open === "taxa"} onClose={close} label="Taxa" className="left-0 right-0 top-full mt-2 p-4" origin="top center" ignore={bar}>
        <div className="eyebrow">
          {taxa.order ? `${families.length} ${families.length === 1 ? "family" : "families"}` : `${orders.length} ${orders.length === 1 ? "order" : "orders"}`} ·{" "}
          {plural(taxa.order ? families.reduce((a, f) => a + f.n, 0) : pool.length, "species", "species")}
        </div>
        <div className="mt-2 mb-3 text-[13px] flex items-center gap-1.5">
          <button type="button" onClick={() => onTaxa({ order: null, family: null })} style={{ color: taxa.order ? "var(--muted)" : "var(--accent)" }} className="hover:underline">
            All birds
          </button>
          {taxa.order && (
            <>
              <span style={{ color: "var(--faint)" }}>/</span>
              <button type="button" onClick={() => onTaxa({ order: taxa.order, family: null })} style={{ color: taxa.family ? "var(--muted)" : "var(--accent)" }} className="hover:underline">
                {orderLabel}
              </button>
            </>
          )}
        </div>
        <div className="flex items-start gap-3">
          <span className="eyebrow pt-2 w-16 shrink-0">{taxa.order ? "Families" : "Orders"}</span>
          <div className="flex flex-wrap gap-1.5 max-h-[46vh] overflow-y-auto sheet-scroll">
            {(taxa.order ? families : orders).map((g) => {
              const on = taxa.order ? taxa.family === g.key : false;
              return (
                <button
                  key={g.key}
                  type="button"
                  aria-pressed={on}
                  title={g.key}
                  className="chip"
                  onClick={() => (taxa.order ? onTaxa({ order: taxa.order, family: on ? null : g.key }) : onTaxa({ order: g.key, family: null }))}
                >
                  {g.label} <span className="n">{g.n}</span>
                </button>
              );
            })}
          </div>
        </div>
      </Panel>

      {/* Display: arrangement, true size, scientific names */}
      <Panel open={open === "display"} onClose={close} label="Display" className="right-0 top-full mt-2 w-[min(340px,calc(100vw-40px))] p-4" ignore={bar}>
        <div className="flex items-center justify-between gap-4">
          <span className="text-[15px] font-medium">Arrangement</span>
          <Segmented
            id="arrangement"
            label="Arrangement"
            value={prefs.arrangement}
            onChange={(v) => setPref("arrangement", v)}
            options={[
              { value: "rect", label: <Icon.rect />, title: "Rectangle" },
              { value: "oval", label: <Icon.oval />, title: "Oval" },
              { value: "cloud", label: <Icon.cloud />, title: "Cloud" },
            ]}
          />
        </div>
        <label className="flex items-center justify-between gap-4 mt-4">
          <span>
            <span className="block text-[15px] font-medium">True size</span>
            <span className="block text-[12px]" style={{ color: "var(--muted)" }}>{prefs.trueSize ? "Scaled by body weight" : "Scaled by how often each was heard"}</span>
          </span>
          <Switch checked={prefs.trueSize} onChange={(v) => setPref("trueSize", v)} label="True size" />
        </label>
        <label className="flex items-center justify-between gap-4 mt-4">
          <span className="text-[15px] font-medium">Scientific names</span>
          <Switch checked={prefs.sciNames} onChange={(v) => setPref("sciNames", v)} label="Scientific names" />
        </label>
      </Panel>

      {/* Filters: when, and conservation status */}
      <Panel open={open === "filters"} onClose={close} label="Filters" className="left-0 right-0 top-full mt-2 p-4 sm:p-5" origin="top right" ignore={bar}>
        <div className="flex items-center justify-between">
          <span className="eyebrow">Filters · {plural(pool.length, "species", "species")}</span>
          {filtersActive && (
            <button
              type="button"
              className="tap inline-flex items-center justify-center px-2 text-[13px] font-medium hover:underline"
              onClick={() => {
                onRange("all");
                onStatuses([]);
              }}
            >
              Clear all
            </button>
          )}
        </div>
        <div className="grid md:grid-cols-[1.4fr_1fr] gap-6 mt-4">
          <section>
            <h3 className="eyebrow flex items-center gap-1.5 mb-3"><Icon.calendar /> Time</h3>
            <Segmented id="range" label="Time range" value={range} onChange={onRange} options={RANGES.map((r) => ({ value: r, label: RANGE_SHORT[r], title: RANGE_LABEL[r] }))} />
            <DayBars days={days} range={range} />
          </section>
          <section className="md:border-l hairline md:pl-6">
            <h3 className="eyebrow flex items-center gap-1.5 mb-2"><Icon.leaf /> Conservation status</h3>
            <ul>
              {statusCounts.map(({ code, n }) => {
                const on = statuses.includes(code);
                return (
                  <li key={code}>
                    <label className="flex items-center gap-3 h-10 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={on}
                        onChange={() => onStatuses(on ? statuses.filter((s) => s !== code) : [...statuses, code])}
                        className="w-4 h-4 accent-[var(--accent)]"
                      />
                      <StatusBadge code={code} />
                      <span className="flex-1 text-[14px]">{IUCN[code].label}</span>
                      <span className="mono" style={{ color: "var(--muted)" }}>{n}</span>
                    </label>
                  </li>
                );
              })}
              {statusCounts.length === 0 && <li className="text-[13px]" style={{ color: "var(--muted)" }}>No birds in this range.</li>}
            </ul>
          </section>
        </div>
      </Panel>
    </div>
  );
}

/** Calls per day since the station started, with the chosen range picked out. */
function DayBars({ days, range }: { days: { date: string; n: number }[]; range: Range }) {
  const shown = days.slice(-90);
  const inRange = range === "all" ? shown.length : range === "month" ? 30 : range === "week" ? 7 : range === "24h" ? 2 : 1;
  const max = Math.max(1, ...shown.map((d) => d.n));
  const reduced = useReducedMotion();
  const [hover, setHover] = useState<number | null>(null);
  if (!shown.length) return <p className="text-[13px] mt-3" style={{ color: "var(--muted)" }}>No days recorded yet.</p>;
  const h = hover !== null ? shown[hover] : null;
  // bars are capped at 14 px, so the first few days are bars rather than one block filling the chart
  return (
    <div className="mt-4">
      <div className="mono mb-1.5 h-4" style={{ color: "var(--muted)" }}>
        {h
          ? `${fmtDay(h.date, true)} · ${plural(h.n, "call")}`
          : `${fmtDay(shown[0].date)}${shown.length > 1 ? ` – ${fmtDay(shown[shown.length - 1].date)}` : ""} · ${plural(shown.reduce((a, d) => a + d.n, 0), "call")}`}
      </div>
      <div className="flex items-end gap-[2px] h-16" onPointerLeave={() => setHover(null)}>
        {shown.map((d, i) => {
          const on = i >= shown.length - inRange;
          return (
            <motion.div
              key={d.date}
              onPointerEnter={() => setHover(i)}
              className="flex-1 rounded-[2px] min-w-[2px] max-w-[14px]"
              initial={false}
              animate={{ height: `${Math.max(4, (d.n / max) * 100)}%`, opacity: on ? 1 : 0.28 }}
              transition={reduced ? { duration: 0 } : { type: "spring", bounce: 0, duration: 0.35 }}
              style={{ background: on ? "var(--ink)" : "var(--line)" }}
            />
          );
        })}
      </div>
    </div>
  );
}
