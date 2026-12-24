import { ImageResponse } from "next/og";
import type { NextRequest } from "next/server";
import { LogoMark } from "@/components/brand/logo";
import { loadFont } from "@/lib/og-card";

const COLORS = ["#34d399", "#38bdf8", "#a45cff", "#fbbf24", "#f472b6"];

const num = (v: string | null): number | null => {
  if (v == null || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

/**
 * 1200x630 share card for an Elysium portfolio. Everything comes from query params and nothing is
 * fetched here, so people choose what to reveal: leave out `v` to hide the balance.
 *   v = total USD (optional) · c = 24h change % · h = "HYPE:62.1,USDC:20" · a = short address
 */
export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const value = num(sp.get("v"));
  const change = num(sp.get("c"));
  const address = (sp.get("a") ?? "").replace(/[^A-Za-z0-9….]/g, "").slice(0, 14);
  const rows = (sp.get("h") ?? "")
    .split(",")
    .slice(0, 5)
    .map((entry) => {
      const [symbol = "", pct = "0"] = entry.split(":");
      return { symbol: symbol.replace(/[^A-Za-z0-9]/g, "").slice(0, 8) || "?", pct: Math.min(100, Math.max(0, Number(pct) || 0)) };
    })
    .filter((r) => r.pct > 0);

  const up = (change ?? 0) >= 0;
  const changeColor = change == null ? "#a1a1aa" : up ? "#34d399" : "#fb7185";
  const changeText = change == null ? "24h change unavailable" : `${up ? "+" : "−"}${Math.abs(change).toFixed(2)}% today`;
  const headline = value != null ? `$${Math.round(value).toLocaleString("en-US")}` : change == null ? "Elysium" : `${up ? "+" : "−"}${Math.abs(change).toFixed(2)}%`;
  const text = `${headline} ${changeText} My Elysium portfolio Tailfolio Powered by CoinGecko API Information only, not financial advice. Elysium ${address} ${rows.map((r) => `${r.symbol}${r.pct.toFixed(1)}`).join("")} 0123456789.,%+−-:$ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz`;
  const [display, body] = await Promise.all([loadFont("Space Grotesk", 700, text), loadFont("Inter", 500, text)]);
  const fonts = [display, body].filter((f): f is NonNullable<typeof f> => f !== null);
  const dFam = display ? "Space Grotesk" : "sans-serif";
  const bFam = body ? "Inter" : "sans-serif";

  return new ImageResponse(
    (
      <div
        style={{
          width: 1200,
          height: 630,
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "52px 64px",
          background: "#06080a",
          backgroundImage:
            "radial-gradient(circle at 12% 0%, rgba(52,211,153,0.28), rgba(0,0,0,0) 46%), radial-gradient(circle at 96% 100%, rgba(56,189,248,0.22), rgba(0,0,0,0) 48%)",
          color: "#f4f4f5",
          fontFamily: bFam,
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
            {LogoMark({ size: 52 })}
            <div style={{ display: "flex", fontFamily: dFam, fontWeight: 700, fontSize: 34, letterSpacing: -1 }}>
              <span>Tail</span>
              <span style={{ color: "#14f195", marginLeft: -5 }}>folio</span>
            </div>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "10px 20px", borderRadius: 999, border: "1px solid rgba(52,211,153,0.5)", background: "rgba(52,211,153,0.1)", color: "#6ee7b7", fontSize: 24 }}>
            Elysium{address ? ` · ${address}` : ""}
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex", fontSize: 28, color: "#a1a1aa" }}>My Elysium portfolio</div>
          <div style={{ display: "flex", marginTop: 6, fontFamily: dFam, fontWeight: 700, fontSize: 132, lineHeight: 1, letterSpacing: -4 }}>{headline}</div>
          <div style={{ display: "flex", marginTop: 12, fontSize: 40, color: changeColor }}>{changeText}</div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          {rows.length > 0 && (
            <div style={{ display: "flex", width: "100%", height: 18, borderRadius: 9, overflow: "hidden", background: "rgba(255,255,255,0.08)" }}>
              {rows.map((r, i) => (
                <div key={r.symbol + i} style={{ display: "flex", width: `${r.pct}%`, background: COLORS[i % COLORS.length] }} />
              ))}
            </div>
          )}
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end" }}>
            <div style={{ display: "flex", gap: 26, fontSize: 26 }}>
              {rows.map((r, i) => (
                <div key={r.symbol + i} style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <div style={{ display: "flex", width: 14, height: 14, borderRadius: 7, background: COLORS[i % COLORS.length] }} />
                  <span style={{ fontWeight: 700 }}>{r.symbol}</span>
                  <span style={{ color: "#a1a1aa" }}>{r.pct.toFixed(r.pct >= 10 ? 0 : 1)}%</span>
                </div>
              ))}
            </div>
            <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", fontSize: 20, color: "#a1a1aa" }}>
              <span>Powered by CoinGecko API</span>
              <span style={{ marginTop: 4, color: "#71717a" }}>Information only, not financial advice.</span>
            </div>
          </div>
        </div>
      </div>
    ),
    { width: 1200, height: 630, fonts, headers: { "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600" } },
  );
}
