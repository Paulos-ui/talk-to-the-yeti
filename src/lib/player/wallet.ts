/**
 * Finds Sui wallets in the browser through the Wallet Standard and asks one
 * for an address. Nothing here can ask for a signature or a payment.
 */
interface Account { address: string; chains: readonly string[] }
interface StandardWallet {
  name: string;
  icon: string;
  chains: readonly string[];
  accounts: readonly Account[];
  features: Record<string, unknown>;
}
interface Connect { connect(input?: { silent?: boolean }): Promise<{ accounts: readonly Account[] }> }
interface Events { on(event: "change", listener: (changed: { accounts?: readonly Account[] }) => void): () => void }

export type Wallet = Pick<StandardWallet, "name" | "icon">;

const found: StandardWallet[] = [];
const listeners = new Set<() => void>();
let snapshot: readonly Wallet[] = [];
let listening = false;

const forSui = (chains: readonly string[]) => chains.some((chain) => chain.startsWith("sui:"));
const addressIn = (accounts: readonly Account[]) => accounts.find((a) => forSui(a.chains))?.address ?? null;

function register(...wallets: StandardWallet[]) {
  for (const w of wallets) {
    if (forSui(w.chains) && w.features["standard:connect"] && !found.some((f) => f.name === w.name)) found.push(w);
  }
  snapshot = [...found];
  listeners.forEach((tell) => tell());
  return () => {};
}

export function watchWallets(tell: () => void): () => void {
  listeners.add(tell);
  if (!listening) {
    listening = true;
    addEventListener("wallet-standard:register-wallet", (e) => (e as CustomEvent<(api: { register: typeof register }) => void>).detail({ register }));
    dispatchEvent(new CustomEvent("wallet-standard:app-ready", { detail: { register } }));
  }
  return () => listeners.delete(tell);
}
export const walletsNow = () => snapshot;

/** Silent asks only a wallet that already said yes, and never opens a window. */
export async function askWallet(name: string, silent = false): Promise<string | null> {
  const wallet = found.find((w) => w.name === name);
  if (!wallet) return null;
  const { accounts } = await (wallet.features["standard:connect"] as Connect).connect(silent ? { silent } : undefined);
  return addressIn(accounts.length ? accounts : wallet.accounts);
}

/** Tells you when the player switches account, or leaves, inside the wallet. */
export function watchAccount(name: string, tell: (address: string | null) => void): () => void {
  const events = found.find((w) => w.name === name)?.features["standard:events"] as Events | undefined;
  return events?.on("change", ({ accounts }) => { if (accounts) tell(addressIn(accounts)); }) ?? (() => {});
}
