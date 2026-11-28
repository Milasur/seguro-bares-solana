# Guion del video de demo (meta: 2:30, máximo 2:59)

Graben la pantalla con la app en `http://localhost:3005` o en devnet. Lean despacio. Las capturas de `capturas/` sirven de guía para cada escena.

| Tiempo | Pantalla | Qué se dice |
|---|---|---|
| 0:00–0:20 | Logo de la app o un bar con la tele del partido | "Hola, somos el equipo de Cobertura Gol en Contra. Si tenés un bar en Cartago, sabés que cuando pierde el Cartaginés la gente se va temprano y se vende menos. Ese riesgo hoy nadie te lo cubre." |
| 0:20–0:40 | Pantalla **Comprar cobertura** (`1-comprar.png`) | "Hicimos un seguro paramétrico en Solana. Paramétrico quiere decir que no hay peritos ni papeleo: si pasa el evento, te pagan. Aquí el evento es simple: pierde el equipo local." |
| 0:40–1:05 | Pantalla **Precio en vivo** (`3-precio-en-vivo.png`) | "¿Cuánto cuesta? Lo decide el mercado. Leemos en vivo el precio de Polymarket para el partido de hoy, Cartaginés contra Pérez Zeledón. El mercado dice que hay un 6 % de probabilidad de que pierda Cartaginés. Como ese mercado tiene poco volumen, el contrato usa un piso de 5 % y un tope por póliza para que nadie lo manipule." |
| 1:05–1:30 | Volver a **Comprar**: conectar billetera, pedir USDC de prueba, elegir 500 y comprar (`2-poliza-comprada.png`) | "El bar conecta Phantom, elige cuánto quiere recibir, por ejemplo 500 USDC, y paga 34,50: el 6 % más un margen del 15 %. La prima la calcula el programa en Solana, no la app, y si el precio sube antes de firmar la compra se cancela sola." |
| 1:30–1:55 | **Reclamar**, con los pasos pendientes (`4-reclamar-esperando.png`) y luego listos (`5-reclamar-listo.png`) | "Cuando empieza el partido ya no se vende más. Al terminar, el oráculo publica el resultado en la cadena. En esta versión es una llave del pool, y el siguiente paso es un feed de Switchboard que cruce varias fuentes, para que nadie del equipo decida el resultado." |
| 1:55–2:15 | Tocar **Reclamar pago** (`6-pago-recibido.png`) | "Perdió Cartaginés. El bar toca reclamar y en segundos le llegan 500 USDC a la billetera. Sin llamadas ni formularios." |
| 2:15–2:32 | Código en el editor: `lib.rs` y la salida de `anchor test` | "¿Por qué Solana? Porque las comisiones son de fracciones de centavo, entonces un bar puede asegurar un partido de 10 dólares, y porque confirma en segundos. El programa está en Anchor, con pool de liquidez, pólizas, liquidación y reclamo, y cinco pruebas que pasan." |
| 2:32–2:40 | Pantalla final con el nombre del proyecto | "Es un prototipo en devnet, sin dinero real. Para llevarlo a producción necesitamos la autorización de SUGESE y una revisión legal. Gracias." |

Total estimado: unos 2:30–2:40 (309 palabras a ritmo tranquilo, más las pausas para las acciones en pantalla). Si al grabar se pasa de 2:55, recorten la escena del código (2:15–2:32).
