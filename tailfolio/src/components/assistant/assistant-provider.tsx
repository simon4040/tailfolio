"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { useWallet } from "@solana/wallet-adapter-react";
import { useEvmWallet } from "@/lib/elysium/use-evm-wallet";

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  /** Names of tools the assistant used to answer */
  tools?: string[];
  /** When the answer was received (unix ms) */
  at?: number;
}

interface AssistantContextValue {
  messages: ChatMessage[];
  loading: boolean;
  error: string | null;
  open: boolean;
  setOpen: (open: boolean) => void;
  send: (text: string) => Promise<void>;
  retry: () => void;
  reset: () => void;
}

const AssistantContext = createContext<AssistantContextValue | null>(null);

export function useAssistant(): AssistantContextValue {
  const ctx = useContext(AssistantContext);
  if (!ctx) throw new Error("useAssistant must be used inside <AssistantProvider>");
  return ctx;
}

let counter = 0;
const nextId = () => `m${Date.now()}-${counter++}`;

export function AssistantProvider({ children }: { children: ReactNode }) {
  const { publicKey } = useWallet();
  const address = publicKey?.toBase58() ?? null;
  const evmAddress = useEvmWallet().address;
  const pathname = usePathname();
  const onElysium = pathname.startsWith("/elysium");
  const pathRef = useRef(pathname);
  pathRef.current = pathname;

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const messagesRef = useRef<ChatMessage[]>([]);
  const loadingRef = useRef(false);

  const commit = useCallback((next: ChatMessage[]) => {
    messagesRef.current = next;
    setMessages(next);
  }, []);

  // The Solana and Elysium assistants use different tools, so switching chain starts a fresh chat.
  const chainRef = useRef(onElysium);
  useEffect(() => {
    if (chainRef.current === onElysium) return;
    chainRef.current = onElysium;
    messagesRef.current = [];
    setMessages([]);
    setError(null);
  }, [onElysium]);

  const send = useCallback(
    async (text: string) => {
      const content = text.trim();
      if (!content || loadingRef.current) return;

      const history = [...messagesRef.current, { id: nextId(), role: "user" as const, content }];
      commit(history);
      loadingRef.current = true;
      setLoading(true);
      setError(null);

      try {
        const elysium = pathRef.current.startsWith("/elysium");
        const res = await fetch(elysium ? "/api/elysium/chat" : "/api/chat", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            messages: history.slice(-12).map(({ role, content }) => ({ role, content })),
            address: elysium ? evmAddress : address,
            page: elysium ? pathRef.current + window.location.hash : pathRef.current,
          }),
        });
        const json = (await res.json()) as { reply?: string; tools?: string[]; error?: string };
        if (!res.ok || !json.reply) throw new Error(json.error ?? "Something went wrong");
        commit([...history, { id: nextId(), role: "assistant", content: json.reply, tools: json.tools, at: Date.now() }]);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Something went wrong");
      } finally {
        loadingRef.current = false;
        setLoading(false);
      }
    },
    [address, evmAddress, commit],
  );

  const retry = useCallback(() => {
    const last = messagesRef.current[messagesRef.current.length - 1];
    if (last?.role !== "user") return;
    commit(messagesRef.current.slice(0, -1));
    void send(last.content);
  }, [commit, send]);

  const reset = useCallback(() => {
    commit([]);
    setError(null);
  }, [commit]);

  const value = useMemo(
    () => ({ messages, loading, error, open, setOpen, send, retry, reset }),
    [messages, loading, error, open, send, retry, reset],
  );
  return <AssistantContext.Provider value={value}>{children}</AssistantContext.Provider>;
}
