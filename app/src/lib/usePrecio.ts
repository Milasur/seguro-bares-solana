"use client";
import { useCallback, useEffect, useState } from "react";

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

export function usePrecio(cadaMs = 15000) {
  const [precio, setPrecio] = useState<Precio | null>(null);
  const [cargando, setCargando] = useState(true);
  const cargar = useCallback(async () => {
    setCargando(true);
    try {
      const r = await fetch("/api/precio", { cache: "no-store" });
      setPrecio(await r.json());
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
