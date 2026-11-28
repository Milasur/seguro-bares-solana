# Textos para el formulario de entrega de Dev3pack

Listos para copiar y pegar. Cambien lo que quieran.

## Nombre del proyecto
Cobertura Gol en Contra

## Descripción en una línea
Seguro paramétrico en Solana que le paga automático a un bar cuando pierde el equipo local, con prima basada en el precio de Polymarket.

## Descripción larga
Cuando el equipo local pierde, muchos bares venden menos esa noche, y hoy nadie les cubre ese riesgo. Cobertura Gol en Contra es un seguro paramétrico en Solana. El bar elige cuánto quiere recibir si pierde el local, paga una prima antes del partido y, si su equipo pierde, cobra con un solo clic. No hay peritos ni papeleo.

La prima la pone el mercado. Leemos en vivo el precio de Polymarket de "pierde el equipo local" y le sumamos un margen. Por ejemplo, con un 6 % de probabilidad, 500 USDC de cobertura cuestan 34,50 USDC. Toda la plata (primas, liquidez y pagos) vive en una bóveda SPL controlada por un programa Anchor. El programa calcula la prima en cadena, no vende más cobertura de la que el pool puede pagar, cierra la venta al empezar el partido y paga una sola vez por póliza. Para protegerse de mercados con poco volumen usa un piso de precio de 5 %, un tope por póliza y un precio máximo que el bar acepta al firmar.

En este MVP, un oráculo con llave publica el precio y el resultado. El siguiente paso es un feed de Switchboard que cruce varias fuentes del resultado. Es un prototipo en devnet, sin dinero real: para ofrecerlo al público en Costa Rica hace falta la autorización de SUGESE y una revisión legal.

## Stack tecnológico
- Programa en Solana: Rust y Anchor 0.31 (PDAs, bóveda SPL y CPI a SPL Token)
- Pruebas: TypeScript, Mocha y Chai con solana-test-validator
- Frontend: Next.js 15, React 19 y TypeScript
- Billetera: Solana Wallet Adapter con Phantom
- Cliente: @coral-xyz/anchor, @solana/web3.js y @solana/spl-token
- Datos de precio: API pública de Polymarket (Gamma y CLOB), solo lectura
- Oráculo MVP: script en TypeScript (diseño para pasar a Switchboard On-Demand)

## Cómo usamos Solana
Solana guarda y ejecuta todo el seguro. Un programa Anchor maneja cuatro tipos de cuenta PDA: el pool, el partido, la póliza y la posición de cada proveedor de liquidez. También maneja una bóveda de token SPL (un USDC de prueba en devnet) cuya autoridad es el propio pool. Los proveedores depositan liquidez, el bar compra la póliza y la prima se calcula en cadena a partir del precio que publica el oráculo. Tras el partido, el oráculo liquida el resultado y el bar reclama, y el programa firma la transferencia de la bóveda con las semillas de la PDA. Elegimos Solana porque las comisiones casi nulas permiten pólizas pequeñas, de 10 o 20 dólares por partido, que en otra red no tendrían sentido, y porque el pago llega en segundos. Polymarket (en Polygon) solo se usa como fuente de precio de lectura: el dinero nunca sale de Solana.
