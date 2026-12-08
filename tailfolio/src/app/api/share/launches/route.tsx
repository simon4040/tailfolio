import { ImageResponse } from "next/og";
import type { NextRequest } from "next/server";
import { LogoMark } from "@/components/brand/logo";
import { getRadarTokens } from "@/lib/coingecko";
import { formatCompactUsd } from "@/lib/format";
import { loadFont } from "@/lib/og-card";
import { inlineLogo } from "@/lib/token-og";
import type { RadarToken } from "@/lib/types";

const SIZE = 1080;
const MIN_LIQUIDITY = 25_000;
const MIN_VOLUME = 25_000;
const COUNT = 15;

const TITLES = {
  new: ["The Top New Launches", "On Solana Right Now"],
  trending: ["Trending Tokens", "On Solana Right Now"],
  volume: ["Top Volume Tokens", "On Solana Right Now"],
} as const;
type FeedKey = keyof typeof TITLES;

const symbolOf = (t: RadarToken) => t.symbol.replace(/[^A-Za-z0-9]/g, "").slice(0, 8) || "?";

/**
 * 1080x1080 "top launches" card built from CoinGecko on-chain data. Tokens with very thin
 * liquidity or volume are skipped, so the card is not a list of dust. Data is fetched here,
 * never read from the URL.
 */
export async function GET(req: NextRequest) {
  const raw = req.nextUrl.searchParams.get("feed") ?? "new";
  const feed: FeedKey = raw === "trending" || raw === "volume" ? raw : "new";

  let tokens: RadarToken[];
  try {
    tokens = await getRadarTokens(feed);
  } catch {
    return Response.json({ error: "Data unavailable" }, { status: 502 });
  }
  const ranked = tokens
    .filter((t) => t.liquidityUsd >= MIN_LIQUIDITY && t.volume24h >= MIN_VOLUME)
    .sort((a, b) => (feed === "trending" ? 0 : b.volume24h - a.volume24h))
    .slice(0, COUNT);
  if (ranked.length < 5) return Response.json({ error: "Not enough tokens to build the card" }, { status: 404 });

  const logos = await Promise.all(ranked.map((t) => inlineLogo(t.logo, t.symbol)));
  const items = ranked.map((t, i) => ({ symbol: symbolOf(t), logo: logos[i] ?? null, change: t.change24h }));
  const rows: (typeof items)[] = [];
  for (let i = 0; i < items.length; i += 5) rows.push(items.slice(i, i + 5));

  const date = new Date().toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
  const [line1, line2] = TITLES[feed];
  const sub = `Ranked by 24h volume · liquidity above ${formatCompactUsd(MIN_LIQUIDITY)} · ${date}`;
  const fontText = `${line1} ${line2} ${sub} Tailfolio Powered by CoinGecko API Information only, not financial advice. 0123456789.,%+-−·:$ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz${items.map((i) => i.symbol).join("")}`;
  const [display, body] = await Promise.all([loadFont("Space Grotesk", 700, fontText), loadFont("Inter", 500, fontText)]);
  const fonts = [display, body].filter((f): f is NonNullable<typeof f> => f !== null);
  const dFam = display ? "Space Grotesk" : "sans-serif";
  const bFam = body ? "Inter" : "sans-serif";

  return new ImageResponse(
    (
      <div
        style={{
          width: SIZE,
          height: SIZE,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          padding: "56px 48px 44px",
          background: "#050508",
          backgroundImage:
            "radial-gradient(ellipse at 50% 62%, rgba(153,69,255,0.30), rgba(0,0,0,0) 62%), radial-gradient(circle at 92% 8%, rgba(20,241,149,0.16), rgba(0,0,0,0) 38%), radial-gradient(circle at 6% 96%, rgba(95,139,255,0.16), rgba(0,0,0,0) 40%)",
          color: "#f4f4f5",
          fontFamily: bFam,
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", fontFamily: dFam, fontWeight: 700, fontSize: 70, lineHeight: 1.05, letterSpacing: -2 }}>
          <div style={{ display: "flex" }}>{line1}</div>
          <div style={{ display: "flex", backgroundImage: "linear-gradient(90deg, #a45cff, #5f8bff, #14f195)", backgroundClip: "text", color: "transparent" }}>{line2}</div>
        </div>
        <div style={{ display: "flex", marginTop: 16, fontSize: 22, color: "#a1a1aa", letterSpacing: 0.5 }}>{sub}</div>

        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", flexGrow: 1, justifyContent: "center", gap: 30 }}>
          {rows.map((row, r) => (
            <div key={r} style={{ display: "flex", justifyContent: "center", gap: 34 }}>
              {row.map((it, i) => {
                const up = (it.change ?? 0) >= 0;
                return (
                  <div key={`${it.symbol}-${i}`} style={{ display: "flex", flexDirection: "column", alignItems: "center", width: 164 }}>
                    <div
                      style={{
                        display: "flex",
                        width: 116,
                        height: 116,
                        borderRadius: 58,
                        padding: 4,
                        backgroundImage: "linear-gradient(135deg, #a45cff, #14f195)",
                      }}
                    >
                      {it.logo ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={it.logo} alt="" width={108} height={108} style={{ borderRadius: 54, background: "#111116" }} />
                      ) : (
                        <div style={{ display: "flex", alignItems: "center", justifyContent: "center", width: 108, height: 108, borderRadius: 54, background: "#15151c", fontFamily: dFam, fontWeight: 700, fontSize: 44 }}>
                          {it.symbol.slice(0, 1).toUpperCase()}
                        </div>
                      )}
                    </div>
                    <div style={{ display: "flex", marginTop: 12, fontFamily: dFam, fontWeight: 700, fontSize: 26, color: "#34f5a3", letterSpacing: -0.3 }}>{it.symbol}</div>
                    <div style={{ display: "flex", marginTop: 2, fontSize: 21, color: it.change == null ? "#71717a" : up ? "#34d399" : "#fb7185" }}>
                      {it.change == null ? "N/A" : `${up ? "+" : "−"}${Math.abs(it.change).toFixed(it.change > 999 ? 0 : 1)}%`}
                    </div>
                  </div>
                );
              })}
            </div>
          ))}
        </div>

        <div style={{ display: "flex", width: "100%", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
            {LogoMark({ size: 52 })}
            <div style={{ display: "flex", fontFamily: dFam, fontWeight: 700, fontSize: 36, letterSpacing: -1 }}>
              <span>Tail</span>
              <span style={{ color: "#14f195", marginLeft: -5 }}>folio</span>
            </div>
          </div>
          <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", fontSize: 21, color: "#a1a1aa" }}>
            <span>Powered by CoinGecko API</span>
            <span style={{ marginTop: 4, color: "#71717a" }}>Information only, not financial advice.</span>
          </div>
        </div>
      </div>
    ),
    { width: SIZE, height: SIZE, fonts, headers: { "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600" } },
  );
}
