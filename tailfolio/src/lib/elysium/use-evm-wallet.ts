"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ELYSIUM_TESTNET, ELYSIUM_TESTNET_WALLET_PARAMS } from "./chains";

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
 */
export function useEvmWallet() {
  const [wallets, setWallets] = useState<DiscoveredWallet[]>([]);
  const [address, setAddress] = useState<`0x${string}` | null>(null);
  const [chainId, setChainId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const active = useRef<DiscoveredWallet | null>(null);

  // EIP-6963 discovery, with window.ethereum as the fallback.
  useEffect(() => {
    const found = new Map<string, DiscoveredWallet>();
    const onAnnounce = (event: Event) => {
      const detail = (event as CustomEvent<{ info: { uuid: string; name: string; icon?: string }; provider: Eip1193Provider }>).detail;
      if (!detail?.provider) return;
      found.set(detail.info.uuid, { id: detail.info.uuid, name: detail.info.name, icon: detail.info.icon, provider: detail.provider });
      setWallets([...found.values()]);
    };
    window.addEventListener("eip6963:announceProvider", onAnnounce);
    window.dispatchEvent(new Event("eip6963:requestProvider"));
    const fallback = setTimeout(() => {
      if (found.size === 0 && window.ethereum) {
        setWallets([{ id: "injected", name: window.ethereum.isMetaMask ? "MetaMask" : "Browser wallet", provider: window.ethereum }]);
      }
    }, 400);
    return () => {
      window.removeEventListener("eip6963:announceProvider", onAnnounce);
      clearTimeout(fallback);
    };
  }, []);

  const attach = useCallback(async (wallet: DiscoveredWallet, request: boolean) => {
    const accounts = (await wallet.provider.request({ method: request ? "eth_requestAccounts" : "eth_accounts" })) as string[];
    const chain = (await wallet.provider.request({ method: "eth_chainId" })) as string;
    active.current = wallet;
    setAddress((accounts[0] as `0x${string}` | undefined) ?? null);
    setChainId(Number.parseInt(chain, 16));
    if (accounts[0]) localStorage.setItem(STORAGE_KEY, wallet.id);
  }, []);

  // Reconnect silently to the wallet used last time.
  useEffect(() => {
    const last = localStorage.getItem(STORAGE_KEY);
    const wallet = wallets.find((w) => w.id === last);
    if (wallet && !active.current) void attach(wallet, false).catch(() => {});
  }, [wallets, attach]);

  // Keep account and chain in sync with the wallet.
  useEffect(() => {
    const provider = active.current?.provider;
    if (!provider?.on || !address) return;
    const onAccounts = (accounts: string[]) => {
      if (!accounts.length) {
        setAddress(null);
        localStorage.removeItem(STORAGE_KEY);
      } else setAddress(accounts[0] as `0x${string}`);
    };
    const onChain = (hex: string) => setChainId(Number.parseInt(hex, 16));
    provider.on("accountsChanged", onAccounts as never);
    provider.on("chainChanged", onChain as never);
    return () => {
      provider.removeListener?.("accountsChanged", onAccounts as never);
      provider.removeListener?.("chainChanged", onChain as never);
    };
  }, [address]);

  const connect = useCallback(
    async (wallet?: DiscoveredWallet) => {
      const target = wallet ?? wallets[0];
      if (!target) {
        setError("No browser wallet found. Install MetaMask or Rabby, or paste an address to preview.");
        return;
      }
      setBusy(true);
      setError(null);
      try {
        await attach(target, true);
      } catch (e) {
        setError((e as { code?: number }).code === 4001 ? "Connection request was rejected." : "Could not connect to the wallet.");
      } finally {
        setBusy(false);
      }
    },
    [wallets, attach],
  );

  const disconnect = useCallback(() => {
    active.current = null;
    setAddress(null);
    setChainId(null);
    localStorage.removeItem(STORAGE_KEY);
  }, []);

  const switchToElysium = useCallback(async () => {
    const provider = active.current?.provider;
    if (!provider) return;
    setBusy(true);
    setError(null);
    try {
      try {
        await provider.request({ method: "wallet_switchEthereumChain", params: [{ chainId: ELYSIUM_TESTNET.hexId }] });
      } catch (e) {
        // 4902: the wallet does not know this chain yet, so add it.
        if ((e as { code?: number }).code === 4902 || (e as { code?: number }).code === -32603) {
          await provider.request({ method: "wallet_addEthereumChain", params: [ELYSIUM_TESTNET_WALLET_PARAMS] });
        } else throw e;
      }
    } catch (e) {
      setError((e as { code?: number }).code === 4001 ? "Network switch was rejected." : "Could not switch the wallet to Elysium Testnet.");
    } finally {
      setBusy(false);
    }
  }, []);

  return {
    wallets,
    address,
    chainId,
    onElysium: chainId === ELYSIUM_TESTNET.id,
    error,
    busy,
    connect,
    disconnect,
    switchToElysium,
  };
}
