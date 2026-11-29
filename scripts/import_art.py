"""Build the web-sized bird artwork and species table for the companion app.

Reads the Uganda species list and, for each bird, its huashu sticker (or, when
there is none, its cut-out painting), trims it to its outline, shrinks it to
web size and writes:
  public/birds/<slug>.webp      perched pose
  public/birds/<slug>-2.webp    flight pose
  src/data/species.json         every Uganda species, its rank, which art exists,
                                and its order, family, body mass and IUCN status
                                (from the huashu sticker dataset, AviList 2026)
  public/icons/*.png            app icons: the crowned crane's head
  src/app/favicon.ico           tab icon: the same

Safe to re-run: unchanged sources are skipped. Run it again whenever more
stickers arrive (flying versions appear as Stickers/<slug>-2.png over time).

  python scripts/import_art.py            (from avian-companion; uses ../ paths)
"""
from __future__ import annotations
import hashlib, json, os, re, sys
from pathlib import Path
from PIL import Image, ImageDraw

HERE = Path(__file__).resolve().parent.parent          # avian-companion
ROOT = HERE.parent                                     # jona-present
ILLUS = ROOT / "avian-art" / "avian" / "assets" / "illustrations"
STICKERS = ILLUS / "Stickers"                          # huashu-bird-sticker, CC BY 4.0; preferred
STICKER_DATA = ROOT / "stickers" / "data"              # species.json (AviList + traits), matches.json (slug -> AviList)
SOURCES = [                                            # paintings, best first: used only where no sticker exists
    ILLUS / "Uganda",
    ROOT / "emulator" / "cache" / "cutouts",
    ROOT / "cutwork",
    ILLUS,
]
SPECIES = ROOT / "uganda_species.txt"
OUT = HERE / "public" / "birds"
ICONS = HERE / "public" / "icons"
DATA = HERE / "src" / "data" / "species.json"
AI_CHECK = ROOT / "review" / "ai_check.json"           # per-bird verdict; "poses" lists the wrong ones (1 perched, 2 flight)
MAX_SIDE = 640

slug = lambda s: re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")


def is_cut(p: Path) -> bool:
    try:
        with Image.open(p) as im:
            return im.mode == "RGBA" and im.getchannel("A").getextrema()[0] == 0
    except Exception:
        return False


def find(stem: str, dirs=None) -> Path | None:
    for d in dirs or SOURCES:
        p = d / f"{stem}.png"
        if p.exists() and is_cut(p):
            return p
    return None


# Friendly names for orders, in the style of a field guide's contents page
ORDER_EN = {
    "Struthioniformes": "Ostriches", "Rheiformes": "Rheas", "Casuariiformes": "Cassowaries and emu",
    "Apterygiformes": "Kiwis", "Tinamiformes": "Tinamous", "Anseriformes": "Waterfowl", "Galliformes": "Gamebirds",
    "Columbiformes": "Pigeons and doves", "Pterocliformes": "Sandgrouse", "Mesitornithiformes": "Mesites",
    "Otidiformes": "Bustards", "Musophagiformes": "Turacos", "Cuculiformes": "Cuckoos",
    "Caprimulgiformes": "Nightjars", "Steatornithiformes": "Oilbird", "Nyctibiiformes": "Potoos",
    "Podargiformes": "Frogmouths", "Aegotheliformes": "Owlet-nightjars", "Apodiformes": "Swifts and hummingbirds",
    "Opisthocomiformes": "Hoatzin", "Gruiformes": "Cranes and rails", "Charadriiformes": "Shorebirds and gulls",
    "Eurypygiformes": "Sunbittern and kagu", "Phaethontiformes": "Tropicbirds", "Gaviiformes": "Loons",
    "Sphenisciformes": "Penguins", "Procellariiformes": "Albatrosses and petrels", "Ciconiiformes": "Storks",
    "Suliformes": "Cormorants and darters", "Pelecaniformes": "Herons, ibises and pelicans",
    "Phoenicopteriformes": "Flamingos", "Podicipediformes": "Grebes", "Cathartiformes": "New World vultures",
    "Accipitriformes": "Hawks and eagles", "Strigiformes": "Owls", "Coliiformes": "Mousebirds",
    "Leptosomiformes": "Cuckoo-roller", "Trogoniformes": "Trogons", "Bucerotiformes": "Hornbills and hoopoes",
    "Coraciiformes": "Kingfishers and bee-eaters", "Piciformes": "Woodpeckers and barbets",
    "Cariamiformes": "Seriemas", "Falconiformes": "Falcons", "Psittaciformes": "Parrots",
    "Passeriformes": "Perching birds",
}


def load_traits() -> dict[str, dict]:
    """slug -> {order, orderEn, family, familyEn, seq, mass, iucn, ebird} from the sticker dataset."""
    try:
        recs = json.loads((STICKER_DATA / "species.json").read_text(encoding="utf-8"))["species"]
        matches = json.loads((STICKER_DATA / "matches.json").read_text(encoding="utf-8"))
    except (OSError, ValueError, KeyError):
        print("sticker dataset not found; species get no taxonomy, mass or status")
        return {}
    by_sci = {r["scientificName"].lower(): r for r in recs}
    out = {}
    for slug_, m in matches.items():
        name = (m.get("avilist") or m.get("sci") or "").lower()
        r = by_sci.get(name) or by_sci.get(" ".join(name.split()[:2]))
        if not r:
            continue
        tax = r.get("taxonomy") or {}
        mass = ((r.get("traits") or {}).get("massG"))
        iucn = ((r.get("conservation") or {}).get("iucn") or "").split(" ")[0] or None
        out[slug_] = {k: v for k, v in {
            "order": tax.get("order"),
            "orderEn": ORDER_EN.get(tax.get("order") or "", tax.get("order")),
            "family": tax.get("family"),
            "familyEn": tax.get("familyEnglish"),
            "seq": tax.get("seq"),
            "mass": round(mass, 1 if mass < 100 else 0) if isinstance(mass, (int, float)) else None,
            "iucn": iucn,
            "ebird": (r.get("ids") or {}).get("ebird"),
        }.items() if v is not None}
    return out


def convert(src: Path, dst: Path) -> tuple[int, int]:
    with Image.open(src) as im:
        im = im.convert("RGBA")
        bbox = im.getchannel("A").getbbox()
        if bbox:
            im = im.crop(bbox)
        scale = min(1.0, MAX_SIDE / max(im.size))
        if scale < 1.0:
            im = im.resize((max(1, round(im.width * scale)), max(1, round(im.height * scale))), Image.LANCZOS)
        dst.parent.mkdir(parents=True, exist_ok=True)
        tmp = dst.with_suffix(".tmp.webp")
        im.save(tmp, "WEBP", quality=84, method=4)
        os.replace(tmp, dst)
        return im.size


CRANE = STICKERS / "balearica-regulorum.png"   # Grey Crowned Crane, Uganda's national bird
CRANE_HEAD = (0.023, 0.0225, 0.458)                 # head and crest: left, top, right as fractions of the sticker width/height


def crane_disc(size: int) -> Image.Image:
    """The crane's head on a white circle, transparent outside it."""
    with Image.open(CRANE) as im:
        im = im.convert("RGBA")
        W, H = im.size
        x0, y0, x1 = CRANE_HEAD
        side = round((x1 - x0) * W)                  # square crop
        left, top = round(x0 * W), round(y0 * H)
        head = im.crop((left, top, left + side, top + side)).resize((size, size), Image.LANCZOS)
    disc = Image.new("RGBA", (size, size), (255, 255, 255, 255))
    disc.alpha_composite(head)
    mask = Image.new("L", (size * 4, size * 4), 0)
    ImageDraw.Draw(mask).ellipse((0, 0, size * 4 - 1, size * 4 - 1), fill=255)
    out = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    out.paste(disc, (0, 0), mask.resize((size, size), Image.LANCZOS))
    return out


def icons():
    """Tab icon and app icons: the crowned crane's head on a white circle."""
    if not CRANE.exists():
        print("crane sticker not found; icons left as they are")
        return
    ICONS.mkdir(parents=True, exist_ok=True)
    for size, name in ((512, "icon-512.png"), (192, "icon-192.png")):
        crane_disc(size).save(ICONS / name, "PNG")
    # home-screen icons are square tiles: the disc sits on the site's paper colour
    for size, name, inset in ((180, "apple-touch-icon.png", 0.06), (512, "maskable-512.png", 0.1)):
        tile = Image.new("RGBA", (size, size), (246, 244, 239, 255))
        d = round(size * (1 - 2 * inset))
        tile.alpha_composite(crane_disc(d), ((size - d) // 2, (size - d) // 2))
        tile.save(ICONS / name, "PNG")
    # the browser tab icon
    crane_disc(256).save(HERE / "src" / "app" / "favicon.ico", sizes=[(16, 16), (32, 32), (48, 48), (64, 64)])


def main() -> int:
    rows = []
    for line in SPECIES.read_text(encoding="utf-8").splitlines():
        if "|" in line:
            sci, com = (x.strip() for x in line.split("|", 1))
            rows.append((sci, com))
    OUT.mkdir(parents=True, exist_ok=True)
    try:
        checks = json.loads(AI_CHECK.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        checks = {}
    traits = load_traits()
    species, made, kept, missing, stickered = [], 0, 0, 0, 0
    for rank, (sci, com) in enumerate(rows, 1):
        s = slug(sci)
        art = {}
        # a bird with a sticker shows stickers only (its flying sticker when one exists), never a painting beside it
        sticker = find(s, [STICKERS])
        dirs = [STICKERS] if sticker else None
        stickered += bool(sticker)
        for pose, suffix in (("perched", ""), ("flight", "-2")):
            src = find(s + suffix, dirs)
            if not src:
                continue
            dst = OUT / f"{s}{suffix}.webp"
            if dst.exists() and dst.stat().st_mtime >= src.stat().st_mtime:
                with Image.open(dst) as im:
                    w, h = im.size
                kept += 1
            else:
                w, h = convert(src, dst)
                made += 1
            # v changes whenever the picture does, so browsers never keep showing a replaced one
            art[pose] = {"w": w, "h": h, "v": hashlib.md5(dst.read_bytes()).hexdigest()[:8]}
        for pose, suffix in (("perched", ""), ("flight", "-2")):
            stale = OUT / f"{s}{suffix}.webp"
            if pose not in art and stale.exists():
                stale.unlink()  # e.g. a painting's flight pose, left over once the bird has a sticker
        if not art:
            missing += 1
        # when only one pose was found wrong, the other one is the accurate painting
        wrong = set(checks.get(s, {}).get("poses") or []) if checks.get(s, {}).get("verdict") != "good" and not sticker else set()
        if wrong == {1} and "flight" in art:
            art["best"] = "flight"
        elif wrong == {2} and "perched" in art:
            art["best"] = "perched"
        species.append({"sci": sci, "com": com, "slug": s, "rank": rank, "art": art, **traits.get(s, {})})
    DATA.parent.mkdir(parents=True, exist_ok=True)
    DATA.write_text(json.dumps({"tz": "Africa/Kampala", "species": species}, ensure_ascii=False, indent=0), encoding="utf-8")
    icons()
    have = sum(1 for s in species if s["art"])
    print(f"{len(species)} species; art for {have} ({stickered} stickers; {made} converted, {kept} unchanged); {missing} without art yet; traits for {len(traits)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
