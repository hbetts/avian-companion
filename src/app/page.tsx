import type { Metadata } from "next";
import { Suspense } from "react";
import { HomeView } from "@/components/HomeView";
import { Header } from "@/components/Header";

export const metadata: Metadata = { alternates: { canonical: "/" } };

/** What a slow phone shows before the collage arrives: the page itself, not a blank "Loading…". */
function Waiting() {
  return (
    <>
      <Header />
      <main id="main" className="relative mx-auto w-full max-w-[1180px] safe-x pb-10 flex-1">
        <section className="pt-9 sm:pt-12 pb-6">
          <h1 className="display text-[2.6rem] sm:text-[3.4rem]">Birds in the garden</h1>
          <p className="mono mt-3" style={{ color: "var(--muted)" }}>Listening…</p>
        </section>
        <div className="h-[420px]" aria-busy="true" />
      </main>
    </>
  );
}

export default function Page() {
  return (
    <Suspense fallback={<Waiting />}>
      <HomeView />
    </Suspense>
  );
}
