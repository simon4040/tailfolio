import { ImageResponse } from "next/og";
import { LogoMark } from "@/components/brand/logo";

const SIZES = new Set([192, 512]);

/** Square app icons for "Add to Home Screen" (referenced by the web app manifest). */
export async function GET(_req: Request, { params }: { params: Promise<{ size: string }> }) {
  const size = Number((await params).size);
  if (!SIZES.has(size)) return new Response("Not found", { status: 404 });
  return new ImageResponse(<div style={{ display: "flex", width: size, height: size }}>{LogoMark({ size, variant: "bleed", detail: false })}</div>, { width: size, height: size });
}
