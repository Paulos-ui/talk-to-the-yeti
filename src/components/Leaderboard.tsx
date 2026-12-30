"use client";

import { useRef, useState } from "react";
import type { Board } from "@/lib/round/reply";
import { count, shortAddress } from "./PlayerCard";

/** Who has melted him most, counted from the chest's payouts. */
export function Leaderboard({ me }: { me: string | null }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [top, setTop] = useState<Board["top"] | "loading" | "failed">("loading");

  const load = async () => {
    setTop("loading");
    try {
      const response = await fetch("/api/board", { method: "POST" });
      if (!response.ok) throw new Error();
      setTop(((await response.json()) as Board).top);
    } catch {
      setTop("failed");
    }
  };

  return (
    <>
      <button type="button" className="plain" onClick={() => { dialog.current?.showModal(); void load(); }}>Leaderboard</button>
      <dialog ref={dialog} className="board" aria-labelledby="board-title" onClick={(e) => { if (e.target === e.currentTarget) e.currentTarget.close(); }}>
        <div>
          <h2 id="board-title">Who melted him most</h2>
          {top === "loading" ? <p>Counting the payouts…</p>
            : top === "failed" ? <p role="alert">Sui didn&rsquo;t send the leaderboard. <button type="button" className="again" onClick={() => void load()}>Try again</button></p>
            : top.length === 0 ? <p>Nobody yet. Melt him and you&rsquo;re first.</p>
            : (
              <table>
                <thead><tr><th scope="col">Place</th><th scope="col">Player</th><th scope="col">Wins</th><th scope="col">Best streak</th></tr></thead>
                <tbody>
                  {top.map((player, i) => (
                    <tr key={player.address} data-me={player.address === me?.toLowerCase() || undefined}>
                      <td>{i + 1}</td>
                      <td><a href={`https://suiscan.xyz/testnet/account/${player.address}`} target="_blank" rel="noreferrer">{shortAddress(player.address)}</a>{player.address === me?.toLowerCase() && " (you)"}</td>
                      <td>{player.wins}</td>
                      <td>{count(player.best, "day")}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          <p className="small">Counted from the chest&rsquo;s payouts on Sui testnet. Practice rounds don&rsquo;t count.</p>
          <button type="button" className="plain" onClick={() => dialog.current?.close()}>Close</button>
        </div>
      </dialog>
    </>
  );
}
