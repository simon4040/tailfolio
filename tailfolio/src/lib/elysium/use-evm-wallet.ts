"use client";

import { useEffect, useSyncExternalStore } from "react";
import { ELYSIUM_MAINNET, ELYSIUM_MAINNET_WALLET_PARAMS } from "./chains";

/** Minimal EIP-1193 provider. */
export interface Eip1193Provider {
  request(args: { method: string; params?: unknown[] }): Promise<unknown>;
  on?(event: string, handler: (...args: never[]) => void): void;
  removeListener?(event: string, handler: (...args: never[]) => void): void;
}

export interface DiscoveredWallet {
  id: string;
  name: string;
  icon?: string;
  provider: Eip1193Provider;
}

const STORAGE_KEY = "tailfolio:evm-wallet";

declare global {
  interface Window {
    ethereum?: Eip1193Provider & { isMetaMask?: boolean };
  }
}

/**
 * Wallet connection for the Elysium side: standard EIP-1193 / EIP-6963, so any browser
 * wallet works (MetaMask, Rabby, Coinbase Wallet and so on). No extra wallet library, and
 * nothing here is shared with the Solana wallet adapter.
 *
 * The state lives in one module-level store so the header button and the page share a connection.
 */
interface WalletState {
  wallets: DiscoveredWallet[];
  address: `0x${string}` | null;
  chainId: number | null;
  error: string | null;
  busy: boolean;
}

const SERVER_STATE: WalletState = { wallets: [], address: null, chainId: null, error: null, busy: false };
let state: WalletState = SERVER_STATE;
const listeners = new Set<() => void>();
let active: DiscoveredWallet | null = null;
let initialized = false;
let unbind: (() => void) | null = null;

const emit = () => listeners.forEach((l) => l());
function patch(next: Partial<WalletState>) {
  state = { ...state, ...next };
  emit();
}
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

/** Keep account and chain in sync with the connected wallet. */
function bind(wallet: DiscoveredWallet) {
  unbind?.();
  const provider = wallet.provider;
  if (!provider.on) return;
  const onAccounts = (accounts: string[]) => {
    if (!accounts.length) {
      patch({ address: null });
      localStorage.removeItem(STORAGE_KEY);
    } else patch({ address: accounts[0] as `0x${string}` });
  };
  const onChain = (hex: string) => patch({ chainId: Number.parseInt(hex, 16) });
  provider.on("accountsChanged", onAccounts as never);
  provider.on("chainChanged", onChain as never);
  unbind = () => {
    provider.removeListener?.("accountsChanged", onAccounts as never);
    provider.removeListener?.("chainChanged", onChain as never);
  };
}

async function attach(wallet: DiscoveredWallet, request: boolean) {
  const accounts = (await wallet.provider.request({ method: request ? "eth_requestAccounts" : "eth_accounts" })) as string[];
  const chain = (await wallet.provider.request({ method: "eth_chainId" })) as string;
  active = wallet;
  patch({ address: (accounts[0] as `0x${string}` | undefined) ?? null, chainId: Number.parseInt(chain, 16) });
  if (accounts[0]) {
    localStorage.setItem(STORAGE_KEY, wallet.id);
    bind(wallet);
  }
}

function init() {
  if (initialized || typeof window === "undefined") return;
  initialized = true;
  // EIP-6963 discovery, with window.ethereum as the fallback.
  const found = new Map<string, DiscoveredWallet>();
  const reconnect = () => {
    const last = localStorage.getItem(STORAGE_KEY);
    const wallet = state.wallets.find((w) => w.id === last);
    if (wallet && !active) void attach(wallet, false).catch(() => {});
  };
  window.addEventListener("eip6963:announceProvider", (event) => {
    const detail = (event as CustomEvent<{ info: { uuid: string; name: string; icon?: string }; provider: Eip1193Provider }>).detail;
    if (!detail?.provider) return;
    found.set(detail.info.uuid, { id: detail.info.uuid, name: detail.info.name, icon: detail.info.icon, provider: detail.provider });
    patch({ wallets: [...found.values()] });
    reconnect();
  });
  window.dispatchEvent(new Event("eip6963:requestProvider"));
  setTimeout(() => {
    if (found.size === 0 && window.ethereum) {
      patch({ wallets: [{ id: "injected", name: window.ethereum.isMetaMask ? "MetaMask" : "Browser wallet", provider: window.ethereum }] });
      reconnect();
    }
  }, 400);
}

export async function connectEvmWallet(wallet?: DiscoveredWallet) {
  const target = wallet ?? state.wallets[0];
  if (!target) {
    patch({ error: "No browser wallet found. Install MetaMask or Rabby, or paste an address to preview." });
    return;
  }
  patch({ busy: true, error: null });
  try {
    await attach(target, true);
  } catch (e) {
    patch({ error: (e as { code?: number }).code === 4001 ? "Connection request was rejected." : "Could not connect to the wallet." });
  } finally {
    patch({ busy: false });
  }
}

export function disconnectEvmWallet() {
  unbind?.();
  unbind = null;
  active = null;
  patch({ address: null, chainId: null });
  localStorage.removeItem(STORAGE_KEY);
}

export async function switchToElysium() {
  const provider = active?.provider;
  if (!provider) return;
  patch({ busy: true, error: null });
  try {
    try {
      await provider.request({ method: "wallet_switchEthereumChain", params: [{ chainId: ELYSIUM_MAINNET.hexId }] });
    } catch (e) {
      // 4902: the wallet does not know this chain yet, so add it.
      if ((e as { code?: number }).code === 4902 || (e as { code?: number }).code === -32603) {
        await provider.request({ method: "wallet_addEthereumChain", params: [ELYSIUM_MAINNET_WALLET_PARAMS] });
      } else throw e;
    }
  } catch (e) {
    patch({ error: (e as { code?: number }).code === 4001 ? "Network switch was rejected." : "Could not switch the wallet to Elysium." });
  } finally {
    patch({ busy: false });
  }
}

export function useEvmWallet() {
  const s = useSyncExternalStore(subscribe, () => state, () => SERVER_STATE);
  useEffect(() => init(), []);
  return {
    ...s,
    onElysium: s.chainId === ELYSIUM_MAINNET.id,
    connect: connectEvmWallet,
    disconnect: disconnectEvmWallet,
    switchToElysium,
  };
}
