const STYLES = {
  coingecko: "border-amber-300/30 bg-amber-300/10 text-amber-200",
  elysium: "border-emerald-400/30 bg-emerald-400/10 text-emerald-300",
  hyperevm: "border-sky-400/30 bg-sky-400/10 text-sky-300",
} as const;

const LABELS = {
  coingecko: "CoinGecko API",
  elysium: "Elysium EL1Read",
  hyperevm: "HyperEVM L1Read",
} as const;

/** Tells the viewer where a number comes from: CoinGecko, or an onchain precompile read. */
export function SourceBadge({ kind, className = "" }: { kind: keyof typeof STYLES; className?: string }) {
  return (
    <span className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide ${STYLES[kind]} ${className}`}>
      <span className="size-1.5 rounded-full bg-current opacity-80" aria-hidden />
      {LABELS[kind]}
    </span>
  );
}
