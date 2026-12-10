import type { Metadata } from "next";
import { StatsView } from "@/components/StatsView";

const description = "How many birds, how often and when: the numbers behind the birds heard in the garden.";

export const metadata: Metadata = {
  title: "Stats",
  description,
  alternates: { canonical: "/stats" },
  openGraph: { title: "Stats · Betts’ Birds", description, url: "/stats" },
  twitter: { title: "Stats · Betts’ Birds", description },
};

export default function StatsPage() {
  return <StatsView />;
}
