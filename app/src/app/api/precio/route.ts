import { NextResponse } from "next/server";

// Lee, solo para consulta, el mercado de Polymarket del partido del equipo local.
// Polymarket vive en Polygon; aquí solo usamos su API pública (Gamma + CLOB).
export const dynamic = "force-dynamic";

const GAMMA = "https://gamma-api.polymarket.com";
const CLOB = "https://clob.polymarket.com";
const EJEMPLO = {
  fuente: "ejemplo",
  titulo: "CS Cartaginés vs. AD Municipal Pérez Zeledón (ejemplo)",
  slug: "ejemplo",
  inicio: null,
  rival: "AD Municipal Pérez Zeledón",
  probGana: 0.8,
  probEmpate: 0.12,
  probPierde: 0.06,
  volumen: null,
  liquidez: null,
  url: null,
  actualizado: new Date().toISOString(),
};

type Mercado = { question: string; groupItemTitle?: string; outcomePrices?: string; clobTokenIds?: string; bestAsk?: number };
type Evento = { title: string; slug: string; endDate?: string; startTime?: string; closed?: boolean; volume?: number; liquidity?: number; markets?: Mercado[] };

async function getJson<T>(url: string): Promise<T> {
  const r = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(6000) });
  if (!r.ok) throw new Error(`${url} -> ${r.status}`);
  return r.json() as Promise<T>;
}

async function buscarEvento(slug?: string | null): Promise<Evento | null> {
  if (slug) {
    const evs = await getJson<Evento[]>(`${GAMMA}/events?slug=${encodeURIComponent(slug)}`);
    if (evs[0]) return evs[0];
  }
  const res = await getJson<{ events?: Evento[] }>(`${GAMMA}/public-search?q=${encodeURIComponent("Cartaginés")}&events_status=active`);
  const evs = (res.events ?? []).filter((e) => e.slug.startsWith("fpd-") && !e.closed);
  evs.sort((a, b) => (a.endDate ?? "").localeCompare(b.endDate ?? ""));
  return evs[0] ?? null;
}

async function midpoint(tokenId: string): Promise<number | null> {
  try {
    const r = await getJson<{ mid?: string }>(`${CLOB}/midpoint?token_id=${tokenId}`);
    return r.mid ? Number(r.mid) : null;
  } catch {
    return null;
  }
}

export async function GET(req: Request) {
  const slug = new URL(req.url).searchParams.get("slug") ?? process.env.POLYMARKET_SLUG ?? null;
  try {
    const ev = await buscarEvento(slug);
    if (!ev?.markets?.length) throw new Error("sin mercado");
    const precio = async (m?: Mercado) => {
      if (!m) return null;
      const ids: string[] = m.clobTokenIds ? JSON.parse(m.clobTokenIds) : [];
      const mid = ids[0] ? await midpoint(ids[0]) : null; // token "Sí"
      if (mid !== null) return mid;
      const p: string[] = m.outcomePrices ? JSON.parse(m.outcomePrices) : [];
      return p[0] ? Number(p[0]) : null;
    };
    const esEmpate = (m: Mercado) => /draw/i.test(m.question);
    const esLocal = (m: Mercado) => /cartagin/i.test(m.groupItemTitle ?? "") && !esEmpate(m);
    const local = ev.markets.find(esLocal);
    const empate = ev.markets.find(esEmpate);
    const rival = ev.markets.find((m) => !esLocal(m) && !esEmpate(m));
    const [probGana, probEmpate, probPierde] = await Promise.all([precio(local), precio(empate), precio(rival)]);
    if (probPierde === null) throw new Error("sin precio de derrota");
    return NextResponse.json({
      fuente: "polymarket",
      titulo: ev.title,
      slug: ev.slug,
      inicio: ev.endDate ?? null,
      rival: rival?.groupItemTitle ?? "Rival",
      probGana,
      probEmpate,
      probPierde,
      volumen: ev.volume ?? null,
      liquidez: ev.liquidity ?? null,
      url: `https://polymarket.com/event/${ev.slug}`,
      actualizado: new Date().toISOString(),
    });
  } catch (e) {
    return NextResponse.json({ ...EJEMPLO, error: String(e), actualizado: new Date().toISOString() });
  }
}
