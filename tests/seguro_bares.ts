import * as anchor from "@coral-xyz/anchor";
import { Program, BN } from "@coral-xyz/anchor";
import { Keypair, PublicKey, LAMPORTS_PER_SOL, SystemProgram } from "@solana/web3.js";
import {
  createMint, getOrCreateAssociatedTokenAccount, mintTo, getAccount, TOKEN_PROGRAM_ID,
} from "@solana/spl-token";
import { expect } from "chai";
import { SeguroBares } from "../target/types/seguro_bares";

const USDC = 1_000_000; // 6 decimales, como USDC
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe("seguro_bares", () => {
  const provider = anchor.AnchorProvider.env();
  anchor.setProvider(provider);
  const program = anchor.workspace.SeguroBares as Program<SeguroBares>;
  const conn = provider.connection;
  const authority = (provider.wallet as anchor.Wallet).payer;
  const oracle = Keypair.generate();
  const lp = Keypair.generate();
  const bar = Keypair.generate();
  const bar2 = Keypair.generate();

  let mint: PublicKey, pool: PublicKey, vault: PublicKey;
  let lpToken: PublicKey, barToken: PublicKey, bar2Token: PublicKey;

  const matchPda = (id: string) =>
    PublicKey.findProgramAddressSync([Buffer.from("match"), pool.toBuffer(), Buffer.from(id)], program.programId)[0];
  const policyPda = (m: PublicKey, owner: PublicKey) =>
    PublicKey.findProgramAddressSync([Buffer.from("policy"), m.toBuffer(), owner.toBuffer()], program.programId)[0];

  const expectError = async (p: Promise<any>, code: string) => {
    try { await p; expect.fail(`esperaba error ${code}`); }
    catch (e: any) { expect(String(e)).to.include(code); }
  };

  before(async () => {
    for (const k of [oracle, lp, bar, bar2]) {
      const sig = await conn.requestAirdrop(k.publicKey, 2 * LAMPORTS_PER_SOL);
      await conn.confirmTransaction(sig, "confirmed");
    }
    mint = await createMint(conn, authority, authority.publicKey, null, 6);
    lpToken = (await getOrCreateAssociatedTokenAccount(conn, authority, mint, lp.publicKey)).address;
    barToken = (await getOrCreateAssociatedTokenAccount(conn, authority, mint, bar.publicKey)).address;
    bar2Token = (await getOrCreateAssociatedTokenAccount(conn, authority, mint, bar2.publicKey)).address;
    await mintTo(conn, authority, mint, lpToken, authority, 10_000 * USDC);
    await mintTo(conn, authority, mint, barToken, authority, 100 * USDC);
    await mintTo(conn, authority, mint, bar2Token, authority, 100 * USDC);
    [pool] = PublicKey.findProgramAddressSync([Buffer.from("pool"), mint.toBuffer()], program.programId);
    [vault] = PublicKey.findProgramAddressSync([Buffer.from("vault"), pool.toBuffer()], program.programId);
  });

  it("inicializa el pool y recibe liquidez", async () => {
    await program.methods.initializePool(1500, new BN(1_000 * USDC)) // margen 15%, pago máx 1000
      .accountsPartial({ authority: authority.publicKey, oracle: oracle.publicKey, mint, pool, vault,
        tokenProgram: TOKEN_PROGRAM_ID, systemProgram: SystemProgram.programId })
      .rpc();
    await program.methods.depositLiquidity(new BN(2_000 * USDC))
      .accountsPartial({ provider: lp.publicKey, pool, vault, providerToken: lpToken })
      .signers([lp]).rpc();
    const p = await program.account.pool.fetch(pool);
    expect(p.totalLiquidity.toNumber()).to.eq(2_000 * USDC);
    expect(p.locked.toNumber()).to.eq(0);
  });

  it("solo el oráculo crea partidos", async () => {
    const id = "fpd-car-per-falso";
    await expectError(
      program.methods.createMatch(id, new BN(0), 600)
        .accountsPartial({ oracle: bar.publicKey, pool, matchAccount: matchPda(id) })
        .signers([bar]).rpc(),
      "Unauthorized");
  });

  it("flujo completo: el local pierde y el bar cobra", async () => {
    const id = "fpd-car-per-2026-11-28";
    const m = matchPda(id);
    const kickoff = Math.floor(Date.now() / 1000) + 6;
    await program.methods.createMatch(id, new BN(kickoff), 600) // 6% (precio Polymarket de "pierde el local")
      .accountsPartial({ oracle: oracle.publicKey, pool, matchAccount: m }).signers([oracle]).rpc();

    // Prima = 500 * 6% * 1.15 = 34.5 USDC
    const payout = new BN(500 * USDC);
    await expectError(
      program.methods.buyPolicy(payout, new BN(30 * USDC))
        .accountsPartial({ buyer: bar.publicKey, pool, vault, matchAccount: m, buyerToken: barToken, policy: policyPda(m, bar.publicKey) })
        .signers([bar]).rpc(),
      "SlippageExceeded");
    await program.methods.buyPolicy(payout, new BN(35 * USDC))
      .accountsPartial({ buyer: bar.publicKey, pool, vault, matchAccount: m, buyerToken: barToken, policy: policyPda(m, bar.publicKey) })
      .signers([bar]).rpc();
    const pol = await program.account.policy.fetch(policyPda(m, bar.publicKey));
    expect(pol.premium.toNumber()).to.eq(34.5 * USDC);
    expect((await getAccount(conn, barToken)).amount).to.eq(BigInt(65.5 * USDC));
    let p = await program.account.pool.fetch(pool);
    expect(p.locked.toNumber()).to.eq(500 * USDC);

    // No se puede liquidar antes del inicio
    await expectError(
      program.methods.settleMatch(true).accountsPartial({ oracle: oracle.publicKey, pool, matchAccount: m }).signers([oracle]).rpc(),
      "MatchNotStarted");
    await sleep(8000);
    // No se puede comprar después del inicio
    await expectError(
      program.methods.buyPolicy(payout, new BN(100 * USDC))
        .accountsPartial({ buyer: bar2.publicKey, pool, vault, matchAccount: m, buyerToken: bar2Token, policy: policyPda(m, bar2.publicKey) })
        .signers([bar2]).rpc(),
      "SalesClosed");

    await program.methods.settleMatch(true).accountsPartial({ oracle: oracle.publicKey, pool, matchAccount: m }).signers([oracle]).rpc();
    await program.methods.claim()
      .accountsPartial({ owner: bar.publicKey, pool, vault, matchAccount: m, policy: policyPda(m, bar.publicKey), ownerToken: barToken })
      .signers([bar]).rpc();
    expect((await getAccount(conn, barToken)).amount).to.eq(BigInt(565.5 * USDC));
    p = await program.account.pool.fetch(pool);
    expect(p.locked.toNumber()).to.eq(0);
    expect(p.totalLiquidity.toNumber()).to.eq(1_534.5 * USDC);

    await expectError(
      program.methods.claim()
        .accountsPartial({ owner: bar.publicKey, pool, vault, matchAccount: m, policy: policyPda(m, bar.publicKey), ownerToken: barToken })
        .signers([bar]).rpc(),
      "AlreadyClaimed");
  });

  it("si el local no pierde, no hay pago y se libera la liquidez", async () => {
    const id = "fpd-car-sap-2026-12-05";
    const m = matchPda(id);
    const kickoff = Math.floor(Date.now() / 1000) + 5;
    await program.methods.createMatch(id, new BN(kickoff), 200) // 2% -> se usa el piso de 5%
      .accountsPartial({ oracle: oracle.publicKey, pool, matchAccount: m }).signers([oracle]).rpc();
    await program.methods.buyPolicy(new BN(100 * USDC), new BN(10 * USDC))
      .accountsPartial({ buyer: bar2.publicKey, pool, vault, matchAccount: m, buyerToken: bar2Token, policy: policyPda(m, bar2.publicKey) })
      .signers([bar2]).rpc();
    const pol = await program.account.policy.fetch(policyPda(m, bar2.publicKey));
    expect(pol.premium.toNumber()).to.eq(5.75 * USDC); // 100 * 5% * 1.15
    await sleep(7000);
    await program.methods.settleMatch(false).accountsPartial({ oracle: oracle.publicKey, pool, matchAccount: m }).signers([oracle]).rpc();
    await expectError(
      program.methods.claim()
        .accountsPartial({ owner: bar2.publicKey, pool, vault, matchAccount: m, policy: policyPda(m, bar2.publicKey), ownerToken: bar2Token })
        .signers([bar2]).rpc(),
      "NoPayout");
    const p = await program.account.pool.fetch(pool);
    expect(p.locked.toNumber()).to.eq(0);
  });

  it("rechaza pagos mayores al máximo del pool", async () => {
    const id = "fpd-pago-maximo";
    const m = matchPda(id);
    await program.methods.createMatch(id, new BN(Math.floor(Date.now() / 1000) + 3600), 5000)
      .accountsPartial({ oracle: oracle.publicKey, pool, matchAccount: m }).signers([oracle]).rpc();
    // pago máximo del pool es 1000; pedimos 1001
    await expectError(
      program.methods.buyPolicy(new BN(1_001 * USDC), new BN(1_000 * USDC))
        .accountsPartial({ buyer: bar.publicKey, pool, vault, matchAccount: m, buyerToken: barToken, policy: policyPda(m, bar.publicKey) })
        .signers([bar]).rpc(),
      "InvalidAmount");
  });
});
