# Cobertura Gol en Contra ⚽🛡️

Seguro paramétrico para bares y restaurantes, hecho en Solana para la **Dev3pack Global Hackathon**.

- **Código:** [github.com/Milasur/seguro-bares-solana](https://github.com/Milasur/seguro-bares-solana)
- **Demo en vivo:** [milasur.github.io/seguro-bares-solana](https://milasur.github.io/seguro-bares-solana/)
- **Programa (devnet):** `J9pQ5gDtZowaeksqvY1KZRQhjSJCm7PwindgxF2HDpFP` — [ver en el explorador](https://explorer.solana.com/address/J9pQ5gDtZowaeksqvY1KZRQhjSJCm7PwindgxF2HDpFP?cluster=devnet)

> ⚠️ **Prototipo de hackatón.** La interfaz pública corre contra Solana **devnet**, con un token de prueba que hace de USDC. **No es dinero real ni un seguro autorizado.** Ver [Advertencias legales](#advertencias-legales).
>
> El programa todavía se está desplegando en devnet (hace falta un airdrop de ~3 SOL a la billetera de despliegue). Hasta que eso quede, en la demo se puede ver el precio en vivo de Polymarket y las tres pantallas; comprar y reclamar van a fallar si el pool aún no existe en devnet.

## El problema

Cuando el equipo local pierde, muchos bares venden menos esa noche: la gente se va temprano y consume menos. Hoy no hay forma sencilla de cubrir ese riesgo. Un seguro tradicional pide peritos, papeleo y semanas de espera, y no cubre "perdió Cartaginés".

> Que las ventas bajen cuando pierde el local es una **hipótesis** que queremos validar con datos de ventas reales de bares. No tenemos una fuente que lo confirme.

## La solución

El bar compra una **cobertura** antes del partido:

1. Elige cuánto quiere recibir si pierde el local (por ejemplo, 500 USDC).
2. Paga una **prima** = pago × probabilidad de que el local pierda × (1 + margen).
3. La probabilidad sale del **precio de Polymarket** para ese partido. Hoy, en *CS Cartaginés vs. AD Municipal Pérez Zeledón*, "gana Pérez Zeledón" se cotiza en ~6 %, así que 500 USDC de cobertura cuestan 500 × 6 % × 1,15 = **34,50 USDC**.
4. Cuando termina el partido, el oráculo publica el resultado. Si el local perdió, el bar toca **Reclamar** y el contrato le manda el pago. No hay peritos ni papeleo.

Del otro lado, los **proveedores de liquidez** depositan USDC en el pool y ganan las primas de los partidos que el local no pierde.

## Arquitectura

```
 Polymarket (Polygon)                 Solana (devnet)
 ┌──────────────────────┐   lectura   ┌───────────────────────────────────┐
 │ API Gamma + CLOB      │──────────▶ │ Oráculo (MVP: llave del pool)      │
 │ precio "pierde local" │            │  · update_price(prob_bps)          │
 └──────────────────────┘            │  · settle_match(local_perdió)      │
          │                           └──────────────┬────────────────────┘
          │ lectura (cada 15 s)                      ▼
 ┌────────▼─────────────┐  Phantom   ┌───────────────────────────────────┐
 │ App web (Next.js)     │──────────▶│ Programa Anchor `seguro_bares`     │
 │ comprar · precio ·    │            │  Pool · Bóveda SPL · Partido ·     │
 │ reclamar              │            │  Póliza (PDAs)                     │
 └──────────────────────┘            └───────────────────────────────────┘
```

- **Polymarket solo se lee.** Vive en Polygon; usamos su API pública (Gamma para encontrar el evento y CLOB para el precio medio). No apostamos ni movemos fondos allá.
- **Solana guarda la póliza y paga.** Todo el dinero (primas, liquidez y pagos) está en una bóveda SPL controlada por el programa.

### Programa Anchor (`programs/seguro_bares/src/lib.rs`)

| Instrucción | Quién la firma | Qué hace |
|---|---|---|
| `initialize_pool(margin_bps, max_payout)` | autoridad | Crea el pool (PDA `["pool", mint]`) y su bóveda (`["vault", pool]`). |
| `deposit_liquidity(amount)` | proveedor de liquidez | Deposita tokens y registra su posición (`["lp", pool, proveedor]`). |
| `create_match(match_id, kickoff_ts, lose_prob_bps)` | oráculo | Registra el partido (`["match", pool, match_id]`) con hora de inicio y precio. |
| `update_price(lose_prob_bps)` | oráculo | Actualiza el precio de "pierde el local" leído de Polymarket. |
| `buy_policy(payout, max_premium)` | bar | Calcula la prima **en cadena**, cobra y bloquea liquidez. Solo antes del inicio. |
| `settle_match(local_lost)` | oráculo | Fija el resultado (solo después del inicio). Si no perdió, libera la liquidez. |
| `claim()` | bar | Si el local perdió, transfiere el pago desde la bóveda. Una sola vez. |

Protecciones incluidas:
- **Piso de precio de 5 %**: si el mercado está muy bajo o lo manipulan hacia abajo, la prima no cae casi a cero.
- **Tope de pago por póliza** (`max_payout`) y **liquidez libre**: no se vende más cobertura de la que el pool puede pagar.
- **`max_premium`**: si el precio sube entre que el bar ve la pantalla y firma, la compra se cancela.
- **Ventana de tiempo**: no se compra después del inicio ni se liquida antes.
- Una póliza por bar y partido, y un solo cobro.

### Cómo se reemplaza el oráculo por Switchboard

En el MVP, la llave `oracle` del pool publica precio y resultado (`scripts/oraculo.ts`). Para producción:

1. Se crea un **Switchboard On-Demand feed** cuyos *jobs* consultan varias fuentes del resultado (API oficial de UNAFUT, un proveedor deportivo como API-Football o Sportradar y el mercado resuelto de Polymarket) y devuelven `1` si el local perdió y `0` si no. Otro feed publica el precio medio del CLOB de Polymarket.
2. En el programa, `settle_match` deja de pedir la firma del oráculo y recibe la cuenta del feed (`PullFeedAccountData`). Se verifica que el feed sea el registrado en el `MatchAccount`, que el valor sea reciente (`max_staleness`) y que tenga un mínimo de respuestas de oráculos.
3. `buy_policy` lee el feed de precio en la misma transacción, en vez del `lose_prob_bps` guardado.

Así nadie del equipo puede decidir el resultado.

## Cómo correrlo

Requisitos: Node 20 o más, Rust, Solana CLI 2.x o más y Anchor CLI 0.31.

```bash
# 1. Compilar y probar el programa (levanta un validador local)
npm install
anchor build
anchor test

# 2. Validador local con el programa cargado
solana-test-validator --reset --bpf-program J9pQ5gDtZowaeksqvY1KZRQhjSJCm7PwindgxF2HDpFP target/deploy/seguro_bares.so

# 3. Billetera nueva de prueba + pool + partido + app/.env.local
solana-keygen new --no-bip39-passphrase -o claves-locales/devnet-wallet.json
solana airdrop 50 claves-locales/devnet-wallet.json -u localhost
RPC_URL=http://127.0.0.1:8899 BILLETERA_PRUEBA=1 npx ts-node -T scripts/setup.ts

# 4. App web
cd app && npm install && npx next dev -p 3005
# Abrí http://localhost:3005 · Conectar → Phantom (o "Burner Wallet" en local) → Pedir USDC de prueba → Comprar

# 5. Después del inicio del partido, el oráculo liquida
RPC_URL=http://127.0.0.1:8899 MINT=<mint de app/.env.local> npx ts-node -T scripts/oraculo.ts liquidar perdio
# o, cuando Polymarket ya resolvió:   ... scripts/oraculo.ts auto
```

**En devnet:** `anchor deploy --provider.cluster devnet` con una billetera de devnet con unos 3 SOL, y luego el paso 3 con `RPC_URL=https://api.devnet.solana.com` (sin `BILLETERA_PRUEBA`). En Phantom hay que activar *Modo desarrollador → Devnet*.

`KICKOFF_TS` (segundos Unix) permite cambiar la hora de inicio para una demo rápida. Si no se pone, se usa la hora del partido en Polymarket.

## Qué se hizo en la hackatón y qué existía antes

**Todo es nuevo y se hizo durante la hackatón** (28 de noviembre de 2026): el programa Anchor, las pruebas, la app web, los scripts del oráculo y del pool, y este README. No se reutilizó código propio anterior. Usamos librerías abiertas: Anchor, `@solana/web3.js`, `@solana/spl-token`, Solana Wallet Adapter y Next.js. También usamos la API pública de Polymarket.

## Estado y limitaciones conocidas

- ✅ El programa compila (`anchor build`) y pasan **5 pruebas** en un validador local: pool y liquidez, permisos del oráculo, flujo completo con pago, partido sin pago (se libera liquidez) y tope de pago.
- ✅ La app compra y cobra de verdad contra el validador local (ver `capturas/`).
- ⏳ **No está desplegado en devnet todavía**: el grifo de devnet nos limitó los airdrops. Falta conseguir unos 3 SOL de devnet (por ejemplo en faucet.solana.com) y correr `anchor deploy`.
- El oráculo es una llave centralizada (MVP). Ver la sección de Switchboard.
- El precio del mercado de Cartaginés tiene **muy poco volumen** (unos US$ 433), así que es fácil de mover. Mitigación: piso de 5 %, tope por póliza y, a futuro, usar el promedio en el tiempo (TWAP) o ligas con más volumen, como la Liga MX.
- Las posiciones de liquidez se registran, pero **aún no hay retiro** ni reparto proporcional de ganancias.
- El empate **no** paga: solo paga si el local pierde.
- Hay una sola póliza por bar y por partido.
- Si el partido se suspende, el oráculo tendría que liquidar como "no perdió". Falta una regla de reembolso.

## Advertencias legales

- **No es dinero real.** Solo devnet o red local, con un token de prueba.
- **SUGESE:** en Costa Rica, ofrecer seguros requiere autorización de la Superintendencia General de Seguros (Ley Reguladora del Mercado de Seguros, n.º 8653). Este prototipo no la tiene y no se puede ofrecer al público así.
- **Interés asegurable:** para que sea un seguro y no una apuesta, el bar debe tener una pérdida real que se pueda medir. Un producto real tendría que ligar el pago a una caída de ventas probada, o funcionar como cobertura bajo la figura que un abogado defina.
- **Apuestas:** un pago que depende solo del resultado de un partido se puede ver como apuesta deportiva. Además, Polymarket restringe el acceso desde algunos países. Aquí solo leemos su precio público.
- Antes de usar dinero real hay que pedir una opinión legal y hacer una auditoría de seguridad del programa.

## Estructura

```
programs/seguro_bares/   programa Anchor (Rust)
tests/                   pruebas (TypeScript, mocha)
scripts/                 setup del pool, oráculo, lectura de Polymarket y capturas
app/                     app web Next.js (español)
capturas/                capturas de pantalla de la demo
docs/                    guion del video y textos del formulario de Dev3pack
```
