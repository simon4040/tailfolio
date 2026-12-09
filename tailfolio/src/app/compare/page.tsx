import type { Metadata } from "next";
import { CompareView } from "@/components/compare/compare-view";

const MINT_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const parseMints = (raw: unknown) =>
  [...new Set((typeof raw === "string" ? raw : "").split(",").filter((m) => MINT_RE.test(m)))].slice(0, 4);

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export async function generateMetadata({ searchParams }: { searchParams: SearchParams }): Promise<Metadata> {
  const sp = await searchParams;
  const mints = parseMints(sp.tokens);
  const title = "Compare tokens | Tailfolio";
  const description = "Compare up to four Solana tokens or tokenized stocks side by side: performance, liquidity, volume and risk.";
  // Shared comparison links get a card with the actual chart as their social preview.
  const range = sp.range === "24h" || sp.range === "30d" ? sp.range : "7d";
  const image = mints.length ? `/api/share/compare?tokens=${mints.join(",")}&range=${range}` : undefined;
  return {
    title,
    description,
    openGraph: { title, description, ...(image ? { images: [{ url: image, width: 1200, height: 630 }] } : {}) },
    twitter: { card: "summary_large_image", title, description, ...(image ? { images: [image] } : {}) },
  };
}

export default async function ComparePage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const mints = parseMints(sp.tokens);
  return <CompareView initialMints={mints} />;
}
