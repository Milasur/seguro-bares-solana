/**
 * Prepara el pool en un clúster (localnet o devnet):
 *  1. crea un token SPL de 6 decimales que hace de "USDC de prueba"
 *  2. inicializa el pool (margen 15 %, pago máximo 1000)
 *  3. deposita liquidez como proveedor
 *  4. registra el partido con el precio actual de Polymarket
 *  5. escribe app/.env.local
 *
 * Uso: RPC_URL=http://127.0.0.1:8899 npx ts-node scripts/setup.ts
 *      (devnet: RPC_URL=https://api.devnet.solana.com)
 * La billetera es claves-locales/devnet-wallet.json (generada en esta compu, sin fondos reales).
 * Ella actúa como autoridad, oráculo y proveedor de liquidez en la demo.
 */
import * as anchor from "@coral-xyz/anchor";
import { BN } from "@coral-xyz/anchor";
import { Connection, Keypair, PublicKey } from "@solana/web3.js";
import { createMint, getOrCreateAssociatedTokenAccount, mintTo, setAuthority, AuthorityType } from "@solana/spl-token";
import fs from "fs";
import path from "path";
import { precioPolymarket } from "./polymarket";

const RAIZ = path.join(__dirname, "..");
const RPC_URL = process.env.RPC_URL ?? "http://127.0.0.1:8899";
const MATCH_ID = process.env.MATCH_ID ?? "fpd-car-per-2026-11-28";
const USDC = 1_000_000;

async function main() {
  const kp = Keypair.fromSecretKey(Uint8Array.from(JSON.parse(fs.readFileSync(path.join(RAIZ, "claves-locales/devnet-wallet.json"), "utf8"))));
  const conn = new Connection(RPC_URL, "confirmed");
  const provider = new anchor.AnchorProvider(conn, new anchor.Wallet(kp), { commitment: "confirmed" });
  const idl = JSON.parse(fs.readFileSync(path.join(RAIZ, "target/idl/seguro_bares.json"), "utf8"));
  const program = new anchor.Program(idl, provider);

  const precio = await precioPolymarket(MATCH_ID);
  console.log("Precio Polymarket:", precio);
  const kickoff = process.env.KICKOFF_TS ? Number(process.env.KICKOFF_TS) : Math.floor(new Date(precio.inicio).getTime() / 1000);

  const mintAuthPath = process.env.MINT_AUTHORITY_KEYPAIR_PATH;
  const mintAuth = mintAuthPath
    ? Keypair.fromSecretKey(Uint8Array.from(JSON.parse(fs.readFileSync(mintAuthPath, "utf8"))))
    : kp;
  const mint = await createMint(conn, kp, mintAuth.publicKey, null, 6);
  const [pool] = PublicKey.findProgramAddressSync([Buffer.from("pool"), mint.toBuffer()], program.programId);
  const [vault] = PublicKey.findProgramAddressSync([Buffer.from("vault"), pool.toBuffer()], program.programId);
  const [matchAccount] = PublicKey.findProgramAddressSync([Buffer.from("match"), pool.toBuffer(), Buffer.from(MATCH_ID)], program.programId);

  await program.methods.initializePool(1500, new BN(1_000 * USDC))
    .accountsPartial({ authority: kp.publicKey, oracle: kp.publicKey, mint, pool, vault }).rpc();
  const lpToken = (await getOrCreateAssociatedTokenAccount(conn, kp, mint, kp.publicKey)).address;
  await mintTo(conn, kp, mint, lpToken, kp, 20_000 * USDC);
  await program.methods.depositLiquidity(new BN(10_000 * USDC))
    .accountsPartial({ provider: kp.publicKey, pool, vault, providerToken: lpToken }).rpc();
  await program.methods.createMatch(MATCH_ID, new BN(kickoff), Math.round(precio.probPierde * 10_000))
    .accountsPartial({ oracle: kp.publicKey, pool, matchAccount }).rpc();

  const env = [
    `NEXT_PUBLIC_RPC_URL=${RPC_URL}`,
    `NEXT_PUBLIC_PROGRAM_ID=${program.programId.toBase58()}`,
    `NEXT_PUBLIC_MINT=${mint.toBase58()}`,
    `NEXT_PUBLIC_MATCH_ID=${MATCH_ID}`,
    `FAUCET_KEYPAIR_PATH=${path.join(RAIZ, "claves-locales/devnet-wallet.json")}`,
    process.env.BILLETERA_PRUEBA ? `NEXT_PUBLIC_BILLETERA_PRUEBA=1` : "",
  ].filter(Boolean).join("\n") + "\n";
  fs.writeFileSync(path.join(RAIZ, "app/.env.local"), env);
  console.log({ mint: mint.toBase58(), pool: pool.toBase58(), matchAccount: matchAccount.toBase58(), kickoff });
  console.log("Listo: app/.env.local escrito.");
}
main().catch((e) => { console.error(e); process.exit(1); });
