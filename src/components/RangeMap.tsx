"use client";
import { useEffect, useState } from "react";
import { BORDERS, FOCUS, H, LAKES, OTHER, W, project } from "@/lib/eastAfricaMap";

/**
 * Where a bird lives, as a field guide draws it: East Africa (Uganda, Kenya,
 * Tanzania, Rwanda, Burundi) with its borders and lakes, and the bird's range
 * in green. The outline is Natural Earth, drawn here as SVG; the green comes
 * from GBIF's records via /api/range/[key] (a PNG on the same pixel grid).
 */
type State = "loading" | "slow" | "ready" | "empty" | "failed";
const VERSION = 1; // bump when /api/range draws differently, so cached ranges are refetched

export function RangeMap({ taxonKey, station, name }: { taxonKey: number; station?: { lat: number; lon: number; name?: string }; name: string }) {
  const [state, setState] = useState<State>("loading");
  const [src, setSrc] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let url: string | null = null;
    const ctrl = new AbortController();
    const slow = setTimeout(() => setState((s) => (s === "loading" ? "slow" : s)), 6000);
    fetch(`/api/range/${taxonKey}?v=${VERSION}`, { signal: ctrl.signal })
      .then(async (res) => {
        if (res.status === 204) return setState("empty");
        if (!res.ok) throw new Error(String(res.status));
        url = URL.createObjectURL(await res.blob());
        setSrc(url);
        setState("ready");
      })
      .catch(() => !ctrl.signal.aborted && setState("failed"))
      .finally(() => clearTimeout(slow));
    return () => {
      ctrl.abort();
      clearTimeout(slow);
      if (url) URL.revokeObjectURL(url);
    };
  }, [taxonKey, attempt]);

  const retry = () => {
    setState("loading");
    setSrc(null);
    setAttempt((n) => n + 1);
  };

  const pin = station ? project(station.lat, station.lon) : null;
  const pinShown = pin && pin.x > 0 && pin.x < W && pin.y > 0 && pin.y < H;

  return (
    <div className="mx-auto w-full max-w-[440px]">
      <div className="relative overflow-hidden rounded-2xl" style={{ boxShadow: "inset 0 0 0 1px var(--hairline)" }}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="block w-full h-auto"
          role="img"
          aria-label={
            state === "empty"
              ? `Map of East Africa: no records of the ${name} here`
              : `Map of East Africa, with the areas where the ${name} has been recorded in green${pinShown ? " and the garden marked" : ""}`
          }
        >
          <rect width={W} height={H} fill="var(--map-sea)" />
          <path d={OTHER} fill="var(--map-land-2)" />
          <path d={FOCUS} fill="var(--map-land)" />
          {src && <image href={src} x={0} y={0} width={W} height={H} className="range-fade" />}
          <path d={LAKES} fill="var(--map-sea)" stroke="var(--map-line)" strokeWidth={0.7} />
          <path d={BORDERS} fill="none" stroke="var(--map-line)" strokeWidth={1} strokeLinejoin="round" />
          {pinShown && <circle cx={pin!.x} cy={pin!.y} r={7} fill="var(--seal)" stroke="var(--map-land)" strokeWidth={3} />}
        </svg>
        {(state === "loading" || state === "slow") && (
          <div className="absolute left-1/2 bottom-3 -translate-x-1/2 text-xs px-3 py-1.5 rounded-full whitespace-nowrap animate-pulse" style={{ background: "var(--surface)", color: "var(--muted)" }}>
            {state === "slow" ? "Still loading the range…" : "Loading the range…"}
          </div>
        )}
        {state === "empty" && (
          <div className="absolute left-1/2 bottom-3 -translate-x-1/2 text-xs px-3 py-1.5 rounded-full whitespace-nowrap" style={{ background: "var(--surface)", color: "var(--muted)" }}>
            No records in East Africa yet
          </div>
        )}
        {state === "failed" && (
          <div className="absolute left-1/2 bottom-3 -translate-x-1/2 flex items-center gap-2 text-xs pl-3 pr-1 py-1 rounded-full whitespace-nowrap" style={{ background: "var(--surface)", color: "var(--ink-2)" }}>
            The range couldn’t load.
            <button type="button" onClick={retry} className="tap font-semibold underline underline-offset-2 px-2 py-1 rounded-full" style={{ color: "var(--accent)" }}>
              Try again
            </button>
          </div>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-2 text-xs" style={{ color: "var(--ink-soft)" }}>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block w-3.5 h-3.5 rounded-[3px]" style={{ background: "#6fae3f" }} aria-hidden />
          Where it has been recorded
        </span>
        {pinShown && (
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block w-2.5 h-2.5 rounded-full" style={{ background: "var(--seal)" }} aria-hidden />
            The garden
          </span>
        )}
      </div>
      <p className="mt-1 text-xs" style={{ color: "var(--ink-soft)" }}>
        Drawn from{" "}
        <a href={`https://www.gbif.org/species/${taxonKey}`} target="_blank" rel="noreferrer" className="underline underline-offset-2 inline-block py-3 -my-3">
          GBIF records ↗
        </a>
        , so well-watched areas show best · Borders: Natural Earth
      </p>
    </div>
  );
}
