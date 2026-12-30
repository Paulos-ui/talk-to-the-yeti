"use client";

import { useState } from "react";
import { profileOf } from "@/lib/player/profile";
import type { Player } from "@/lib/player/usePlayer";
import type { Wallet } from "@/lib/player/wallet";

export const shortAddress = (address: string) => `${address.slice(0, 6)}…${address.slice(-4)}`;
export const count = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

/** One button per Sui wallet in this browser. */
export function WalletChoices({ player }: { player: Player }) {
  if (!player.wallets.length) {
    return <p className="small">There&rsquo;s no Sui wallet in this browser. <a href="https://slush.app" target="_blank" rel="noreferrer">Get Slush</a> and reload this page. On a phone, open this page inside your wallet app.</p>;
  }
  return (
    <div className="wallets">
      {player.wallets.map((w: Wallet) => (
        <button type="button" className="plain" key={w.name} disabled={player.connecting} onClick={() => void player.connect(w.name)}>
          {/* The icon is a data URI that the wallet hands over. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={w.icon} alt="" width="22" height="22" /> {player.connecting ? "Waiting for your wallet…" : `Connect ${w.name}`}
        </button>
      ))}
    </div>
  );
}

/** Your wallet, as a player: streak, wins, and what opens next. */
export function PlayerCard({ player }: { player: Player }) {
  const [open, setOpen] = useState(false);
  const { address, wins } = player;
  const me = wins && profileOf(wins, Date.now());
  return (
    <div className="player" onKeyDown={(e) => { if (e.key === "Escape") setOpen(false); }}>
      <button type="button" className="plain" aria-expanded={open} aria-controls="player-card" onClick={() => setOpen(!open)}>
        {!address ? "Connect wallet" : me?.streak ? `${count(me.streak, "day")} in a row` : shortAddress(address)}
      </button>
      {open && (
        <div className="card" id="player-card">
          {!address ? (
            <>
              <p>Keep a streak and open four harder levels. We only ask for your address, never for a signature or a payment.</p>
              <WalletChoices player={player} />
            </>
          ) : (
            <>
              <h2>{shortAddress(address)}</h2>
              {me ? (
                <>
                  <dl>
                    <div><dt>Streak</dt><dd>{count(me.streak, "day")}</dd></div>
                    <div><dt>Best</dt><dd>{count(me.best, "day")}</dd></div>
                    <div><dt>Wins</dt><dd>{me.wins}</dd></div>
                  </dl>
                  <p>{me.streak === 0 ? "Melt him today to start a streak." : me.wonToday ? "Today counts. Come back tomorrow to keep it going." : "Melt him today or your streak ends at midnight UTC."}</p>
                  <p className="small">{me.next ? `${count(me.next.wins - me.wins, "more win")} to open ${me.next.name}.` : "Every level is open."} Your wins are read from Sui testnet.</p>
                </>
              ) : !player.trouble && <p>Reading your wins from Sui…</p>}
              <button type="button" className="plain" onClick={player.leave}>Disconnect</button>
            </>
          )}
          {player.trouble && (
            <p className="trouble" role="alert">{player.trouble} {address && <button type="button" className="again" onClick={player.retry}>Try again</button>}</p>
          )}
        </div>
      )}
    </div>
  );
}
