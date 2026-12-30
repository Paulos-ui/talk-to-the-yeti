"use client";

import { useState } from "react";
import { hashOf, readLocked, type Locked } from "@/lib/sui/proof";

type Result = { mine: string; locked: Locked } | "checking" | "failed" | null;

const Fingerprint = ({ of }: { of: string }) => <code>{of.slice(0, 16)}…{of.slice(-16)}</code>;

/** Shows that his soft spot was fixed before you spoke. */
export function RoundProof({ openedTx, link, salt, spot }: { openedTx: string; link: string; salt: string; spot: string }) {
  const [result, setResult] = useState<Result>(null);
  const check = async () => {
    setResult("checking");
    try {
      const [mine, locked] = await Promise.all([hashOf(salt, spot), readLocked(openedTx)]);
      setResult({ mine, locked });
    } catch {
      setResult("failed");
    }
  };

  if (result === null || result === "checking") {
    return <button type="button" className="again" disabled={result === "checking"} onClick={() => void check()}>{result ? "Asking Sui…" : "Check this round was fair"}</button>;
  }
  if (result === "failed") {
    return <p className="small" role="alert">Sui didn&rsquo;t answer, so nothing was checked. <button type="button" className="again" onClick={() => void check()}>Try again</button></p>;
  }
  const fair = result.mine === result.locked.hash;
  return (
    <div className="proof" role="status">
      <p><b>{fair ? "It matches. He couldn’t have changed it." : "It doesn’t match. Don’t trust this round."}</b></p>
      <dl>
        <div><dt>Locked on Sui at {new Date(result.locked.at).toLocaleTimeString()}, before you spoke</dt><dd><Fingerprint of={result.locked.hash} /></dd></div>
        <div><dt>Worked out just now from the weak spot above</dt><dd><Fingerprint of={result.mine} /></dd></div>
      </dl>
      <p className="small"><a href={link} target="_blank" rel="noreferrer">See when it was locked</a></p>
    </div>
  );
}
