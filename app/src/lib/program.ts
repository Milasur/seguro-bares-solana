import { AnchorProvider, Program, BN } from "@coral-xyz/anchor";
import type { AnchorWallet } from "@solana/wallet-adapter-react";
import { Connection, PublicKey } from "@solana/web3.js";
import { getAssociatedTokenAddressSync } from "@solana/spl-token";
import idl from "./idl.json";
import type { SeguroBares } from "./seguro_bares_types";
import { DECIMALES, MATCH_ID, MINT, PROGRAM_ID } from "./config";

export const programId = new PublicKey(PROGRAM_ID);

export function getProgram(connection: Connection, wallet: AnchorWallet) {
  const provider = new AnchorProvider(connection, wallet, { commitment: "confirmed" });
  return new Program<SeguroBares>({ ...(idl as SeguroBares), address: PROGRAM_ID }, provider);
}

export function cuentas(owner: PublicKey) {
  if (!MINT) throw new Error("Falta NEXT_PUBLIC_MINT: corré primero el script de preparación (scripts/setup.ts).");
  const mint = new PublicKey(MINT);
  const [pool] = PublicKey.findProgramAddressSync([Buffer.from("pool"), mint.toBuffer()], programId);
  const [vault] = PublicKey.findProgramAddressSync([Buffer.from("vault"), pool.toBuffer()], programId);
  const [matchAccount] = PublicKey.findProgramAddressSync([Buffer.from("match"), pool.toBuffer(), Buffer.from(MATCH_ID)], programId);
  const [policy] = PublicKey.findProgramAddressSync([Buffer.from("policy"), matchAccount.toBuffer(), owner.toBuffer()], programId);
  const token = getAssociatedTokenAddressSync(mint, owner);
  return { mint, pool, vault, matchAccount, policy, token };
}

export const aUnidades = (x: number) => new BN(Math.round(x * 10 ** DECIMALES));
export const deUnidades = (x: BN | number | bigint) => Number(x.toString()) / 10 ** DECIMALES;
