// Configuración pública de la demo (solo devnet, sin dinero real).
export const RPC_URL = process.env.NEXT_PUBLIC_RPC_URL ?? "https://api.devnet.solana.com";
export const PROGRAM_ID = process.env.NEXT_PUBLIC_PROGRAM_ID ?? "J9pQ5gDtZowaeksqvY1KZRQhjSJCm7PwindgxF2HDpFP";
// Mint SPL de devnet que hace de "USDC de prueba". Se llena después de correr scripts/setup-devnet.ts
export const MINT = process.env.NEXT_PUBLIC_MINT ?? "";
export const MATCH_ID = process.env.NEXT_PUBLIC_MATCH_ID ?? "fpd-car-per-2026-11-28";
export const EQUIPO_LOCAL = "Cartaginés";
export const MARGEN = 0.15; // 15 % sobre el precio de mercado
export const PISO_PROB = 0.05; // precio mínimo de 5 %
export const DECIMALES = 6;

export function calcularPrima(pago: number, probPierde: number) {
  const p = Math.max(probPierde, PISO_PROB);
  return pago * p * (1 + MARGEN);
}
