import { ImageResponse } from "next/og";
import type { NextRequest } from "next/server";
import { LogoMark } from "@/components/brand/logo";
import { getPoolOhlcv, getTokensByMints } from "@/lib/coingecko";
import { formatCompactOrDash } from "@/lib/format";
import { loadFont } from "@/lib/og-card";
import { inlineLogo } from "@/lib/token-og";
import type { Timeframe } from "@/lib/types";

const W = 1200;
const H = 630;
const MINT_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const COLORS = ["#a45cff", "#14f195", "#38bdf8", "#fbbf24"];
const RANGES = {
  "24h": { tf: "15m", seconds: 86_400, label: "24H" },
  "7d": { tf: "1h", seconds: 604_800, label: "7D" },
  "30d": { tf: "4h", seconds: 2_592_000, label: "30D" },
} as const satisfies Record<string, { tf: Timeframe; seconds: number; label: string }>;

const CH_W = 700; // chart panel inner width
const CH_H = 316;
const PAD = 26;

const pctText = (v: number) => `${v >= 0 ? "+" : "−"}${Math.abs(v).toFixed(Math.abs(v) >= 100 ? 0 : 1)}%`;

/**
 * 1200x630 premium comparison card. Token data and price history are fetched here (the URL only
 * carries mints and a range), so a link cannot be used to forge numbers.
 */
export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const mints = [...new Set((sp.get("tokens") ?? "").split(",").filter((m) => MINT_RE.test(m)))].slice(0, 4);
  const rangeKey = (sp.get("range") ?? "7d") as keyof typeof RANGES;
  const range = RANGES[rangeKey] ?? RANGES["7d"];
  if (mints.length === 0) return Response.json({ error: "Add at least one token" }, { status: 400 });

  let tokens;
  try {
    tokens = await getTokensByMints(mints);
  } catch {
    return Response.json({ error: "Data unavailable" }, { status: 502 });
  }
  const byMint = new Map(tokens.map((t) => [t.mint, t]));

  const loaded = await Promise.all(
    mints.map(async (mint, i) => {
      const t = byMint.get(mint);
      if (!t) return null;
      const [candles, logo] = await Promise.all([
        t.poolAddress ? getPoolOhlcv(t.poolAddress, mint, range.tf, undefined, 300).catch(() => []) : Promise.resolve([]),
        inlineLogo(t.logo, t.symbol),
      ]);
      return { t, candles, logo, color: COLORS[i % COLORS.length] as string };
    }),
  );
  const items = loaded.filter((x): x is NonNullable<typeof x> => x !== null);
  if (items.length === 0) return Response.json({ error: "Tokens not found" }, { status: 404 });

  // Align every series to the same window, ending at the most recent candle we have.
  const latest = Math.max(0, ...items.map((i) => i.candles[i.candles.length - 1]?.t ?? 0));
  const from = latest - range.seconds;
  const series = items.map((it) => {
    const win = it.candles.filter((c) => c.t >= from);
    const base = win[0]?.c ?? 0;
    const pts = base > 0 ? win.map((c) => ({ t: c.t, pct: (c.c / base - 1) * 100 })) : [];
    return { ...it, pts, final: pts.length > 1 ? (pts[pts.length - 1] as { pct: number }).pct : null };
  });
  const drawable = series.filter((s) => s.pts.length > 1);
  if (drawable.length === 0) return Response.json({ error: "Not enough price history" }, { status: 404 });

  const allPct = drawable.flatMap((s) => s.pts.map((p) => p.pct));
  const lo = Math.min(0, ...allPct);
  const hi = Math.max(0, ...allPct);
  const span = hi - lo || 1;
  const tMin = Math.min(...drawable.flatMap((s) => s.pts.map((p) => p.t)));
  const tMax = Math.max(...drawable.flatMap((s) => s.pts.map((p) => p.t)));
  const xOf = (t: number) => PAD + ((t - tMin) / (tMax - tMin || 1)) * (CH_W - PAD * 2);
  const yOf = (v: number) => PAD + (1 - (v - lo) / span) * (CH_H - PAD * 2);
  const paths = drawable.map((s) => {
    const stride = Math.max(1, Math.ceil(s.pts.length / 140));
    const pts = s.pts.filter((_, i) => i % stride === 0 || i === s.pts.length - 1);
    const d = pts.map((p, i) => `${i === 0 ? "M" : "L"}${xOf(p.t).toFixed(1)} ${yOf(p.pct).toFixed(1)}`).join(" ");
    const last = pts[pts.length - 1] as { t: number; pct: number };
    return { mint: s.t.mint, color: s.color, d, endX: xOf(last.t), endY: yOf(last.pct) };
  });
  const zeroY = yOf(0);

  const ranked = [...series].sort((a, b) => (b.final ?? -Infinity) - (a.final ?? -Infinity));
  const symbolOf = (s: (typeof series)[number]) => s.t.symbol.replace(/[^A-Za-z0-9]/g, "").slice(0, 8).toUpperCase() || "?";
  const names = items.map((i) => i.t.symbol.replace(/[^A-Za-z0-9]/g, "").slice(0, 8).toUpperCase() || "?");
  const date = new Date().toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
  const headerRight = `Token comparison · ${range.label}`;
  const foot = `Price change since the start of the period · ${date}`;
  const fontText = `${headerRight} ${foot} vs BEST Liq Vol N/A Tailfolio Powered by CoinGecko API Information only, not financial advice. 0123456789.,%+-−·:$ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz${names.join("")}`;
  const [display, body] = await Promise.all([loadFont("Space Grotesk", 700, fontText), loadFont("Inter", 500, fontText)]);
  const fonts = [display, body].filter((f): f is NonNullable<typeof f> => f !== null);
  const dFam = display ? "Space Grotesk" : "sans-serif";
  const bFam = body ? "Inter" : "sans-serif";
  const gridLines = [0.25, 0.5, 0.75].map((f) => PAD + f * (CH_H - PAD * 2));

  return new ImageResponse(
    (
      <div
        style={{
          width: W,
          height: H,
          display: "flex",
          flexDirection: "column",
          padding: "40px 52px 34px",
          background: "#060609",
          backgroundImage:
            "radial-gradient(circle at 6% 4%, rgba(153,69,255,0.30), rgba(0,0,0,0) 42%), radial-gradient(circle at 96% 8%, rgba(20,241,149,0.16), rgba(0,0,0,0) 38%), radial-gradient(circle at 70% 110%, rgba(56,189,248,0.14), rgba(0,0,0,0) 45%)",
          color: "#f4f4f5",
          fontFamily: bFam,
        }}
      >
        {/* header */}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            {LogoMark({ size: 44 })}
            <div style={{ display: "flex", fontFamily: dFam, fontWeight: 700, fontSize: 30, letterSpacing: -1 }}>
              <span>Tail</span>
              <span style={{ color: "#14f195", marginLeft: -4 }}>folio</span>
            </div>
          </div>
          <div style={{ display: "flex", padding: "9px 20px", borderRadius: 999, border: "1px solid rgba(255,255,255,0.16)", background: "rgba(255,255,255,0.05)", fontSize: 21, letterSpacing: 1.5, color: "#d4d4d8" }}>
            {headerRight}
          </div>
        </div>

        {/* title */}
        <div style={{ display: "flex", alignItems: "center", marginTop: 18, fontFamily: dFam, fontWeight: 700, fontSize: names.length > 3 ? 46 : 56, letterSpacing: -1.5, lineHeight: 1.05 }}>
          {items.map((it, i) => (
            <div key={it.t.mint} style={{ display: "flex", alignItems: "center" }}>
              {i > 0 && <div style={{ display: "flex", margin: "0 18px", fontSize: 30, color: "#71717a", fontFamily: bFam, fontWeight: 500 }}>vs</div>}
              <div style={{ display: "flex", width: 16, height: 16, borderRadius: 8, background: it.color, marginRight: 12 }} />
              <div style={{ display: "flex" }}>{names[i]}</div>
            </div>
          ))}
        </div>

        {/* body */}
        <div style={{ display: "flex", marginTop: 20, gap: 28 }}>
          <div
            style={{
              display: "flex",
              position: "relative",
              width: CH_W,
              height: CH_H,
              borderRadius: 26,
              border: "1px solid rgba(255,255,255,0.1)",
              background: "rgba(255,255,255,0.035)",
              overflow: "hidden",
            }}
          >
            <svg width={CH_W} height={CH_H} viewBox={`0 0 ${CH_W} ${CH_H}`} style={{ position: "absolute", left: 0, top: 0 }}>
              {gridLines.map((y) => (
                <path key={y} d={`M${PAD} ${y.toFixed(1)} H${CH_W - PAD}`} stroke="rgba(255,255,255,0.07)" strokeWidth={1} />
              ))}
              <path d={`M${PAD} ${zeroY.toFixed(1)} H${CH_W - PAD}`} stroke="rgba(255,255,255,0.35)" strokeWidth={1.5} strokeDasharray="6 7" />
              {paths.map((p) => (
                <path key={`${p.mint}-g`} d={p.d} stroke={p.color} strokeOpacity={0.2} strokeWidth={11} strokeLinecap="round" strokeLinejoin="round" fill="none" />
              ))}
              {paths.map((p) => (
                <path key={p.mint} d={p.d} stroke={p.color} strokeWidth={4} strokeLinecap="round" strokeLinejoin="round" fill="none" />
              ))}
              {paths.map((p) => (
                <circle key={`${p.mint}-d`} cx={p.endX} cy={p.endY} r={7} fill={p.color} stroke="#060609" strokeWidth={3} />
              ))}
            </svg>
            <div style={{ position: "absolute", left: 16, top: yOf(hi) - 11, display: "flex", fontSize: 18, color: "#a1a1aa" }}>{hi > 0 && zeroY - yOf(hi) > 30 ? pctText(hi) : ""}</div>
            <div style={{ position: "absolute", left: 16, top: zeroY - 24, display: "flex", fontSize: 18, color: "#d4d4d8" }}>0%</div>
            <div style={{ position: "absolute", left: 16, top: yOf(lo) - 12, display: "flex", fontSize: 18, color: "#a1a1aa" }}>{lo < 0 && yOf(lo) - zeroY > 30 ? pctText(lo) : ""}</div>
          </div>

          <div style={{ display: "flex", flexDirection: "column", flex: 1, gap: 10, height: CH_H }}>
            {ranked.map((s, i) => {
              const up = (s.final ?? 0) >= 0;
              return (
                <div
                  key={s.t.mint}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    flex: 1,
                    padding: "0 18px",
                    borderRadius: 20,
                    border: i === 0 && s.final != null && s.final > (ranked[1]?.final ?? Infinity) ? "1px solid rgba(52,211,153,0.45)" : "1px solid rgba(255,255,255,0.09)",
                    background: i === 0 && s.final != null && s.final > (ranked[1]?.final ?? Infinity) ? "rgba(52,211,153,0.08)" : "rgba(255,255,255,0.035)",
                  }}
                >
                  {s.logo ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={s.logo} alt="" width={46} height={46} style={{ borderRadius: 23, background: "#111116" }} />
                  ) : (
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "center", width: 46, height: 46, borderRadius: 23, background: "#15151c", fontFamily: dFam, fontWeight: 700, fontSize: 22 }}>
                      {symbolOf(s).slice(0, 1)}
                    </div>
                  )}
                  <div style={{ display: "flex", flexDirection: "column", marginLeft: 14, flex: 1 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                      <div style={{ display: "flex", width: 11, height: 11, borderRadius: 6, background: s.color }} />
                      <div style={{ display: "flex", fontFamily: dFam, fontWeight: 700, fontSize: 28, letterSpacing: -0.5 }}>{symbolOf(s)}</div>
                      {i === 0 && s.final != null && ranked.length > 1 && s.final > (ranked[1]?.final ?? Infinity) && (
                        <div style={{ display: "flex", padding: "2px 10px", borderRadius: 999, background: "rgba(52,211,153,0.2)", color: "#6ee7b7", fontSize: 15, letterSpacing: 1 }}>BEST</div>
                      )}
                    </div>
                    <div style={{ display: "flex", marginTop: 3, fontSize: 16, color: "#a1a1aa" }}>
                      {`Liq ${formatCompactOrDash(s.t.liquidityUsd)} · Vol ${formatCompactOrDash(s.t.volume24h)}`}
                    </div>
                  </div>
                  <div style={{ display: "flex", marginLeft: 12, fontFamily: dFam, fontWeight: 700, fontSize: 34, letterSpacing: -1, color: s.final == null ? "#71717a" : up ? "#34d399" : "#fb7185" }}>
                    {s.final == null ? "N/A" : pctText(s.final)}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* footer */}
        <div style={{ display: "flex", flex: 1, alignItems: "flex-end", justifyContent: "space-between", fontSize: 18, color: "#8b8b95" }}>
          <div style={{ display: "flex" }}>{foot}</div>
          <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end" }}>
            <span>Powered by CoinGecko API</span>
            <span style={{ marginTop: 2, color: "#63636d" }}>Information only, not financial advice.</span>
          </div>
        </div>
      </div>
    ),
    { width: W, height: H, fonts, headers: { "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600" } },
  );
}
