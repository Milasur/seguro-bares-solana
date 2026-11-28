import { NextResponse } from "next/server";
import fs from "fs";
import { Connection, Keypair, LAMPORTS_PER_SOL, PublicKey } from "@solana/web3.js";
import { getOrCreateAssociatedTokenAccount, mintTo } from "@solana/spl-token";

// Grifo de prueba: da SOL (solo si el clúster lo permite) y 200 "USDC de prueba"
// al bar conectado. Solo funciona en local/devnet.
// La autoridad del mint se lee de FAUCET_SECRET_KEY (JSON del arreglo secreto,
// variable de entorno, nunca en el repo) o, en local, de FAUCET_KEYPAIR_PATH.
export const dynamic = "force-dynamic";

function cargarAutoridad(): Keypair {
  const secreto = process.env.FAUCET_SECRET_KEY;
  if (secreto) {
    const parsed = JSON.parse(secreto);
    const bytes = typeof parsed === "string" ? JSON.parse(parsed) : parsed;
    return Keypair.fromSecretKey(Uint8Array.from(bytes));
  }
  const ruta = process.env.FAUCET_KEYPAIR_PATH;
  if (ruta) {
    return Keypair.fromSecretKey(Uint8Array.from(JSON.parse(fs.readFileSync(ruta, "utf8"))));
  }
  throw new Error("Grifo no configurado (falta FAUCET_SECRET_KEY o FAUCET_KEYPAIR_PATH).");
}

export async function POST(req: Request) {
  const mintStr = process.env.NEXT_PUBLIC_MINT;
  const rpc = process.env.NEXT_PUBLIC_RPC_URL ?? "https://api.devnet.solana.com";
  if (!mintStr) return NextResponse.json({ ok: false, error: "Grifo no configurado (falta el mint de prueba)." }, { status: 400 });
  if (/mainnet/i.test(rpc)) return NextResponse.json({ ok: false, error: "El grifo nunca corre en mainnet." }, { status: 400 });
  try {
    const { wallet } = (await req.json()) as { wallet: string };
    const destino = new PublicKey(wallet);
    const kp = cargarAutoridad();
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
