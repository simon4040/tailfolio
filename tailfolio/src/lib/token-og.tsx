import "server-only";
import { ImageResponse } from "next/og";
import { LogoMark } from "@/components/brand/logo";
import { getPoolOhlcv, getTokenDetail, getTokenRiskInput } from "@/lib/coingecko";
import { formatCompactOrDash, formatPct, formatTokenPrice } from "@/lib/format";
import { OG_SIZE, loadFont, renderOgCard } from "@/lib/og-card";
import { computeRisk, type RiskLevel } from "@/lib/risk";
import type { TokenDetail } from "@/lib/types";

const RISK_STYLE: Record<RiskLevel, { label: string; color: string }> = {
  low: { label: "Lower risk", color: "#34d399" },
  medium: { label: "Medium risk", color: "#fcd34d" },
  high: { label: "High risk", color: "#fb7185" },
  unknown: { label: "Risk: not enough data", color: "#9ca3af" },
};

/** Fetches a token logo and inlines it; returns null when it is missing, too large or not PNG/JPEG. */
export async function inlineLogo(url: string | null, symbol?: string): Promise<string | null> {
  const src = url ?? (symbol?.toUpperCase() === "SOL" ? "/brand/solana.svg" : null);
  if (!src) return null;
  try {
    if (src.startsWith("/")) {
      // Bundled asset from /public (for example the Solana mark).
      const { readFile } = await import("node:fs/promises");
      const { join } = await import("node:path");
      const file = await readFile(join(process.cwd(), "public", src));
      return `data:${src.endsWith(".svg") ? "image/svg+xml" : "image/png"};base64,${file.toString("base64")}`;
    }
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 3000);
    const res = await fetch(src, { signal: ctrl.signal });
    clearTimeout(timer);
    const type = res.headers.get("content-type")?.split(";")[0] ?? "";
    if (!res.ok || (type !== "image/png" && type !== "image/jpeg" && type !== "image/svg+xml")) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    return buf.length > 400_000 ? null : `data:${type};base64,${buf.toString("base64")}`;
  } catch {
    return null;
  }
}

/** Smooth-ish line and area paths for a series scaled into a w x h box. */
function chartPaths(values: number[], w: number, h: number, pad = 18) {
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const pts = values.map((v, i) => [(i / (values.length - 1)) * w, pad + (1 - (v - min) / span) * (h - pad * 2)] as const);
  const line = pts.map(([x, y], i) => `${i === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`).join(" ");
  const last = pts[pts.length - 1] as readonly [number, number];
  return { line, area: `${line} L${w} ${h} L0 ${h} Z`, last };
}

const pctLabel = (v: number | null) => (v == null ? "N/A" : formatPct(v));
const pctColor = (v: number | null) => (v == null ? "#9ca3af" : v >= 0 ? "#34d399" : "#fb7185");

export async function renderTokenOg(id: string): Promise<ImageResponse> {
  let token: TokenDetail;
  try {
    token = await getTokenDetail(id);
  } catch {
    return renderOgCard(); // unknown token or API hiccup: fall back to the site card
  }

  const mint = token.mint;
  const pool = token.poolAddress;
  const [riskRes, candlesRes, logo] = await Promise.all([
    mint ? Promise.allSettled([getTokenRiskInput(mint)]).then(([r]) => r) : Promise.resolve(null),
    mint && pool ? Promise.allSettled([getPoolOhlcv(pool, mint, "1h", undefined, 72)]).then(([r]) => r) : Promise.resolve(null),
    inlineLogo(token.logo, token.symbol),
  ]);

  const risk = riskRes && riskRes.status === "fulfilled" ? RISK_STYLE[computeRisk(riskRes.value).level] : null;
  let series = candlesRes && candlesRes.status === "fulfilled" ? candlesRes.value.map((c) => c.c) : [];
  if (series.length < 2) series = (token.charts[7].length > 1 ? token.charts[7] : token.charts[30]).map((p) => p.v);
  const up = series.length > 1 ? (series[series.length - 1] as number) >= (series[0] as number) : (token.change24h ?? 0) >= 0;
  const accent = up ? "#34d399" : "#fb7185";
  // The sparkline lives in the right half so it never runs under the text.
  const CW = 410;
  const CH = 220;
  const chart = series.length > 1 ? chartPaths(series, CW, CH) : null;

  const symbol = token.symbol.toUpperCase();
  const stats: [string, string][] = [
    ["Market cap", formatCompactOrDash(token.marketCapUsd ?? token.fdvUsd)],
    ["Volume 24h", formatCompactOrDash(token.volume24hUsd)],
    ["Liquidity", formatCompactOrDash(token.liquidityUsd)],
  ];
  const price = formatTokenPrice(token.priceUsd);
  const name = token.name.length > 26 ? `${token.name.slice(0, 25)}…` : token.name;

  const display = `${name}${symbol}${price}Tailfolio${pctLabel(token.change24h)}${pctLabel(token.change7d)}${risk?.label ?? ""}${stats.map((s) => s[1]).join("")}0123456789.,$%+-<>NAKMBT`;
  const body = `${stats.map((s) => s[0]).join("")}Powered by CoinGecko API24h7d${display}`;
  const fonts = (await Promise.all([loadFont("Space Grotesk", 700, display), loadFont("Inter", 500, body)])).filter((f): f is NonNullable<typeof f> => f !== null);

  const pill = (children: string, color: string) => (
    <div style={{ display: "flex", padding: "8px 20px", borderRadius: 999, border: `1.5px solid ${color}55`, backgroundColor: `${color}1f`, color, fontSize: 26, fontWeight: 500 }}>{children}</div>
  );

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          position: "relative",
          padding: "56px 72px 52px",
          color: "#f5f5f7",
          fontFamily: "Inter, sans-serif",
          backgroundColor: "#08080a",
          backgroundImage: `radial-gradient(55% 65% at 8% 0%, rgba(153,69,255,0.30), rgba(8,8,10,0) 70%), radial-gradient(45% 55% at 96% 6%, ${up ? "rgba(20,241,149,0.18)" : "rgba(251,113,133,0.16)"}, rgba(8,8,10,0) 70%)`,
        }}
      >
        {chart && (
          <svg width={CW} height={CH} viewBox={`0 0 ${CW} ${CH}`} fill="none" style={{ position: "absolute", right: 72, bottom: 112 }}>
            <defs>
              <linearGradient id="tk-area" x1="0" y1="0" x2="0" y2={CH} gradientUnits="userSpaceOnUse">
                <stop offset="0" stopColor={accent} stopOpacity="0.2" />
                <stop offset="1" stopColor={accent} stopOpacity="0" />
              </linearGradient>
            </defs>
            <path d={chart.area} fill="url(#tk-area)" />
            <path d={chart.line} stroke={accent} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
            <circle cx={chart.last[0] - 8} cy={chart.last[1]} r="8" fill={accent} />
          </svg>
        )}

        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
            {LogoMark({ size: 52, id: "tok" })}
            <div style={{ display: "flex", fontFamily: "Space Grotesk, Inter, sans-serif", fontSize: 34, fontWeight: 700, letterSpacing: "-0.04em" }}>
              <span>Tail</span>
              <span style={{ color: "#6fe3c4", marginLeft: -4 }}>folio</span>
            </div>
          </div>
          {risk && pill(risk.label, risk.color)}
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 22 }}>
            {logo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={logo} width={84} height={84} style={{ borderRadius: 999, objectFit: "cover" }} alt="" />
            ) : (
              <div style={{ display: "flex", alignItems: "center", justifyContent: "center", width: 84, height: 84, borderRadius: 999, backgroundImage: "linear-gradient(135deg, #9945ff, #14f195)", color: "#08080a", fontSize: 40, fontWeight: 700, fontFamily: "Space Grotesk, Inter, sans-serif" }}>
                {symbol.slice(0, 1)}
              </div>
            )}
            <div style={{ display: "flex", flexDirection: "column" }}>
              <div style={{ display: "flex", fontFamily: "Space Grotesk, Inter, sans-serif", fontSize: 48, fontWeight: 700, letterSpacing: "-0.03em", lineHeight: 1.05 }}>{name}</div>
              <div style={{ display: "flex", fontSize: 28, color: "#9ca3af", marginTop: 6 }}>{symbol}</div>
            </div>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 22 }}>
            <div style={{ display: "flex", fontFamily: "Space Grotesk, Inter, sans-serif", fontSize: 108, fontWeight: 700, letterSpacing: "-0.045em", lineHeight: 1 }}>{price}</div>
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <div style={{ display: "flex", fontSize: 22, color: "#9ca3af", width: 40 }}>24h</div>
                {pill(pctLabel(token.change24h), pctColor(token.change24h))}
              </div>
              {token.change7d != null && (
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <div style={{ display: "flex", fontSize: 22, color: "#9ca3af", width: 40 }}>7d</div>
                  {pill(pctLabel(token.change7d), pctColor(token.change7d))}
                </div>
              )}
            </div>
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between" }}>
          <div style={{ display: "flex", gap: 44 }}>
            {stats.map(([label, value]) => (
              <div key={label} style={{ display: "flex", flexDirection: "column" }}>
                <div style={{ display: "flex", fontSize: 20, color: "#9ca3af" }}>{label}</div>
                <div style={{ display: "flex", fontFamily: "Space Grotesk, Inter, sans-serif", fontSize: 34, fontWeight: 700, marginTop: 2 }}>{value}</div>
              </div>
            ))}
          </div>
          <div style={{ display: "flex", fontSize: 20, color: "#9ca3af" }}>Powered by CoinGecko API</div>
        </div>
      </div>
    ),
    { ...OG_SIZE, fonts: fonts.length ? fonts : undefined },
  );
}
