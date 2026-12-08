"use client";

import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check, Download, Link2, Share2, X } from "lucide-react";
import type { PortfolioResponse } from "@/lib/types";

function buildSharePath(data: PortfolioResponse, showBalance: boolean): string {
  const p = new URLSearchParams();
  if (showBalance) p.set("v", String(Math.round(data.totalUsd)));
  p.set("c", data.change24hPct.toFixed(2));
  p.set(
    "h",
    data.holdings
      .slice(0, 5)
      .map((h) => `${h.symbol.replace(/[^A-Za-z0-9]/g, "").slice(0, 8)}:${data.totalUsd > 0 ? ((h.valueUsd / data.totalUsd) * 100).toFixed(1) : "0"}`)
      .join(","),
  );
  p.set("a", `${data.address.slice(0, 4)}…${data.address.slice(-4)}`);
  return `/api/share/portfolio?${p.toString()}`;
}

export function ShareDialog({ open, onClose, data }: { open: boolean; onClose: () => void; data: PortfolioResponse }) {
  const [showBalance, setShowBalance] = useState(false); // private by default
  const [loaded, setLoaded] = useState(false);
  const [copied, setCopied] = useState(false);
  const path = useMemo(() => buildSharePath(data, showBalance), [data, showBalance]);
  const canNativeShare = typeof navigator !== "undefined" && typeof navigator.share === "function";

  useEffect(() => setLoaded(false), [path]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const absolute = () => `${window.location.origin}${path}`;
  const text = `My Solana portfolio on Tailfolio (${data.change24hPct >= 0 ? "+" : ""}${data.change24hPct.toFixed(2)}% today)`;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(absolute());
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      /* clipboard blocked */
    }
  };

  const download = async () => {
    const blob = await (await fetch(path)).blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "tailfolio-portfolio.png";
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[70] grid place-items-center bg-black/60 p-4 backdrop-blur-sm" onClick={onClose}>
          <motion.div
            role="dialog"
            aria-label="Share portfolio"
            initial={{ opacity: 0, y: 20, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.97 }}
            transition={{ type: "spring", damping: 28, stiffness: 320 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl rounded-3xl border border-border bg-surface p-4 shadow-2xl sm:p-5"
          >
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-medium">Share your portfolio</h2>
              <button onClick={onClose} aria-label="Close" className="grid size-8 place-items-center rounded-lg text-muted hover:bg-border hover:text-fg"><X className="size-4" /></button>
            </div>

            <div className="relative aspect-[1200/630] overflow-hidden rounded-2xl border border-border bg-bg">
              {!loaded && <div className="absolute inset-0 animate-pulse bg-border/60" />}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img key={path} src={path} alt="Portfolio share card" onLoad={() => setLoaded(true)} className={`size-full object-cover transition-opacity ${loaded ? "opacity-100" : "opacity-0"}`} />
            </div>

            <label className="mt-4 flex cursor-pointer items-center justify-between gap-3 rounded-2xl border border-border px-4 py-3 text-sm">
              <span>
                Show total balance
                <span className="block text-xs text-muted">Off by default. Only % change and allocation are shown.</span>
              </span>
              <input type="checkbox" checked={showBalance} onChange={(e) => setShowBalance(e.target.checked)} className="size-4 accent-[#14f195]" />
            </label>

            <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
              <button onClick={() => void download()} className="inline-flex h-10 items-center justify-center gap-2 rounded-xl share-cta text-sm"><Download className="size-4" /> Save</button>
              <button onClick={() => void copy()} className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-border text-sm hover:bg-border">
                {copied ? <Check className="size-4 text-emerald-400" /> : <Link2 className="size-4" />} {copied ? "Copied" : "Copy link"}
              </button>
              <a
                href={`https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}`}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => void copy()}
                className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-border text-sm hover:bg-border"
              >
                Post on X
              </a>
              {canNativeShare && (
                <button onClick={() => void navigator.share({ title: "Tailfolio", text, url: absolute() }).catch(() => {})} className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-border text-sm hover:bg-border"><Share2 className="size-4" /> Share…</button>
              )}
            </div>
            <p className="mt-3 text-[11px] text-muted">“Post on X” also copies the image link, so you can paste it into your post.</p>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
