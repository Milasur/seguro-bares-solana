/**
 * Oráculo de la demo (MVP). Firma con la llave "oracle" del pool.
 *   precio:  lee Polymarket y llama update_price
 *   liquidar perdio|no-perdio: llama settle_match
 *   auto:    si el mercado "gana el rival" de Polymarket ya resolvió, liquida según eso
 * Uso: RPC_URL=... MINT=... npx ts-node scripts/oraculo.ts precio
 * En producción esto lo reemplaza un feed de Switchboard (ver README).
 */
import * as anchor from "@coral-xyz/anchor";
import { Connection, Keypair, PublicKey } from "@solana/web3.js";
import fs from "fs";
import path from "path";
import { precioPolymarket } from "./polymarket";

const RAIZ = path.join(__dirname, "..");
const RPC_URL = process.env.RPC_URL ?? "http://127.0.0.1:8899";
const MATCH_ID = process.env.MATCH_ID ?? "fpd-car-per-2026-11-28";
const MINT = new PublicKey(process.env.MINT ?? "");

async function main() {
  const [cmd, arg] = process.argv.slice(2);
  const kp = Keypair.fromSecretKey(Uint8Array.from(JSON.parse(fs.readFileSync(path.join(RAIZ, "claves-locales/devnet-wallet.json"), "utf8"))));
  const provider = new anchor.AnchorProvider(new Connection(RPC_URL, "confirmed"), new anchor.Wallet(kp), {});
  const program = new anchor.Program(JSON.parse(fs.readFileSync(path.join(RAIZ, "target/idl/seguro_bares.json"), "utf8")), provider);
  const [pool] = PublicKey.findProgramAddressSync([Buffer.from("pool"), MINT.toBuffer()], program.programId);
  const [matchAccount] = PublicKey.findProgramAddressSync([Buffer.from("match"), pool.toBuffer(), Buffer.from(MATCH_ID)], program.programId);
  const cuentas = { oracle: kp.publicKey, pool, matchAccount };

  if (cmd === "precio") {
    const p = await precioPolymarket(MATCH_ID);
    const bps = Math.round(p.probPierde * 10_000);
    console.log(await program.methods.updatePrice(bps).accountsPartial(cuentas).rpc(), "precio", bps, "bps");
  } else if (cmd === "liquidar") {
    const perdio = arg === "perdio";
    console.log(await program.methods.settleMatch(perdio).accountsPartial(cuentas).rpc(), "local perdió:", perdio);
  } else if (cmd === "auto") {
    const p = await precioPolymarket(MATCH_ID);
    if (!p.mercadoRival.closed) throw new Error("Polymarket todavía no resolvió el mercado");
    const perdio = Number(JSON.parse(p.mercadoRival.outcomePrices)[0]) > 0.99;
    console.log(await program.methods.settleMatch(perdio).accountsPartial(cuentas).rpc(), "local perdió:", perdio);
  } else {
    console.log("Comandos: precio | liquidar perdio|no-perdio | auto");
  }
}
main().catch((e) => { console.error(e); process.exit(1); });
