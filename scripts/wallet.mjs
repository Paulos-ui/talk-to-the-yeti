// Makes the testnet wallet that runs the chest, once, and asks the faucet for test SUI.
// The key goes into .env.local, which git ignores. It is never printed.
import { appendFileSync, existsSync, readFileSync } from "node:fs";
import { getFaucetHost, requestSuiFromFaucetV2 } from "@mysten/sui/faucet";
import { SuiGrpcClient } from "@mysten/sui/grpc";
import { Ed25519Keypair } from "@mysten/sui/keypairs/ed25519";

const file = ".env.local";
const env = existsSync(file) ? readFileSync(file, "utf8") : "";
const saved = env.match(/^SUI_REFEREE_KEY=(\S+)/m)?.[1];
const wallet = saved ? Ed25519Keypair.fromSecretKey(saved) : new Ed25519Keypair();
if (!saved) appendFileSync(file, `${env && !env.endsWith("\n") ? "\n" : ""}SUI_REFEREE_KEY=${wallet.getSecretKey()}\n`);

const address = wallet.toSuiAddress();
console.log(saved ? "Using the saved wallet:" : "Made a new testnet wallet:", address);

const client = new SuiGrpcClient({ network: "testnet", baseUrl: "https://fullnode.testnet.sui.io:443" });
const balance = async () => Number((await client.getBalance({ owner: address })).balance.balance) / 1e9;
if ((await balance()) < 0.5) {
  try {
    await requestSuiFromFaucetV2({ host: getFaucetHost("testnet"), recipient: address });
    await new Promise((r) => setTimeout(r, 4000));
  } catch (error) {
    console.log("The faucet said no:", error.message);
    console.log(`Ask by hand at https://faucet.sui.io/?address=${address}`);
  }
}
console.log("Balance:", await balance(), "test SUI");
