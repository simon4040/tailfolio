"use client";

import { useState } from "react";
import { ImageIcon } from "lucide-react";
import { ImageShareDialog } from "@/components/share/image-share-dialog";

const COPY = {
  new: { title: "Top new launches", text: "The top new token launches on Solana right now, ranked by 24h volume, on Tailfolio." },
  trending: { title: "Trending tokens", text: "The trending Solana tokens right now, on Tailfolio." },
  volume: { title: "Top volume tokens", text: "The highest-volume Solana tokens right now, on Tailfolio." },
} as const;

/** Opens a preview of the generated "top launches" card for the feed being viewed. */
export function ShareLaunchesButton({ feed }: { feed: "trending" | "new" | "volume" }) {
  const [open, setOpen] = useState(false);
  const copy = COPY[feed];
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2.5 text-xs transition hover:bg-border hover:text-fg active:scale-95"
      >
        <ImageIcon className="size-3.5" /> Share card
      </button>
      <ImageShareDialog
        open={open}
        onClose={() => setOpen(false)}
        title={`Share: ${copy.title}`}
        imagePath={`/api/share/launches?feed=${feed}`}
        filename={`tailfolio-${feed}-solana.png`}
        ratio={1}
        text={`${copy.text} Powered by CoinGecko API.`}
        linkPath={feed === "new" ? "/radar?feed=new" : feed === "volume" ? "/radar?feed=volume" : "/radar"}
      />
    </>
  );
}
