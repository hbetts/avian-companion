import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { describe, speciesBySlug } from "@/lib/species";
import { loadIndex } from "@/lib/detections";
import { BirdDetail } from "@/components/BirdDetail";
import { Header } from "@/components/Header";

/** The Kampala list covers every bird BirdNET can report there; anything else must have been heard to have a page. */
async function findBird(slug: string) {
  const s = speciesBySlug(slug);
  if (s) return s;
  const index = await loadIndex().catch(() => null);
  const hit = index && Object.entries(index.species).find(([sci, x]) => describe(sci, x.com).slug === slug);
  return hit ? describe(hit[0], hit[1].com) : null;
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const s = await findBird(slug);
  if (!s) return { title: "Bird not found" };
  const description = `${s.com} (${s.sci}), heard in the garden: its calls, when it sings and where else it lives.`;
  return {
    title: s.com,
    description,
    alternates: { canonical: `/bird/${slug}` },
    openGraph: { title: `${s.com} · Betts’ Birds`, description, url: `/bird/${slug}`, type: "article" },
    twitter: { title: `${s.com} · Betts’ Birds`, description },
  };
}

export default async function BirdPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const s = await findBird(slug);
  if (!s) notFound();
  return (
    <>
      <Header />
      <main id="main" className="relative z-10 mx-auto w-full max-w-6xl pb-8 flex-1">
        <div className="px-5 pt-2">
          <Link href="/" className="tap inline-flex items-center text-sm" style={{ color: "var(--ink-2)" }}>
            ← All birds
          </Link>
        </div>
        <BirdDetail key={slug} slug={slug} seed={{ sci: s.sci, com: s.com, slug: s.slug, art: s.art }} shared={false} wide />
      </main>
    </>
  );
}
