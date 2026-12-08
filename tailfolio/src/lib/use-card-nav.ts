"use client";

import { useRouter } from "next/navigation";
import type { MouseEvent } from "react";

type Router = ReturnType<typeof useRouter>;

const INTERACTIVE = "a,button,input,select,textarea,label,summary,[role=button],[role=tab]";

/** Opens `href` when a card is clicked anywhere that is not itself a link or control (Watch, Alert, GeckoTerminal...). */
export function handleCardClick(e: MouseEvent, router: Router, href: string) {
  if ((e.target as HTMLElement).closest(INTERACTIVE)) return;
  // Let people select text without being thrown to another page.
  if (window.getSelection()?.toString()) return;
  if (e.metaKey || e.ctrlKey || e.button === 1) {
    window.open(href, "_blank", "noopener");
    return;
  }
  router.push(href);
}

/** Spread onto a card element to make the whole card a tap target. Keyboard users still use the card's own link. */
export function useCardNav(href: string, onWarm?: () => void) {
  const router = useRouter();
  return {
    onClick: (e: MouseEvent) => handleCardClick(e, router, href),
    onPointerEnter: () => {
      router.prefetch(href);
      onWarm?.();
    },
  };
}
