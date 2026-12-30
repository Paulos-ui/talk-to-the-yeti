"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import type { PlayerWins } from "@/lib/round/reply";
import { askWallet, walletsNow, watchAccount, watchWallets, type Wallet } from "./wallet";

const REMEMBERED = "yeti-wallet";
const NONE: readonly Wallet[] = [];

const remember = (name: string | null) => {
  try {
    if (name) localStorage.setItem(REMEMBERED, name);
    else localStorage.removeItem(REMEMBERED);
  } catch { /* Private windows can refuse. You connect again next time. */ }
};
const remembered = () => { try { return localStorage.getItem(REMEMBERED); } catch { return null; } };

export function usePlayer() {
  const wallets = useSyncExternalStore(watchWallets, walletsNow, () => NONE);
  const [player, setPlayer] = useState<{ wallet: string; address: string } | null>(null);
  /** Null until Sui has answered. */
  const [wins, setWins] = useState<number[] | null>(null);
  const [trouble, setTrouble] = useState("");
  const [connecting, setConnecting] = useState(false);
  const [asked, setAsked] = useState(0);

  const leave = useCallback(() => { remember(null); setPlayer(null); setWins(null); setTrouble(""); }, []);

  const connect = useCallback(async (name: string) => {
    setConnecting(true);
    setTrouble("");
    try {
      const address = await askWallet(name);
      if (!address) throw new Error("no account");
      remember(name);
      setPlayer({ wallet: name, address });
    } catch {
      setTrouble(`${name} didn't connect. Unlock it and try again.`);
    } finally {
      setConnecting(false);
    }
  }, []);

  // Someone who connected before is still connected when they come back.
  useEffect(() => {
    const name = remembered();
    if (player || !name || !wallets.some((w) => w.name === name)) return;
    let gone = false;
    askWallet(name, true).then((address) => { if (!gone && address) setPlayer({ wallet: name, address }); }).catch(() => {});
    return () => { gone = true; };
  }, [wallets, player]);

  useEffect(() => {
    if (!player) return;
    return watchAccount(player.wallet, (address) => { if (address) setPlayer({ wallet: player.wallet, address }); else leave(); });
  }, [player, leave]);

  const address = player?.address ?? null;
  useEffect(() => {
    if (!address) return;
    const mine = new AbortController();
    setWins(null);
    setTrouble("");
    fetch("/api/profile", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ address }), signal: mine.signal })
      .then(async (r) => { if (!r.ok) throw new Error(); setWins(((await r.json()) as PlayerWins).wins); })
      .catch(() => { if (!mine.signal.aborted) setTrouble("Sui didn't send your wins, so only level 1 is open."); });
    return () => mine.abort();
  }, [address, asked]);

  return {
    wallets, address, wins, trouble, connecting, connect, leave,
    retry: () => setAsked((n) => n + 1),
    /** Shown at once. Sui's own record catches up a few seconds later. */
    won: () => setWins((before) => [...(before ?? []), Date.now()]),
  };
}
export type Player = ReturnType<typeof usePlayer>;
