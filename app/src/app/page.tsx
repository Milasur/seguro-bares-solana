"use client";
import { Suspense, useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import dynamic from "next/dynamic";
import { useAnchorWallet, useConnection } from "@solana/wallet-adapter-react";
import { SystemProgram } from "@solana/web3.js";
import { TOKEN_PROGRAM_ID } from "@solana/spl-token";
import { usePrecio, type Precio } from "@/lib/usePrecio";
import { calcularPrima, EQUIPO_LOCAL, MARGEN, MATCH_ID, MINT, PISO_PROB, PROGRAM_ID } from "@/lib/config";
import { aUnidades, cuentas, deUnidades, getProgram } from "@/lib/program";

const BaseWalletMultiButton = dynamic(
  async () => (await import("@solana/wallet-adapter-react-ui")).BaseWalletMultiButton,
  { ssr: false },
);
const ETIQUETAS_BILLETERA = {
  "change-wallet": "Cambiar billetera",
  connecting: "Conectando…",
  "copy-address": "Copiar dirección",
  copied: "Copiada",
  disconnect: "Desconectar",
  "has-wallet": "Conectar",
  "no-wallet": "Conectar Phantom",
} as const;

type Pantalla = "comprar" | "precio" | "reclamar";
const PANTALLAS: { id: Pantalla; nombre: string; icono: string }[] = [
  { id: "comprar", nombre: "Comprar cobertura", icono: "🛡️" },
  { id: "precio", nombre: "Precio en vivo", icono: "📈" },
  { id: "reclamar", nombre: "Reclamar", icono: "💸" },
];
const pct = (x: number | null | undefined) => (x == null ? "—" : `${(x * 100).toFixed(1)} %`);
const usd = (x: number) => `${x.toLocaleString("es-CR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USDC`;
const horaCR = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString("es-CR", { timeZone: "America/Costa_Rica", dateStyle: "medium", timeStyle: "short" }) + " (hora CR)" : "—";

function errorLegible(e: unknown) {
  const s = String((e as Error)?.message ?? e);
  if (/MINT/.test(s)) return s;
  if (/SalesClosed/.test(s)) return "La venta cerró: el partido ya empezó.";
  if (/SlippageExceeded/.test(s)) return "El precio subió más de lo aceptado. Volvé a intentar.";
  if (/already in use/.test(s)) return "Ya tenés una póliza para este partido.";
  if (/NoPayout/.test(s)) return "El local no perdió: esta póliza no paga.";
  if (/MatchNotSettled/.test(s)) return "El partido todavía no tiene resultado oficial.";
  if (/AlreadyClaimed/.test(s)) return "Esta póliza ya se cobró.";
  if (/AccountNotInitialized|does not exist|could not find/i.test(s)) return "El programa o el pool no existen todavía en devnet (ver README).";
  return s.slice(0, 220);
}

function Etiqueta({ precio }: { precio: Precio | null }) {
  if (!precio) return <span className="chip">Cargando…</span>;
  return precio.fuente === "polymarket" ? (
    <span className="chip ok">● Precio real de Polymarket</span>
  ) : (
    <span className="chip warn">⚠ Precio de ejemplo (Polymarket no respondió)</span>
  );
}

function Comprar({ precio, irA }: { precio: Precio | null; irA: (p: Pantalla) => void }) {
  const wallet = useAnchorWallet();
  const { connection } = useConnection();
  const [pago, setPago] = useState(250);
  const [estado, setEstado] = useState<string | null>(null);
  const prob = precio?.probPierde ?? 0;
  const prima = calcularPrima(pago, prob);

  const pedirTokens = async () => {
    if (!wallet) return setEstado("Conectá Phantom (en devnet) primero.");
    setEstado("Pidiendo tokens de prueba…");
    const r = await fetch("/api/faucet", { method: "POST", body: JSON.stringify({ wallet: wallet.publicKey.toBase58() }) });
    const j = await r.json();
    setEstado(j.ok ? `✅ ${j.mensaje}` : `❌ ${j.error}`);
  };

  const comprar = async () => {
    if (!wallet) return setEstado("Conectá Phantom (en devnet) para comprar.");
    try {
      setEstado("Firmando en Phantom…");
      const program = getProgram(connection, wallet);
      const c = cuentas(wallet.publicKey);
      const sig = await program.methods
        .buyPolicy(aUnidades(pago), aUnidades(prima * 1.1))
        .accountsPartial({
          buyer: wallet.publicKey, pool: c.pool, vault: c.vault, matchAccount: c.matchAccount,
          buyerToken: c.token, policy: c.policy, tokenProgram: TOKEN_PROGRAM_ID, systemProgram: SystemProgram.programId,
        })
        .rpc();
      setEstado(`✅ Póliza comprada. Transacción: ${sig.slice(0, 16)}…`);
    } catch (e) {
      setEstado(`❌ ${errorLegible(e)}`);
    }
  };

  return (
    <section className="card">
      <h2>Protegé tu noche de partido</h2>
      <p className="muted">
        Si <b>{EQUIPO_LOCAL}</b> pierde, te pagamos automático. Sin papeleo, sin peritos.
      </p>
      <div className="partido">
        <div>
          <div className="label">Partido</div>
          <div className="big">{precio?.titulo ?? "…"}</div>
          <div className="muted">{horaCR(precio?.inicio ?? null)}</div>
        </div>
        <Etiqueta precio={precio} />
      </div>

      <div className="label">¿Cuánto querés recibir si pierde {EQUIPO_LOCAL}?</div>
      <div className="opciones">
        {[100, 250, 500, 1000].map((v) => (
          <button key={v} className={`opcion ${pago === v ? "activa" : ""}`} onClick={() => setPago(v)}>
            {usd(v)}
          </button>
        ))}
      </div>

      <div className="resumen">
        <div><span>Probabilidad de que pierda (Polymarket)</span><b>{pct(prob)}</b></div>
        {prob < PISO_PROB && <div className="muted small">Se aplica el piso de {pct(PISO_PROB)} porque el mercado está muy bajo.</div>}
        <div><span>Margen del pool</span><b>{(MARGEN * 100).toFixed(0)} %</b></div>
        <div className="total"><span>Pagás hoy</span><b>{usd(prima)}</b></div>
        <div className="total verde"><span>Recibís si pierde</span><b>{usd(pago)}</b></div>
      </div>

      <div className="acciones">
        <button className="primario" onClick={comprar}>Comprar cobertura</button>
        <button className="secundario" onClick={() => irA("precio")}>Ver precio en vivo</button>
{process.env.NEXT_PUBLIC_GRIFO === "1" && (
        <button className="secundario" onClick={pedirTokens}>Pedir USDC de prueba</button>
        )}
      </div>
      {estado && <p className="estado">{estado}</p>}
      <p className="muted small">La prima final la calcula el contrato con el último precio que publicó el oráculo. Si sube más de 10 %, la compra se cancela sola.</p>
    </section>
  );
}

function PrecioVivo({ precio, cargando, recargar }: { precio: Precio | null; cargando: boolean; recargar: () => void }) {
  const barras = [
    { n: `Gana ${EQUIPO_LOCAL}`, v: precio?.probGana ?? null, c: "azul" },
    { n: "Empate", v: precio?.probEmpate ?? null, c: "gris" },
    { n: `Pierde ${EQUIPO_LOCAL} (gana ${precio?.rival ?? "rival"})`, v: precio?.probPierde ?? null, c: "rojo" },
  ];
  return (
    <section className="card">
      <div className="fila">
        <h2>Precio en vivo</h2>
        <Etiqueta precio={precio} />
      </div>
      <p className="muted">{precio?.titulo}</p>
      {barras.map((b) => (
        <div key={b.n} className="barra">
          <div className="fila"><span>{b.n}</span><b>{pct(b.v)}</b></div>
          <div className="pista"><div className={`relleno ${b.c}`} style={{ width: `${Math.max(2, (b.v ?? 0) * 100)}%` }} /></div>
        </div>
      ))}
      <div className="tabla">
        <div><span>Prima por cada 100 USDC de cobertura</span><b>{usd(calcularPrima(100, precio?.probPierde ?? 0))}</b></div>
        <div><span>Volumen negociado</span><b>{precio?.volumen != null ? `US$ ${Math.round(precio.volumen).toLocaleString("es-CR")}` : "—"}</b></div>
        <div><span>Liquidez del libro</span><b>{precio?.liquidez != null ? `US$ ${Math.round(precio.liquidez).toLocaleString("es-CR")}` : "—"}</b></div>
        <div><span>Última actualización</span><b>{precio ? new Date(precio.actualizado).toLocaleTimeString("es-CR", { timeZone: "America/Costa_Rica" }) + " (hora CR)" : "—"}</b></div>
      </div>
      {precio?.volumen != null && precio.volumen < 5000 && (
        <p className="aviso">⚠ Mercado delgado: con poco volumen el precio se puede mover a propósito. Por eso el contrato usa un piso de {pct(PISO_PROB)} y un tope de pago por póliza.</p>
      )}
      <div className="acciones">
        <button className="secundario" onClick={recargar} disabled={cargando}>{cargando ? "Actualizando…" : "Actualizar ahora"}</button>
        {precio?.url && <a className="link" href={precio.url} target="_blank" rel="noreferrer">Ver mercado en Polymarket ↗</a>}
      </div>
      <p className="muted small">Polymarket vive en Polygon. Aquí solo leemos su API pública (Gamma + CLOB) cada 15 segundos; no apostamos ni movemos fondos allá.</p>
    </section>
  );
}

type EstadoPoliza = { pago: number; prima: number; cobrada: boolean; liquidado: boolean; perdio: boolean } | null;

function Reclamar() {
  const wallet = useAnchorWallet();
  const { connection } = useConnection();
  const [poliza, setPoliza] = useState<EstadoPoliza | undefined>(undefined);
  const [estado, setEstado] = useState<string | null>(null);

  const cargar = useCallback(async () => {
    if (!wallet) return setPoliza(undefined);
    try {
      const program = getProgram(connection, wallet);
      const c = cuentas(wallet.publicKey);
      const p = await program.account.policy.fetchNullable(c.policy);
      if (!p) return setPoliza(null);
      const m = await program.account.matchAccount.fetch(c.matchAccount);
      setPoliza({ pago: deUnidades(p.payout), prima: deUnidades(p.premium), cobrada: p.claimed, liquidado: "settled" in m.status, perdio: m.localLost });
    } catch (e) {
      setEstado(`❌ ${errorLegible(e)}`);
    }
  }, [wallet, connection]);
  useEffect(() => { cargar(); }, [cargar]);

  const reclamar = async () => {
    if (!wallet) return;
    try {
      setEstado("Firmando en Phantom…");
      const program = getProgram(connection, wallet);
      const c = cuentas(wallet.publicKey);
      const sig = await program.methods.claim()
        .accountsPartial({ owner: wallet.publicKey, pool: c.pool, vault: c.vault, matchAccount: c.matchAccount, policy: c.policy, ownerToken: c.token, tokenProgram: TOKEN_PROGRAM_ID })
        .rpc();
      setEstado(`✅ Pago recibido. Transacción: ${sig.slice(0, 16)}…`);
      cargar();
    } catch (e) {
      setEstado(`❌ ${errorLegible(e)}`);
    }
  };

  const pasos = [
    { t: "Póliza comprada", ok: !!poliza },
    { t: "Partido jugado y resultado publicado por el oráculo", ok: !!poliza?.liquidado },
    { t: `${EQUIPO_LOCAL} perdió`, ok: !!poliza?.perdio },
    { t: "Pago enviado a tu billetera", ok: !!poliza?.cobrada },
  ];
  return (
    <section className="card">
      <h2>Reclamar pago</h2>
      <p className="muted">Si {EQUIPO_LOCAL} pierde, el contrato ya sabe que te debe. Solo tocás “Reclamar” y la plata llega a tu billetera.</p>
      {!wallet && <p className="aviso">Conectá Phantom (en devnet) para ver tu póliza.</p>}
      {wallet && poliza === null && <p className="aviso">No tenés póliza para el partido <code>{MATCH_ID}</code>.</p>}
      <ol className="pasos">
        {pasos.map((p, i) => (
          <li key={p.t} className={p.ok ? "hecho" : ""}><span className="num">{p.ok ? "✓" : i + 1}</span>{p.t}</li>
        ))}
      </ol>
      {poliza && (
        <div className="resumen">
          <div><span>Pagaste</span><b>{usd(poliza.prima)}</b></div>
          <div className="total verde"><span>Cobertura</span><b>{usd(poliza.pago)}</b></div>
        </div>
      )}
      <div className="acciones">
        <button className="primario" onClick={reclamar} disabled={!poliza || !poliza.liquidado || !poliza.perdio || poliza.cobrada}>
          {poliza?.cobrada ? "Ya cobraste" : "Reclamar pago"}
        </button>
        <button className="secundario" onClick={cargar} disabled={!wallet}>Revisar estado</button>
      </div>
      {estado && <p className="estado">{estado}</p>}
    </section>
  );
}

function App() {
  const params = useSearchParams();
  const router = useRouter();
  const pantalla = (params.get("pantalla") as Pantalla) || "comprar";
  const irA = (p: Pantalla) => router.replace(`/?pantalla=${p}`);
  const { precio, cargando, recargar } = usePrecio();

  return (
    <main>
      <header>
        <div className="marca">
          <div className="logo">⚽🛡️</div>
          <div>
            <div className="titulo">Cobertura Gol en Contra</div>
            <div className="muted small">Seguro paramétrico para bares · Solana</div>
          </div>
        </div>
        <div className="derecha">
          <span className="chip red">Devnet · sin dinero real</span>
          <BaseWalletMultiButton labels={ETIQUETAS_BILLETERA} />
        </div>
      </header>
      <nav>
        {PANTALLAS.map((p) => (
          <button key={p.id} className={pantalla === p.id ? "tab activa" : "tab"} onClick={() => irA(p.id)}>
            <span>{p.icono}</span> {p.nombre}
          </button>
        ))}
      </nav>
      {pantalla === "comprar" && <Comprar precio={precio} irA={irA} />}
      {pantalla === "precio" && <PrecioVivo precio={precio} cargando={cargando} recargar={recargar} />}
      {pantalla === "reclamar" && <Reclamar />}
      <footer className="muted small">
        Prototipo de hackatón (Dev3pack). No es un seguro real ni está autorizado por SUGESE. Programa: <code>{PROGRAM_ID.slice(0, 8)}…</code>
        {!MINT && " · Falta configurar el token de prueba (ver README)."}
      </footer>
    </main>
  );
}

export default function Page() {
  return (
    <Suspense>
      <App />
    </Suspense>
  );
}
