import { normalizeSuiAddress } from "@mysten/sui/utils";

/** Testnet only, like the chest. */
const GRAPHQL = "https://graphql.testnet.sui.io/graphql";
const QUERY = `query ($paid: String!, $after: String) {
  transactions(first: 50, after: $after, filter: { function: $paid }) {
    pageInfo { hasNextPage endCursor }
    nodes { effects { status timestamp events { nodes { contents { type { repr } json } } } } }
  }
}`;

export interface Page {
  pageInfo: { hasNextPage: boolean; endCursor: string | null };
  nodes: { effects: { status: string; timestamp: string; events: { nodes: { contents: { type: { repr: string }; json: { winner?: string | null } } | null }[] } } | null }[];
}
export interface Win { winner: string; at: number }

/** The paid wins in one page of the chest's payouts. */
export function winsIn(page: Page, packageId: string): Win[] {
  return page.nodes.flatMap(({ effects }) =>
    effects?.status !== "SUCCESS" ? [] : effects.events.nodes.flatMap(({ contents }) =>
      contents?.type.repr === `${normalizeSuiAddress(packageId)}::chest::RoundSettled` && contents.json.winner
        ? [{ winner: normalizeSuiAddress(contents.json.winner), at: Date.parse(effects.timestamp) }]
        : []));
}

async function readPage(packageId: string, after: string | null): Promise<Page> {
  const response = await fetch(GRAPHQL, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ query: QUERY, variables: { paid: `${packageId}::chest::settle_melted`, after } }),
    cache: "no-store",
    signal: AbortSignal.timeout(8_000),
  });
  const page = ((await response.json()) as { data?: { transactions?: Page } | null }).data?.transactions;
  if (!page) throw new Error("Sui sent no payouts.");
  return page;
}

// Payouts never change, so each server reads every one once and then only asks for newer ones.
const known: Win[] = [];
let cursor: string | null = null;
let reading: Promise<void> | null = null;

async function catchUp(packageId: string) {
  for (let more = true; more;) {
    const page = await readPage(packageId, cursor);
    known.push(...winsIn(page, packageId));
    cursor = page.pageInfo.endCursor ?? cursor;
    more = page.pageInfo.hasNextPage;
  }
}

/** Every win the chest has paid. Empty when no chest is connected. */
export async function allWins(): Promise<readonly Win[]> {
  const packageId = process.env.SUI_PACKAGE_ID;
  if (!packageId) return [];
  await (reading ??= catchUp(packageId).finally(() => { reading = null; }));
  return known;
}

/** When this address was paid. */
export async function winsOf(address: string): Promise<number[]> {
  const me = normalizeSuiAddress(address);
  return (await allWins()).filter((w) => w.winner === me).map((w) => w.at);
}
