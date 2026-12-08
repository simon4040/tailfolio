import { ImageResponse } from "next/og";
import type { NextRequest } from "next/server";
import { LogoMark } from "@/components/brand/logo";
import { getTokenDetail, getTokenRiskInput } from "@/lib/coingecko";
import { formatCompactUsd } from "@/lib/format";
import { loadFont } from "@/lib/og-card";
import { inlineLogo } from "@/lib/token-og";

const MINT_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const W = 1080;
const H = 1350;

/** Pool age as a short label like "10H" or "3D". */
function ageLabel(iso: string | null): string | null {
  if (!iso) return null;
  const ms = Date.now() - new Date(iso).getTime();
  if (!Number.isFinite(ms) || ms < 0) return null;
  const hours = ms / 3_600_000;
  if (hours < 1) return "UNDER 1H";
  if (hours < 48) return `${Math.round(hours)}H`;
  const days = hours / 24;
  return days < 90 ? `${Math.round(days)}D` : `${Math.round(days / 30)}MO`;
}

function heat(ratio: number): { label: string; color: string } {
  if (ratio < 2) return { label: "CALM", color: "#34d399" };
  if (ratio < 8) return { label: "BUSY", color: "#bef264" };
  if (ratio < 25) return { label: "HOT", color: "#fbbf24" };
  return { label: "EXTREME", color: "#fb7185" };
}

/**
 * 1080x1350 "loud vs real" card: 24h volume against pool liquidity for one Solana token.
 * Everything comes from CoinGecko data fetched here, never from query params, so the
 * numbers on the card cannot be forged through the URL.
 */
export async function GET(req: NextRequest) {
  const mint = req.nextUrl.searchParams.get("mint") ?? "";
  if (!MINT_RE.test(mint)) return Response.json({ error: "Invalid mint" }, { status: 400 });

  const [detail, risk] = await Promise.allSettled([getTokenDetail(mint), getTokenRiskInput(mint)]);
  if (detail.status !== "fulfilled") return Response.json({ error: "Token not found" }, { status: 404 });
  const token = detail.value;
  const volume = token.volume24hUsd ?? (risk.status === "fulfilled" ? risk.value.volume24hUsd : null);
  const liquidity = token.liquidityUsd ?? (risk.status === "fulfilled" ? risk.value.liquidityUsd : null);
  if (!volume || !liquidity || volume <= 0 || liquidity <= 0) return Response.json({ error: "Not enough data" }, { status: 404 });

  const age = ageLabel(risk.status === "fulfilled" ? risk.value.poolCreatedAt : null);
  const logo = await inlineLogo(token.logo, token.symbol);

  const ratio = volume / liquidity;
  const level = heat(ratio);
  const ratioText = ratio >= 100 ? `${Math.round(ratio)}×` : ratio >= 10 ? `~${Math.round(ratio)}×` : `${ratio.toFixed(1)}×`;
  const volText = formatCompactUsd(volume);
  const liqText = formatCompactUsd(liquidity);
  const symbol = `$${token.symbol.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 10) || "TOKEN"}`;
  const meta = [symbol, age ? `POOL AGE ${age}` : null, `ACTIVITY: ${level.label}`].filter(Boolean).join("   ·   ");
  const date = new Date().toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

  // Bars: volume is always full height, liquidity is scaled to it (never below a visible sliver).
  const BAR_AREA = 500;
  const volH = Math.max(12, Math.min(BAR_AREA, Math.round(BAR_AREA * Math.min(1, volume / liquidity))));
  const liqH = Math.max(12, Math.min(BAR_AREA, Math.round(BAR_AREA * Math.min(1, liquidity / volume))));
  const line2Chars = `THROUGH A ${liqText} POOL.`.length;
  const headSize = Math.min(92, Math.floor(940 / (line2Chars * 0.6)));

  const copy = "Volume tells you how loud it is. Liquidity tells you how much is actually there.";
  const fontText = `${meta} ${volText} ${liqText} ${ratioText} TRADED THROUGH A POOL. IN 24 HOURS ${copy} Tailfolio Powered by CoinGecko API ${date} VOLUME ÷ LIQUIDITY IN 24H LIQUIDITY 24H VOLUME Activity is a heat signal, not a verdict. Not financial advice. 0123456789$.,~×÷·:-ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz`;
  const [display, body] = await Promise.all([loadFont("Space Grotesk", 700, fontText), loadFont("Inter", 500, fontText)]);
  const fonts = [display, body].filter((f): f is NonNullable<typeof f> => f !== null);
  const dFam = display ? "Space Grotesk" : "sans-serif";
  const bFam = body ? "Inter" : "sans-serif";

  return new ImageResponse(
    (
      <div
        style={{
          width: W,
          height: H,
          display: "flex",
          flexDirection: "column",
          padding: 64,
          background: "#07070a",
          backgroundImage:
            "radial-gradient(circle at 12% 0%, rgba(153,69,255,0.28), rgba(0,0,0,0) 45%), radial-gradient(circle at 100% 40%, rgba(190,242,100,0.12), rgba(0,0,0,0) 40%), linear-gradient(rgba(255,255,255,0.05) 1px, rgba(0,0,0,0) 1px), linear-gradient(90deg, rgba(255,255,255,0.05) 1px, rgba(0,0,0,0) 1px)",
          backgroundSize: "100% 100%, 100% 100%, 54px 54px, 54px 54px",
          color: "#f4f4f5",
          fontFamily: bFam,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 18, fontSize: 25, letterSpacing: 2.5, color: "#a1a1aa" }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {logo && <img src={logo} alt="" width={46} height={46} style={{ borderRadius: 23 }} />}
          <span>{meta}</span>
        </div>

        <div style={{ display: "flex", flexDirection: "column", marginTop: 34, fontFamily: dFam, fontWeight: 700, fontSize: headSize, lineHeight: 1.04, letterSpacing: -2 }}>
          <div style={{ display: "flex", gap: 22 }}>
            <span style={{ color: "#bef264" }}>{volText}</span>
            <span>TRADED</span>
          </div>
          <div style={{ display: "flex", gap: 22 }}>
            <span>THROUGH A</span>
            <span style={{ color: "#fb7185" }}>{liqText}</span>
            <span>POOL.</span>
          </div>
        </div>

        <div style={{ display: "flex", position: "relative", flexGrow: 1, marginTop: 36 }}>
          {/* baseline */}
          <div style={{ position: "absolute", left: 0, right: 0, bottom: 62, height: 2, background: "rgba(255,255,255,0.22)" }} />
          {/* volume bar */}
          <div
            style={{
              position: "absolute",
              left: 24,
              bottom: 64,
              width: 360,
              height: volH,
              display: "flex",
              justifyContent: "center",
              paddingTop: 22,
              background: "#bef264",
              boxShadow: "0 0 90px rgba(190,242,100,0.35)",
              color: "#0b0f05",
              fontFamily: dFam,
              fontWeight: 700,
              fontSize: 64,
              letterSpacing: -1.5,
            }}
          >
            {volText}
          </div>
          <div style={{ position: "absolute", left: 24, bottom: 14, width: 360, display: "flex", justifyContent: "center", fontSize: 24, letterSpacing: 2.5, color: "#a1a1aa" }}>24H VOLUME</div>

          {/* ratio */}
          <div style={{ position: "absolute", left: 384, top: 20, width: 312, display: "flex", flexDirection: "column", alignItems: "center" }}>
            <div style={{ display: "flex", fontFamily: dFam, fontWeight: 700, fontSize: ratioText.length > 4 ? 112 : 140, lineHeight: 1, letterSpacing: -4, color: level.color }}>{ratioText}</div>
            <div style={{ display: "flex", marginTop: 10, fontSize: 22, letterSpacing: 2, color: "#a1a1aa" }}>VOLUME ÷ LIQUIDITY</div>
            <div style={{ display: "flex", marginTop: 2, fontSize: 22, letterSpacing: 2, color: "#a1a1aa" }}>IN 24 HOURS</div>
          </div>

          {/* liquidity bar */}
          <div style={{ position: "absolute", right: 24, bottom: 64 + liqH + 14, width: 300, display: "flex", justifyContent: "center", fontFamily: dFam, fontWeight: 700, fontSize: 60, letterSpacing: -1.5, color: "#fb7185" }}>{liqText}</div>
          <div style={{ position: "absolute", right: 24, bottom: 64, width: 300, height: liqH, background: "#fb7185", boxShadow: "0 0 50px rgba(251,113,133,0.4)" }} />
          <div style={{ position: "absolute", right: 24, bottom: 14, width: 300, display: "flex", justifyContent: "center", fontSize: 24, letterSpacing: 2.5, color: "#a1a1aa" }}>LIQUIDITY</div>
        </div>

        <div style={{ display: "flex", fontSize: 31, lineHeight: 1.35, color: "#d4d4d8", maxWidth: 900 }}>{copy}</div>

        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginTop: 34 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
            {LogoMark({ size: 52 })}
            <div style={{ display: "flex", fontFamily: dFam, fontWeight: 700, fontSize: 36, letterSpacing: -1 }}>
              <span>Tail</span>
              <span style={{ color: "#14f195", marginLeft: -5 }}>folio</span>
            </div>
          </div>
          <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", fontSize: 22, color: "#a1a1aa" }}>
            <span>Powered by CoinGecko API · {date}</span>
            <span style={{ marginTop: 4, color: "#71717a" }}>Activity is a heat signal, not a verdict. Not financial advice.</span>
          </div>
        </div>
      </div>
    ),
    { width: W, height: H, fonts, headers: { "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600" } },
  );
}
