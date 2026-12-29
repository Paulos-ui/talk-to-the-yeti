// Publishes the chest to Sui testnet, puts some test SUI in it and saves the IDs to .env.local.
// First:  cd move && sui move build --build-env testnet --dump-bytecode-as-base64 > build.json
// Then:   node scripts/publish.mjs move/build.json 0.5
import { readFileSync, writeFileSync } from "node:fs";
import { SuiGrpcClient } from "@mysten/sui/grpc";
import { Ed25519Keypair } from "@mysten/sui/keypairs/ed25519";
import { Transaction } from "@mysten/sui/transactions";

const [bytecodeFile, amount = "0.5"] = process.argv.slice(2);
const file = ".env.local";
const env = readFileSync(file, "utf8");
if (/^SUI_CHEST_ID=0x/m.test(env)) throw new Error("A chest is already saved in .env.local. Remove its lines first to publish another.");
const key = env.match(/^SUI_REFEREE_KEY=(\S+)/m)?.[1];
if (!key) throw new Error("No wallet yet. Run node scripts/wallet.mjs first.");

const text = readFileSync(bytecodeFile, "utf8");
const { modules, dependencies } = JSON.parse(text.slice(text.indexOf('{"modules"')));
const signer = Ed25519Keypair.fromSecretKey(key);
const owner = signer.toSuiAddress();
const client = new SuiGrpcClient({ network: "testnet", baseUrl: "https://fullnode.testnet.sui.io:443" });

async function send(tx) {
  const result = await client.signAndExecuteTransaction({ transaction: tx, signer, include: { effects: true, objectTypes: true } });
  if (result.FailedTransaction) throw new Error(result.FailedTransaction.status.error?.message ?? "The transaction failed.");
  await client.waitForTransaction({ digest: result.Transaction.digest });
  return result.Transaction;
}

const publish = new Transaction();
publish.transferObjects([publish.publish({ modules, dependencies })], owner);
const published = await send(publish);
const created = published.effects.changedObjects.filter((o) => o.idOperation === "Created");
const packageId = created.find((o) => o.outputState === "PackageWrite")?.objectId;
const made = (name) => created.find((o) => published.objectTypes?.[o.objectId]?.endsWith(`::chest::${name}`))?.objectId;
const [chest, referee] = [made("Chest"), made("RefereeCap")];
console.log("Published:", published.digest);
if (!packageId || !chest || !referee) {
  console.log(JSON.stringify({ created, types: published.objectTypes }, null, 2));
  throw new Error("Published, but the IDs could not be read. They are listed above.");
}

const lines = [`SUI_PACKAGE_ID=${packageId}`, `SUI_CHEST_ID=${chest}`, `SUI_REFEREE_CAP_ID=${referee}`].join("\n");
writeFileSync(file, `${env.replace(/^SUI_(PACKAGE|CHEST|REFEREE_CAP)_ID=.*\r?\n?/gm, "").trimEnd()}\n${lines}\n`);
console.log(lines);

const fill = new Transaction();
const [coin] = fill.splitCoins(fill.gas, [Math.round(Number(amount) * 1e9)]);
fill.moveCall({ target: `${packageId}::chest::fill`, arguments: [fill.object(chest), coin] });
console.log(`Filled with ${amount} test SUI:`, (await send(fill)).digest);
