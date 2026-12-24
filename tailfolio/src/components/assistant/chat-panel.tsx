"use client";

import { Fragment, useEffect, useRef, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { useWallet } from "@solana/wallet-adapter-react";
import { motion } from "framer-motion";
import { ArrowUp, RotateCcw, Sparkles, X, Zap } from "lucide-react";
import { WalletButton } from "@/components/wallet-button";
import { useEvmWallet } from "@/lib/elysium/use-evm-wallet";
import { formatClock } from "@/lib/format";
import { useAssistant, type ChatMessage } from "./assistant-provider";

const PORTFOLIO_PROMPTS = [
  "How is my portfolio performing today?",
  "Which of my holdings moved the most in the last 24h?",
  "How concentrated is my portfolio?",
  "How much have I made or lost trading, and on which tokens?",
];
const DISCOVER_PROMPTS = [
  "Show trending long-tail tokens under $5M market cap",
  "Which new pools already have real liquidity?",
  "Which tokenized stocks moved the most today?",
  "Which OpenAI tokens exist on Solana, and which issuer has the most liquidity?",
];
const COMPARE_PROMPTS = ["Compare SOL with BONK and JUP"];
const ELY_PORTFOLIO_PROMPTS = ["How is my Elysium portfolio doing today?", "Which of my tokens moved the most in 24h?", "What is my HyperCore exposure?"];
const ELY_CORE_PROMPTS = ["How do HyperCore prices compare with CoinGecko right now?", "Which HyperCore books are thin?", "Is the HYPE price in line across sources?"];
const ELY_DISCOVER_PROMPTS = ["Show HyperEVM long-tail tokens under $5M with real liquidity", "Which new pools launched on HyperEVM today?", "What is trending on Elysium?"];
const TOKEN_PROMPTS = ["Is this token risky?", "What stands out about this token?"];

const TOOL_LABELS: Record<string, string> = {
  get_portfolio: "Your portfolio",
  get_radar: "Radar",
  search_token: "Token search",
  get_market_coins: "Market data",
  get_token_risk: "Risk check",
  get_tokenized_stocks: "Tokenized stocks",
  get_pre_ipo_assets: "Pre-IPO tokens",
  get_wallet_pnl: "Profit and loss",
};

/** Tiny renderer for the subset of markdown the assistant is asked to use: paragraphs, "- " bullets, **bold**. */
function RichText({ text }: { text: string }) {
  const inline = (s: string): ReactNode[] =>
    s.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
      part.startsWith("**") && part.endsWith("**") ? <strong key={i} className="font-semibold">{part.slice(2, -2)}</strong> : <Fragment key={i}>{part}</Fragment>,
    );

  const blocks: ReactNode[] = [];
  let bullets: string[] = [];
  const flush = () => {
    if (bullets.length === 0) return;
    blocks.push(
      <ul key={`ul-${blocks.length}`} className="space-y-1.5 pl-4">
        {bullets.map((b, i) => (
          <li key={i} className="list-disc marker:text-muted">{inline(b)}</li>
        ))}
      </ul>,
    );
    bullets = [];
  };

  for (const line of text.split("\n")) {
    const m = /^\s*[-*•]\s+(.*)$/.exec(line);
    if (m) bullets.push(m[1] ?? "");
    else {
      flush();
      if (line.trim()) blocks.push(<p key={`p-${blocks.length}`}>{inline(line)}</p>);
    }
  }
  flush();
  return <div className="space-y-2.5">{blocks}</div>;
}

function Bubble({ m }: { m: ChatMessage }) {
  if (m.role === "user") {
    return (
      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="flex justify-end">
        <p className="max-w-[85%] rounded-2xl rounded-br-md bg-fg px-4 py-2.5 text-sm text-bg">{m.content}</p>
      </motion.div>
    );
  }
  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="flex gap-2.5">
      <span className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-full bg-gradient-to-br from-[#9945ff] to-[#14f195]">
        <Sparkles className="size-3.5 text-black" />
      </span>
      <div className="min-w-0 flex-1 space-y-2">
        <div className="text-sm leading-relaxed"><RichText text={m.content} /></div>
        <p className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-muted">
          <Zap className={`size-3 ${m.tools && m.tools.length > 0 ? "text-accent" : "text-muted"}`} />
          {m.tools && m.tools.length > 0 ? (
            <>
              Based on live data from{" "}
              <a href="https://www.coingecko.com/en/api?utm_source=tailfolio&utm_medium=referral" target="_blank" rel="noopener noreferrer" className="font-medium text-fg/80 underline-offset-4 hover:text-fg hover:underline">
                CoinGecko API
              </a>{" "}
              · {m.tools.map((t) => TOOL_LABELS[t] ?? t).join(", ")}
              {m.at ? <span className="tabular-nums"> · {formatClock(m.at)}</span> : null}
            </>
          ) : (
            "General answer, no live data used"
          )}
        </p>
      </div>
    </motion.div>
  );
}

function PromptGroup({ title, prompts, onPick, disabled = false, children }: { title: string; prompts: string[]; onPick: (text: string) => void; disabled?: boolean; children?: ReactNode }) {
  return (
    <div className="space-y-2">
      <p className="text-[11px] uppercase tracking-wider text-muted">{title}</p>
      {children}
      <div className="flex flex-col gap-2">
        {prompts.map((p) => (
          <button
            key={p}
            type="button"
            disabled={disabled}
            onClick={() => onPick(p)}
            className="min-h-11 rounded-2xl border border-border px-4 py-2.5 text-left text-sm transition hover:bg-border active:scale-[0.99] disabled:pointer-events-none disabled:opacity-40"
          >
            {p}
          </button>
        ))}
      </div>
    </div>
  );
}

function Typing() {
  return (
    <div className="flex items-center gap-2.5" aria-label="Assistant is thinking">
      <span className="grid size-7 place-items-center rounded-full bg-border"><Sparkles className="size-3.5 text-muted" /></span>
      <div className="flex gap-1">
        {[0, 1, 2].map((i) => (
          <motion.span key={i} className="size-1.5 rounded-full bg-muted" animate={{ opacity: [0.25, 1, 0.25] }} transition={{ duration: 1, repeat: Infinity, delay: i * 0.15 }} />
        ))}
      </div>
    </div>
  );
}

export function ChatPanel({ onClose }: { onClose?: () => void }) {
  const { messages, loading, error, send, retry, reset } = useAssistant();
  const { publicKey } = useWallet();
  const evm = useEvmWallet();
  const pathname = usePathname();
  const onToken = pathname.startsWith("/token/");
  const onElysium = pathname.startsWith("/elysium");
  const hasWallet = onElysium ? !!evm.address : !!publicKey;
  const [draft, setDraft] = useState("");
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Only follow the conversation once it exists, so the suggested prompts stay visible from the top.
    if (messages.length === 0 && !loading && !error) return;
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [messages, loading, error]);

  const submit = () => {
    if (!draft.trim() || loading) return;
    void send(draft);
    setDraft("");
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="flex items-center gap-3 border-b border-border px-4 py-3">
        <span className="grid size-9 place-items-center rounded-xl bg-gradient-to-br from-[#9945ff] to-[#14f195]"><Sparkles className="size-4 text-black" /></span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium leading-tight">Tailfolio AI</p>
          <p className="truncate text-xs text-muted">{hasWallet ? "Wallet connected · live CoinGecko data" : "Connect a wallet to ask about your portfolio"}</p>
        </div>
        {messages.length > 0 && (
          <button onClick={reset} aria-label="New chat" className="grid size-8 place-items-center rounded-lg text-muted hover:bg-border hover:text-fg"><RotateCcw className="size-4" /></button>
        )}
        {onClose && (
          <button onClick={onClose} aria-label="Close assistant" className="grid size-8 place-items-center rounded-lg text-muted hover:bg-border hover:text-fg"><X className="size-4" /></button>
        )}
      </header>

      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-4 py-5">
        {messages.length === 0 && (
          <div className="space-y-5 py-2">
            <div>
              <p className="text-lg font-medium">{onElysium ? "Ask about Elysium and HyperCore" : "Ask about your portfolio or the long tail"}</p>
              <p className="mt-1 text-pretty text-sm text-muted">Answers are based on live CoinGecko data. If the data isn’t there, I’ll say so instead of guessing.</p>
            </div>
            {onElysium ? (
              <>
                <PromptGroup title="Your portfolio" prompts={ELY_PORTFOLIO_PROMPTS} onPick={(t) => void send(t)} disabled={!evm.address}>
                  {!evm.address && (
                    <div className="flex flex-col gap-3 rounded-2xl border border-dashed border-border px-3.5 py-3">
                      <p className="text-xs text-muted">Connect an EVM wallet to ask about your holdings.</p>
                      <button type="button" onClick={() => void evm.connect()} className="inline-flex min-h-11 items-center justify-center rounded-xl bg-fg px-4 text-sm font-medium text-bg transition active:scale-95">Connect wallet</button>
                    </div>
                  )}
                </PromptGroup>
                <PromptGroup title="HyperCore" prompts={ELY_CORE_PROMPTS} onPick={(t) => void send(t)} />
                <PromptGroup title="Discover" prompts={ELY_DISCOVER_PROMPTS} onPick={(t) => void send(t)} />
              </>
            ) : (
              <>
                {onToken && <PromptGroup title="This token" prompts={TOKEN_PROMPTS} onPick={(t) => void send(t)} />}
                <PromptGroup title="Your portfolio" prompts={PORTFOLIO_PROMPTS} onPick={(t) => void send(t)} disabled={!publicKey}>
                  {!publicKey && (
                    <div className="flex flex-col gap-3 rounded-2xl border border-dashed border-border px-3.5 py-3">
                      <p className="text-xs text-muted">Connect a wallet to ask about your holdings.</p>
                      <div className="[&_.wallet-adapter-button]:w-full [&_.wallet-adapter-button]:justify-center [&_.wallet-adapter-button]:whitespace-nowrap">
                        <WalletButton />
                      </div>
                    </div>
                  )}
                </PromptGroup>
                <PromptGroup title="Discover" prompts={DISCOVER_PROMPTS} onPick={(t) => void send(t)} />
                <PromptGroup title="Compare" prompts={COMPARE_PROMPTS} onPick={(t) => void send(t)} />
              </>
            )}
          </div>
        )}

        {messages.map((m) => <Bubble key={m.id} m={m} />)}
        {loading && <Typing />}
        {error && (
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-rose-400/20 bg-rose-400/5 px-4 py-3 text-sm">
            <span className="text-rose-300">{error}</span>
            <button onClick={retry} className="shrink-0 text-xs font-medium hover:underline">Retry</button>
          </div>
        )}
        <div ref={endRef} />
      </div>

      <form
        onSubmit={(e) => { e.preventDefault(); submit(); }}
        className="flex items-center gap-2 border-t border-border p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
      >
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={onElysium ? "Ask about Elysium or HyperCore…" : "Ask about your portfolio or the long tail…"}
          maxLength={500}
          className="h-11 min-w-0 flex-1 rounded-xl border border-border bg-transparent px-4 text-sm outline-none placeholder:text-muted focus:border-fg/30"
        />
        <button type="submit" disabled={!draft.trim() || loading} aria-label="Send" className="grid size-11 shrink-0 place-items-center rounded-xl bg-fg text-bg transition-opacity disabled:opacity-30">
          <ArrowUp className="size-5" />
        </button>
      </form>
      <p className="px-4 pb-2 text-center text-[10px] text-muted">AI can make mistakes. Not financial advice.</p>
    </div>
  );
}
