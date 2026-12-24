"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion, type PanInfo } from "framer-motion";
import { ArrowRight, ChevronLeft, ChevronRight, Coins, Landmark, Rocket, Zap } from "lucide-react";

interface Slide {
  id: string;
  label: string;
  title: string;
  text: string;
  href: string;
  icon: typeof Coins;
  from: string;
  to: string;
  chips: string[];
  /** Normalized sparkline points (0 to 1, higher is better) */
  line: number[];
}

const SLIDES: Slide[] = [
  {
    id: "crypto",
    label: "CRYPTO",
    title: "Solana tokens",
    text: "Trending, new and high-volume tokens, with quick picks and a risk check on each one.",
    href: "/radar",
    icon: Coins,
    from: "#9945ff",
    to: "#5f8bff",
    chips: ["Trending", "New pools", "Top volume"],
    line: [0.3, 0.38, 0.28, 0.46, 0.4, 0.62, 0.52, 0.78, 0.7, 0.9],
  },
  {
    id: "stocks",
    label: "STOCKS",
    title: "Tokenized stocks & ETFs",
    text: "Stocks and ETFs that trade as tokens on Solana, with live prices and daily moves.",
    href: "/radar?feed=stocks",
    icon: Landmark,
    from: "#14f195",
    to: "#38bdf8",
    chips: ["Stocks", "ETFs", "Live prices"],
    line: [0.42, 0.45, 0.5, 0.48, 0.55, 0.58, 0.62, 0.66, 0.72, 0.78],
  },
  {
    id: "preipo",
    label: "PRE-IPO",
    title: "Private companies",
    text: "Tokens tied to companies like OpenAI and SpaceX, compared across issuers.",
    href: "/radar?feed=preipo",
    icon: Rocket,
    from: "#fb923c",
    to: "#f472b6",
    chips: ["Compare issuers", "Price gap", "Risk check"],
    line: [0.15, 0.2, 0.22, 0.3, 0.38, 0.36, 0.55, 0.62, 0.82, 0.95],
  },
  {
    id: "elysium",
    label: "ELYSIUM",
    title: "Hyperliquid's L2",
    text: "An EVM portfolio and long-tail radar, with HyperCore prices read from Elysium's precompiles.",
    href: "/elysium",
    icon: Zap,
    from: "#22d3ee",
    to: "#818cf8",
    chips: ["Portfolio", "Radar", "HyperCore"],
    line: [0.5, 0.44, 0.52, 0.6, 0.55, 0.68, 0.64, 0.74, 0.8, 0.86],
  },
];

const INTERVAL = 5200;
const W = 160;
const H = 56;

const sparkPath = (pts: number[]) =>
  pts.map((v, i) => `${i === 0 ? "M" : "L"}${((i / (pts.length - 1)) * W).toFixed(1)} ${(H - v * H * 0.88 - 3).toFixed(1)}`).join(" ");

/** A premium, auto-advancing card carousel for the three markets. Swipe, tap the dots, or let it play. */
export function MarketCarousel() {
  const reduce = useReducedMotion();
  const [index, setIndex] = useState(0);
  const [dir, setDir] = useState(1);
  const [paused, setPaused] = useState(false);
  const [tick, setTick] = useState(0);
  const dragged = useRef(false);

  const go = useCallback((next: number, direction?: number) => {
    setDir(direction ?? (next > index ? 1 : -1));
    setIndex((next + SLIDES.length) % SLIDES.length);
    setTick((t) => t + 1);
  }, [index]);

  const playing = !paused && !reduce;
  useEffect(() => {
    if (!playing) return;
    const id = setTimeout(() => {
      setDir(1);
      setIndex((i) => (i + 1) % SLIDES.length);
      setTick((t) => t + 1);
    }, INTERVAL);
    return () => clearTimeout(id);
  }, [playing, index, tick]);

  // Pause while the tab is hidden so it never jumps ahead when you come back.
  useEffect(() => {
    const onVis = () => setPaused(document.visibilityState !== "visible");
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, []);

  const onDragEnd = (_: unknown, info: PanInfo) => {
    if (Math.abs(info.offset.x) > 48 || Math.abs(info.velocity.x) > 400) {
      go(index + (info.offset.x < 0 ? 1 : -1), info.offset.x < 0 ? 1 : -1);
    }
    setTimeout(() => (dragged.current = false), 60);
  };

  const slide = SLIDES[index] as Slide;

  return (
    <section
      role="region"
      aria-roledescription="carousel"
      aria-label="Markets"
      tabIndex={0}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      onKeyDown={(e) => {
        if (e.key === "ArrowRight") go(index + 1, 1);
        if (e.key === "ArrowLeft") go(index - 1, -1);
      }}
      className="group relative rounded-[28px] outline-none focus-visible:ring-2 focus-visible:ring-accent/50"
    >
      <div className="relative h-[250px] overflow-hidden rounded-[28px] border border-white/10 bg-surface/70 text-left shadow-[0_20px_60px_-30px_rgba(0,0,0,0.9)] backdrop-blur sm:h-[236px]">
        <AnimatePresence initial={false} custom={dir} mode="popLayout">
          <motion.div
            key={slide.id}
            custom={dir}
            variants={{
              enter: (d: number) => ({ opacity: 0, x: reduce ? 0 : d * 70, scale: reduce ? 1 : 0.97 }),
              center: { opacity: 1, x: 0, scale: 1 },
              exit: (d: number) => ({ opacity: 0, x: reduce ? 0 : d * -70, scale: reduce ? 1 : 0.97 }),
            }}
            initial="enter"
            animate="center"
            exit="exit"
            transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
            drag={reduce ? false : "x"}
            dragConstraints={{ left: 0, right: 0 }}
            dragElastic={0.18}
            onDragStart={() => (dragged.current = true)}
            onDragEnd={onDragEnd}
            className="absolute inset-0 cursor-grab touch-pan-y active:cursor-grabbing"
            aria-roledescription="slide"
            aria-label={`${slide.label}: ${slide.title}`}
          >
            <SlideBody slide={slide} reduce={!!reduce} onNavigate={(e) => dragged.current && e.preventDefault()} />
          </motion.div>
        </AnimatePresence>
      </div>

      <button
        type="button"
        onClick={() => go(index - 1, -1)}
        aria-label="Previous market"
        className="absolute left-2 top-1/2 hidden size-10 -translate-y-1/2 place-items-center rounded-full border border-white/10 bg-bg/60 text-fg opacity-0 backdrop-blur transition hover:bg-bg/80 group-hover:opacity-100 group-focus-within:opacity-100 sm:grid"
      >
        <ChevronLeft className="size-5" />
      </button>
      <button
        type="button"
        onClick={() => go(index + 1, 1)}
        aria-label="Next market"
        className="absolute right-2 top-1/2 hidden size-10 -translate-y-1/2 place-items-center rounded-full border border-white/10 bg-bg/60 text-fg opacity-0 backdrop-blur transition hover:bg-bg/80 group-hover:opacity-100 group-focus-within:opacity-100 sm:grid"
      >
        <ChevronRight className="size-5" />
      </button>

      <div className="mt-1 flex items-center justify-center gap-1">
        {SLIDES.map((s, i) => (
          <button
            key={s.id}
            type="button"
            onClick={() => go(i)}
            aria-label={`Show ${s.label}`}
            aria-current={i === index}
            className="flex h-11 w-12 items-center justify-center"
          >
            <span className="relative block h-1.5 w-full overflow-hidden rounded-full bg-border">
              {i === index &&
                (playing ? (
                  <motion.span
                    key={`${index}-${tick}`}
                    className="absolute inset-y-0 left-0 rounded-full"
                    style={{ background: `linear-gradient(90deg, ${s.from}, ${s.to})` }}
                    initial={{ width: "0%" }}
                    animate={{ width: "100%" }}
                    transition={{ duration: INTERVAL / 1000, ease: "linear" }}
                  />
                ) : (
                  <span className="absolute inset-0 rounded-full" style={{ background: `linear-gradient(90deg, ${s.from}, ${s.to})` }} />
                ))}
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}

function SlideBody({ slide, reduce, onNavigate }: { slide: Slide; reduce: boolean; onNavigate: (e: React.MouseEvent) => void }) {
  const Icon = slide.icon;
  const path = sparkPath(slide.line);
  const gid = `g-${slide.id}`;
  return (
    <Link href={slide.href} onClick={onNavigate} draggable={false} className="relative block size-full overflow-hidden p-5 outline-none sm:p-6">
      {/* color wash */}
      <div aria-hidden className="absolute inset-0" style={{ background: `linear-gradient(135deg, ${slide.from}33 0%, transparent 55%), linear-gradient(315deg, ${slide.to}26 0%, transparent 60%)` }} />
      {/* drifting orbs */}
      <motion.span
        aria-hidden
        className="absolute -right-10 -top-12 size-44 rounded-full blur-3xl"
        style={{ background: slide.from, opacity: 0.35 }}
        animate={reduce ? undefined : { x: [0, -18, 0], y: [0, 14, 0] }}
        transition={{ duration: 7, repeat: Infinity, ease: "easeInOut" }}
      />
      <motion.span
        aria-hidden
        className="absolute -bottom-16 left-10 size-40 rounded-full blur-3xl"
        style={{ background: slide.to, opacity: 0.22 }}
        animate={reduce ? undefined : { x: [0, 20, 0], y: [0, -12, 0] }}
        transition={{ duration: 9, repeat: Infinity, ease: "easeInOut" }}
      />
      {/* oversized icon watermark */}
      <motion.span
        aria-hidden
        className="absolute -right-4 top-6 text-white/[0.07]"
        animate={reduce ? undefined : { rotate: [0, 6, 0] }}
        transition={{ duration: 10, repeat: Infinity, ease: "easeInOut" }}
      >
        <Icon className="size-40" strokeWidth={1.2} />
      </motion.span>

      <div className="relative flex h-full flex-col">
        <div className="flex items-center gap-3">
          <span className="grid size-11 place-items-center rounded-2xl border border-white/15 bg-white/10 backdrop-blur" style={{ boxShadow: `0 0 28px -6px ${slide.from}` }}>
            <Icon className="size-5" />
          </span>
          <p className="bg-clip-text text-sm font-semibold tracking-[0.28em] text-transparent" style={{ backgroundImage: `linear-gradient(90deg, ${slide.from}, ${slide.to})` }}>
            {slide.label}
          </p>
        </div>

        <h3 className="mt-3.5 text-[22px] font-semibold leading-tight tracking-tight sm:text-2xl">{slide.title}</h3>
        <p className="mt-1.5 max-w-[17rem] text-pretty text-sm leading-relaxed text-muted sm:max-w-sm">{slide.text}</p>

        <div className="mt-auto flex items-end justify-between gap-3">
          <ul className="flex flex-wrap gap-1.5">
            {slide.chips.map((c, i) => (
              <motion.li
                key={c}
                initial={reduce ? false : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.25 + i * 0.08, duration: 0.35 }}
                className="rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-[11px] text-fg/80"
              >
                {c}
              </motion.li>
            ))}
          </ul>
          <span className="inline-flex shrink-0 items-center gap-1 text-sm font-medium" style={{ color: slide.to }}>
            Explore <ArrowRight className="size-4" />
          </span>
        </div>

        {/* animated sparkline */}
        <svg aria-hidden viewBox={`0 0 ${W} ${H}`} className="absolute right-0 top-2 hidden h-14 w-40 sm:block" fill="none">
          <defs>
            <linearGradient id={gid} x1="0" x2="1" y1="0" y2="0">
              <stop offset="0" stopColor={slide.from} />
              <stop offset="1" stopColor={slide.to} />
            </linearGradient>
          </defs>
          <path d={path} pathLength={1} className="spark-draw" stroke={`url(#${gid})`} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </div>
    </Link>
  );
}
