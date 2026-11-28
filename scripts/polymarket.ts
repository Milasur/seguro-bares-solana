// Lectura de Polymarket (solo consulta) para el oráculo de la demo.
const GAMMA = "https://gamma-api.polymarket.com";

export async function precioPolymarket(slug: string) {
  const r = await fetch(`${GAMMA}/events?slug=${encodeURIComponent(slug)}`);
  const [ev] = (await r.json()) as any[];
  if (!ev) throw new Error(`No encontré el evento ${slug} en Polymarket`);
  const mercados = ev.markets as any[];
  const rival = mercados.find((m) => !/draw/i.test(m.question) && !/cartagin/i.test(m.groupItemTitle ?? ""));
  const probPierde = Number(JSON.parse(rival.outcomePrices)[0]);
  return { titulo: ev.title as string, inicio: ev.endDate as string, probPierde, cerrado: !!ev.closed, mercadoRival: rival };
}
