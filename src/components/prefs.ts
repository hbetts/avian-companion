"use client";
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";

export type Arrangement = "rect" | "oval" | "cloud";
export type SortKey = "newest" | "oldest" | "most" | "heaviest" | "lightest" | "taxonomic" | "az";
export type DisplayPrefs = { arrangement: Arrangement; trueSize: boolean; sciNames: boolean; sort: SortKey };

const DEFAULTS: DisplayPrefs = { arrangement: "cloud", trueSize: false, sciNames: false, sort: "newest" };
const KEY = "visitors:display";

/** How the birds are drawn, remembered on this device. */
export function useDisplayPrefs() {
  const [prefs, setPrefs] = useState<DisplayPrefs>(DEFAULTS);
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(KEY) || "null");
      // eslint-disable-next-line react-hooks/set-state-in-effect -- read once after hydration
      if (saved && typeof saved === "object") setPrefs({ ...DEFAULTS, ...saved });
    } catch {}
  }, []);
  const set = useCallback(<K extends keyof DisplayPrefs>(k: K, v: DisplayPrefs[K]) => {
    setPrefs((p) => {
      const next = { ...p, [k]: v };
      try {
        localStorage.setItem(KEY, JSON.stringify(next));
      } catch {}
      return next;
    });
  }, []);
  return [prefs, set] as const;
}

/* ----------------------------------------------------------------- theme */

type Theme = "light" | "dark";
const listeners = new Set<() => void>();
function currentTheme(): Theme {
  const t = document.documentElement.dataset.theme;
  if (t === "light" || t === "dark") return t;
  return matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

export function useTheme() {
  const theme = useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      const mq = matchMedia("(prefers-color-scheme: dark)");
      mq.addEventListener("change", cb);
      return () => {
        listeners.delete(cb);
        mq.removeEventListener("change", cb);
      };
    },
    currentTheme,
    () => "light" as Theme,
  );
  const toggle = useCallback(() => {
    const next: Theme = currentTheme() === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem("theme", next);
    } catch {}
    listeners.forEach((l) => l());
  }, []);
  return [theme, toggle] as const;
}
