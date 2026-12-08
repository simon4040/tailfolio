/**
 * Tailfolio brand. A "T" whose stem sweeps into a long tail that ends in a data point:
 * the long tail of the Solana token market, drawn as one continuous stroke.
 * Plain SVG with no hooks, so it also renders inside next/og images.
 */

interface LogoMarkProps {
  size?: number;
  /** Unique gradient id prefix when several marks share a page */
  id?: string;
  /** "tile" is the rounded app tile; "bleed" fills the whole square (for OS icon masks) */
  variant?: "tile" | "bleed";
  /** Glow and trailing data point. Turn off for tiny sizes. */
  detail?: boolean;
}

export function LogoMark({ size = 32, id = "tf", variant = "tile", detail = true }: LogoMarkProps) {
  const bleed = variant === "bleed";
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden>
      <defs>
        <linearGradient id={`${id}-bg`} x1="6" y1="0" x2="58" y2="64" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#1d1d29" />
          <stop offset="1" stopColor="#09090d" />
        </linearGradient>
        <linearGradient id={`${id}-fg`} x1="14" y1="14" x2="52" y2="50" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#a45cff" />
          <stop offset="0.5" stopColor="#5f8bff" />
          <stop offset="1" stopColor="#14f195" />
        </linearGradient>
        <linearGradient id={`${id}-gloss`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffffff" stopOpacity="0.12" />
          <stop offset="1" stopColor="#ffffff" stopOpacity="0" />
        </linearGradient>
        <radialGradient id={`${id}-glow`} cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#8b5cf6" stopOpacity="0.34" />
          <stop offset="1" stopColor="#8b5cf6" stopOpacity="0" />
        </radialGradient>
      </defs>

      {bleed ? (
        <rect width="64" height="64" fill={`url(#${id}-bg)`} />
      ) : (
        <rect width="64" height="64" rx="18" fill={`url(#${id}-bg)`} />
      )}
      {detail && <circle cx="30" cy="34" r="27" fill={`url(#${id}-glow)`} />}
      {bleed && <rect width="64" height="30" fill={`url(#${id}-gloss)`} />}
      {!bleed && <rect x="1" y="1" width="62" height="30" rx="17" fill={`url(#${id}-gloss)`} />}
      {!bleed && <rect x="0.75" y="0.75" width="62.5" height="62.5" rx="17.25" stroke="#ffffff" strokeOpacity="0.14" strokeWidth="1.5" />}

      <path d="M16 20H48" stroke={`url(#${id}-fg)`} strokeWidth="9" strokeLinecap="round" />
      <path d="M32 20V36C32 43.5 37.5 47.5 46 46" stroke={`url(#${id}-fg)`} strokeWidth="9" strokeLinecap="round" />
      {detail && <circle cx="54" cy="45.6" r="2.6" fill="#14f195" />}
    </svg>
  );
}

const GRADIENT_TEXT = "bg-gradient-to-r from-[#a45cff] via-[#5f8bff] to-[#14f195] bg-clip-text text-transparent";

/** "Tail" in solid ink, "folio" in the brand gradient. Uses the brand display font when loaded. */
export function Wordmark({ className = "" }: { className?: string }) {
  return (
    <span className={`font-[family-name:var(--font-brand)] font-semibold tracking-[-0.035em] ${className}`}>
      <span>Tail</span>
      <span className={GRADIENT_TEXT}>folio</span>
    </span>
  );
}

export function Logo({ size = 32, className = "" }: { size?: number; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      <LogoMark size={size} id="tf-nav" />
      <Wordmark className="hidden text-[19px] leading-none min-[400px]:inline" />
    </span>
  );
}
