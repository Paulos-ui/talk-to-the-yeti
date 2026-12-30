/**
 * Checks a finished round from the player's own browser. It asks Sui directly,
 * so our server isn't part of the answer.
 */
const GRAPHQL = "https://graphql.testnet.sui.io/graphql";
const QUERY = `query ($digest: String!) {
  transaction(digest: $digest) { effects { status timestamp events { nodes { contents { type { repr } json } } } } }
}`;

export interface Locked { hash: string; at: number }
interface Opened {
  status: string;
  timestamp: string;
  events: { nodes: { contents: { type: { repr: string }; json: { secret_hash?: string } } | null }[] };
}

const hex = (bytes: Uint8Array) => Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");

/** The hash Sui recorded when the round opened, or null if this isn't an opening. */
export function lockedIn(effects: Opened | null | undefined): Locked | null {
  if (effects?.status !== "SUCCESS") return null;
  const found = effects.events.nodes.find((n) => n.contents?.type.repr.endsWith("::chest::RoundOpened"))?.contents?.json.secret_hash;
  return found ? { hash: hex(Uint8Array.from(atob(found), (c) => c.charCodeAt(0))), at: Date.parse(effects.timestamp) } : null;
}

export async function readLocked(digest: string): Promise<Locked> {
  const response = await fetch(GRAPHQL, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ query: QUERY, variables: { digest } }),
    signal: AbortSignal.timeout(10_000),
  });
  const locked = lockedIn(((await response.json()) as { data?: { transaction?: { effects: Opened } | null } | null }).data?.transaction?.effects);
  if (!locked) throw new Error("Sui has no such opening.");
  return locked;
}

export async function hashOf(salt: string, spot: string): Promise<string> {
  return hex(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${salt}:${spot}`))));
}
