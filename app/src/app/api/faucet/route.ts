import { NextResponse } from "next/server";
import fs from "fs";
import { Connection, Keypair, LAMPORTS_PER_SOL, PublicKey } from "@solana/web3.js";
import { getOrCreateAssociatedTokenAccount, mintTo } from "@solana/spl-token";

// Grifo de prueba: da SOL (solo si el clúster lo permite) y 200 "USDC de prueba"
// al bar conectado. Solo funciona en local/devnet con la llave generada en esta compu.
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const ruta = process.env.FAUCET_KEYPAIR_PATH;
  const mintStr = process.env.NEXT_PUBLIC_MINT;
  const rpc = process.env.NEXT_PUBLIC_RPC_URL ?? "https://api.devnet.solana.com";
  if (!ruta || !mintStr) return NextResponse.json({ ok: false, error: "Grifo no configurado (corré scripts/setup.ts)." }, { status: 400 });
  if (/mainnet/i.test(rpc)) return NextResponse.json({ ok: false, error: "El grifo nunca corre en mainnet." }, { status: 400 });
  try {
    const { wallet } = (await req.json()) as { wallet: string };
    const destino = new PublicKey(wallet);
    const kp = Keypair.fromSecretKey(Uint8Array.from(JSON.parse(fs.readFileSync(ruta, "utf8"))));
    const conn = new Connection(rpc, "confirmed");
    let sol = "sin SOL (límite del grifo de devnet)";
    try {
      const sig = await conn.requestAirdrop(destino, LAMPORTS_PER_SOL);
      await conn.confirmTransaction(sig, "confirmed");
      sol = "1 SOL";
    } catch { /* devnet suele limitar los airdrops */ }
    const mint = new PublicKey(mintStr);
    const ata = await getOrCreateAssociatedTokenAccount(conn, kp, mint, destino);
    await mintTo(conn, kp, mint, ata.address, kp, 200 * 1_000_000);
    return NextResponse.json({ ok: true, mensaje: `Te mandé 200 USDC de prueba y ${sol}.` });
  } catch (e) {
    return NextResponse.json({ ok: false, error: String(e).slice(0, 200) }, { status: 500 });
  }
}
