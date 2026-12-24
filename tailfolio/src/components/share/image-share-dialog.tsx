"use client";

import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { Check, Download, Link2, Share2, X } from "lucide-react";
import { toast } from "@/lib/toast";

interface Props {
  open: boolean;
  onClose: () => void;
  title: string;
  /** Relative path of the generated image, e.g. /api/share/activity?mint=... */
  imagePath: string;
  filename: string;
  /** Width / height of the image, used to keep the preview from jumping. */
  ratio: number;
  /** Text for the post, without the link. */
  text: string;
  /** Page the post should link to (relative or absolute). Defaults to the current page. */
  linkPath?: string;
  /** Optional controls shown under the preview (for example a privacy toggle). */
  children?: ReactNode;
}

export function ImageShareDialog({ open, onClose, title, imagePath, filename, ratio, text, linkPath, children }: Props) {
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const [copied, setCopied] = useState(false);
  const canNativeShare = typeof navigator !== "undefined" && typeof navigator.share === "function";
  // Rendered in a portal: ancestors with backdrop-filter would otherwise trap position:fixed.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  useEffect(() => {
    setLoaded(false);
    setFailed(false);
  }, [imagePath, open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);

  const pageUrl = () => (linkPath ? new URL(linkPath, window.location.origin).toString() : window.location.href);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(pageUrl());
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      toast("Couldn't copy the link", { tone: "error" });
    }
  };

  const fetchBlob = async () => {
    const res = await fetch(imagePath);
    if (!res.ok) throw new Error("image failed");
    return res.blob();
  };

  const download = async () => {
    try {
      const blob = await fetchBlob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      a.click();
      URL.revokeObjectURL(url);
      toast("Image saved", { tone: "success" });
    } catch {
      toast("Couldn't create the image. Try again.", { tone: "error" });
    }
  };

  const share = async () => {
    try {
      const blob = await fetchBlob();
      const file = new File([blob], filename, { type: "image/png" });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], text, url: pageUrl() });
      } else {
        await navigator.share({ title, text, url: pageUrl() });
      }
    } catch {
      /* cancelled */
    }
  };

  if (!mounted) return null;
  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[70] grid place-items-center overflow-y-auto bg-black/65 p-3 backdrop-blur-sm sm:p-4" onClick={onClose}>
          <motion.div
            role="dialog"
            aria-label={title}
            initial={{ opacity: 0, y: 20, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.97 }}
            transition={{ type: "spring", damping: 28, stiffness: 320 }}
            onClick={(e) => e.stopPropagation()}
            className="my-auto w-full max-w-md rounded-3xl border border-border bg-surface p-4 shadow-2xl sm:p-5"
          >
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-medium">{title}</h2>
              <button onClick={onClose} aria-label="Close" className="grid size-10 place-items-center rounded-xl text-muted hover:bg-border hover:text-fg"><X className="size-4" /></button>
            </div>

            <div className="relative mx-auto max-h-[56dvh] overflow-hidden rounded-2xl border border-border bg-bg" style={{ aspectRatio: String(ratio) }}>
              {!loaded && !failed && <div className="absolute inset-0 animate-pulse bg-border/60" />}
              {failed ? (
                <div className="absolute inset-0 grid place-items-center p-6 text-center text-sm text-muted">We couldn&rsquo;t build this image right now. Try again in a moment.</div>
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img key={imagePath} src={imagePath} alt={title} onLoad={() => setLoaded(true)} onError={() => setFailed(true)} className={`size-full object-contain transition-opacity ${loaded ? "opacity-100" : "opacity-0"}`} />
              )}
            </div>

            {children}

            <div className="mt-4 grid grid-cols-2 gap-2">
              <button onClick={() => void download()} disabled={!loaded} className="inline-flex h-11 items-center justify-center gap-2 rounded-xl share-cta text-sm disabled:opacity-50"><Download className="size-4" /> Save image</button>
              {canNativeShare ? (
                <button onClick={() => void share()} disabled={!loaded} className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-border text-sm hover:bg-border disabled:opacity-50"><Share2 className="size-4" /> Share…</button>
              ) : (
                <button onClick={() => void copy()} className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-border text-sm hover:bg-border">
                  {copied ? <Check className="size-4 text-emerald-400" /> : <Link2 className="size-4" />} {copied ? "Copied" : "Copy link"}
                </button>
              )}
              <a
                href={`https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(typeof window === "undefined" ? "" : pageUrl())}`}
                target="_blank"
                rel="noopener noreferrer"
                className="col-span-2 inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-border text-sm hover:bg-border"
              >
                Post on X
              </a>
            </div>
            <p className="mt-3 text-[11px] leading-relaxed text-muted">Save the image first, then attach it to your post. Data from CoinGecko API. Information only, not financial advice.</p>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
