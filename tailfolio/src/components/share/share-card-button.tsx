"use client";

import { Sparkles } from "lucide-react";

const SIZES = {
  sm: "h-9 gap-1.5 px-3.5 text-xs",
  md: "h-11 gap-2 px-5 text-sm",
} as const;

/** The branded call to action for generating a share image. */
export function ShareCardButton({
  onClick,
  label = "Share card",
  size = "sm",
  className = "",
}: {
  onClick: () => void;
  label?: string;
  size?: keyof typeof SIZES;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`${label}: create a shareable image`}
      className={`share-cta inline-flex shrink-0 items-center justify-center rounded-full ${SIZES[size]} ${className}`}
    >
      <Sparkles className={size === "md" ? "size-4" : "size-3.5"} aria-hidden /> {label}
    </button>
  );
}
