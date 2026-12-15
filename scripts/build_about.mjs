/**
 * Writes src/data/about.json: what each bird's page says about it, kept in the
 * site so a page never depends on Wikipedia answering.
 *   title, text, more   from Wikipedia (CC BY-SA), via scripts/fetch_about.mjs;
 *                       `more` (looks, food, nesting…) where the opening is short
 *   found               where in the world it lives (AviList), from ../stickers/data
 *   habitat, eats       AVONET, from ../stickers/data
 *   alt                 its other scientific name, which xeno-canto or GBIF may use
 *   xc                  more names to try on xeno-canto (XC_NAMES below)
 *   call                a recording to use when xeno-canto and Wikidata have none (CLIPS below)
 *
 *   node scripts/build_about.mjs        (after fetch_about.mjs, or when birds are added)
 */
import fs from "node:fs";

const read = (p) => JSON.parse(fs.readFileSync(new URL(p, import.meta.url), "utf8"));
const { species } = read("../src/data/species.json");
const wiki = read("../.data/wikipedia.json");
const matches = read("../../stickers/data/matches.json");
const records = new Map(read("../../stickers/data/species.json").species.map((r) => [r.scientificName.toLowerCase(), r]));

const EATS = {
  Frugivore: "Fruit", Omnivore: "A bit of everything", Invertivore: "Insects and other small creatures",
  Nectarivore: "Nectar", Granivore: "Seeds", "Aquatic predator": "Fish and other water animals",
  Vertivore: "Small animals and birds", Scavenger: "Carrion", "Herbivore aquatic": "Water plants", "Herbivore terrestrial": "Grass and leaves",
};
const HABITAT = { Riverine: "Riversides", "Human Modified": "Towns and farmland", Coastal: "Coasts", Rock: "Rocky places", Marine: "Open sea" };
const SECTIONS = [
  ["What it looks like", /descri|characteristic|appearance|identification|plumage/i],
  ["Voice", /voice|vocal|\bcalls?\b|songs?\b/i],
  ["Where it lives", /distribution|habitat|range/i],
  ["Food", /diet|food|feeding|forag/i],
  ["Nesting", /breeding|nest|reproduc/i],
  ["Behaviour", /behavio|ecology/i],
];
// Birds xeno-canto files under a name that neither our list nor AviList uses (checked 15 Dec 2026)
const XC_NAMES = {
  "fraseria-caerulescens": ["Muscicapa caerulescens"],
  "fraseria-plumbea": ["Myioparus plumbeus"],
  "fraseria-griseigularis": ["Myioparus griseigularis"],
  "pachyphantes-superciliosus": ["Ploceus superciliosus"],
  "bradornis-microrhynchus": ["Melaenornis microrhynchus", "Agricola microrhynchus"],
  "pholia-sharpii": ["Poeoptera sharpii", "Cinnyricinclus sharpii"],
  "padda-oryzivora": ["Lonchura oryzivora"],
};
// openly licensed, and BirdNET agrees it is the right bird
const CLIPS = {
  "padda-oryzivora": {
    url: "https://static.inaturalist.org/sounds/2239575.wav",
    credit: "Sam Hambly · iNaturalist (Thailand), CC BY 4.0",
    source: "inaturalist",
    page: "https://www.inaturalist.org/observations/416701212",
  },
};
const MAX = 480; // characters per section

const tidy = (s) => s.replace(/\[\d+\]/g, "").replace(/[ \t]+/g, " ").replace(/ ([,.;])/g, "$1").replace(/\(\s*[;,]?\s*\)/g, "").trim();

/** Whole sentences up to MAX characters. */
function shorten(text) {
  let t = tidy(text.replace(/\s*\n\s*/g, " ")).replace(/^species = [A-Z][a-z]+ [a-z]+ /, "");
  if (!/[.!?)"”]$/.test(t)) t = t.replace(/(?<=[.!?]) [^.!?]*$/, ""); // "…these are listed below:" with its list gone
  if (t.length <= MAX) return t;
  const cut = t.slice(0, MAX);
  const end = [...cut.matchAll(/[a-z0-9)"”]{3}[.!?](?= [A-Z])/g)].pop();
  return end ? cut.slice(0, end.index + 4) : cut.replace(/\s+\S*$/, "") + "…";
}

function sections(article) {
  const parts = article.split(/^(={2,4}) *(.+?) *\1 *$/m); // [opening, "==", heading, body, "==", …]
  const found = new Map();
  for (let i = 1; i + 2 < parts.length; i += 3) {
    const body = parts[i + 2].trim();
    const kind = SECTIONS.find(([, re]) => re.test(parts[i + 1]))?.[0];
    const text = shorten(body);
    if (kind && !found.has(kind) && text.length > 40) found.set(kind, text);
  }
  return SECTIONS.filter(([k]) => found.has(k)).map(([k]) => ({ title: k, text: found.get(k) }));
}

const out = {};
const bare = [];
for (const s of species) {
  const m = matches[s.slug] ?? {};
  const name = (m.avilist ?? m.sci ?? s.sci).toLowerCase();
  const r = records.get(name) ?? records.get(name.split(" ").slice(0, 2).join(" "));
  const w = wiki[s.slug];
  const more = w?.full ? sections(w.full) : [];
  const t = r?.traits ?? {};
  out[s.slug] = Object.fromEntries(
    Object.entries({
      title: w?.title,
      text: w && w.lead.split(/\n+/).map(tidy).filter(Boolean),
      more: more.length ? more : undefined,
      found: r?.range?.text,
      habitat: t.habitat && (HABITAT[t.habitat] ?? t.habitat),
      eats: EATS[t.trophicNiche],
      alt: m.avilist && m.avilist !== s.sci && m.avilist.split(" ").length === 2 ? m.avilist : undefined,
      xc: XC_NAMES[s.slug],
      call: CLIPS[s.slug],
    }).filter(([, v]) => v !== undefined),
  );
  if ((w?.lead.length ?? 0) < 250 && !more.length) bare.push(`${s.com} (${w?.lead.length ?? 0})`);
}
fs.writeFileSync(new URL("../src/data/about.json", import.meta.url), JSON.stringify(out, null, 0).replace(/\},"(?=[a-z0-9-]+":\{)/g, '},\n"'));
console.log(`${species.length} birds; ${Object.values(out).filter((b) => b.text).length} with an article, ${Object.values(out).filter((b) => b.more).length} with extra sections; little written about ${bare.length}: ${bare.join(", ")}`);
