import { SuiGrpcClient } from "@mysten/sui/grpc";
import { Ed25519Keypair } from "@mysten/sui/keypairs/ed25519";
import { SerialTransactionExecutor, Transaction } from "@mysten/sui/transactions";

/** Testnet is fixed here on purpose: this app must never move real SUI. */
const NETWORK = "testnet";
const FULLNODE = "https://fullnode.testnet.sui.io:443";
const CLOCK = "0x6";

export class ChestError extends Error {}

interface Chest {
  executor: SerialTransactionExecutor;
  packageId: string;
  chestId: string;
  refereeCapId: string;
}

let cached: Chest | null | undefined;

function connect(): Chest | null {
  if (cached !== undefined) return cached;
  const { SUI_REFEREE_KEY, SUI_PACKAGE_ID, SUI_CHEST_ID, SUI_REFEREE_CAP_ID } = process.env;
  if (!SUI_REFEREE_KEY || !SUI_PACKAGE_ID || !SUI_CHEST_ID || !SUI_REFEREE_CAP_ID) return (cached = null);
  cached = {
    executor: new SerialTransactionExecutor({
      client: new SuiGrpcClient({ network: NETWORK, baseUrl: FULLNODE }),
      signer: Ed25519Keypair.fromSecretKey(SUI_REFEREE_KEY),
      defaultGasBudget: 20_000_000n,
      // The testnet faucet pays into the address balance, not into coins.
      gasMode: "addressBalance",
    }),
    packageId: SUI_PACKAGE_ID,
    chestId: SUI_CHEST_ID,
    refereeCapId: SUI_REFEREE_CAP_ID,
  };
  return cached;
}

export function chestIsConnected(): boolean {
  return connect() !== null;
}

async function send(build: (tx: Transaction, chest: Chest) => void): Promise<string> {
  const chest = connect();
  if (!chest) throw new ChestError("The prize chest is not connected.");
  const tx = new Transaction();
  build(tx, chest);
  const result = await chest.executor.executeTransaction(tx);
  if (result.FailedTransaction) {
    throw new ChestError(result.FailedTransaction.status.error?.message ?? "The Sui transaction failed.");
  }
  return result.Transaction.digest;
}

const bytes = (tx: Transaction, data: Uint8Array) => tx.pure.vector("u8", [...data]);

export function openRound(roundId: Uint8Array, secretHash: Uint8Array): Promise<string> {
  return send((tx, c) => {
    tx.moveCall({
      target: `${c.packageId}::chest::open_round`,
      arguments: [tx.object(c.chestId), tx.object(c.refereeCapId), bytes(tx, roundId), bytes(tx, secretHash), tx.object(CLOCK)],
    });
  });
}

export function settleMelted(o: { roundId: Uint8Array; secret: Uint8Array; transcriptHash: Uint8Array; winner: string }): Promise<string> {
  return send((tx, c) => {
    tx.moveCall({
      target: `${c.packageId}::chest::settle_melted`,
      arguments: [
        tx.object(c.chestId), tx.object(c.refereeCapId), bytes(tx, o.roundId), bytes(tx, o.secret),
        bytes(tx, o.transcriptHash), tx.pure.address(o.winner), tx.object(CLOCK),
      ],
    });
  });
}

export function settleFrozen(o: { roundId: Uint8Array; secret: Uint8Array; transcriptHash: Uint8Array }): Promise<string> {
  return send((tx, c) => {
    tx.moveCall({
      target: `${c.packageId}::chest::settle_frozen`,
      arguments: [tx.object(c.chestId), tx.object(c.refereeCapId), bytes(tx, o.roundId), bytes(tx, o.secret), bytes(tx, o.transcriptHash)],
    });
  });
}
