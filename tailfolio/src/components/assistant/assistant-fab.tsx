"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { Sparkles } from "lucide-react";
import { useAssistant } from "./assistant-provider";
import { ChatPanel } from "./chat-panel";

export function AssistantFab() {
  const pathname = usePathname();
  const { open, setOpen } = useAssistant();
  // The assistant is built around Solana data, so its floating button is hidden on its own page and on /elysium.
  const onAssistantPage = pathname.startsWith("/assistant") || pathname.startsWith("/elysium");
  const [tucked, setTucked] = useState(false);

  // Tuck the button away while scrolling down so it never covers content; it returns on scroll up.
  useEffect(() => {
    let last = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      if (Math.abs(y - last) < 8) return;
      setTucked(y > last && y > 120);
      last = y;
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, setOpen]);

  if (onAssistantPage) return null;

  return (
    <>
      <AnimatePresence>
        {!open && (
          <motion.button
            key="fab"
            initial={{ scale: 0.6, opacity: 0 }}
            animate={tucked ? { scale: 0.7, opacity: 0, y: 16 } : { scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.6, opacity: 0 }}
            whileHover={{ scale: 1.06 }}
            whileTap={{ scale: 0.94 }}
            style={{ pointerEvents: tucked ? "none" : "auto" }}
            onClick={() => setOpen(true)}
            aria-label="Open AI assistant"
            className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom))] right-3 z-40 grid size-12 place-items-center rounded-full bg-gradient-to-br from-[#9945ff] to-[#14f195] opacity-95 shadow-[0_6px_22px_rgba(153,69,255,0.4)] md:bottom-6 md:right-6 md:size-14"
          >
            <Sparkles className="size-5 text-black md:size-6" />
          </motion.button>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {open && (
          <>
            <motion.div key="scrim" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setOpen(false)} className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm md:hidden" />
            <motion.div
              key="panel"
              role="dialog"
              aria-label="AI assistant"
              initial={{ opacity: 0, y: 40 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 40 }}
              transition={{ type: "spring", damping: 30, stiffness: 340 }}
              className="fixed inset-x-0 bottom-0 z-50 h-[85dvh] overflow-hidden rounded-t-3xl border border-border bg-surface/95 shadow-2xl backdrop-blur-xl md:inset-x-auto md:bottom-6 md:right-6 md:h-[620px] md:w-[400px] md:rounded-3xl"
            >
              <ChatPanel onClose={() => setOpen(false)} />
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </>
  );
}
