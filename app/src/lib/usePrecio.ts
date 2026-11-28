"use client";
import { useCallback, useEffect, useState } from "react";
import { MATCH_ID } from "./config";

export type Precio = {
  fuente: "polymarket" | "ejemplo";
  titulo: string;
  slug: string;
  inicio: string | null;
  rival: string;
  probGana: number | null;
  probEmpate: number | null;
  probPierde: number;
  volumen: number | null;
  liquidez: number | null;
  url: string | null;
  actualizado: string;
  error?: string;
};

const EJEMPLO: Precio = {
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

type Mercado = { question: string; groupItemTitle?: string; outcomePrices?: string; clobTokenIds?: string };
type Evento = { title: string; slug: string; endDate?: string; closed?: boolean; volume?: number; liquidity?: number; markets?: Mercado[] };

async function leerJson<T>(url: string): Promise<T> {
  const r = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(6000) });
  if (!r.ok) throw new Error(`${url} -> ${r.status}`);
  return r.json() as Promise<T>;
}

function parsePrecio(m?: Mercado): number | null {
  if (!m?.outcomePrices) return null;
  const p: string[] = JSON.parse(m.outcomePrices);
  return p[0] ? Number(p[0]) : null;
}

async function precioDesdePolymarket(): Promise<Precio> {
  const evs = await leerJson<Evento[]>(`https://gamma-api.polymarket.com/events?slug=${encodeURIComponent(MATCH_ID)}`);
  const ev = evs[0];
  if (!ev?.markets?.length) throw new Error("sin mercado");
  const esEmpate = (m: Mercado) => /draw/i.test(m.question);
  const esLocal = (m: Mercado) => /cartagin/i.test(m.groupItemTitle ?? "") && !esEmpate(m);
  const local = ev.markets.find(esLocal);
  const empate = ev.markets.find(esEmpate);
  const rival = ev.markets.find((m) => !esLocal(m) && !esEmpate(m));
  const probPierde = parsePrecio(rival);
  if (probPierde == null) throw new Error("sin precio de derrota");
  return {
    fuente: "polymarket",
    titulo: ev.title,
    slug: ev.slug,
    inicio: ev.endDate ?? null,
    rival: rival?.groupItemTitle ?? "Rival",
    probGana: parsePrecio(local),
    probEmpate: parsePrecio(empate),
    probPierde,
    volumen: ev.volume ?? null,
    liquidez: ev.liquidity ?? null,
    url: `https://polymarket.com/event/${ev.slug}`,
    actualizado: new Date().toISOString(),
  };
}

export function usePrecio(cadaMs = 15000) {
  const [precio, setPrecio] = useState<Precio | null>(null);
  const [cargando, setCargando] = useState(true);
  const cargar = useCallback(async () => {
    setCargando(true);
    try {
      try {
        const r = await fetch("/api/precio", { cache: "no-store", signal: AbortSignal.timeout(4000) });
        if (r.ok) {
          const j = (await r.json()) as Precio;
          if (j && typeof j.probPierde === "number") {
            setPrecio(j);
            return;
          }
        }
      } catch {
        /* en un host estático no hay /api/precio; leemos Polymarket desde el navegador */
      }
      setPrecio(await precioDesdePolymarket());
    } catch (e) {
      setPrecio({ ...EJEMPLO, error: String(e), actualizado: new Date().toISOString() });
    } finally {
      setCargando(false);
    }
  }, []);
  useEffect(() => {
    cargar();
    const t = setInterval(cargar, cadaMs);
    return () => clearInterval(t);
  }, [cargar, cadaMs]);
  return { precio, cargando, recargar: cargar };
}
