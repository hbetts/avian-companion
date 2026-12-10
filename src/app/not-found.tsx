import type { Metadata } from "next";
import Link from "next/link";
import { Header } from "@/components/Header";

export const metadata: Metadata = { title: "Page not found", robots: { index: false } };

export default function NotFound() {
  return (
    <>
      <Header />
      <main id="main" className="relative mx-auto w-full max-w-[1180px] safe-x flex-1 flex flex-col items-start justify-center py-24">
        <p className="mono" style={{ color: "var(--muted)" }}>404</p>
        <h1 className="display text-[2.4rem] sm:text-[3rem] mt-2">Nothing singing here.</h1>
        <p className="mt-3 text-[15px] max-w-md" style={{ color: "var(--muted)" }}>
          This page doesn’t exist, or the bird it was about has flown. Every bird heard in the garden is on the front page.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link href="/" className="btn-primary tap">
            See the birds
          </Link>
          <Link href="/stats" className="btn tap" style={{ background: "var(--surface)", color: "var(--ink)" }}>
            Stats
          </Link>
        </div>
      </main>
    </>
  );
}
