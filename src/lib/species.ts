import data from "@/data/species.json";
import type { Traits } from "./model";

export type ArtDims = { w: number; h: number; v?: string };
export type Species = Traits & {
  sci: string;
  com: string;
  slug: string;
  rank: number;
  // best: the pose whose painting matches the real bird when only one of the two does
  art: { perched?: ArtDims; flight?: ArtDims; best?: "perched" | "flight" };
};

const list = (data as { species: Species[] }).species;
const bySci = new Map(list.map((s) => [s.sci.toLowerCase(), s]));
const bySlug = new Map(list.map((s) => [s.slug, s]));

export const allSpecies = list;

export function slugify(s: string): string {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function speciesBySci(sci: string): Species | undefined {
  return bySci.get(sci.toLowerCase()) ?? bySlug.get(slugify(sci));
}
export function speciesBySlug(slug: string): Species | undefined {
  return bySlug.get(slug);
}

/**
 * British spelling for a name that isn't on the list (the list itself already
 * holds IOC names): BirdNET reports eBird names such as "Gray Heron".
 */
export function ukSpelling(name: string): string {
  return name
    .replace(/\bGray/g, "Grey")
    .replace(/\bgray/g, "grey")
    .replace(/olor(ed)?\b/g, (_, ed) => `olour${ed ?? ""}`);
}

/** Names, slug and art for a bird, with a generic entry for species outside the Uganda list. */
export function describe(sci: string, com?: string) {
  const s = speciesBySci(sci);
  return {
    ...traitsOf(s),
    sci,
    com: s?.com ?? (com ? ukSpelling(com) : sci),
    slug: s?.slug ?? slugify(sci),
    rank: s?.rank ?? 9999,
    art: s?.art ?? {},
  };
}

export function traitsOf(s: Traits | undefined): Traits {
  if (!s) return {};
  const { order, orderEn, family, familyEn, seq, mass, iucn, ebird } = s;
  return { order, orderEn, family, familyEn, seq, mass, iucn, ebird };
}

/** The bird's picture; `v` (the art's content hash) gives replaced art a new address. */
export function artUrl(slug: string, pose: "perched" | "flight" = "perched", v?: string) {
  return `/birds/${slug}${pose === "flight" ? "-2" : ""}.webp${v ? `?v=${v}` : ""}`;
}
