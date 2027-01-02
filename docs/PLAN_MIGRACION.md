# Road to Eureka: plan de migración de JuegoWarlux a navegador

Fecha: 2026-12-29. Base analizada: commit `3d45b64` (`master`). Incluye las decisiones del autor de la sección 10.

**Road to Eureka** es el nombre del juego nuevo, por el túnel EUREKA que termina cada nivel. Su repositorio y su carpeta se llaman `road-to-eureka`. «JuegoWarlux» y «v1» se refieren siempre a la versión Java.

Este documento está escrito para que lo ejecute un modelo menor, tarea por tarea, sin volver a analizar el código Java. Las secciones 4, 5 y 6 son **normativas**: si el código Java y este plan difieren, manda el plan (las diferencias son deliberadas y están marcadas).

Archivos compañeros: la maqueta [`minimapa-n1.svg`](minimapa-n1.svg) y el prototipo [`prototipo-nucleo.mjs`](prototipo-nucleo.mjs). El prototipo es ejecutable (`node docs/prototipo-nucleo.mjs`) y demuestra las reglas de la sección 5 con los niveles reales.

---

## 0. Cómo usar este plan

Una sesión nueva por cada grupo de la tabla de la sección 8, en ese orden, **en su propia rama** (D43) y con un commit por tarea. Si un criterio de aceptación falla y no se resuelve, la sesión para ahí y no sigue con la tarea siguiente. Prompt sugerido:

```text
Lee docs/PLAN_MIGRACION.md: secciones 0, 4, 5 y 6, y las tareas T3.1 a T3.3.
Implementa SOLO esas tareas, en orden y con un commit por tarea. Antes de cada
commit ejecuta sus criterios de aceptación y marca su casilla en el plan.
```

Reglas para quien ejecute:

1. El repositorio Java (`JuegoWarlux`) es **solo lectura**: es la referencia. Todo lo nuevo va en el repositorio `road-to-eureka`.
2. El hito de paridad está cerrado (D26) y congelado en la rama `paridad-java` (D43). Las mecánicas nuevas se hacen solo cuando el autor aprueba cada una, de una en una (5.21 y 11.4). La visión de cada item está en la sección 11 y se implementa en la etapa 2.
3. `src/nucleo` no importa Phaser ni usa el DOM, `Date`, `performance`, `Math.random`, `setTimeout` ni `setInterval`. Hay una prueba que lo vigila (T0.4).
4. Una tarea termina cuando `npm run verificar` pasa y sus criterios se cumplen. Si algo no se pudo comprobar, se dice.
5. Identificadores del dominio en español, como en el código original (`pista`, `bloque`, `puerta`).
6. Si una tarea falla dos veces, no seguir probando: subir de esfuerzo o de modelo (sección 8).

---

## 1. Resumen de decisiones

| Tema | Decisión |
|---|---|
| Lenguaje y motor | **TypeScript + Phaser 4**, con Vite. Phaser solo dibuja, suena y lee el teclado |
| Física | **Ningún motor físico.** Colisión propia por ejes: pasillos rectos y cajas alineadas no necesitan más |
| Concurrencia | Un solo hilo, paso fijo de 60 Hz, tiempos contados en pasos. Desaparecen los 9 `new Thread` |
| Pistas | Las 56 clases `P*.java` (2.765 líneas) pasan a ser **datos**: `brazos` + `flechas` + `tipo` |
| Dibujo de pistas | Generado por código a partir de esos datos. No se usan los 156 PNG de `assets/tracks` |
| Aspecto | Dos estilos con contraste: overworld ilustrado (como hoy) y niveles sencillos y refinados, con textura y ambiente que nunca compiten con lo jugable |
| Minimapa | Ventana fija que sigue al carro, desde la primera versión. Al abrirlo se ve el nivel entero. Dibuja solo lo descubierto |
| Editor | HTML + canvas en la misma web, usando el mismo núcleo y el mismo pintor que el juego |
| Dónde vive | **Repositorio nuevo** en la cuenta del autor. `JuegoJava` queda intacto como historia de la primera versión |
| Orden | Núcleo → vista → mecánicas → combate → overworld → **paridad** → editor → arte → publicar |

---

## 2. Diagnóstico de la versión actual

Todo lo marcado **medido** se reprodujo ejecutando las clases originales con JDK 25, sin ventana, fuera del repositorio.

### 2.1 Colisiones y tiempos

Tu sospecha era correcta a medias. Hay carreras entre hilos reales, pero **los fallos de colisión que más se notan son de lógica** y ocurren siempre que se dan las condiciones (C1, C2 y C3).

| # | Fallo | Evidencia | Origen |
|---|---|---|---|
| C1 | **Una flecha de entrada queda tapiada tras el primer paso.** Al tocar el centro se añade un muro macizo que también frena a quien viene en el sentido permitido | Medido en n1: 12 de 12 brazos de este tipo bloqueados la segunda vez | `PistaController.cerrarPaseInterseccion*` |
| C2 | **Muro invisible.** Al entrar a una intersección desde otro bloque, la línea roja se borra en el centro pero su colisión permanece | Medido en n1: 3 de 3 entradas | `Playing.java:130-132` |
| C3 | **El carro se pega a las paredes.** Ante un choque se deshacen los dos ejes a la vez | Medido: empujando la pared, avanza 2 px de 80 | `Playing.java:92`, `Puntero.colisionLogic` |
| C4 | **Listas dañadas por hilos.** Cada proyectil crea un hilo que modifica un `ArrayList` compartido sin protección | Medido, 3 corridas de 45 s en n0: entre 6 y 13 morteros de unos 100 nunca salen de la lista, y aparecen elementos `null` | `CampoProyectiles.java:35-68` |
| C5 | **Explosión de hilos.** Mientras una TNT toca al jefe se crea un hilo por fotograma | Medido: de 3 a 293 hilos con una sola TNT | `Playing.java:221`, `Jefe.activarInvulnerable` |
| C6 | **Proyectil sin caja de choque al nacer.** La imagen carga en segundo plano y mide −1×−1 hasta entonces | Medido | `LaserGuiado.getBounds` |
| C7 | **Fuga en intersecciones.** Quieto en el centro, cada tick añade un muro y recarga las imágenes del bloque | Medido: de 3 a 303 muros en 300 ticks; 266 µs por tick frente a 7 µs | `Playing.java:130`, `BloqueController.activarBloque` |
| C8 | **Orden peligroso al aterrizar.** El hilo del salto reanuda el juego antes de recolocar el carro | Por lectura | `Playing.java:379-380` |
| C9 | **Velocidad atada al equipo.** Avanza 2 px por tick de un `Timer(10)` | Medido: 94 ticks/s en este equipo, no 100 | `Engine.java` |

`ConcurrentModificationException`: ninguna en unos 225 s de juego simulado, pero en T6.4 salió una en `CampoProyectiles.intersectaDmg` dando los pasos seguidos, sin espera. No reproducido, aunque el código lo permite: daño al jefe ignorado por la carrera con `activarInvulnerable` (0 de 1.000).

### 2.2 Otros fallos encontrados

| # | Fallo | Origen |
|---|---|---|
| L1 | La llave S1 nunca se obtiene: comprueba la bolsa en vez del efecto (medido: 0 tras recogerla) | `ItemController.java:175` |
| L2 | `robaObjetos` **regala** llaves S2 y S3: parte del número de llantas (medido: 4 y 4) | `ItemController.java:72-77` |
| L3 | Un salto acortado por un muro no tiene animación: división entera, factor 0 (medido) | `PuntoDestino.java:20` |
| L4 | GAME OVER no tiene salida: hay que cerrar el programa | `Engine.java` |
| L5 | Un nivel repetido conserva items gastados; no hay reinicio ni pausa | `MapaOverworld` guarda el mismo `Nivel` |
| L6 | Usar la llave normal no la consume | `Playing.usarItem` |
| L7 | El puente fija su eje una vez por visita al bloque; volver por el otro eje queda cerrado. Latente: en los niveles actuales cada puente es su propio bloque | `Pista.ingresoPuente` |
| L8 | Un brazo que da a un hueco provoca `NullPointerException` | `Playing.controlarActivacionPistas` |
| L9 | La ruta del jefe no es la más corta (búsqueda en profundidad) e ignora las flechas | `JefeController.calcularRuta` |

### 2.3 Editor

| # | Problema |
|---|---|
| E1 | Asignar bloque exige un cuadro de diálogo **por pista** (n1 tiene 203) |
| E2 | No se puede borrar una pista ni un item |
| E3 | No hay deshacer |
| E4 | Renombrar un nivel abierto y grabar **destruye el original**: es el mismo objeto en memoria |
| E5 | Para abrir un nivel hay que escribir su nombre exacto |
| E6 | Reemplazar una pista le borra el item y la devuelve al bloque 0 |
| E7 | Sin validación: se puede grabar un nivel imposible |
| E8 | Para probar un cambio hay que cerrar todo y reiniciar el juego |
| E9 | Soltar un túnel junto al borde o hacer clic fuera de la rejilla lanza una excepción |

### 2.4 Estado de los niveles

Resultado de `docs/prototipo-nucleo.mjs`. Es un modelo de las reglas, no una partida real.

| Nivel | Pistas | Alcanzables | Observaciones |
|---|---|---|---|
| `n0` | 40 | 40 | Sin callejones. Sirve de sandbox del jefe |
| `n1` | 203 | 200 | Tiene solución. El salto de (4,24), usado en la rampa (6,19), pasa sobre el pasillo y lleva a una zona secreta, los bloques 26 a 32, con un diamante. Solo quedan fuera los restos del bloque 0 y un abismo. Los bloques 17 y 18 dejan sin salida a quien llega sin un salto. Llegar a la meta sin la llave también encierra al jugador. Hay una cuarta pista de túnel sobrante en (19,18). El bloque 40 está en dos trozos separados, (15,18)–(15,19) y (15,24)–(15,28): al entrar en uno se descubre también el otro |
| `prueba` | 54 | 49 | **Nivel de desarrollo**: banco de pruebas de mecánicas. No está pensado para completarse ni aparece en el overworld, así que sus callejones no son defectos |
| `n2` | — | — | El overworld lo referencia pero no existe |

### 2.5 Revisión de paridad: los defectos (T6.4)

Cada defecto se ha vuelto a meter en una copia del juego nuevo, para ver que su prueba falla. Las cuatro marcadas con * no fallaban: se han escrito o reforzado en T6.4.

| # | Estado | Prueba que lo demuestra | Archivo de `pruebas/` |
|---|---|---|---|
| C1 | Corregido | «C1: se puede entrar por la misma flecha una y otra vez» y «C1: tampoco se tapia dando vueltas sin salir del bloque» * | `laberinto` |
| C2 | Corregido | «C2: al entrar por una flecha, la puerta deja de verse y de frenar a la vez» y «C2: al entrar por un brazo normal, sigue visible y sólida…» | `laberinto` |
| C3 | Corregido | «C3: empujar contra la pared no frena el otro eje, avanza los 80 px completos» | `laberinto` |
| C4 | Corregido | «C4: tras 10 minutos de fuego constante en n0 no queda nada más allá de su tiempo» | `proyectiles` |
| C5 | Corregido | «C5: una TNT le quita exactamente 1, y mientras lo toca no crece nada» * | `jefe` |
| C6 | Corregido | «C6: tienen su caja desde el paso en que nacen» | `proyectiles` |
| C7 | Corregido | «C7: quieto en el centro de un cruce con flechas, ni crecen los muros ni cambia nada» * | `laberinto` |
| C8 | Corregido | «C8: se vuelve a conducir ya en el sitio de llegada, nunca desde el de salida» | `vuelo` |
| C9 | Corregido | «C9: da 60 pasos por segundo con cualquier frecuencia de pantalla» | `juego` |
| L1 | Corregido | «L1: llaveFantasma: +1, aunque no se tenga ninguna» | `recoger` |
| L2 | Corregido | «L2: robaObjetos sin haber ganado nada no regala ni quita» | `recoger` |
| L3 | Corregido | «L3: recortado por un muro, dura lo mismo y se ve avanzar» | `vuelo` |
| L4 | Corregido | «L4: de un final solo se sale empezando otra partida» y «L4: GAME OVER ofrece reintentar y volver al menú…» * | `juego` |
| L5 | Corregido | «L5: reiniciar deja el nivel como nuevo y la bolsa como al entrar» | `juego` |
| L6 | Corregido | «L6: la llave abre las dos bocas y se gasta exactamente una» | `puentes-tuneles` |
| L7 | Corregido | «L7: se cruza por los dos ejes en la misma visita» | `puentes-tuneles` |
| L8 | Corregido | «L8: un brazo que da a un hueco es una pared, sin excepciones» | `laberinto` |
| L9 | Corregido | «L9: desde cualquier sitio de n0 y de n1, la ruta más corta…» y «L9: rodea una flecha en contra…» | `jefe` |

### 2.6 Revisión de paridad: clase por clase (T6.4)

«Cambiado» remite a la lista de 10.3. Lo perdido sin querer va en negrita.

| Clases de v1 | Veredicto |
|---|---|
| `Puntero`, `Vehiculo`, `SierraPuntero` | Está: velocidad, 8 direcciones, mira, sierra a 17 px. Cambiado: el choque (C3) y el salto |
| `Pista`, `BloquePista`, `Modelo` y las 56 `P*` | Está, píxel a píxel |
| `Nivel`, `NivelController`, `NivelModelo`, `Archivo`, `RepositorioNivelHM` | Está: los tres niveles, convertidos. Grabarlos es del editor (fase 7) |
| `BloqueController`, `PistaController` | Está: descubrir, puerta, flechas, puentes y rearme de permanentes. Cambiado: C1, C2, C7, L7 y el túnel, que ya no se vuelve a cerrar. Una rampa que cae en su mismo bloque ya no rearma clavos ni peajes |
| `ItemController`, `ItemEfecto`, `BolsaItems`, las 23 `I*` | Está todo lo que algún item usa. No se traen los efectos sin item (ganar vidas o energía, cambiar de nivel) ni las llaves S2 y S3, que no existían |
| `Playing` | Está el orden de las reglas. Cambiado: el mundo no se para al saltar. Cambiar de item durante un salto se había perdido, y se recuperó al cerrar el hito (5.2) |
| `Jefe`, `JefeController` | Está: vida, velocidad, los tres ataques, la llave al morir. Cambiado casi todo lo demás (modo jefe) |
| `CampoProyectiles`, `Laser`, `LaserGuiado`, `Mortar`, `Tnt`, `ItemSuelto` | Está: atraviesan muros y dañan una vez cada uno. Cambiado: medidas, duración y puntería |
| `PuntoDestino` | Cambiado: L3 |
| `Scorecard`, `UIController`, `ScoreBoard`, `ItemBoard` | Está: vidas, energía, dinero, llantas y los items. No se enseñan «Modelo», siempre el mismo carro, ni «Estabilizador», siempre vacío |
| `Engine` (teclas y pantallas), `IntroScreen`, `MenuScreen`, `GameOver`, `NivelCompleto` | Está: flechas, Espacio, Control y Enter. La `E` del editor es un botón del menú, hasta la fase 7. Mantener Espacio ya no repite el uso |
| `Overworld`, `OverworldController`, `MapaOverworld`, `PuntoOverworld`, `PunteroOverworld` | Está: los mismos nodos, caminos y velocidad, y los de paso avanzan solos. Cambiado: la vista y los estados |
| `Tienda` | Vacía también en v1 (sección 11.2) |
| `AssetsPath`, `GameBoard`, `Main`, `Commons` | Solo sostenían Swing |
| `view/editorNivel/*` | Fase 7 |

---

## 3. Elección de tecnología

| Opción | A favor | En contra | Veredicto |
|---|---|---|---|
| **TypeScript + Phaser 4** (4.3.0) | Nativo del navegador; recarga instantánea; el editor se hace en HTML; tipado cercano a Java; mucha documentación | Se abandona Java | **Elegida** |
| Java con libGDX + gdx-teavm (1.7.1) | Se sigue en Java y es viable hoy | No hay código libGDX que aprovechar: 114 de los 130 archivos importan AWT o Swing, así que se reescribe igual. El editor sería más costoso que en HTML. El compilador a web es un proyecto comunitario aparte | Segunda opción |
| CheerpJ 5 (ejecuta el Swing tal cual) | Casi sin cambios; gratuito para uso personal con su aviso | No corrige nada del diagnóstico y conserva hilos y editor. Dependencia de su CDN | Solo como curiosidad |
| PixiJS | Ligero | Hay que construir escenas, entrada, sonido y carga | Descartada |
| Excalibur (1.0) | TypeScript puro, API limpia | Comunidad y ejemplos mucho menores | Descartada |
| Godot | Motor completo | Otro lenguaje, y un editor de escenas que no encaja con tu editor de niveles | Descartada |

**¿Se pierde mucho al dejar Java?** Poco. Lo valioso de tu proyecto son las reglas del laberinto, los niveles y el diseño, y todo eso se conserva. TypeScript tiene clases, interfaces, enums y genéricos, así que te resultará familiar. Si seguir en Java es innegociable, usa libGDX + gdx-teavm: valen las secciones 5 y 6, y cambian las fases 0, 3 y 7.

Fuentes: [Phaser 4.0](https://raw.githubusercontent.com/phaserjs/phaser/HEAD/changelog/v4/4.0/CHANGELOG-v4.0.0.md), [guía de migración a Phaser 4](https://github.com/phaserjs/phaser/blob/master/changelog/v4/4.0/MIGRATION-GUIDE.md), [gdx-teavm](https://github.com/xpenatan/gdx-teavm/blob/master/README.md), [licencia de CheerpJ](https://cheerpj.com/docs/licensing), [Vite 8](https://vite.dev/blog/announcing-vite8).

### Versiones (consultadas en npm el 2026-12-29; fijarlas exactas)

| Paquete | Versión | Nota |
|---|---|---|
| Node.js | **26 LTS** (sirven también 24 y 22.12+) | Este equipo tiene **20.14.0, que no sirve** para Vite 8 ni Vitest 5 |
| phaser | 4.3.0 | |
| vite | 8.4.6 | |
| vitest | 5.1.2 | |
| typescript | 7.1.2 | |

No añadir más dependencias sin justificarlo en la tarea.

### Phaser 4 no es Phaser 3

Los modelos y los tutoriales tienden a escribir Phaser 3. Diferencias que afectan aquí:

- `setTintFill(c)` no existe → `setTint(c).setTintMode(Phaser.TintModes.FILL)`.
- `Geom.Point` no existe → `Phaser.Math.Vector2`.
- `BitmapMask`, `preFX` y `postFX` no existen → `filters`.
- `RenderTexture` y `DynamicTexture` necesitan llamar a `render()`.
- `TextureManager.generate` no existe → usar `textures.createCanvas(...)`, dibujar con la API 2D y llamar a `refresh()`.
- `roundPixels` ahora es `false` por defecto.
- El renderizador Canvas está en desuso: usar WebGL.

---

## 4. Arquitectura

```text
road-to-eureka/                      repositorio nuevo, junto a JuegoWarlux en el disco
├─ index.html                        juego
├─ editor.html                       editor
├─ probar.html                       el nivel en prueba, dentro del editor
├─ docs/                             este plan y el prototipo
├─ referencia/                       copia de v1: niveles.json, capturas e imágenes (no se publica)
├─ herramientas/                     scripts de Node (convertir niveles) y complemento de Vite que los lee y los guarda
├─ src/
│  ├─ sonido/                        recetas, qué suena con cada evento y reproductor (5.12)
│  ├─ nucleo/                        REGLAS. TypeScript puro
│  │  ├─ geometria.ts                Caja, moverEje, contiene, intersecta
│  │  ├─ pistas.ts                   brazos, flechas, solidosFijos, desdeModeloV1
│  │  ├─ items.ts                    tabla de items (sección 6.2)
│  │  ├─ vehiculos.ts                atributos de un vehículo dentro de un nivel (sección 6.1)
│  │  ├─ coches.ts                   catálogo de coches, mejoras y precios (etapa 2, 3.3)
│  │  ├─ nivel.ts                    tipos, lectura y validación del JSON v2
│  │  ├─ analisis.ts                 ruta a la meta, callejones, inalcanzables, llaves
│  │  ├─ mapa.ts                     datos y encuadre del minimapa (5.8)
│  │  ├─ overworld.ts                mapa del mundo: lectura, qué está abierto y movimiento (6.4)
│  │  ├─ partida.ts                  lo que se conserva entre niveles (6.6)
│  │  ├─ constantes.ts               todas las medidas y tiempos (sección 6.1)
│  │  ├─ azar.ts                     generador con semilla
│  │  ├─ descripcion.ts              una pista en palabras, para `F3` y el editor (9.1)
│  │  └─ sim/
│  │     ├─ Simulacion.ts            paso(entrada): orquesta el orden de 5.2
│  │     ├─ estado.ts                tipos: Entrada, Jugador, EstadoSim, Evento
│  │     ├─ laberinto.ts             bloques, puerta, flechas, puentes, túneles
│  │     ├─ vuelo.ts                 salto, rampa, cruce de puente roto
│  │     ├─ recoger.ts               items y sierra
│  │     ├─ danio.ts                 única vía para dañar al jugador (4.4)
│  │     ├─ choque.ts                aturdimiento y rebote (5.9)
│  │     ├─ secretos.ts              cuándo se encuentra un secreto y recuento (5.11)
│  │     ├─ proyectiles.ts           TNT, mortero, láser, bola de fuego
│  │     ├─ jefe.ts                  modo jefe, movimiento, ataques, daño
│  │     ├─ compuertas.ts            cuándo se cierran y se abren (5.14)
│  │     └─ rearme.ts                armas que reaparecen en la arena (5.14)
│  ├─ pintor/                        dibuja una pista en un canvas (juego y editor)
│  ├─ juego/                         escenas de Phaser
│  ├─ editor/                        editor de niveles: documento y comandos sin DOM, y su ventana
│  ├─ muestra/, sonidos/             páginas de prueba, solo en desarrollo
│  └─ datos/                         niveles/*.json, overworld.json
└─ pruebas/
```

### 4.1 Contrato entre núcleo y vista

```ts
interface Entrada { dx: -1 | 0 | 1; dy: -1 | 0 | 1; mira: Lado | null; usarItem: boolean; siguienteItem: boolean; elegir: ItemContable | null }

class Simulacion {
  constructor(nivel: Nivel, jugador: Jugador, semilla: number)
  readonly estado: Readonly<EstadoSim>   // la vista lee, nunca escribe
  paso(entrada: Entrada): Evento[]       // avanza exactamente 1/60 s
}
```

- `usarItem` y `siguienteItem` valen `true` solo en el paso en que se pulsa la tecla. `elegir` trae la casilla de las teclas `1` a `5` (5.13).
- `Evento` es una unión discriminada (`{tipo:'itemRecogido', item, x, y}`, `{tipo:'bloqueDescubierto', bloque}`, `{tipo:'explosion', x, y}`, `{tipo:'golpe'}`, `{tipo:'muerte'}`, `{tipo:'nivelCompleto'}`…). La vista los usa para sonido y animación.
- Misma semilla y mismas entradas → mismo resultado. Permite pruebas exactas y reproducir fallos.

### 4.2 Bucle de juego

```ts
acumulado += Math.min(deltaMs, 100);           // al volver de otra pestaña no hay avalancha de pasos
while (acumulado >= PASO_MS) { eventos.push(...sim.paso(leerEntrada())); acumulado -= PASO_MS; }
const alfa = acumulado / PASO_MS;              // dibujar interpolando entre posición previa y actual
```

### 4.3 Reglas de estado

- Los tiempos son números de paso (`explotaEn: 480`), no temporizadores ni callbacks.
- Recorrer y borrar: marcar `vivo = false` y filtrar una vez al final del paso.
- El estado se puede serializar con `JSON.stringify` (sin funciones ni referencias cíclicas).

### 4.4 Puntos de enganche para la etapa 2

La visión completa de los items (sección 11) llega después. Para que entonces no haya que rehacer nada, la primera etapa deja preparado **solo esto**, sin efectos nuevos:

| Punto único | En la primera etapa | En la etapa 2 |
|---|---|---|
| `recibirDanio(estado, unidades, origen)` | Escudo y energía | Coraza y estabilizadores |
| `velocidadCarro(estado)` | La del vehículo, menos un 10 % por llanta que falte (adelantado: D41) | Lo que añadan los vehículos |
| `Vehiculo` (datos) | Un vehículo, `v1` | Más vehículos, con otros valores |
| `abrirTunel` | Todos piden la llave normal | Túneles secretos, con la fantasma |
| `golpearFrente(estado)` de la sierra | Rompe obstáculos y puentes y, desde T5.4, hiere al jefe | Más enemigos |

---

## 5. Reglas del laberinto (normativo)

Unidades en píxeles de mundo. Una pista mide 100×100; el pasillo, 40; el carro, 20×20.

### 5.1 Geometría

- Una pista tiene `brazos` ⊆ {N, S, E, O}. Son sólidas las 4 esquinas de 30×30 y cada lado sin brazo.
- Una casilla sin pista es sólida por completo (corrige L8).
- Con esa regla, las 56 clases de v1 salen idénticas píxel a píxel (lo comprueba el prototipo).
- **Flecha** en un brazo: por ahí solo se entra. Es un **muro direccional** en el borde interior del brazo que frena únicamente al que intenta salir. No tiene estado, así que no hay nada que abrir o cerrar (corrige C1 y C7).
- Nombres v1: `1WayX` = flecha en X. `1WayXY` = única salida Y, flechas en los otros dos brazos.

### 5.2 Orden de cada paso

1. Cambiar de item, también en el aire. Si hay vuelo en curso (5.6), avanzarlo y saltar al punto 7: **en el aire se elige, pero no se usa** hasta aterrizar, y lo pulsado no queda pendiente.
2. Usar item.
3. Mover en X y luego en Y con `moverEje`.
4. Entrada a pista y a bloque (5.3), centro de la pista y puentes (5.4).
5. Sierra, **antes** que recoger items, para que destruya el muro antes de chocar.
6. Items de la pista y items sueltos.
7. Jefes y proyectiles.
8. Daño al jugador, muerte y victoria. Limpieza de entidades.

### 5.3 Bloques, descubrimiento y puerta

- `actual` cambia cuando el carro está entero dentro de la pista nueva y a 3 px o más de sus bordes. El lado de entrada se deduce de la posición relativa de la pista anterior.
- Si la pista nueva es de otro bloque: el bloque anterior queda inactivo y se cierra una **puerta** (línea roja, sólida, 2 px) en el lado por el que se entró. Solo hay una puerta a la vez: la anterior se abre al cambiar de bloque. Las compuertas vencidas no la llevan (5.14).
- Si se entró por un brazo **con flecha**, la fase es `entrando`: el bloque nuevo se descubre al llegar al centro (zona 30–70). Entonces la puerta desaparece, porque la flecha ya impide volver. Cuenta como llegar al centro que el carro salga por completo del brazo: así también vale cortar la esquina en diagonal, sin pasar entero por la zona 30–70.
- Si se entró por un brazo normal, el bloque se descubre al instante y la puerta **sigue visible y sólida** hasta salir del bloque (corrige C2).
- Al activarse un bloque, sus items permanentes se rearman (6.2).
- Colores: bloque activo encendido, bloque descubierto apagado, no descubierto oculto.
- **Brazos sin salida.** El que no lleva a ninguna parte (sin pista al lado, con una que no da a él, o contra la salida de una rampa) se dibuja cerrado, con su borde también al final. Es automático: vale para todos los niveles y para el editor.
- Un brazo con flecha que da a otro bloque se pinta con el estado de ese otro bloque. Si ese bloque está oculto, el brazo se ve apagado, como en v1: el jugador sabe que por ahí se llega, pero no se sale. Si es la pista la oculta y el otro bloque está descubierto, se dibuja solo el brazo, y la flecha avisa antes de cruzarla.

### 5.4 Puentes

- Un puente es un cruce a dos alturas. `tablero: 'H' | 'V'` indica qué eje va por arriba.
- El eje del carro se decide **cada vez que entra** (corrige L7) y pone barandas direccionales en los dos lados del otro eje.
- **Es un puente viejo de madera (a petición del autor):** tablas torcidas y agrietadas, cuerdas a los lados y huecos por los que se ve lo oscuro de abajo, para que se sepa que es un puente y que se puede romper. El camino de abajo queda en sombra junto a él. Está en `pintor/puente.ts`, y el editor lo dibuja igual.
- **Por arriba o por abajo.** Por arriba, el carro se ve entero, sube un poco y echa sombra, y las tablas suenan (`tablas`). Por abajo, el puente **lo tapa**: solo se adivina entre las tablas.
- Todo el puente se enciende o se apaga a la vez. **Diferencia con v1**, donde el tablero era transparente y solo se encendía el eje por el que se circulaba: al cruzar por debajo, los brazos de arriba cambiaban de color y volvían. Un jefe que cruza por arriba se sigue viendo.
- **Romper:** con la sierra activa, la caja de la sierra entera dentro del centro y circulando por el tablero. El puente queda `roto`, la sierra se apaga, y el carro cae al centro con el eje inferior.
- **Puente roto por el eje del tablero:** al tocar la zona central cae al centro y pasa al eje inferior. Con un salto usado desde el brazo, mirando hacia el hueco, avanza 70 px y cruza. Es el mismo salto normal de 5.6: con el carro entero en el brazo, 70 px salvan justo el centro. Desde más atrás se queda corto y cae, y una puerta al otro lado lo recorta sin impedir el cruce.

### 5.5 Túneles

- Ocupan 3 pistas de tipo `tunel` en fila, de oeste a este o de norte a sur. La primera, la del oeste o la del norte, lleva el item `tunel` o `tunelMeta`; la tercera, `tunelSalida`.
- **El sentido lo dicen los brazos (T5.8):** es vertical si las pistas solo dan al norte y al sur. No hay ningún campo nuevo, y cualquier otra forma vale como horizontal, así que ningún archivo anterior cambia. Todo lo demás de esta sección vale para los dos, cambiando este por sur y oeste por norte.
- Hay dos clases. `tunelMeta` es el que lleva el rótulo **EUREKA**: su pista central tiene `pasarNivel` y es el único que completa el nivel. `tunel` es un obstáculo que se abre con llave y lleva a otra parte del laberinto.
- Cerrado: muro direccional hacia E en la primera pista y hacia O en la tercera, en el borde del centro.
- Se abre usando la llave normal con el carro entero en el centro de la primera o la tercera pista. **Se gasta una llave**, se abren ambas bocas y el túnel queda abierto el resto del nivel. Usar la llave en otro sitio, o en un túnel ya abierto, no la gasta.
- Una `tunelSalida` suelta, sin su entrada dos casillas a la izquierda, o arriba si es vertical, no tiene cierre (caso real: (19,18) en n1). Dos bocas de distinto sentido no son del mismo túnel: el validador lo da por incompleto, y nada falla.
- El nivel se completa al entrar entero por una boca abierta del `tunelMeta` (5.20). Tocar la zona central de `pasarNivel` también lo completa, por si se llega de otra forma.
- Ni saltando se cruza una boca cerrada. **Diferencia con v1**, donde un salto desde el brazo la atravesaba, porque el cierre no existía hasta tocar el centro: así se completaban `n0` y `n1` sin llave (medido en T6.4 con el Java original, colocando el carro en la boca).

### 5.6 Vuelos (salto y rampas)

Un vuelo es `{desde, hasta, inicio, duracion}`. Mientras dura, el carro no choca, no recoge items ni recibe daño. **Diferencias con v1:** el resto del mundo sigue en marcha (en v1 se congelaba por completo), y las rampas y el cruce del puente roto se ven volar (en v1 eran instantáneos).

| Vuelo | Disparo | Distancia | Duración |
|---|---|---|---|
| Rampa | Carro entero dentro de los últimos 25 px de la rampa | 65 px | 300 ms |
| Rampa con salto | Usar `salto` con el carro entero en la zona de 65 px previa al borde (del 30 al 95 en una rampa E) | 200 px | 750 ms |
| Salto normal | Usar `salto` en cualquier otro sitio | hasta 70 px (10 más por punto de `potenciaSalto`, como en v1), recortado por el primer muro, flecha, puerta, compuerta cerrada o cambio de bloque. Puede ser 0. Más si hace falta para librar un objeto | 750 ms; por encima de 70 px, 750 × distancia / 70 |
| Puente roto | Usar `salto` mirando al hueco | 70 px | 750 ms |

- **El salto normal siempre sale y siempre gasta uno**, también pegado a una pared: entonces salta en el sitio. Sirve para pasar por encima de items y obstáculos, y para dejar pasar los ataques por debajo, que es cuando más falta hace estando arrinconado. **Cambio pedido por el autor tras jugar la fase 6**, y diferencia con v1: antes duraba en proporción a lo que avanzaba, y con distancia 0 no salía.
- **El salto normal ayuda (D40).** Si iba a caer sobre un objeto dañino sin gastar (bomba, muros, púas, peaje o ladrón), se alarga lo justo para dejarlo atrás, con 2 px de aire, y dura lo mismo. Cae siempre en la misma pista del objeto. Si no cabe, porque detrás hay un muro, una flecha o una puerta, el salto es el de siempre y se cae encima. No se alarga por lo que se gana, por un cartel ni por un hueco, ni en las rampas ni en el puente roto. Antes había que pulsar en una franja de 10 px, 53 ms; ahora es de 70 px: saltando desde más lejos, el carro se queda corto. **Diferencia con v1**, pedida por el autor tras jugar la autoescuela.
- Con una compuerta cerrada delante de una rampa, donde el salto largo no puede salir, se hace el salto normal con lo que quepa.
- Rampa sin salto hacia un abismo: se cae en él y se muere. Es intencional.
- **El agua mata igual que el abismo**: solo cambia el dibujo. En ambos el efecto lo da el tipo de pista (6.5), al tocar su zona central o al aterrizar en ella.
- La rampa con salto avanza siempre 200 px, haya debajo un abismo o una pista cualquiera: sirve también de atajo. Caso real: (6,19) en n1.
- **Aterrizar sobre un muro:** si el carro queda encima de un sólido de la pista de destino, se corre hacia el centro de esa pista lo justo para quedar libre. Caso real: la rampa (7,3) de `prueba`, que cae en (5,3), sin brazos E ni O. En v1 el carro podía quedarse atascado. Una flecha y la boca de un túnel cerrado cuentan aquí como muro: no se aterriza al otro lado de ellas, igual que supone el analizador.
- Aterrizar en otro bloque lo activa sin puerta. Aterrizar en una casilla vacía cuenta como caída (v1 lanzaba una excepción).

### 5.7 Movimiento

`moverEje` está en el prototipo, sección 3. Copiarlo tal cual a TypeScript. Garantías comprobadas con n0, n1 y `prueba`: el bot llega a la meta de n0 y n1 a 188, 600 y 1.500 px/s, y no hay penetraciones en 60.000 pasos aleatorios por nivel.

- Se conserva el movimiento libre en 8 direcciones, sin normalizar la diagonal, como en v1.
- Un avance de más de 10 px por paso (600 px/s) se reparte en tramos iguales, y los puntos 3 y 4 de 5.2 se aplican en cada uno. Sin eso, a 1.500 px/s el carro avanza 25 px y puede saltarse los 20 px en los que cabe un giro. A la velocidad normal hay un solo tramo.
- `mira` es la última dirección pulsada que siga pulsada (en v1 soltar una tecla podía dejar la mira desfasada).

### 5.8 Minimapa

Maqueta con recorridos reales de n1 y n0: [`minimapa-n1.svg`](minimapa-n1.svg). Tiene dos vistas:

| | Minimapa (siempre visible) | Mapa abierto (tecla `M`) |
|---|---|---|
| Tamaño | Fijo: 180×180 px en una esquina, semitransparente | Hasta el 80 % de la pantalla, centrado |
| Encuadre | Los alrededores del carro, como un zoom lejano: 15×15 casillas de 12 px | El nivel entero, con la casilla más grande que quepa (máximo 32 px) y 1 casilla de margen |
| Movimiento | Se desplaza con el carro en el centro; cerca de un borde del nivel se detiene y es el carro el que se acerca al borde | Fijo |
| Juego | Sigue en marcha | En pausa; se cierra con `M` o Escape |

- **Nivel pequeño.** Si el nivel cabe en 15×15, el minimapa no se desplaza: lo muestra entero y centrado, con la casilla ampliada hasta llenar el espacio (máximo 24 px). n0, de 7×8, queda a 22 px.
- **El encuadre lo calcula el núcleo:** `limites(rejilla)`, una vez al cargar, mide lo que ocupan las pistas y no la rejilla del editor. `ventanaMapa(limites, cx, cy)` devuelve origen y tamaño de casilla. Ambas están en el prototipo, sección 4. Pasar la posición **interpolada** del carro (4.2) para que el desplazamiento sea suave.
- **Solo lo descubierto, en las dos vistas.** `resumenMapa(estado)` devuelve únicamente casillas de bloques descubiertos. El mapa abierto enseña el tamaño total del nivel, pero lo no descubierto queda vacío.
- **Qué muestra:** pasillos según sus brazos, con los colores de bloque activo y descubierto; carro; puerta cerrada en rojo; túneles cerrados o abiertos, con EUREKA distinguible; abismo y agua; y un punto en cada **salida por explorar** (brazo transitable que lleva a un bloque sin descubrir).
- **Qué no muestra:** items ni enemigos. Encontrarlos es parte del juego.
- **Duración:** se conserva al perder una vida y se borra al reiniciar o volver a entrar al nivel, igual que los bloques descubiertos.
- **Carro fuera del nivel:** si una rampa lo lanza más allá del borde, la ventana lo acompaña lo justo para que no se pierda de vista.
- **Rendimiento:** dibujar el nivel una vez en una textura y mover la ventana sobre ella. La textura se rehace solo cuando cambia lo descubierto, el bloque activo, la puerta, un túnel o una compuerta (`firmaMapa`).

### 5.9 Señales y sensaciones

Pedidas por el autor tras jugar la fase 4. Dos ideas las ordenan: que el jugador entienda sin leer nada **por qué no puede pasar**, y que **sienta** lo que choca y lo que consigue. Todos los tiempos son constantes fáciles de cambiar.

**Señales del camino (T4.6)**

- **Inicio.** La casilla de inicio lleva pintado en el suelo el «Start» original (`puntoPartida.png`), debajo de items y carro, y se ve apagado como su pista. En el minimapa y en el mapa abierto, una marca propia que no se confunda con el carro.
- **Tope.** Al empujar hacia un lado por el que no se puede avanzar, aparece en esa cara del carro una línea roja en degradado, del ancho del carro. Es discreta: entra en unos 80 ms, sale en unos 150 y no llega a ser opaca. Vale igual para una pared, una puerta cerrada, la espalda de una flecha y un túnel cerrado. El núcleo dice qué lados están topados (`estado.topes`), y la vista solo los dibuja. Deslizarse en diagonal por una pared es un movimiento normal: ahí, más tenue.
- **Flecha.** Mientras el carro está en un brazo con flecha, sus flechas y su barrera se atenúan ligeramente, y vuelven a su color cuando sale. Así se nota que está cruzando algo de un solo sentido.
- **Llave fantasma: es un secreto.** Deja de tener casilla propia y no sale en el selector. Hay una sola casilla de llaves. Al conseguir la primera, esa casilla se parte en diagonal y enseña las dos, cada una con su cantidad. Hasta entonces nada en la interfaz da a entender que exista: ni textos, ni huecos, ni ayudas. Usar la casilla de llaves emplea la que pida la boca del túnel.
- **Detalles de la primera versión.** El tope empieza en el primer paso sin avance, no al llegar a la pared. La casilla de llaves sigue partida aunque el ladrón quite la llave fantasma (`estado.conoceFantasma`); al reiniciar el nivel vuelve a ser un secreto. En el mapa, el inicio es un rombo morado.

**Choques y recogidas (T4.7)**

- **Aturdimiento.** Al chocar con `bomba`, `muro`, `muroGrande` o `clavos`, el carro rebota unos px hacia atrás, sin atravesar nada, y no responde durante unos 350 ms. El resto del mundo sigue. Con el escudo encendido no hay aturdimiento: el golpe lo absorbe él. Es una regla del núcleo (`aturdidoHasta`).
- **Contra qué he chocado.** El obstáculo no desaparece al tocarlo: se queda a la vista, reacciona a su manera (la bomba estalla, el muro se agrieta y cae en ladrillos, los clavos pinchan) y se deshace en algo más de medio segundo. Con un destello en el carro y una sacudida leve de la cámara, que no se aplica si el sistema pide movimiento reducido.
- **Lo que consigo.** El item sube sobre el carro, ampliado y con su nombre y cantidad («Salto +1», «+100.000»), se queda ahí alrededor de un segundo aunque el carro siga, y luego vuela hasta su casilla, que se ilumina. Hoy duraba 0,35 s y se perdía si a la vez se descubría un bloque: el aviso va por encima de todo.
- **Momentos especiales.** Con una llave, un diamante o la primera llave fantasma, el juego se detiene un instante (unos 350 ms) mientras el item brilla. Es una pausa de la vista, que deja de dar pasos: la simulación no cambia y sigue siendo determinista.
- **Escudo encendido.** Una bola acorazada de energía azul, como el ataque cargado de Armored Armadillo en Mega Man X, con dibujo propio. Sus placas ruedan en la dirección en la que se conduce. Borde y relleno son tenues, a petición del autor: lo que manda es el carro. Se abre con un fogonazo, late en sus últimos 5 segundos, primero despacio y cada vez más deprisa, mientras se va difuminando (`finEscudo.ts`), y, al absorber un golpe, revienta en placas. Hasta que se pueda encender otro, una sombra se retira en redondo de su casilla y del botón de usar, sin números. Todo hecho por código (`CapaEscudo.ts`).
- **Detalles de la primera versión.** Aturdido se puede cambiar de item, pero no usarlo. El rebote mide hasta 8 px y no sale de la pista ni entra en la zona que lanza de una rampa. Con el escudo encendido, los `clavos` no aturden pero quitan la llanta sin gastar el escudo, como hasta ahora. Los `clavos` se quedan en su sitio, porque son permanentes. El aviso acompaña al carro; lo recogido seguido del mismo item se suma en un solo aviso, y uno distinto despide al anterior.

**Segunda ronda, tras volver a jugar.** Donde difiera de lo anterior, manda esto.

- **Inicio, más pequeño y apagado (T4.8).** El «Start» cabe entero dentro del pasillo, sin tocar sus bordes, y se ve claramente como pintura gastada en el suelo.
- **Tope, con el color de lo que frena (T4.8).** El rojo resultó demasiado fuerte. En su lugar se realza el propio límite: un degradado suave del color de esa línea, negro junto a una pared, rojo junto a una puerta y marrón junto a una flecha, en el trozo que toca el carro. Al deslizarse por una pared, casi imperceptible.
- **Lo desconocido es niebla (T4.8).** Al asomarse a un bloque sin descubrir, el carro parecía flotar sobre el césped. En cada salida transitable hacia un bloque sin descubrir (las mismas que marca el minimapa), el camino continúa unos 45 px y se pierde en una niebla que se mueve despacio y se abre un poco cuando el carro se acerca. Invita a entrar. No enseña ni la forma ni el contenido de lo que hay detrás, y no cambia cuándo se descubre. Al descubrirse el bloque, la niebla se disipa.
- **Rampas vivas (T4.8).** Con el carro en una rampa, sus galones avanzan hacia delante, y brillan más en la zona donde usar un salto lanza lejos (5.6). Quieta, la rampa se ve como hasta ahora.
- **Casilla de llaves (T4.8).** Cuadrada y del mismo tamaño que las demás, también con las dos llaves. Si la diagonal no queda bien a ese tamaño, se parte de otra forma: importa que se lean las dos cantidades.
- **Última muerte en el mapa (T4.8).** Una marca pequeña donde se perdió la última vida, en el minimapa y en el mapa abierto. Solo si esa casilla se ha descubierto o se ha caído en ella. Se conserva al reintentar el nivel.
- **Detalles de la segunda ronda (T4.8).** La boca de un túnel cerrado y las barandas de un puente cuentan como pared: tope negro. La niebla va por debajo de las pistas, así que no tapa nada conocido, y no se pone sobre un abismo en el que ya se ha caído. La casilla de llaves se parte en horizontal, la normal arriba. La última muerte es un aspa; si se muere en una casilla sin descubrir, desaparece la anterior y no se pone otra.
- **Morir, con más drama (T4.9).** Dura unos 2,2 s (`MUERTE_MS`). La causa se entiende: caer en un abismo es girar y encoger hasta desaparecer; quedarse sin energía, estallar, y la vista se acerca al coche averiado, partido en dos y humeando (pedido por el autor al probar la etapa 2). La escena se oscurece y se cierra en círculo sobre el carro, se ve perder la vida en el marcador, y vuelve a abrirse en el inicio. Pasado el primer segundo se puede saltar con la tecla de usar item, porque quien muere mucho no quiere esperar siempre lo mismo.
- **Detalles de la segunda ronda (T4.9).** El segundo se cuenta en pasos del núcleo, y la tecla que salta la muerte no usa el item. Quien cae es arrastrado al centro del hueco. La vida se ve caer del marcador durante la muerte, aunque se descuenta al reaparecer. La escena se abre en el inicio con el carro ya al mando. Tras la última vida se queda cerrada, detrás del GAME OVER.

**Tercera ronda.** Donde difiera de lo anterior, manda esto.

- **El borde de lo conocido.** El humo permanente se veía mal. Ahora, donde el camino acaba en un bloque sin descubrir, sus últimos px (unos 10 como mucho) se degradan suavemente: es lo único que se ve si el carro no está ahí. El humo, mucho más tenue, aparece **solo mientras el carro atraviesa ese borde**, para que no parezca flotar, y se va al terminar de pasar.
- **Tope, más pequeño.** Discreto en tamaño, no solo en color: más estrecho que el carro y de muy pocos px de grosor.
- **«Start» legible.** El círculo está bien como está; la palabra tiene que leerse de un vistazo, con más cuerpo y más contraste que el círculo, sin salirse del pasillo.
- **Última muerte.** Se borra al reiniciar o reintentar el nivel. Solo dura mientras quedan vidas.
- **Secreto con item.** El aviso sale en el mismo instante en que se coge, encima de la animación del item, sin esperarla y sin tapar el item.
- **Para decidirlo jugando.** El panel de `F4` permite mover en vivo el largo del degradado, la fuerza del humo y el tamaño y la fuerza del tope.
- **Detalles de la tercera ronda.** Tras una flecha, cuyo brazo ya se ve, lo que se degrada es el final de ese brazo; sus flechas y su barrera se quedan enteras. Mientras se atraviesa, el camino se completa y sigue unos px. En vuelo no hay humo. El aviso de secreto va en lo alto del área de juego. El panel de `F4` guarda solo lo que se cambia.

**Cuarta ronda.** Donde difiera de lo anterior, manda esto.

- **El humo no enseña nada.** Al atravesar el borde ya no se dibuja el camino que sigue: dejaba ver parte de lo que hay detrás sin haber cruzado. Solo hay humo tenue bajo el carro, siempre por debajo de las pistas, y la que se descubre sale entera.
- **Sonidos.** Descubrir un bloque es un soplo discreto, sin notas. Caer al abismo, unos 4 dB más bajo. Mientras el carro está en una rampa suenan sus galones, cada vez más agudos (`galones`).

**Quinta ronda.**

- **Humo definitivo, elegido por el autor.** Un banco bajo y ancho a caballo del borde: tapa la costura entre lo conocido y lo desconocido, un poco más visible y la mitad de alto que el anterior. Va por encima de las pistas pero por debajo de items y carro, y al descubrirse el bloque pasa debajo.

**Combate (T5.3).** Con las mismas dos ideas: que se entienda qué va a doler, dónde y cuándo, y que se sienta.

- **Una zona que daña se dibuja con su medida exacta.** Cómo se ven avisos y explosiones lo dice 5.14. La TNT, que la pone uno mismo, es más discreta al principio; además late y se le acorta la mecha.
- **El jefe** es un solo dibujo que se rota, con el contorno oscuro de los items para que no se pierda en el verde. Antes de disparar le brilla el cañón, azul para el láser y naranja para la bola. Herido, destella en blanco y luego parpadea mientras no se le puede volver a herir. Su vida va arriba (5.14).
- **Derrotarlo** es un momento: tiembla entre estallidos, vuela en pedazos y de los restos sale la llave.
- **No delata pistas ocultas.** El jefe y su llave solo se ven si tocan una pista descubierta, o si el jefe está a punto de tocar al carro. Un disparo se ve según lo lejos que esté de lo descubierto, igual sobre una pista oculta que sobre el césped.
- **Detalles de la primera versión.** Los carros van por encima de las zonas y del jefe; los disparos, por encima de todo, también del techo de los túneles, que se aclara si hay debajo un jefe o algo a punto de estallar. Un disparo que ya ha dado se ve tenue. La cámara no se sacude con el mortero, porque las ráfagas son muchas.

**Lo que queda tras el golpe (T5.7).** Es solo dibujo y sonido: ninguna regla cambia.

- **Restos.** Cada objeto dañino del mapa deja el suyo: las púas, sus agujeros; la bomba, una quemadura con esquirlas; los muros, cascotes, más si era grande; el peaje pagado, su cadena en el suelo entre los postes; el ladrón, su sombra morada y unos jirones. Lo que rompe la sierra deja otro: púas cortadas por el suelo, la bomba abierta con su pólvora, el peaje en trozos. Van planos, sin el contorno oscuro de los objetos vivos y con el centro más despejado.
- **Salen del estado** (`restoDe`, en `juego/restos.ts`), así que no se pierden al alejarse, pausar, morir o cambiar el tamaño de la ventana, y en una zona sin descubrir no hay ninguno.
- **Las púas usadas se recogen** tras pinchar. Al rearmarse su zona salen otra vez, primero las cercanas, y se oye. La cadena del peaje cae al pagar y vuelve a subir igual.
- **Solo los objetos dañinos del mapa (D36).** Lo que usa el jugador, también su TNT, y los ataques de un jefe no dejan resto: la mancha de una explosión se borra en 2,2 s, como ya hacía (5.14). El peaje y el ladrón sí, porque así se sabe que ya han actuado: el peaje no volverá a cobrar hasta que su zona se active otra vez, y ahí ya no hay nadie esperando.
- **El ladrón** es su dibujo original separado en manto, ojos y boca. Espera respirando, parpadea y sigue al carro con los ojos. A 1,55 casillas, si su zona es la activa, despierta: se agita, sonríe, le brillan los ojos y asoma las manos. **Al robar** se abalanza sobre el carro y el juego se detiene 640 ms, como con una llave; lo robado sale de los marcadores con su cantidad y acaba en su boca; se ríe y huye por donde ha venido el carro. **Sin nada que robar**, 420 ms: rebusca, mira a los lados, se le cae la sonrisa y se hunde en el suelo. Los tiempos están en `ROBO` y `robo.ts`. Mientras espera cabe entre las líneas de la pista, también agitado, y solo se sale de ellas al abalanzarse; su talla está en `LADRON`, que usa también el editor.
- **El agua.** El carro cae al centro, salpica, flota medio segundo y se hunde girando entre ondas y burbujas. Dura lo mismo que cualquier muerte y se corta igual. El abismo sigue como estaba.
- **Con movimiento reducido** el ladrón no ondea, ni parpadea, ni huye: crece un poco, se traga el botín y se desvanece. El carro se hunde sin cabecear, con dos ondas.
- **Sonidos nuevos:** `puas`, `ladronAcecha`, `ladron`, `ladronNada` y `hundirse`.

### 5.10 Vista fija

Todos los jugadores ven el mismo trozo de nivel, tengan la pantalla que tengan: **5,5 × 5 casillas**, la medida de la ventana del autor cuando lo dio por bueno. Enseñar más sería una ventaja y cambiaría el juego.

- El área de juego tiene siempre esa proporción (11:10) y se amplía hasta donde quepa, con la casilla en px enteros. Lo que sobra es un marco oscuro y tranquilo.
- **En pantallas anchas, los marcadores van en ese marco**, a los lados: vidas, energía y dinero a la izquierda, y mapa a la derecha. La barra de items puede ir debajo o a un lado. Así dejan de tapar el camino.
- Si no caben enteros en el marco, van **dentro del área de juego**, en sus esquinas: nunca a caballo entre las dos.
- El panel de `F4` conserva el zoom, solo para pruebas.
- **Detalles de la primera versión (T4.8).** La casilla mide además un número par de px, para que las 5,5 casillas de ancho sean px enteros. Los marcadores pasan al marco si a cada lado hay 220 px o más; si no, van en las esquinas del área de juego.

### 5.11 Secretos

- Hay secretos de pista, que se encuentran **al entrar en ella**, también aterrizando, y de objeto, **al recogerlo** (6.5). Cada uno cuenta una vez, y no se pierde al morir ni por un ladrón.
- Al encontrar uno hay un momento propio, distinto de cualquier otra recogida: un aviso de «¡Secreto encontrado!» con una animación que no se confunda con la de una llave o un diamante. Si coincide con recoger un item, se ven los dos, primero el item.
- Durante la partida nada dice cuántos hay ni dónde. Al completar el nivel se muestra **«Secretos encontrados: 1 de 2»**. Si el nivel no tiene, esa línea no aparece.
- `n1` tiene dos: la llave fantasma de (9,24) y el aterrizaje de (6,17), al que solo se llega con un salto desde la rampa (6,19).
- **Detalles de la primera versión (T4.9).** «Un item que se recoge» es uno que se gana: dinero o algo para la bolsa. Con un obstáculo, un peaje o un ladrón basta con entrar. Empezar o reaparecer en una pista no es entrar en ella. El aviso va arriba, en violeta y escrito letra a letra, y espera a que el item llegue a su casilla. En el GAME OVER no se dice cuántos se llevaban.

- **Dos clases de secreto, aclarado por el autor (T7.7).** El de una **pista** se encuentra al entrar en ella; el de un **objeto**, al recogerlo. Una casilla puede tener uno, otro o los dos, y cada uno cuenta por separado. Solo puede ser secreto un objeto que se gana. Los niveles y las partidas anteriores siguen valiendo: un `secreto` en una casilla con un objeto de esos pasa a ser del objeto.
- **Detalles de las dos clases (T7.7).** Si los dos de una casilla se dan en el mismo instante, un solo aviso dice «¡Dos secretos encontrados!»; si llega uno mientras se ve el otro, sale después «¡Otro secreto encontrado!». La partida guarda `"pista 6,17"` y `"item 9,24"`. Las de antes dicen solo `"9,24"`: vale para el del objeto y, si la casilla no tiene, para el de la pista.

### 5.12 Sonido

Pedido por el autor; se adelanta desde la fase 9. Efectos cortos con carácter de consola clásica, a juego con el estilo Clásico. Sin música por ahora.

- **Se generan por código** con Web Audio, sin archivos ni dependencias. Cada sonido es una receta en un catálogo, y otra tabla dice qué sonido corresponde a cada evento del núcleo. Así se cambia uno, o se sustituye por un archivo, sin tocar nada más. Es solo vista: ninguna regla depende del sonido.
- **Lo bueno y lo malo se distinguen sin mirar.** Lo que se gana sube y es brillante; lo que daña es grave, seco o áspero.

| Momento | Sonidos |
|---|---|
| Conseguir | moneda (en cadena, cada una un poco más aguda), diamante, item, reparación, llave, llave fantasma, secreto |
| Chocar | bomba, muro, muro grande, clavos y su vuelta a salir, y un toque muy leve al topar con una pared, solo al empezar a tocarla |
| Perder | peaje, ladrón al acecho, al robar y sin nada que robar, golpe absorbido por el escudo, caer al abismo, hundirse en el agua, estallar, GAME OVER |
| Usar | salto, rampa, salto largo, aterrizar, sierra mientras corta, romper con ella, escudo encendido y vencido, abrir un túnel, cambiar de item, usar algo sin tenerlo |
| Modo jefe | empezar, volver a él, cambio de fase, la cuenta de un arma y su aparición, las compuertas al cerrarse y al abrirse, cortar al jefe y las chispas si no se le puede herir, lo que quedaba en el aire al apagarse |
| Combate | láser, bola de fuego, mortero al avisar y al estallar, dejar una TNT, su mecha y su explosión, recibir un proyectil, chocar con el jefe, jefe herido y jefe derrotado |
| Camino | descubrir un bloque, puerta que se cierra, romper un puente, las tablas al pasar por encima, reaparecer, nivel completo |
| Menús | moverse, aceptar, volver atrás, abrir y cerrar el mapa y la pausa |
| Carteles | la tabla que baja y se balancea |
| Final del nivel | cada objeto encontrado, el dinero que sube, los secretos |
| Mapa del mundo | arrancar hacia otro nodo, llegar, entrar a un nivel, volver de él, un camino que se abre |

- **Que no canse.** Los más frecuentes son los más suaves; los repetidos varían un poco; hay un límite de voces y nada satura aunque coincidan varios.
- **Volumen y silencio**, en Pausa → Opciones, con una barra que se arrastra o se mueve con izquierda y derecha, y con la tecla `N`. Un ajuste no debe parecer un botón: no se resalta entero al pasar el ratón. Se recuerdan al volver. En pausa o sin foco no suena nada, salvo los menús.
- El navegador no permite sonar hasta la primera tecla o clic: hasta entonces se calla sin dar errores.
- **Página de prueba**, solo en desarrollo, con un botón por sonido, para que el autor los escuche y diga cuáles cambiar.
- **Detalles de la primera versión.** Está en `/sonidos.html`. Las recetas van en `src/sonido/catalogo.ts` y qué suena con cada evento, en `src/sonido/eventos.ts`. El núcleo tiene un evento más, `usoVacio`, que no cambia ninguna regla. Suenan 10 voces como mucho; con más, se corta la más antigua. El volumen empieza al 80 %, y moverlo quita el silencio. Si un secreto coincide con un item, su sonido entra 0,42 s después para que se oigan los dos; su aviso, no. La pausa corta lo que esté sonando. Con la última unidad de energía y sin coraza suenan dos notas redondas, sin nada metálico, cada 1,4 s (`pocaEnergia`), más bajas pasados 5 s; no se mide en tanto por ciento porque el coche inicial solo tiene 3 unidades.
- **Combate (T5.3).** Los disparos, los estallidos y las heridas del jefe se oyen enteros dentro de la vista y se apagan con la distancia hasta callarse a 7 casillas, para que un jefe lejano ni canse ni se delate. Los cinco morteros de una ráfaga suenan como uno.

### 5.13 Elegir items

Pedido por el autor tras jugar la fase 5: con prisa, pasar por casillas vacías cuesta caro.

- **Solo se elige lo que se tiene.** `Q` salta las casillas con 0. Sin nada en la bolsa no hay nada elegido (`seleccionado: null`), y ninguna casilla se resalta.
- **Se elige solo cuando es evidente.** Al empezar, y al coger algo con la bolsa vacía, queda elegido. Al gastar el último del elegido **no queda ninguno** (pedido por el autor al probar la etapa 2; antes pasaba al siguiente que se tuviera, y era fácil usarlo sin querer). Así sigue, aunque se coja otra cosa, hasta que se elija con `Q`, que va al primero que se tenga, o con su tecla.
- **Directo.** Las teclas `1` a `5` eligen cada casilla, si no está vacía. La casilla enseña su número, pequeño.
- La casilla de llaves cuenta como llena con cualquiera de las dos llaves.
- **Detalles de la primera versión (T5.4).** También valen `1` a `5` del teclado numérico. Elegir una casilla vacía no hace nada, y usar sin nada elegido solo avisa con su sonido. Con una sola casilla llena no se ofrece `Q`.

### 5.14 Modo jefe

Visión del autor: un nivel puede tener un bloque con un jefe. Antes de llegar, el jefe está inactivo; al llegar empieza el **modo jefe**, que debe ser difícil. `n0` es solo el banco de pruebas: su único bloque es el del jefe, así que empieza ya en ese modo.

- **Dormido.** Hasta que el carro entra en su bloque y este se descubre, el jefe no se mueve, no ataca, no se le puede herir y no suena.
- **Entrada.** Al empezar el modo hay una presentación breve, de algo más de un segundo, en la que el jefe aún no ataca. Baja su barra de vida desde arriba.
- **Su bloque es la arena.** El jefe no sale de él. Si el carro se va o muere, el modo se suspende: el jefe vuelve a su casilla y se duerme, con la vida que le quede. Al volver, continúa, sin repetir la presentación entera.
- **Vida siempre a la vista.** Una barra en la parte superior, centrada, con un tramo por vida. Con varios jefes, una por jefe. Sustituye a la que iba sobre el jefe.
- **Compuertas.** Un tipo de salida, pedido por el autor, que se cierra al empezar el modo jefe y se abre al derrotar al último jefe del bloque. Se marca con `compuertas` (6.5). También se abren si el modo se suspende, para no dejar a nadie fuera. Las salidas normales siguen igual: por ellas se puede huir, y entonces el jefe se duerme. Cerradas son sólidas en los dos sentidos, tampoco se cruzan volando, cuentan como tope y se ven en el mapa. Cada una se cierra cuando el carro ha pasado del todo, así que nunca lo atrapa. Vencidos los jefes, **por una compuerta se pasa siempre**: la puerta de 5.3 que se cerró al entrar por ella se abre también, y ya no se cierra ninguna al cruzarla, en ningún sentido. Así una sala con un solo acceso no es un callejón. Abiertas se distinguen por sus postes, su carril en el suelo y sus luces: amarillas si se puede cerrar, verdes cuando ya no lo hará más.
- **Dónde está.** Si el jefe queda fuera de la vista, en el borde del área de juego aparece un círculo con su dibujo y una flecha hacia él. No tapa los marcadores.
- **Evoluciona en tres momentos.** Cada cambio se nota: destello, sonido y la barra reacciona.

| Vida | Cadencia | Láser | Bola de fuego, espera máxima | Mortero, espera máxima | Proyectiles por ráfaga |
|---|---|---|---|---|---|
| Más de la mitad | 35 % | 3200 ms | 9,5 s | 5,2 s | 3 |
| La mitad o menos | 55 % | 2000 ms | 5,6 s | 3,2 s | 5 |
| Un cuarto o menos | 100 % | 1100 ms | 3,2 s | 1,7 s | 7 |

  **Cifras ajustadas en T5.5.** La propuesta inicial (láser cada 4000, 2700 y 2000 ms; bola 20, 13 y 10 s; mortero 10, 6,7 y 5 s; 2, 3 y 5 proyectiles) quedaba muy blanda, porque el fuego dura la mitad y la sierra también hiere: el bot ganaba en `prueba-jefe` siempre y en `n0` dos de cada tres veces **sin esquivar nada**. La invencibilidad del carro (abajo) volvió a ablandarla, y se compensó con la cadencia, no quitándola. **En la revisión se suavizaron las dos primeras fases:** habían quedado como la pelea de la fase 5 o más duras, y el autor pidió empezar por debajo. La segunda equivale a aquella pelea y la última la supera.

  Las esperas al azar van de un cuarto del máximo al máximo, no desde 0: así no se amontonan varias ráfagas.
- **Nunca sin armas.** Si en la arena no queda ninguna TNT ni sierra por coger, el jugador tampoco lleva, y no hay ninguna encendida, empieza una cuenta de 5 s. Al acabar aparece una de las dos, al azar con semilla, en una casilla de la arena que tuviera originalmente TNT o sierra, y nunca en la que está el carro. La cuenta se ve arriba, bajo la vida del jefe: el dibujo de lo que va a salir dentro de un círculo que se llena, se resalta un poco al completarse y desaparece. El item surge con su propio efecto, para que se vea dónde. La cuenta se cancela si el modo se suspende.
- **Detalles de la primera versión (T5.5).** La presentación dura 1200 ms, y 500 al volver o tras perder una vida; mientras dura tampoco se le puede herir. Al cambiar de fase, los ataques pendientes se adelantan a su nuevo ritmo. Lo que ya estaba en el aire al irse el carro sigue su curso. Cada jefe despierta solo en su arena, así que un nivel puede tener varias. El arma se decide al empezar la cuenta, para poder enseñarla; si el único sitio es el del carro, espera a que se aparte. En la guía, el aro brilla azul o naranja cuando el jefe va a disparar, como su cañón. Si un marcador estorba, se corre por el borde. Dormido, el jefe se ve apagado y con unas zetas, si su bloque ya se conoce.
- **Vencido, deja sus restos** en la pista, como los obstáculos: torreta, orugas y cañón doblado sobre una mancha de quemado (`pintor/restos.ts`, `chatarra`). Su llave cae encima, con un brillo dorado debajo para que no se pierda en lo oscuro.
- **Herido, el jefe se aturde** 500 ms: no se mueve, no ataca, sus esperas se paran y tocarlo no golpea. Después parpadea hasta completar los 3100 ms en los que no se le puede volver a herir.
- **La victoria no se estropea.** Al caer el último jefe despierto de la arena, todo lo que los jefes tuvieran en el aire, encendido o ardiendo, deja de dañar al instante y se consume durante 700 ms, sin estallar: la brasa se ahoga en humo, el fuego se encoge, la bola frena y se apaga, el láser se deshace en chispas. Cada cosa a su ritmo, para que no parezca un corte. Si queda otro jefe despierto, la pelea sigue igual. **La TNT del jugador no se toca**: estalla y daña como siempre, porque es responsabilidad suya.
- **Media vuelta.** Para volver por donde venía, el jefe pivota 300 ms en el sitio, sin avanzar ni disparar: lo que le tocara lanzar sale al terminar. Antes echaba a andar mientras el dibujo giraba, y parecía ir de espaldas.
- **Herido por un jefe, el carro también.** Al chocar con él se aturde 200 ms y rebota; con uno de sus disparos, 100 ms sin rebote. Después parpadea y durante 1000 ms (1500 hasta que al autor le pareció mucho) ni los jefes ni sus disparos le hacen nada, tampoco si el golpe se lo llevó el escudo, que evita el aturdimiento. No protege de abismos, obstáculos ni de la TNT propia. Un fuego que siga ahí al acabarse, daña.
- **En las últimas, el jefe va quemado.** Con un cuarto de vida o menos deja humo por donde pasa, le arde algo por detrás y suelta alguna chispa. Es solo dibujo, pequeño y sin tocar el suelo, para no confundirlo con el fuego que daña. El fondo de su guía también se enciende. Sin sonido.
- El analizador avisa, como leve, si hay una compuerta en un bloque sin jefe: no se cerraría nunca. Para la ruta las da por cruzables, porque al jefe se le puede derrotar.
- El analizador avisa, como leve, si el bloque de un jefe no tiene ninguna TNT ni sierra: no habría dónde reponerlas.

**Armas.**

- **Sierra.** Al tocar a un enemigo o un obstáculo quita 1 y se apaga: hace daño una sola vez por uso. Contra el jefe, el carro rebota sin aturdirse ni dañarse y durante un segundo tocarlo no golpea, para que acercarse valga la pena. Si el jefe aún es invulnerable, saltan chispas y la sierra no se gasta. Un corte se ve y se oye distinto de una explosión.
- **Explosiones más cortas.** El fuego daña 700 ms en el mortero y 1500 en la TNT (antes, 1500 y 3000). El aviso y la mecha no cambian.
- **Detalles de la primera versión (T5.4).** El rebote de la sierra son los 8 px de cualquier choque: durante esos 0,1 s el carro no obedece a la dirección, pero sí usa items. Si la sierra solo saca chispas, tocar al jefe golpea como siempre.
- **Zonas redondas.** Mortero y TNT dañan en un **círculo** de 22 px de radio, no en un cuadrado de 40: lo que se dibuja sigue siendo exactamente lo que daña. **Diferencia con v1.**

**Aspecto de los ataques.** Lo de T5.3 se veía cuadrado y estático. Sin bordes ni rejillas: el aviso del mortero es la sombra de lo que cae, que se concentra y oscurece mientras se oye llegar; el fuego es irregular, se mueve, se consume y deja una mancha que se borra. Láser y bola de fuego, con brillo y estela vivos. Debe seguir entendiéndose sin pensar dónde y cuándo va a doler, también en gris.

- **Detalles de la primera versión (T5.6).** Todo son manchas difusas hechas por código (`Sellos.ts`), sin imágenes nuevas. El disco oscuro que se ve desde el primer instante es ya la zona que dañará; una sombra mayor se cierra sobre él y una brasa crece en su centro. Esa brasa, que está desde el principio, lo distingue de una mancha vieja del suelo, que es más clara y se borra en 2,2 s. El fogonazo sí sobresale un poco del círculo durante un cuarto de segundo; el fuego que daña, no. Las explosiones de bombas y del carro siguen como estaban.

### 5.15 De una vista a otra

- Entrar a un nivel y volver es un cambio de mundo: un círculo se cierra sobre el carro y se abre, ya al otro lado, sobre el mismo carro. Al entrar se lee el nombre del nivel. Dura alrededor de un segundo. Con movimiento reducido, solo se funde.
- Mientras se cierra, nada se mueve y ninguna tecla cuenta; el nivel arranca cuando empieza a abrirse.
- `Director.ts` pone y quita las escenas; `Transicion.ts` es el círculo.

### 5.16 Portada, menú y opciones

- **Logo.** Es el túnel de meta: su techo, sus letras y las banderas de cuadros del «EUREKA presenta» de v1. Un camino lo atraviesa; cada 9 s lo cruza el carro y las letras se encienden a su paso. Se dibuja por código (`pintor/logo.ts`).
- **Fondo.** Un nivel pequeño, `src/datos/portada.json`, que se juega solo con la simulación de verdad: descubre bloques, recoge, salta una rampa, abre el túnel y vuelve a empezar. No suena.
- **Aspecto de los menús (T8.5).** El mismo lenguaje que el editor, que es el que le gusta al autor: papel crema, barra amarilla con el bordillo del circuito, y botones con canto e icono. **Un solo color destacado, el verde,** para lo normal: seguir la partida o, sin ella, empezar una. Lo que hace perder algo, en rojo. Todo texto tiene un contraste de 4,4 o más: el blanco sobre el primer verde se quedaba en 3,1. Vale para todos los menús. El final del nivel conserva su túnel. Se probó una carretera con el carro de cursor junto a las opciones, y se quitó: recargaba.
- **Menú.** Continuar, solo si hay partida; Nueva partida; Mis niveles; Editor, el de los niveles del juego, con `?dev` y siempre que el juego corre en casa (`npm run dev`); y Opciones. Nueva partida pregunta solo si se perdería algo (`haAvanzado`). Escape vuelve siempre un paso atrás; en el mapa y en un nivel abre y cierra la pausa. Salir de un nivel a medias pide confirmación, y si no se pierde nada, no.
- **Opciones.** El mismo submenú en la portada, en el mapa y en la pausa (`Opciones.ts`): volumen, sacudida de la cámara, teclas en pantalla (5.24) y, dentro, **Controles**, con todas las teclas. El estilo visual solo sale cuando haya más de uno. La sacudida ocurre solo si está encendida **y** el sistema no pide movimiento reducido; si lo pide, se avisa debajo.
- **Desarrollo.** `?nivel=`, o cualquiera de sus ayudas, abre el nivel sin portada. Lo que pase en él no cuenta para la partida. Al salir se va al mapa.

### 5.17 Mensajes sobre el carro

Pedido por el autor tras jugar la fase 6. Un texto corto que sube desde el carro y se desvanece en algo más de un segundo, con contorno para leerse sobre cualquier color. No detiene el juego ni tapa el camino, y dos seguidos no se pisan.

- **Llave sin uso.** Al usarla donde no abre nada: «Necesitas un túnel». Si ya está en la boca de uno pero mal colocado, «Entra en la boca del túnel»; si está abierto, «Ya está abierto». La llave no se gasta, y suena como usar algo vacío.
- **Peaje.** Lo que ha cobrado de verdad, en rojo y con degradado: «−5.000 monedas». Sin dinero: «Sin monedas».
- **Pinchazo.** «−1 llanta» y «Vas más lento», en rojo. Mientras falte alguna, su número en los marcadores está en rojo. Sin llantas que perder: «Sin llantas». Sobre una llanta con todas puestas: «Ya llevas 4 llantas».
- **Ladrón.** Igual, con el dinero perdido y los items que se lleva. Sale cuando ya se los ha tragado (T5.7).
- **Detalles de la primera versión (T6.5).** El núcleo dice por qué no ha abierto (`llaveSinUso`) y lo que se han llevado (`cobrado` y `robado`). Duran 1,5 s y siguen al carro. Uno nuevo empuja al anterior hacia arriba; insistir con la misma tecla no los amontona. Si hay sobre el carro un aviso de lo recogido, salen por encima de él. Con solo la llave fantasma: «Esta llave no abre aquí». Un ladrón sin nada que llevarse: «Nada que robar».

### 5.18 Final del nivel

El autor lo ve frío y descuadrado. Es el momento del premio: debe celebrarlo.

- **Lo encontrado**, con su dibujo y su cantidad: diamantes, monedas, saltos, escudos, sierras, TNT, llantas y llaves. Solo lo bueno, solo lo que se haya encontrado, sin decir cuánto había, y cuenta aunque ya se haya gastado, perdido o robado. Aparece de uno en uno, con su sonido.
- El dinero con el que se sale, que sube contando, y los secretos (5.11). Los bloques descubiertos ya no se dicen.
- **Un solo botón, Continuar**, que lleva al mapa. No se ofrece repetir el nivel: quien llega a EUREKA sabe que termina.
- Con el estilo del túnel de meta y bien alineado: columnas parejas y números a la misma altura. Aceptar mientras se anima lo enseña todo de golpe; otra vez, continúa.
- Pausa, GAME OVER y las confirmaciones siguen la misma alineación.
- **Detalles de la primera versión (T6.5).** La ventana es el propio túnel: el carro cruza su rótulo, las letras se encienden y caen papelitos una vez. Lo encontrado va en celdas iguales, de 3 o 4 por fila, y ninguna fila se queda con una sola; se cuenta en `estado.hallados`. Con todo lo que se puede encontrar tarda 4,4 s, y sin nada, 1,8. Sin objetos: «Esta vez, sin objetos». Los tiempos están en `final.ts`. En todos los menús, título, textos y botones van centrados en el mismo eje, y las teclas, aparte a la derecha.

### 5.19 Ventana pequeña

Hoy los marcadores y los menús cambian de sitio, pero no de tamaño: en una ventana de 400 × 360 tapan casi todo el juego.

- **Todo lo que va encima del juego se mide en partes del área de juego**, no en px fijos. A 980 × 890, la ventana del autor, se queda como está; en una más pequeña encoge en proporción, y en una más grande no crece sin límite.
- Los marcadores juntos no tapan más del 30 % del área, y el centro, donde va el carro, queda libre. Si encoger no basta para que se lea, se compactan: icono y número, sin rótulos.
- Los menús, el mapa abierto, el final del nivel, la barra del jefe, su guía y los avisos caben enteros, sin cortes ni barras de desplazamiento.
- **Detalles de la primera versión (T6.6).** La hoja de estilo mide en `rem`, y `principal.ts` ajusta su tamaño al ancho del área de juego: de 0,62 a 1,15 veces el de 980 × 890, y las letras, nunca por debajo de 11 px. Un área de menos de 607 px de ancho ya no puede encoger más y pasa a compacta (`.compacto`): sin el nombre del item elegido, sin los números de las casillas, los accesos con solo su tecla, y en el mapa del mundo, la ficha abajo y sin bolsa. Medido a 400 × 360, los marcadores tapan como mucho el 27 % del área, en la pelea con el jefe.
- **Rótulos del mapa del mundo.** Cada nombre va a su lado preferido; si ahí lo taparía un marcador, otro nodo o el borde, a otro; y si no cabe en ninguno, no se ve (`rotulos.ts`).

### 5.20 Viaje por el túnel de meta

Pedido por el autor. Al entrar en EUREKA, el nivel se levanta en 3D: la vista se inclina y gira hasta quedar detrás del carro, y se entra por la boca en primera persona. Dentro se pasan lámparas cada vez más deprisa, las letras se encienden una a una con su nota y una luz blanca lo llena todo; de ella sale el final del nivel (5.18).

- **El nivel termina en cuanto el carro entra entero por la boca abierta**, por cualquiera de las dos. **Diferencia con v1**, donde había que llegar al centro.
- **Lo que hay solo detrás de la meta no se enseña** (`trasLaMeta`), y el túnel acaba ahí en un muro. Si el nivel sigue al otro lado y se llega por otro camino, conserva sus dos bocas.
- **Por dentro, el túnel baja por debajo del laberinto**, idea del autor: así cabe en cualquier sitio del nivel, también a la mitad. Lo que se siente es el cambio de pendiente, no la pendiente: son dos caídas con un respiro en medio, la segunda más fuerte, y al llegar al fondo remonta hacia la luz, que no se ve hasta entonces. El perfil está en `perfil` (`viaje.ts`) y sus medidas, en `VIAJE.cuesta`.
- **Túneles verticales (T5.8).** El viaje es el mismo: se gira el escenario entero, con su cámara, como si fuera hacia el este. Al entrar desde abajo la cámara ya mira hacia donde se va; desde arriba da media vuelta.
- **Rótulo vertical.** EUREKA va letra a letra, de arriba abajo y sin girar, como el neón de un hotel: se lee sin torcer la cabeza. La alternativa, el rótulo girado, está en `muestra.html`.
- Dura unos 6 s, de ellos casi 4 bajando, a petición del autor, y se salta con Espacio, Enter, Escape o un clic. Con movimiento reducido, o sin WebGL 2, se pasa directamente al final.
- El guion está en `viaje.ts`, que se prueba sin gráficos; el 3D, en `Viaje3D.ts`, sin librerías; y lo lleva `ViajeMeta.ts`.

### 5.21 Diversión

Visión del autor: la diversión se define por características concretas. Todo lo que se añada, sea una mecánica, un nivel o un detalle, tiene que **causar al menos una de estas cosas**, y se decide jugando, no sobre el papel.

| Qué se siente | Qué hay ya | Ideas por decidir |
|---|---|---|
| **Asombro** | El viaje por el túnel, la llegada del jefe | Bloques a oscuras, que solo se ven con los faros |
| **Sorpresa** | Secretos, la zona del salto desde la rampa | Muros falsos que se atraviesan, con una pista sutil que los delata |
| **Desafío** | Jefe por fases, saltos, llaves que se gastan | Obstáculos con vida propia, más débiles que un jefe (11.4), y medallas por no perder vidas o encontrarlo todo |
| **Curiosidad** | Mapa que se descubre, llave fantasma | Qué abre la llave fantasma |
| **Ingenio** | Elegir en qué túnel se gasta la llave, romper un puente | Interruptores que abren unos caminos y cierran otros |
| **Creación** | El editor | «Mis niveles» (5.22), y compartirlos |

Las ideas no están aprobadas. Se prueban de una en una, primero en un nivel de desarrollo.

### 5.22 Mis niveles

Pedido por el autor. Cualquier jugador crea niveles y los juega, sin tocar los del juego.

- La portada tiene **Mis niveles**: una lista con miniatura y nombre. De cada uno: Jugar, Editar, Exportar y Borrar, que pregunta. Duplicar está en el editor (T7.10). Arriba, Crear e Importar.
- Viven **en el navegador**, fuera del mapa del mundo. Cada uno tiene un nombre libre, con acentos y espacios, y recuerda si se ha completado.
- Se juegan con la escena real, desde cero: 3 vidas y la bolsa vacía. **No tocan la partida.** Se pueden repetir siempre. Al terminar: otra vez, editar o volver a la lista.
- **El editor tiene dos modos.** El **normal** solo ve Mis niveles. El de **desarrollo**, con `?dev`, ve los del juego y los guarda en el proyecto. La portada con `?dev` lleva al editor de desarrollo. Un nivel se puede copiar de un modo al otro.
- Funciona igual en la versión publicada.
- **Dónde se guardan (T7.9).** En IndexedDB, base `road-to-eureka`: tiene su propio sitio, mucho mayor que los cerca de 5 MB de `localStorage`, así que los niveles no pueden dejar sin sitio a la partida. Lo que queda sin guardar va también ahí. Los borradores de los niveles del juego siguen en `localStorage`, y no se apuntan si no dejan un hueco libre para la partida.
- **Si no se puede guardar.** Lleno: se vacía la papelera y se prueba otra vez; si aun así no cabe, se dice, y el nivel sigue abierto para exportarlo. Bloqueado: Mis niveles y el editor lo avisan al abrir, y se puede crear, probar y exportar. En una ventana privada depende del navegador: o se bloquea, o se pierde todo al cerrarla.
- **Nombre.** Va en el archivo como `nombre` (6.5). El id lo pone el juego, `p-…`, y no se enseña.
- **Completado** vale para el nivel tal como está: cambiarle el recorrido lo quita; cambiarle el nombre, no.
- **Borrar** pregunta y, durante un día, se puede deshacer.
- **Importar** entra siempre como un nivel nuevo. Un archivo roto, de más de 8 MB, de más de 200 casillas por lado o con algo que el formato no conoce se rechaza con el motivo.
- **Varias pestañas.** Guardar compara con lo que se abrió, como en los del juego. Si ha cambiado, ofrece guardar el propio aparte; si lo han borrado, guardarlo de nuevo.
- **Los modos.** `editor.html` es el normal y `editor.html?dev`, el de desarrollo. Pedir en el normal un nivel que no es propio lleva a Mis niveles, que lo explica. Haber entrado con `?dev` se recuerda en la pestaña hasta abrir el juego sin él.

### 5.23 Carteles

Los dice el mecánico (5.25).

Pedidos para la autoescuela (T6.7), pero son un objeto más: cualquiera los pone en sus niveles, y el autor podrá usarlos en los suyos.

- **Se lee al pasar.** Ni se recoge, ni se gasta, ni frena, ni da nada, ni cuenta como secreto. Al volver a pasar se lee otra vez. El núcleo solo sabe que está ahí: leerlo es cosa de la vista.
- **Cómo se ve.** En la pista, un cartelito de madera en una esquina de la casilla, fuera del centro por donde va el carro. Al pasar, una tabla baja colgando de dos cuerdas desde el borde del juego; si arriba estorba, asoma desde abajo sobre dos postes.
- **Dónde sale.** Lejos de hacia donde va el carro: yendo al norte, abajo; al sur, arriba. De lado o parado, donde haya menos camino a la vista. No tapa los marcadores ni el minimapa. Si sale otro anuncio arriba, como «¡Secreto!», baja y se lee desde el principio.
- **Cuánto dura.** Mientras el carro esté en su casilla y, como poco, lo que se tarda en leerlo sin prisa: 1,3 s y 52 ms por letra. Otro cartel lo sustituye enseguida. Todo está en `CARTEL`, en `juego/ajustes.ts`. La pausa lo detiene.
- **Texto.** Una línea de hasta 80 caracteres, limpia de caracteres invisibles y de control. Puede venir de un archivo ajeno: siempre se trata como texto, nunca como HTML. Lo que va entre corchetes, si es corto, se dibuja como una tecla: `[Espacio]`.
- **En el editor** está en Objetos. Al ponerlo se puede escribir enseguida, en el panel, donde se ve cómo quedará. En el tablero lleva debajo el principio de su texto, o «sin texto» en rojo, que además es un aviso leve. Mover, copiar, duplicar, exportar y deshacer se llevan el texto; lo escrito de una vez se deshace de una vez.

---

### 5.24 Pantallas limpias

Pedido por el autor: «a veces menos es más», con los juegos clásicos como ejemplo. **De fábrica, la pantalla enseña lo justo para jugar, y nada que se sobreentienda.**

- **Las teclas no se recuerdan en pantalla.** Están todas en Opciones → Controles. Se ven si se enciende «Teclas en pantalla», y siempre en un nivel de práctica, que es donde se aprenden. Todo lo que las enseña lleva la clase `solo-ayuda`, y la página, `con-ayudas`.
- **En el nivel** quedan los marcadores, las casillas de objetos sin rótulo ni ceros, el minimapa, que se abre pulsándolo, y un botón de pausa.
- **En el mapa del mundo,** arriba, lo que se lleva (vidas, dinero y los objetos que se tengan) y el botón del menú. Abajo y centrado, el nombre del nivel en el que se está, con su señal de completado y sus secretos en rombos; en marcha, al explorar o en un sitio sin nivel, se esconde. Estuvo en la barra de arriba, y no quedaba centrado. Ni rótulos junto a los nodos, ni fichas: lo demás lo dice el nodo. Por qué no se puede entrar se dice un momento, al intentarlo, sobre el nombre. Las teclas, si se piden, van juntas abajo a la izquierda.
- **En el final del nivel,** dibujos y números: una moneda en vez de «Dinero», y los secretos con sus rombos. El nombre de cada cosa sale al dejar el ratón encima.
- **Avisos en una frase,** y ninguno si no se pierde nada.
- **Aire en la pista:** lo que se recoge se ve algo más pequeño que su dibujo (`ESCALA`, en `imagenesItems.ts`), para que no toque los bordes del camino. Se recoge igual que antes. Lo que hace daño sigue llenando el camino.

### 5.25 El mecánico y el mundo del mapa

Pedido por el autor, para darle más esencia al juego.

- **Quién es.** El maestro de la Escuela de manejo: un mecánico gordo, de overol, con una llave en la mano, un bigote blanco grueso y largo, y una gorra tan calada que no se le ven los ojos. Dibujo propio, en `pintor/mecanico.ts`. Todavía no tiene nombre.
- **Recibe.** Al llegar a la escuela en el mapa le sale una burbuja: «¡Bienvenido! ¿Estás listo para aprender lo básico para tu aventura?». Si ya se terminó, pregunta si se viene a repasar.
- **Qué hace.** Dice todos los carteles (5.23), también los de los niveles propios: asoma por delante de la tabla y se mueve un momento, como quien habla. En el mapa espera a la puerta de la escuela.
- **Felicita.** Al completar cualquier nivel aparece al final de la pantalla, cuando ya se ha visto todo, con su burbuja y una frase de ánimo: una para cuando se han encontrado todos los secretos, otra para cuando se llega con la última energía, y varias para lo demás. No repite la anterior, no reprocha nada y no dice qué ha faltado. En la escuela se despide a su manera.
- **Anima.** En Game over, sobre los botones, dice algo para volver a intentarlo. Si se ha perdido con un jefe despierto, habla de él.
- **Sus frases** están juntas en `juego/frases.ts`, menos los carteles, que son de cada nivel.
- **Es recurrente.** El autor lo quiere presente en el juego: cuando haya algo que explicar, celebrar o avisar, primero se piensa si lo dice él.
- **Cómo habla.** Como una persona: frases enteras, **sin dos puntos** ni listas de instrucciones, que suenan a máquina (una prueba lo vigila en la escuela). Corto, llano y con algo de guasa. Enseña una cosa cada vez. Los textos del juego evitan «coger», que en buena parte de América suena mal.
- **El ladrón** es un fantasma perdido en los laberintos, que ansía lo que nunca encontró. Lo cuenta el mecánico tras el robo. Puede tirarse de ese hilo más adelante.
- **La casa de la que se sale** es paisaje: más pequeña que la escuela, sin contorno oscuro, con un sendero que no llega a la carretera y con los colores gastados, como visto de lejos (`pintor/paisaje.ts`), para que nadie intente ir. Se probó medio transparente y no gustó. Lo que se añada de decorado, igual. Junto a ella, como guiño, una mujer pelirroja y un niño pequeño de rizos (`pintor/familia.ts`), apagados igual que la casa, que saludan un momento cuando el carro se para en el inicio. Un poodle blanco (`pintor/perro.ts`) corre de aquí para allá por delante de la casa, con curvas y sin repetir nunca el camino, y de vez en cuando se para a invitar a jugar.
- **El coche del mapa** es el del nivel visto de cerca: rojo, modesto y antiguo, con las cuatro ruedas al aire, faros redondos y una maleta atada detrás (`pintor/carroMundo.ts`). El letrero de la escuela es ese mismo coche, de frente y con birrete, sin cara.
- **Con el carro parado junto a la casa,** la familia saluda y el perro corre por delante de ella. Si sigue ahí, lo repiten cada 12,5 s, con unos segundos de descanso (`juego/bienvenida.ts`). Sin él, el perro espera sentado moviendo la cola.
- **Lo que se mueve** es poco: el humo, la respiración del mecánico, su burbuja, el saludo y el perro. Con movimiento reducido, nada.

### 5.26 Versión, registro de cambios y firma

- **La versión está en un solo sitio,** `package.json`. La portada la lee de ahí, y una prueba vigila que sea la misma que la última de `CHANGELOG.md`.
- **El registro** es ese `CHANGELOG.md`, escrito para quien juega: frases enteras, sin nada de programación. Se lee en el repositorio, no en el juego. Cada versión lleva `## número · fecha`, un párrafo y partes `###` con sus puntos.
- **En la portada,** en la esquina de abajo a la izquierda, «© Warlux» y la versión, en una línea y sin nada que pulsar (`juego/version.ts`). Hasta la `0.2.1` abría las novedades: el autor las quitó, porque no llevaban a ningún lado.
- **Cuándo cambia.** Lo que entra en `main` y se nota al jugar sube la versión: el último número si son retoques, y el del medio si hay algo nuevo que hacer. `1.0.0` será cuando se pueda llegar al final (P6).

### 5.27 Jugar con el dedo

Pedido por el autor tras intentarlo en su celular. **Primera propuesta, a falta de que la pruebe.**

- **La palanca sale donde se apoya el pulgar izquierdo,** en cualquier sitio de su mitad de la pantalla, y lo sigue si se aleja (`juego/palanca.ts`). Va a los cuatro lados; empujando en diagonal empuja hacia los dos, que es lo que hace falta para tomar una curva sin soltar, y el carro mira hacia el que más. Se descartaron, sin llegar a probarlas, una cruceta fija, que obliga a mirar los botones, y deslizar el dedo, que no deja mantener el rumbo.
- **A la derecha, un botón grande** con el objeto elegido, que lo usa, y las casillas, que se eligen al tocarlas. Los dos pulgares valen a la vez.
- **El juego no sabe con qué se conduce:** los mandos escriben en `Teclas`, igual que el teclado. El núcleo no cambia.
- **De pie,** el juego va arriba, y debajo quedan los objetos y los mandos, como en una consola portátil. **Tumbado,** los mandos van a los lados. Los mandos miden en px, porque un dedo es igual de grande en cualquier pantalla.
- **En el mapa** está la misma palanca (`juego/Volante.ts`), que va de nodo en nodo como las flechas: la pidió el autor tras probarlo en su celular. No tapa el mapa, que también se toca, para ir a un nivel, y se arrastra. El nombre del nivel pasa a ser un botón verde para entrar.
- **Los carteles y la lista de controles** enseñan la palanca, el botón o el objeto donde el teclado enseña su tecla (`juego/signos.ts`). Los textos de los niveles no cambian.
- **Se detecta solo:** empieza según el aparato, y cambia con lo que se use: un toque, una tecla o el ratón. Vale también en un portátil con pantalla táctil. Lo que solo tiene sentido con uno de los dos lleva `solo-dedo` o `solo-teclado`, y cambia aunque ya estuviera en pantalla. La primera versión solo volvía con una tecla, y «Teclas en pantalla» desaparecía de Opciones al usar el ratón tras un toque.
- **Por ver:** si va fluido en un teléfono normal (T9.2), si la palanca se siente bien, y la pantalla completa.
- **El editor se queda para la computadora:** en un teléfono, Mis niveles lo dice antes de abrirlo, y ofrece traer un nivel con Importar.

### 5.28 Pruebas en pantalla

Las pruebas de `pruebas/` no abren el juego: comprueban las reglas. Lo que se ve tiene las suyas en `pruebas/pantalla`, con `npm run pantalla`, y también se pasan antes de publicar.

- **Abren el juego de verdad** en el Chrome o el Edge que haya, sin ventana y con un perfil vacío: no tocan las partidas de nadie (`navegador.ts`).
- **El tiempo no corre solo.** Avanza cuando la prueba lo dice, con las animaciones incluidas, y el azar sale siempre igual. Por eso diez segundos de juego tardan menos de uno.
- **Cuatro pantallas:** computadora, ventana pequeña y celular de pie y tumbado. En todas se mira que nada se corte ni se salga de su ventana o de su botón (`malColocado`, en `juego.ts`).
- **Ningún error en la consola** en ninguna de ellas.
- `publicado` y `editor` prueban lo mismo que se sube a la web; las demás, la versión de desarrollo, que deja cambiar lo que pasa en un nivel para no tener que jugarlo entero.
- Lo que no dicen es si algo queda bonito o se siente bien: eso se sigue mirando y jugando.

---

## 6. Datos de referencia (normativo)

### 6.1 Constantes

Velocidades en px/s, calculadas con los 94 ticks/s medidos en v1. Son el punto de partida: el tacto final lo decide el autor jugando (T3.4).

| Constante | Valor | v1 |
|---|---|---|
| Carro | 188 | 2 px/tick |
| Jefe | 94 | 1 px/tick |
| Láser y bola de fuego | 282 | 3 px/tick por eje |
| Carro en overworld | 470 | 5 px/tick |
| Sierra activa | 1500 ms; caja de 20×20 desplazada 17 px hacia la mira | igual |
| TNT | mecha 3000 ms, explosión 1500 ms, círculo de 22 px de radio en el centro del carro (5.14) | explosión 3000 ms, caja 40×40 |
| Mortero | en ±100 px del carro; aviso 1500 ms, explosión 700 ms, círculo de 22 px de radio (5.14) | 5 proyectiles, explosión 1500 ms, caja 40×40 |
| Láser del jefe | en la dirección del jefe, cada 3200 a 1100 ms según su vida (5.14) | cada 2000 ms |
| Bola de fuego | apuntada al carro, tras una espera aleatoria según su vida (5.14) | espera de 0 a 10 s |
| Ráfaga de mortero | de 3 a 7 proyectiles, tras una espera aleatoria según su vida (5.14) | 5 proyectiles, espera de 0 a 5 s |
| Jefe | 4 de vida, caja 40×40, invulnerable 3100 ms tras un golpe, los 500 primeros aturdido | sin aturdimiento |
| Carro golpeado por un jefe | aturdido 200 ms, o 100 por un disparo, y luego invencible para ellos 1500 ms (5.14) | no existía |
| Golpe por contacto con el jefe | 1 de energía, con 2000 ms de espera | igual |

Cajas de proyectiles: en v1 el láser usaba la imagen completa (70×40) aunque el rayo visible es fino. **Cambio deliberado:** láser 70×12 y bola de fuego 30×30, centrados en su dibujo.

**Detalles de la primera versión (T5.1).** El láser nace con su centro a 45 px del centro del jefe, y la bola de fuego a 30, como en v1. La bola apunta exactamente al carro (v1 redondeaba a 24 direcciones), y 282 px/s es su velocidad en el eje por el que más avanza. Los ±100 px del mortero van del centro del carro al centro de cada explosión; en v1 quedaban 10 px descentrados. Un disparo desaparece cuando su caja sale entera de la rejilla del nivel.

Vehículo `v1`: `energiaMax` 3, `llantas` 4, `potenciaSalto` 0, `velocidad` 188, `coraza` 0, `estabilizadores` 0. Los dos últimos no tienen efecto en la primera etapa.

Jugador inicial: 3 vidas, 3 de energía, 4 llantas, el resto en 0.

### 6.2 Items

**Cambio de nombres respecto a v1**, confirmado por el autor: el item que el código llama `coraza` es el *escudo*, y `llaveS1` es la *llave fantasma*. El conversor renombra: `coraza` → `escudo`, `llaveS1` → `llaveFantasma`.

Zona de contacto: el centro de la pista (30–70). «Permanente» = se rearma al volver a activar el bloque.

| Item | Efecto | Permanente | Sierra lo destruye |
|---|---|---|---|
| `moneda` | +10.000 de dinero | no | no |
| `diamante` | +100.000 de dinero | no | no |
| `salto`, `escudo`, `sierra`, `tnt`, `llaveN` | +1 del item | no | no |
| `llanta` | +1 llanta, hasta las del vehículo (D48). Con todas puestas no se recoge: se queda en la pista, por si luego se pincha. Si era un secreto, cuenta como encontrado | no | no |
| `reparacion` | +2 de energía en el momento, sin pasar de la del vehículo. No va a la bolsa ni sale entre lo encontrado. Con el carro entero se queda en la pista. No es de v1: la pidió el autor para que un nivel largo no sea cruel | no | no |
| `llaveFantasma` | +1 (corrige L1) | no | no |
| `bomba` | −1 de energía | no | sí |
| `muro` | −1 de energía | no | sí |
| `muroGrande` | −2 de energía. Los dos muros cruzan la pista y se tocan solo en su grosor: 24 px el normal y 32 el grande (D42) | no | sí |
| `clavos` | −1 llanta, mínimo 0. Cada una que falta quita un 10 % de velocidad: con 0, el 60 % | sí | sí |
| `peaje` | Cobra 5.000; si no alcanza, cobra todo lo que haya y deja pasar. Cambia al dibujo de pagado | sí | sí |
| `robaObjetos` | Quita lo ganado **en este nivel**, contador por contador, mínimo 0 (corrige L2). No quita la llave normal, como en v1: podría dejar el nivel sin salida. Tampoco las llantas, a petición del autor | no | no |
| `abismo` | Muerte. El escudo no protege | sí | no |
| `tunel`, `tunelMeta`, `tunelSalida` | Ver 5.5 | sí | no |
| `pasarNivel` | Completa el nivel | sí | no |
| `jefe1` | No se recoge: marca dónde aparece el jefe | no | no |
| `cartel` | No se recoge: se lee al pasar (5.23). No es de v1 | sí | no |
| `permiso` | Un permiso de chatarrería más al completar el nivel (etapa 2, 3.8). No va a la bolsa. No es de v1 | no | no |
| `pieza` | La pieza única de un coche, que se guarda al encontrarla (etapa 2, 3.6). No va a la bolsa. No es de v1 | no | no |

Uso de items (orden del selector: salto, escudo, sierra, tnt, llaves; la llave fantasma comparte casilla con la normal y no se anuncia, ver 5.9):

- `escudo`: lo enciende, y se gasta en ese momento. Absorbe un golpe completo o se vence a los 20 s (`ESCUDO_MS`), lo que llegue antes. No se puede apagar. Mientras dura no se puede encender otro, y desde que se pierde, por lo uno o por lo otro, hay que esperar 3 s (`ESCUDO_ESPERA_MS`). **Diferencia con v1**, a petición del autor: allí se encendía y se apagaba sin gastarse, y solo lo gastaba el golpe.
- `sierra`: gasta una y dura 1500 ms. No se puede encadenar mientras esté activa. Al romper un obstáculo o un puente se apaga, como en v1; también al herir a un jefe (5.14).
- `tnt`: deja una carga. Daña al jefe (1 por explosión) y también al jugador.
- `llaveN`: abre túneles y se gasta (5.5). **Diferencia con v1**, donde no se gastaba.
- `llaveFantasma`: se recoge y se muestra, pero aún no abre nada. Su uso llega en la etapa 2.

### 6.3 Daño, muerte y fin

- Cada proyectil daña al jugador una sola vez, en cualquier momento de su explosión o de su vuelo. El carro que vuela no recibe daño, pero puede recibirlo al aterrizar en una explosión que siga activa.
- **La TNT daña sin aturdir.** Los disparos de un jefe detienen 100 ms y dan después 1500 ms de invencibilidad frente a jefes, para no encadenar golpes (5.14). El escudo absorbe uno entero.
- **Al reaparecer se borran todos los proyectiles**, también la TNT propia, para que sea justo. **Diferencia con v1**, donde seguían.
- Energía 0: si quedan vidas, −1 vida, energía 3, llantas 4, vuelta al inicio. Los items recogidos del nivel no reaparecen. Si no quedan, GAME OVER.
- GAME OVER ofrece reintentar o volver al menú (corrige L4).
- El jefe suelta `llaveN` donde muere, como item suelto con caja de 40×40.
- **Al reaparecer, cada jefe vivo vuelve a su casilla** con la vida que le quede, y sus esperas empiezan de cero. **Diferencia con v1**, donde seguía donde estaba.
- **Chocar con el jefe aturde 200 ms y hace rebotar**, alejándose de él (5.14). **Diferencia con v1**, donde solo dañaba. El escudo absorbe el golpe y el aturdimiento. Aturdido no se recibe otro choque.
- **Mientras el jugador está muerto o el nivel ha terminado, nadie ataca**, y los jefes se quedan quietos. Lo que ya estaba en el aire sigue su curso, sin dañar al jugador. **Diferencia con v1**.
- **Detalles de la primera versión (T5.2).** Antes de cada ataque hay su espera, también del primero; en v1 los tres salían en el primer instante. Las puertas no frenan al jefe. Sin ruta hasta el carro, va a la pista alcanzable más cercana y espera allí; con el carro en un brazo de su misma pista, va a por él. En un puente no cambia de eje, y a distinta altura no se choca. Aturdido por él no se recogen items hasta recuperarse, pero sí se cae en un abismo. Medido en n0 con Node 26: 0,001 ms de media por paso y 0,3 ms el peor.
- Al reaparecer se activa el bloque de inicio, sin puerta.
- Entre morir y reaparecer, o el GAME OVER, hay una pausa de 2200 ms (`MUERTE_MS`), que se puede terminar usando item a partir de los 1000 (5.9). Con 3 vidas se juega 4 veces, como en v1. Un escudo encendido sigue encendido, con su tiempo corriendo; la sierra se apaga.
- Cada entrada a un nivel crea una `Simulacion` nueva (corrige L5). Reiniciar desde la pausa devuelve la bolsa a como estaba al entrar, para que no sirva para acumular items.

### 6.4 Overworld

Coordenadas: esquina superior izquierda de una caja de 100×100 sobre un mapa de 2680×3440. En v1 era una imagen de 1696×1985; desde la etapa 2 la carretera se dibuja a partir de su trazado, `carreteras` y `plazas` en `overworld.json`, con el mismo aspecto (`pintor/carretera.ts`). **Conserva entera la distribución de v1, ampliada** (pedido por el autor): los dos circuitos, las dos plazas, las curvas de arriba y el rectángulo de la derecha. Se le añade, no se le quita. Para cambiar el mapa basta con cambiar ese archivo. Lo que hay después de `n2` está en la sección 4 de `PLAN_ETAPA_2.md`.

| Nodo | Posición | Conexiones | Nota |
|---|---|---|---|
| `p0` | 1186, 3190 | oeste → `cruce` | La **Escuela de manejo** (T6.7), un nivel de práctica: un camino de tierra lleva a su patio con conos (`pintor/escuela.ts`). Su archivo y su id siguen siendo `autoescuela`, para no perder partidas |
| `cruce` | 970, 3190 | norte → n1, este → p0 | **Inicio.** Un sitio neutro: sin nivel ni marcador, pero el carro se para, también al volver. El camino a `n1` está abierto desde el principio. A su izquierda, de decorado, la casa rústica de la que se sale (`pintor/casaRustica.ts`) |
| `n1` | 970, 2810 | oeste → n0, norte → p1 **tras completar n1**, sur → `cruce` | No se repite una vez completado, como en v1 |
| `n0` | 570, 2810 | este → n1 | Solo con `?dev`. Rejugable siempre. Cruza el césped: es un nodo de pruebas |
| `p1` | 970, 2590 | sur → n1, oeste → n2 | Nodo de paso |
| `n2` | 570, 2590 | este → p1 | Aún sin nivel |

- **Detalles de la primera versión (T6.1).** Está en `src/datos/overworld.json`: cada nodo dice sus salidas por lado, y una salida con `tras` se abre al completar ese nivel. `nivel`, `nombre`, `repetible`, `proximamente` y `practica` (6.6) también son datos. Los nombres que se leen son «Nivel 1», «Arena del jefe» (`n0`) y «Nivel 2».
- Se ve un trozo de 1001 × 910 px del mapa, siempre el mismo: así caben los tres niveles desde `n1` y el carro se dibuja casi a su tamaño original.
- **Estado de cada nodo.** Oro: se puede jugar. Gris: no. Una marca verde dice que está completado, un candado que aún no se llega, y tres puntos que está por venir. El norte de `n1` lo cierra una valla; al volver de completarlo, la valla se aparta y una luz recorre el camino nuevo.
- **Secretos en el mapa.** El total solo se dice con el nivel completado, por 5.11. Antes, si se ha encontrado alguno: «Secretos: 1 de ?».
- Con el ratón, pulsar un nodo lleva hasta él, y pulsar el nodo en el que se está entra en su nivel.
- **Explorar el mapa**, como en Super Mario World. Arrastrando con el ratón, o con `M` y las flechas, la vista se separa del carro, sin salir de la imagen. Un botón «Volver al coche», Escape, o conducir la devuelven con suavidad. Un clic sin arrastrar sigue llevando a un nodo.
- **Nodos de desarrollo.** `n0` es un banco de pruebas: lleva `"desarrollo": true` y no aparece, ni él ni sus caminos, salvo con `?dev` en la dirección. Ese modo usa su propia partida, `partida:dev`, para no mezclarla con la de jugar, y lo dice en la portada. Una partida parada en `n0` sigue sin él desde el inicio, con todo lo demás. Con `?dev`, `n0` se puede repetir, y no da ni quita nada (6.6).
- **Detalles de explorar (T6.6).** También hay un botón «Explorar · M». La ficha del nodo deja su sitio a «Volver al coche». `M` otra vez y Enter también vuelven. Con `M`, las flechas mueven la vista y no el carro; tras arrastrar con el ratón, conducen y la vista vuelve.

**Qué niveles hay (T7.6).** Un nodo se puede jugar si existe `src/datos/niveles/<nivel>.json`, se lee y su inicio tiene una pista que no sea un hueco. Si no, se ve «Próximamente», aunque estuviera completado, y nunca impide abrir el juego; la consola dice por qué. Un nivel marcado como `desarrollo` solo vale en un nodo de desarrollo. El `proximamente` del archivo del mapa ya no hace falta: lo decide lo que haya. Solo se publican los niveles de los nodos del mapa.

### 6.5 Formato de nivel v2

Un archivo por nivel en `src/datos/niveles/<id>.json`:

```json
{
  "version": 2,
  "id": "n1",
  "ancho": 21, "alto": 40,
  "inicio": { "x": 5, "y": 37 },
  "pistas": [
    { "x": 5, "y": 36, "bloque": "1", "brazos": "SEO" },
    { "x": 5, "y": 31, "bloque": "20", "brazos": "NSO", "flechas": "SO" },
    { "x": 7, "y": 31, "bloque": "18", "tipo": "rampa", "brazos": "NS", "rampa": "N" },
    { "x": 17, "y": 34, "bloque": "13", "tipo": "puente", "brazos": "NSEO", "tablero": "H" }
  ]
}
```

- Coordenadas en casillas, no en píxeles. `x` e `y` son columna y fila. El ejemplo es un fragmento real de n1. El carro empieza en (+40, +40) dentro de la casilla de inicio.
- `"nombre"`, opcional y tras el `id`, es el que le da el jugador a un nivel propio (5.22): texto libre de hasta 60 caracteres, sin saltos de línea ni caracteres que no se ven. Los del juego no lo llevan.
- `"desarrollo": true`, opcional y a nivel de archivo, marca un nivel que no está pensado para completarse. El analizador omite entonces los avisos sobre la meta, y el nivel no se incluye en la versión publicada.
- `tipo` se omite si es `pista`. Otros: `rampa`, `puente`, `tunel`, `abismo`, `agua`.
- `secreto` dice qué es secreto en la casilla (5.11), y se omite si nada lo es. `true` conserva lo que valía antes de haber dos clases: el objeto, si se gana, y si no, la pista. Para lo demás, `"pista"` cuando hay un objeto que se gana y no es él, y `"ambos"`. Así, ningún archivo anterior cambia, ni al leerlo ni al volver a guardarlo. `"item"` también se entiende.
- `compuertas` son los brazos que se cierran durante el modo jefe de su bloque (5.14), con el mismo formato que `flechas` y compatible con ellas.
- `texto` es lo que dice un cartel (5.23), y solo vale en una casilla con `"item": "cartel"`. Se omite si no dice nada. Ningún archivo anterior cambia.
- `flechas`, `compuertas` e `item` se omiten si están vacíos. Orden canónico de lados: `NSEO`.
- Los items `puenteH` y `puenteV` de v1 desaparecen: eran solo el dibujo del tablero. En `abismo` y `agua` el efecto lo da el tipo, no un item.
- Una pista por línea y ordenadas por `y`, `x`, para que los cambios en git se lean bien.

### 6.6 Partida guardada

Dos ideas: nadie pierde progreso sin saberlo, y nadie gana items entrando y saliendo. **Un nivel es un intento**: se entra con una copia de lo que se tiene y la partida solo cambia al completarlo.

| Momento | Bolsa y dinero | Vidas | Qué más |
|---|---|---|---|
| Completar un nivel por primera vez | Se conserva todo lo que se lleva, como en v1 | Las que queden, como en v1 | El nivel cuenta como completado. Se guarda en ese instante, antes de elegir nada en el menú |
| Repetir un nivel ya completado | No cambian, ni a mejor ni a peor | No cambian | Los secretos nuevos sí cuentan |
| Reiniciar | Vuelven a como estaban al entrar | Igual | |
| Salir a medias, o cerrar la pestaña | Vuelven a como estaban al entrar | Igual | Salir pide confirmación y lo dice |
| GAME OVER | Vuelven a como estaban al entrar | Vuelven a 3, o a las que hubiera al entrar si eran más | También al volver al menú |
| Un nivel de práctica (`practica`), como la autoescuela | No cambian: se entra siempre con la bolsa vacía | No cambian: se entra siempre con 3 | Al completarlo cuenta como completado, y sus secretos también. Salir no avisa de que se pierda nada, porque no se pierde |
| Encontrar un secreto | | | Se guarda al encontrarlo, y se suma a los de otros intentos |
| Llegar a un nodo del mapa | | | Se guarda el sitio |

- **Por qué repetir no da nada.** `n0` se repite siempre: si diera sus items cada vez, no se acabarían. En v1 tampoco los daba, porque lo recogido ya no volvía a salir (L5). **Por qué las vidas vuelven a 3 en un GAME OVER:** nada en el juego da vidas, y quien llegara a un nivel con la última jugaría así para siempre.
- **La energía se llena al entrar en un nivel. Diferencia con v1**, donde se arrastraba: aquí no se guarda.
- **Las llantas que falten se reponen al entrar en un nivel** (D41). Si no, un pinchazo frenaría toda la partida: aún no hay dónde comprarlas (11.2). Cuando haya tiendas, se puede replantear. Una partida de cuando se guardaban repuestos entra también con 4.
- **No se guarda a mitad de nivel.** Continuar lleva al mapa, al último nodo en el que se estuvo.
- **Dónde.** En `localStorage`, clave `partida`: `{ version, nodo, vidas, dinero, bolsa, completados, secretos }`. Los secretos van por su casilla, para que sigan valiendo si se edita el nivel. Las opciones van aparte, en `opciones:sonido` y `opciones:juego`.
- **Datos estropeados o de otra versión.** No se leen ni impiden arrancar: Continuar sale desactivado con «no se puede leer». Al empezar otra partida se conserva una copia en `partida:ilegible`. Si solo falta un item, vale lo de una partida nueva; si el nodo ya no existe, se vuelve al inicio con todo lo demás.
- **Si no se puede guardar**, el juego sigue con la partida en memoria y lo dice en una esquina durante 7 s: la primera vez que falla y cada vez que se completa un nivel.
- Con dos pestañas a la vez, vale lo último que se guarda. La portada mira el almacén cada vez que se abre su menú.
- Las reglas están en `nucleo/partida.ts`, y leer y escribir, en `juego/guardado.ts`.

---

## 7. Fases y tareas

Cada tarea indica modelo y esfuerzo recomendados. S = Sonnet 5.6, O = Opus 5.6.

### Fase 0 — Preparación

- [x] **T0.1 Actualizar Node (la hace el autor).** Instalar la LTS actual, Node 26: `winget install --id OpenJS.NodeJS.LTS --exact`. Aceptación: en una terminal nueva, `node -v` muestra v26 (sirven también v24 y v22.12 en adelante dentro de la 22; Vitest 5 no admite 23 ni 25).
- [x] **T0.2 Repositorio (la hace el autor).** Crear en GitHub un repositorio **vacío** llamado `road-to-eureka`, sin README, licencia ni `.gitignore`. Público si se quiere usar GitHub Pages con una cuenta gratuita.
  Aceptación: existe la dirección del repositorio y se le pasa a quien haga T0.3.
- [x] **T0.3 Proyecto.** *(S, medium)* Crear la carpeta `road-to-eureka` junto a `JuegoWarlux`, con git (rama `main`) y el remoto de T0.2. Copiar desde `JuegoWarlux`: `docs/`, y en `referencia/` el `niveles.json`, `sample/v1`, `assets/objects`, `assets/backgrounds` y `assets/overworld`. No copiar `assets/tracks`. Montar Vite, TypeScript estricto, Phaser y Vitest en las versiones de la sección 3, con las páginas `index.html` y `editor.html`. Scripts: `dev`, `build`, `test`, `tipos` (`tsc --noEmit`) y `verificar` (tipos + pruebas + build). `.gitignore` con `node_modules` y `dist`. Crear `.claude/launch.json` con el servidor de desarrollo para ver el juego en el navegador integrado. README breve que enlace a `JuegoJava` como primera versión. Hacer `push` solo con el visto bueno del autor.
  Aceptación: `npm run verificar` pasa y `npm run dev` muestra un canvas de Phaser con un texto.
- [x] **T0.4 Guardianes.** *(S, medium)* Prueba que falla si un archivo de `src/nucleo` importa `phaser` o contiene `Math.random`, `Date`, `performance`, `setTimeout`, `setInterval`, `window` o `document`. Crear `CLAUDE.md` en la raíz, de menos de 40 líneas: qué es el proyecto, las reglas de la sección 0, los comandos y el enlace a este plan.
  Aceptación: introducir una violación a propósito hace fallar la prueba; quitarla la arregla.

### Fase 1 — Datos

- [x] **T1.1 Pistas.** *(S, medium)* `pistas.ts` y `geometria.ts`, a partir de las secciones 1 a 3 del prototipo.
  Aceptación: un script de `herramientas/` lee los 56 `P*.java` de `../JuegoWarlux` y guarda sus sólidos y flechas como fixture JSON; la prueba compara contra ese fixture, así el repositorio nuevo no depende del Java.
- [x] **T1.2 Items y constantes.** *(S, medium)* `items.ts` y `constantes.ts` desde la sección 6, como tablas tipadas y sin clases.
  Aceptación: una prueba verifica que todo item presente en `niveles.json` existe en la tabla, salvo `puenteH`, `puenteV` y `abismo`, que absorbe el tipo de pista, y con los dos renombrados de 6.2.
- [x] **T1.3 Formato v2 y conversor.** *(S, medium)* `nivel.ts` con lectura y validación escrita a mano, con mensajes claros. `herramientas/convertir-niveles.ts` genera los tres JSON desde `referencia/niveles.json`, con `prueba` marcado como `desarrollo`.
  Aceptación: 40, 203 y 54 pistas; todas coinciden en posición, bloque, item y geometría con el original; leer y volver a escribir produce el mismo archivo.
- [x] **T1.4 Analizador.** *(S, high)* `analisis.ts` desde la sección 5 del prototipo. Devuelve una lista de avisos con importancia, mensaje y casillas. **Ninguno bloquea nada**: ni guardar, ni probar, ni compilar.
  - Importante: sin inicio, sin meta, sin ruta a la meta, túnel incompleto, gastar la llave en un túnel deja sin meta.
  - Leve: callejón sin salida, pista inalcanzable, bloque no conexo, brazo sin pareja o que da a un hueco (inofensivo: el hueco es sólido). No avisar por abismos, agua ni la boca final de un túnel.
  - En un nivel con `desarrollo` se omiten los avisos de meta, llave y callejones; el resto se mantiene.
  - Límite de 200.000 estados; al superarlo devuelve `parcial: true` con lo que tenga. Cada llave más su túnel multiplica el trabajo por 4: medido en una rejilla abierta de 20×20, 0,5 s con 2 llaves, 2,7 s con 3 y 19 s con 4.

  Aceptación: reproduce las cifras de la tabla 2.4, las rutas mínimas de 14 (`prueba`), 36 (`n1`) y 25 (`n0`), y el caso `comprobarMalGasto()` del prototipo.

### Fase 2 — Núcleo de movimiento

La fase delicada: todo lo demás se apoya en ella.

Las pruebas de las reglas no leen `src/datos/niveles`, que el autor irá editando. Usan niveles propios pequeños o los de v1 convertidos al vuelo con `herramientas/niveles-v1.ts` desde `referencia/`, que no cambian.

- [x] **T2.1 Mundo, bloques y puerta.** *(O, high)* `Simulacion.paso` con movimiento, entrada a pista, puerta, fase `entrando`, flechas y descubrimiento (5.1 a 5.3 y 5.7).
  Aceptación: el bot completa n0 y n1 a 188, 600 y 1.500 px/s; 0 penetraciones en 60.000 pasos aleatorios por nivel; pruebas específicas de C1 (pasar dos veces por la misma flecha), C2 (la puerta visible y la sólida coinciden siempre), C3 (deslizar contra la pared avanza los 80 px completos en el eje libre) y C7 (el número de muros no crece estando quieto).
- [x] **T2.2 Vuelos.** *(O, high)* `vuelo.ts` según 5.6.
  Aceptación: una prueba por fila de la tabla, más: salto recortado por muro, por flecha y por puerta; salto con distancia 0 no gasta (cambiado después: ver 5.6); rampa al abismo mata; rampa con salto lo cruza en `prueba` y en n1; la rampa (6,19) de n1 con salto cae en (6,17), por encima del pasillo; aterrizar sobre un muro deja el carro libre; los proyectiles y el jefe siguen moviéndose durante el vuelo (aún no existen: esto último queda para T5.1 y T5.2).
- [x] **T2.3 Puentes y túneles.** *(O, high)* Según 5.4 y 5.5.
  Aceptación: cruzar el mismo puente por ambos ejes en la misma visita; romperlo y caer; cruzarlo roto con salto; no romperlo desde abajo; túnel cerrado sin llave y abierto por ambas bocas con ella; abrir gasta exactamente una llave; volver a cruzarlo no gasta otra.

### Fase 3 — Primera versión jugable

- [x] **T3.1 Pintor de pistas.** *(O, medium)* `pintor/` dibuja una pista en un canvas 2D a partir de brazos, flechas, tipo y estado de cada brazo. Estilo v1: verde `#11fe00` activo, amarillo `#fef200` descubierto, borde negro de 3 px por fuera del pasillo (27–29 y 70–72), flechas, barrera y rampas. Es la base que se refina en la fase 8: colores, grosores y luces van en un objeto `Estilo`, no repartidos por el código.
  Aceptación: página de muestra con todas las combinaciones, comparada a ojo con `sample/v1/editarNivel.png` y con los PNG de `assets/tracks`. La página es `/muestra.html`, solo en desarrollo.
- [x] **T3.2 Escena de nivel.** *(O, medium)* Phaser dibuja n1 con el bucle de 4.2, cámara centrada en el carro, césped de `fondoV.png`, solo bloques descubiertos, puerta roja y carro. Texturas de pista cacheadas por combinación. En desarrollo, exponer `window.__juego = { sim }` y admitir `index.html?nivel=prueba` para abrir cualquier nivel sin pasar por el overworld. También en desarrollo, la tecla `F3` muestra u oculta la casilla y el bloque del carro, con el mismo formato que el editor (9.1).
  Aceptación: captura del navegador comparable a `sample/v1/game.png`; recorrer varios bloques sin errores en consola; redimensionar la ventana escala bien. Mientras no haya menú (T6.2), la compilación abre siempre n1.
- [x] **T3.3 Entrada.** *(O, medium)* Flechas y WASD para mover, Espacio para usar, Control o Q para cambiar de item, `M` para el mapa, Escape para pausa. Última dirección pulsada manda, también entre dos opuestas. Al perder el foco se sueltan todas las teclas. Evitar que las flechas y el espacio desplacen la página.
  Aceptación: pruebas de la lógica de teclas sin Phaser; comprobación manual en el navegador.
- [x] **T3.4 Ajuste de tacto (con el autor).** *(S, low)* Panel de desarrollo para variar velocidades y zoom en vivo (se ve al arrancar y `F4` lo oculta). Valores elegidos por el autor: 188 px/s, los de v1, y 5 casillas en el lado corto de la ventana (después, vista fija de 5,5 × 5: ver 5.10). El autor juega y decide; se anotan los valores en `constantes.ts`.
  Aceptación: el autor confirma los valores y `constantes.ts` los recoge; las pruebas de la fase 2 siguen pasando con ellos.

### Fase 4 — Mecánicas

- [x] **T4.1 Recoger y daño.** *(O, medium)* Tabla 6.2, energía, vidas, escudo, muerte y reaparición. Todo el daño pasa por `recibirDanio` (4.4). Incluye **dibujar los items** en las pistas descubiertas, con los PNG de `referencia/objects`, y su desaparición al recogerlos. Al caer en un abismo o agua sin descubrir, esa pista se dibuja: si no, parece que el carro muere en el césped.
  Aceptación: una prueba por fila de la tabla, incluidas las correcciones L1 y L2, el rearme de permanentes y el peaje con 0, con 3.000 y con 20.000 de dinero.
- [x] **T4.2 Sierra.** *(O, medium)* Duración, destrucción y rotura de puente (usa T2.3).
  Aceptación: destruye un muro sin perder energía; no destruye monedas.
- [x] **T4.3 HUD.** *(O, medium)* Vidas, energía, dinero, contadores e item seleccionado, a la vez que el juego. Reutilizar los PNG de `referencia/`. Sustituye a los paneles de `ScoreBoard` e `ItemBoard`.
  Aceptación: captura del navegador; todos los contadores se actualizan al recoger y usar.
- [x] **T4.4 Pausa y fin.** *(O, medium)* Pausa con continuar, reiniciar nivel y salir al mapa. GAME OVER con reintentar y menú. Pantalla de nivel completo.
  Aceptación: reiniciar deja el nivel como nuevo; no hay estado del que no se pueda salir.
- [x] **T4.5 Minimapa.** *(O, medium)* Según 5.8: `mapa.ts` en el núcleo, con sus pruebas, y su dibujo en la escena de nivel.
  Aceptación: siguiendo en n1 la ruta sin rampas del prototipo, las casillas visibles pasan por 4, 6, 10, 18, 24, 34, 40, 47 y 51; en 60.000 pasos aleatorios por nivel el carro nunca sale de la ventana ni aparece una casilla de un bloque sin descubrir; pruebas del encuadre con niveles de 1×1, 7×8, 15×15, 16×4 y 60×60, incluidas las cuatro esquinas; capturas comparables a `minimapa-n1.svg`; `M` abre, pausa y cierra; se lee bien sobre césped y sobre fondo oscuro.
- [x] **T4.6 Señales del camino.** *(O, medium)* Primera mitad de 5.9: inicio, tope, flecha y llave fantasma.
  Aceptación: `estado.topes` probado contra pared, puerta, flecha y túnel cerrado, y vacío al avanzar o en vuelo; una captura por señal; antes de coger la llave fantasma de n1, en (9,24), una búsqueda de «fantasma» en la página no encuentra nada; después, la casilla partida muestra las dos cantidades.
- [x] **T4.7 Choques y recogidas.** *(O, medium)* Segunda mitad de 5.9.
  Aceptación: el aturdimiento dura exactamente sus pasos, no atraviesa muros ni saca al carro de su pista, no encadena un segundo golpe con el mismo obstáculo y no ocurre con el escudo; secuencia de capturas de un choque con cada obstáculo y de una recogida que coincide con descubrir un bloque, como la llave (11,19) de n1; las partidas al azar siguen cumpliendo todo.
- [x] **T4.8 Vista fija y segunda ronda de señales.** *(O, medium)* 5.10 y lo que 5.9 marca como T4.8.
  Aceptación: a 1280×720, 1920×1080, 2560×1080, 850×890 y 980×890 se ven exactamente 5,5 × 5 casillas; a 1920×1080 ningún marcador tapa el área de juego; una captura de cada señal nueva, incluida la niebla con el carro asomado; la niebla solo aparece en las salidas de `resumenMapa`; la casilla de llaves mide lo mismo que las demás en los dos casos.
- [x] **T4.9 Muerte y secretos.** *(O, medium)* 5.11 y lo que 5.9 marca como T4.9. Incluye el campo `secreto` en `nivel.ts` y en el conversor, con los dos de n1.
  Aceptación: secuencia de capturas de las dos muertes; saltarla no se puede antes de un segundo y sí después; n1 completado con 0, 1 y 2 secretos muestra la cifra correcta, y n0 no muestra la línea; antes de completar, la página no contiene la palabra «secreto» salvo durante su aviso.
- [x] **T9.1 Sonido.** *(O, medium)* Adelantada desde la fase 9. Según 5.12.
  Aceptación: una prueba falla si aparece un tipo de evento sin sonido asignado o sin declarar que es mudo a propósito; ningún sonido satura ni supera su duración prevista, medido en el navegador; el volumen y el silencio se recuerdan al recargar; no hay errores en consola antes de la primera pulsación; la página de prueba los reproduce todos.

### Fase 5 — Combate

- [x] **T5.1 Proyectiles.** *(O, medium)* TNT, mortero, láser y bola de fuego, sin temporizadores.
  Aceptación: tras 10 minutos simulados en n0 no quedan entidades más allá de su tiempo de vida; cada proyectil daña una vez; tiempos exactos en pasos.
- [x] **T5.2 Jefe.** *(O, medium)* Movimiento por el centro del pasillo; en cada centro de pista recalcula con búsqueda en anchura respetando brazos y flechas. Ataques, daño, barra de vida y recompensa.
  Aceptación: persigue por la ruta más corta; una TNT quita exactamente 1; misma semilla, misma pelea; derrotarlo permite abrir la meta de n0.
- [x] **T5.3 Efectos.** *(O, medium)* Reutiliza los de T4.7. Explosiones, aviso del mortero, parpadeo al recibir daño y animación de vuelo (escala y sombra) hechos con tweens y partículas. Phaser no reproduce GIF y no hace falta convertirlos.
  Aceptación: el aviso visual coincide con el momento en que la caja de daño se activa.
- [x] **T5.4 Elegir items y armas.** *(O, medium)* 5.13, y de 5.14 la parte de armas: sierra contra el jefe, explosiones más cortas y zonas redondas.
  Aceptación: con cualquier combinación de la bolsa, `Q` nunca elige una casilla vacía y `null` solo aparece con la bolsa vacía; la sierra quita exactamente 1 y no vuelve a dañar en ese uso; las zonas que se dibujan y las que dañan coinciden.
- [x] **T5.5 Modo jefe.** *(O, medium)* El resto de 5.14. Incluye un nivel de desarrollo, `prueba-jefe`, donde se llega a la arena después de otros bloques.
  Aceptación: dormido no hace nada ni se le puede herir; nunca sale de su bloque; las tres fases cambian en el golpe que toca; en ninguna partida al azar se queda el jugador en modo jefe sin arma posible más de 5 s y lo que tarde en llegar a ella; el bot gana en `n0` y en `prueba-jefe`, con cifras para juzgar la dificultad.
- [x] **T5.6 Aspecto de los ataques.** *(O, medium)* Último párrafo de 5.14.
  Aceptación: capturas de cada ataque en varios instantes, en color y en gris; ningún borde recto en avisos ni explosiones.

### Fase 6 — Juego completo

- [x] **T6.1 Overworld.** *(S, medium)* `overworld.json` como grafo (6.4) y movimiento por tramos entre nodos, no por coincidencia de rectángulos. Los nodos de paso avanzan solos.
  Aceptación: se recorre como en v1; completar n1 abre el norte; `n2` muestra «próximamente» en lugar de no reaccionar.
- [x] **T6.2 Menú e intro.** *(S, medium)* Logo «Road to Eureka», con las letras del rótulo del túnel de meta como punto de partida; menú con Jugar, Continuar, Opciones, Editor y Controles. Con teclado y con ratón. **Opciones**, también desde la pausa (el submenú ya existe, con el volumen): estilo visual (solo «Clásico» hasta la fase 8), sacudida de la cámara y volumen (5.12).
  Aceptación: se llega a cada opción y se vuelve al menú solo con teclado y solo con ratón; «Continuar» aparece desactivado si no hay partida.
- [x] **T6.3 Guardado.** *(S, medium)* Progreso en `localStorage` con versión: niveles completados, secretos encontrados en cada uno, bolsa, vidas y posición. Las opciones se guardan aparte, para que borrar la partida no las pierda. Datos corruptos o de otra versión no rompen el arranque.
  Aceptación: pruebas de guardar y leer, de JSON corrupto y de versión desconocida; recargar la página conserva el progreso.
- [x] **T6.5 Mensajes y final del nivel.** *(O, medium)* 5.17 y 5.18. Antes que T6.4.
  Aceptación: una prueba por mensaje, con la cantidad cobrada con 0, con 3.000 y con 20.000 de dinero; lo encontrado coincide con lo recogido en partidas al azar con ladrones, muertes y reinicios; capturas del final con mucho, con poco y sin nada.
- [x] **T6.6 Ventana pequeña y mapa.** *(O, medium)* 5.19, y de 6.4 explorar el mapa y los nodos de desarrollo. Antes que T6.4.
  Aceptación: capturas de cada pantalla a 400×360, 640×480, 980×890 y 1920×1080, sin nada cortado; el mapa se recorre entero con ratón y con teclado; sin `?dev` no hay rastro de `n0`, y una partida que estuviera en él continúa desde el inicio.
- [x] **T6.4 Revisión de paridad.** *(O, high)* Comparar con la sección 2, 5 y 6 punto por punto; ejecutar `/code-review` sobre la rama; el autor juega n0 y n1 en ambas versiones.
  Aceptación: tabla C1–C9 y L1–L9 con «corregido» y la prueba que lo demuestra. **Hito: paridad.** No seguir sin el visto bueno del autor.
  **Hito cerrado:** el autor aprobó la lista entera de 10.3 el 30 de diciembre de 2026 (D26). Resultados en 2.5, 2.6 y 10.3. En lugar de `/code-review`, que mira cambios, se leyó a mano el núcleo entero y la vista que lleva las pantallas, el combate y el sonido; del 3D del viaje y de la hoja de estilo, solo partes.

### Fase 7 — Editor

Objetivo: conservar lo bueno (rejilla, paleta, arrastrar y soltar, simple) y quitar lo tedioso. Diseño en la sección 9.1.

- [x] **T7.1 Modelo de edición.** *(O, medium)* Documento de nivel con comandos reversibles (poner, borrar, bloque, item, inicio, tamaño), deshacer y rehacer. Sin DOM.
  Aceptación: una secuencia aleatoria de 500 comandos deshecha por completo devuelve el nivel original.
  **Hecho.** `editor/comandos.ts` dice qué se puede cambiar (`forma`, `cambiar`, `poner`, `borrar`, `inicio`, `tamano`, `datos`) y `editor/documento.ts` guarda de cada paso solo lo que cambió. Decisiones:
  - Los comandos que se dan con el mismo gesto son un solo paso, sin tener que abrirlo ni cerrarlo. Un gesto se puede cancelar.
  - Un comando sin sentido, por ejemplo fuera de la rejilla, no hace nada. Nunca lanza una excepción.
  - Lo que queda siempre se puede guardar y leer: al quitar un brazo se van su flecha y su compuerta. Las inconsistencias de diseño se admiten todas.
  - Cambiar la forma de una pista conserva bloque, item, secreto y compuertas (E6). Solo se pierden las piezas de túnel al poner otra clase de pista encima.
  - Quitar filas o columnas recorta lo de fuera, también el inicio; deshacer lo devuelve.
  - «Con cambios» compara el texto que se guardaría: deshacerlo todo deja el nivel sin cambios.
- [x] **T7.2 Lienzo y paleta.** *(O, medium)* Rejilla con zoom y desplazamiento, tres pestañas como hoy, arrastrar desde la paleta o seleccionar y hacer clic, borrar con clic derecho, copiar y pegar una selección. **Coordenadas** según 9.1.
  Aceptación: reconstruir n0 desde cero en el navegador; captura comparable a `sample/v1/editarNivel.png`; con cualquier zoom se puede leer la columna y la fila de una casilla, y «ir a 6,19» en n1 centra y resalta la rampa.
  **Hecho.** `Lienzo.ts` (rejilla y ratón), `Paleta.ts`, `Editor.ts` (la ventana), `dibujo.ts` (pinta con `src/pintor`) y, sin DOM, `vista.ts` (zoom y coordenadas), `sellos.ts` (poner, copiar, mover y borrar) y `catalogo.ts`. Decisiones:
  - **Elegir o arrastrar.** Una pieza elegida con un clic se queda puesta hasta `Esc`, y arrastrándola por la rejilla se pinta con ella. La que se trae arrastrando desde la paleta se pone una vez.
  - **Clic derecho** borra el objeto y, si no hay, la pista. Un arrastre sigue quitando lo mismo que quitó al empezar. Un túnel se pone y se borra entero: poner, pegar o mover otra cosa sobre una de sus pistas se lleva las tres en el mismo paso, y una selección que lo parta se ensancha hasta abarcarlo.
  - **Un objeto no quita ninguna parte de un túnel.** En el centro del que lleva llave sí cabe, porque el juego lo recoge al pasar, pero su techo lo tapa: solo el editor lo enseña, a media tinta.
  - Los items se nombran como en la paleta, nunca como en el código. `F3`, en el juego, sigue igual.
  - **Junto al borde**, lo que ocupa varias casillas se corre lo justo para caber (E9). Fuera de la rejilla no pasa nada.
  - **«Mover»** de 9.1 es la herramienta Seleccionar: se arrastra una zona y, desde dentro, se mueve con su inicio. Pegar enseña antes dónde va a quedar, también en otro nivel.
  - **Ver.** Rueda para desplazarse, `Control` + rueda para el zoom, y botón central o `Espacio` y arrastrar para mover la vista. El centro de la ventana nunca sale del nivel. Con mucho zoom hacia fuera, las reglas llevan un número de cada 2, 5 o 10, y el de la casilla del cursor sale siempre.
  - **Varios niveles a la vez.** Al pasar a otro, el anterior conserva sus cambios, su historia y su vista hasta recargar la página. Un punto marca los que tienen cambios.
  - **Nuevo** crea uno de 10 × 10 sin preguntar nada. El tamaño se cambia con los botones de los bordes o escribiéndolo, hasta 200 por lado; si se recortan pistas, lo dice y se puede deshacer.
  - Las pistas nuevas van al bloque 0, como en v1, hasta que llegue el pincel (T7.4). La paleta no trae las T con flechas de v1: se hacen con un clic (T7.3).
  - Guardar, Guardar como, Trazar, Bloque y Probar están en su sitio, apagados. `Ctrl+S`, `F5` y `B` dicen que aún no están, en vez de guardar la página o recargarla.
  - El inicio, las compuertas y las piezas de túnel sueltas, que en el juego dibuja Phaser o no se ven, los pinta `dibujo.ts`.
  - Además de los de 9.1: `S` seleccionar, `I` inicio, `G` ir a, `Ctrl` + `C`, `X`, `V` y `A`, `Supr`, `+`, `−`, `0` nivel entero y flechas.
- [x] **T7.3 Trazar pistas.** *(O, medium)* Arrastrar sobre la rejilla crea el camino y une los brazos solo. Clic en un brazo alterna su flecha; con un modificador, su **compuerta** (5.14), que se ve distinta. Un brazo se puede quitar y poner, y el que no lleva a ninguna parte se ve cerrado (5.3).
  Aceptación: pruebas de unión en los 4 sentidos, cruces y borrado; una pista reemplazada conserva item y bloque (corrige E6).
  **Hecho.** `editor/trazo.ts`, sin DOM. El camino se ve en el propio nivel mientras se arrastra, y `Esc` lo deja como estaba. Decisiones:
  - **Trazar nunca quita nada.** Crea pistas donde no las hay y añade brazos a las normales, que conservan todo lo demás. Cruzar una pista la convierte en cruce.
  - **Solo se une lo que el cursor cruza.** Pasar junto a otra pista no la une, aunque tenga un brazo que dé al camino. Para unir, se empieza o se acaba encima.
  - **Volver atrás desanda** sin soltar, y devuelve lo que hubiera debajo. Pasar otra vez por el camino, en cambio, lo cruza.
  - **Rampas, puentes, túneles, abismos y agua no cambian**: se unen solo por los brazos que ya tienen. Donde no se puede, sale una barra roja y ninguno de los dos lados gana un brazo. No se crean pistas sin brazos.
  - **Tocar un brazo.** Clic, su flecha; `Control` y clic, su compuerta; `Mayúsculas` y clic, quitarlo. Donde no lo hay, un clic lo pone. El brazo se resalta, en rojo si se va a quitar algo, y la barra inferior dice las tres cosas. Con casillas de menos de 24 px no se tocan, para no cambiar una flecha sin querer.
  - En la salida de una rampa y dentro de un túnel no hay flechas ni compuertas: no se verían ni servirían.
  - Trazando, el clic derecho retira también los brazos de las vecinas que daban a lo borrado. Con las demás herramientas borra solo la pieza.
  - Un nivel nuevo se abre ya con Trazar elegido; uno que existe, con Seleccionar. Tecla `T`.
- [x] **T7.4 Bloques.** *(O, medium)* Pincel de bloque, relleno de zona y color distinto por bloque. Botón «siguiente bloque libre». Un interruptor **Secreto** para la pista o el item seleccionado (5.11), con una marca que solo se ve en el editor.
  Aceptación: asignar un bloque a 20 pistas con un solo arrastre.
  **Hecho.** `editor/bloques.ts`, sin DOM. Decisiones:
  - El **bloque elegido** vale para el pincel y para toda pista nueva, trazada o de la paleta. Cada nivel abierto recuerda el suyo y empieza en el 0. Así se puede trazar un bloque, pulsar `N` (siguiente libre) y seguir con otro.
  - **Pincel** (`B`): clic o arrastrar. `Mayúsculas` y clic rellena el trozo: las pistas del mismo bloque unidas por sus brazos, y se ven señaladas antes. No se para en las flechas, porque en n1 12 de las 32 están dentro de un bloque. `Control` y clic coge el bloque de esa pista. Para una zona rectangular, se selecciona y se pulsa «A la selección».
  - **Doce colores**, y dos bloques que se tocan, aunque sea en diagonal, nunca llevan el mismo. El 0 es el amarillo del juego, así que un nivel de un solo bloque se ve igual. `C` los quita, y siguen el número y la marca de secreto.
  - **Secreto** (`Q`): para la pista elegida con Seleccionar, y dice cómo se encontrará según 5.11. Su marca es una interrogación violeta en una esquina.
- [x] **T7.5 Validar y probar.** *(O, medium)* Botón **Validar nivel** que ejecuta T1.4 en un Web Worker, marca las casillas con un icono de aviso y las lista en un panel; al pulsar un aviso se centra su casilla. Son avisos: nunca impiden guardar ni probar. Un interruptor «validar al editar», apagado por defecto, y una casilla **Nivel de desarrollo** que fija `desarrollo` (6.5). Botón **Probar** que abre el nivel sin guardar en la escena real, desde el inicio o desde la casilla elegida, y vuelve al editor donde estaba. Aviso leve si una pista marcada como secreto no se puede alcanzar.
  Aceptación: abrir n1 y validar lista los hallazgos de 2.4; un nivel con avisos importantes se puede guardar y probar; la interfaz no se congela mientras valida.
  **Hecho.** Decisiones:
  - **Validar** (`V`). `Validador.ts` pide el análisis a un Web Worker y corta el que estuviera en marcha: solo cuenta la respuesta del último. Si el nivel cambia después, los avisos se quedan, apagados y diciendo que son de antes; si se deshace el cambio, vuelven a valer. Al correrse las casillas (una fila arriba o una columna a la izquierda) se quitan.
  - Cada aviso nombra sus casillas, y cada clic lleva a la siguiente. En la rejilla, un triángulo rojo es importante y uno naranja, leve. «Ocultar» los quita.
  - Mientras los avisos están a la vista, se ponen al día solos tras cada cambio: al arreglar un problema, su aviso desaparece. «Ocultar» lo para.
  - Aviso nuevo del analizador, leve: `secretoInalcanzable`.
  - **Avisos revisados tras probarlo el autor (D28).** Quedan: sin inicio, sin meta, sin ruta (y si lo que falta es una llave, lo dice), túnel incompleto, encierro, encierro sin salto, llave mal gastada, inalcanzable, secreto inalcanzable, jefe sin armas y compuerta sin jefe. Se puede perder junto a un abismo o al agua, con una rampa que lanza a la nada y donde haya un jefe vivo. Contrastado con partidas al azar: en 9.600 niveles nunca se llegó a una pista dada por inalcanzable ni se ganó un nivel dado por imposible.
  - **Probar** (`F5`), o **Desde aquí** (`Mayúsculas` + `F5`), en la pista elegida. El juego se abre en un marco encima del editor (`probar.html`, con `EscenaNivel` e `Interfaz`), y al volver se tira entero: no hay nada que limpiar ni que se acumule. El editor espera debajo sin tocarse. Se vuelve con `F5`, con el botón de la barra o desde los menús.
  - **La partida y las opciones del jugador no se tocan.** Antes de crear nada, esa página cambia su `localStorage` por uno en memoria. Empieza con el volumen y las preferencias del jugador, y lo que se cambie probando vale solo para las siguientes pruebas.
  - Solo impiden empezar no tener inicio, que el inicio no tenga pista o que esté en un abismo o en agua, y se explica. Si el juego fallara con un nivel, lo dice la barra de la prueba.
  - En el juego: `principal.ts` comparte con la prueba el montaje de Phaser (`montaje.ts`), y los menús admiten otro nombre para la salida. Nada más cambia.
- [x] **T7.6 Archivos.** *(S, medium)* Lista de niveles con miniatura, Guardar, **Guardar como** (corrige E4), exportar e importar. En desarrollo, un complemento de Vite escribe en `datos/niveles` (solo ids `[a-z0-9_-]+`, solo en esa carpeta y solo en modo desarrollo). Autoguardado en `localStorage` y aviso al cerrar con cambios.
  Retirar entonces de `pruebas/nivel.test.ts` la comparación de `src/datos/niveles` con v1: deja de tener sentido en cuanto el autor edite un nivel. En su lugar, comprobar que todos los niveles se leen y se vuelven a escribir igual.
  Aceptación: guardar n0 sin tocarlo no produce diferencias en git.
  **Hecho.** `herramientas/plugin-niveles.ts` y `archivos-niveles.ts` leen y escriben; en el editor, `disco.ts`, `borradores.ts`, `ListaNiveles.ts` y `Dialogo.ts`. Decisiones:
  - **Guardar no recarga ninguna página.** Los niveles llegan como texto en dos módulos que genera el complemento, no como archivos importados: ni guardar ni editar uno a mano recarga el editor o el juego, y uno roto no rompe la página. **Una pestaña del juego abierta sigue como estaba**, para no cortar una partida, y ve lo nuevo al recargarla.
  - **Lo que se escribe.** Solo con `npm run dev`, a petición de una página del mismo servidor, en `src/datos/niveles`, con ids `[a-z0-9_-]+` de hasta 40 letras que Windows admita, y solo un nivel que `leerNivel` acepte y que se llame así. Se escribe aparte y se cambia el nombre al final: un corte a medias deja el archivo de antes.
  - **Nada se pisa sin verlo.** Quien guarda dice qué cree que hay en el archivo. Si hay otra cosa, no se escribe y se pregunta. El botón que hace perder algo nunca es el que tiene el foco.
  - **Guardar como** sigue con la copia, con su historia, y el original queda en su archivo como estaba (E4). Un nivel nuevo pide su nombre la primera vez.
  - **Autoguardado.** Lo que falte por guardar se apunta en `editor:borrador:…` medio segundo después de cada cambio, y al cerrar. Cada página abierta escribe solo en lo suyo. Al volver, una barra dice qué quedó y de cuándo, y se recupera como un cambio que se puede deshacer; no se ofrece lo de otra pestaña del editor que siga abierta. Si el navegador no deja apuntar, se dice en rojo y todo lo demás funciona.
  - **Importar** abre el archivo como un nivel sin guardar, con otro nombre si el suyo está ocupado. **Exportar** baja lo mismo que se guardaría.
  - **En la versión publicada** el editor abre los niveles del mapa y permite exportar, importar y recuperar, pero no guardar en el proyecto.
  - Editor de la portada, activado; `← Juego` vuelve.
  - Las pruebas usan los niveles de v1 y una copia de `prueba-jefe` (`pruebas/copias`): el autor puede cambiar cualquiera de los suyos.

- [x] **T7.7 Seleccionar y propiedades.** *(O, high)* Según 9.1. Pulsar un objeto lo selecciona a él; fuera del objeto, la pista. Al seleccionar una pista se ve cuál es su bloque. Doble clic, o el modo Bloque, selecciona el bloque entero, y se le puede cambiar el número o unirlo a otro. Un panel enseña y cambia lo que tiene lo seleccionado, y sus avisos. Las dos clases de secreto (5.11), con el formato de nivel que haga falta.
  Aceptación: marcar como secreto el objeto y la pista de una misma casilla, y que en el juego cuenten dos; unir un bloque con otro en dos gestos; una partida guardada con los secretos de `n1` los conserva.
  **Hecho.** `editor/seleccion.ts` (sin DOM) y `PanelPropiedades.ts`. Los secretos, en 5.11 y 6.5. Decisiones:
  - **Una sola regla para arrastrar:** lo que está seleccionado se mueve, y todo lo demás arrastra el mapa. La excepción es un objeto, que se coge directamente. Así, en un nivel lleno de pistas, deslizar el mapa no descoloca ninguna.

    | Se empieza en | Sin mover | Arrastrando |
    |---|---|---|
    | Un hueco | Quita la selección | Mueve el mapa |
    | Una pista | La elige; con doble clic, su bloque | Mueve el mapa |
    | Un objeto | Lo elige | Lo lleva a otra pista, con su secreto. Si ya hay otro, se cambian el sitio |
    | Algo seleccionado: pista, bloque o zona | Elige lo de debajo | Lo mueve entero |
    | Con `Mayúsculas`, o con la herramienta Zona (`Z`) | | Marca un rectángulo |

  - **El puntero lo anuncia**: mano para el mapa, cruz de flechas para lo que se va a mover, dedo para elegir. Lo que se elegiría se resalta, y la barra inferior lo dice.
  - Un objeto ocupa lo que su dibujo, así que siempre queda pista alrededor para elegirla. Los túneles no llevan objetos: son una pieza.
  - Al elegir una pista se rodea su bloque con una raya, sin taparlo, y las pistas nuevas van a ese bloque.
  - **Unir bloques en dos gestos:** doble clic y pulsar el color del vecino. También escribiendo su número. Un bloque se puede mover entero aunque esté en varios trozos.
  - `B` elige bloques enteros, y el pincel pasa a `P`. `Q` marca como secreto el objeto o la pista, según lo que se haya elegido.
  - Los avisos de lo elegido salen en su panel, junto a la pista y resaltados en la lista. Ir a una casilla, también desde un aviso, la deja elegida.
- [x] **T7.8 Una ventana más clara.** *(O, high)* Según 9.1: tema claro y vivo, título, zoom a la vista, barras de desplazamiento, mover el mapa arrastrando, «Trazo libre» como primera pieza y avisos junto a la pista. Se diseña para 1920 × 900.
  Aceptación: captura a 1920 × 900 y a 1366 × 650 con `n1`; alguien que no lo conoce encuentra el zoom sin buscarlo.
  **Hecho.** `editor.css` nuevo e `iconos.ts`; las cuentas de la vista y de las barras, en `vista.ts`. Decisiones:
  - **Tres columnas:** piezas a la izquierda, mapa en el centro, y a la derecha lo elegido con los avisos debajo. Sin nada elegido, ese sitio enseña los datos del nivel. Las herramientas van en la barra superior: flotando sobre el mapa tapaban dos filas.
  - **El 100 % son casillas de 64 px.** Un nivel que no cabe a ese tamaño se abre así, en torno al inicio; «Ver entero» está a un clic, sobre el lienzo, con el resto del zoom.
  - **Claro y vivo:** papel crema, barra amarilla con el bordillo rojo y blanco del juego, césped a cuadros y piezas con sombra. En la paleta, lo que se gana va sobre crema y lo que estorba, sobre rosa. Un color de bloque era del verde del césped y se cambió por blanco.
  - Lo que se pone o se traza destella un instante. **Sin sonidos:** no se han podido escuchar para juzgar si molestan.
  - Por debajo de 1660 px de ancho las herramientas quedan en iconos con su nombre al pasar el ratón, y por debajo de 760 px de alto todo se compacta. Eso cubre 1366 × 650 y el zoom del navegador al 125 %.
  - **Para T7.9:** la lista de niveles es una sola ventana, donde se separarán «Mis niveles» y, solo con `?dev`, los del juego. Hoy se ven todos.
- [x] **T7.9 Mis niveles.** *(O, high)* 5.22 y los dos modos del editor.
  Aceptación: en una ventana sin `?dev` no aparece ningún nivel del juego; crear, jugar, completar, editar, exportar, borrar e importar uno, y que la partida no cambie ni un byte; lo mismo en la versión compilada.
  **Hecho.** `src/propios` (la base y sus reglas, sin DOM), `juego/MisNiveles.ts` y `juego/modo.ts`. Lo que se decidió está en 5.22. Además:
  - **La lista es una pantalla del juego**, encima del fondo de la portada, con tarjetas que se recorren con las flechas. Enter abre las acciones del nivel, con Jugar ya elegido. El editor normal no tiene lista: edita un nivel y vuelve a ella.
  - **La portada sin `?dev` no tiene botón Editor:** se entra por Mis niveles.
  - **El primer camino de un nivel propio pone el inicio** donde empieza. Con un trazo ya se puede probar.
  - Salir del editor normal con cambios pregunta si se guardan. Lo que quede a medias al cerrar la pestaña sale en la lista como «Sin guardar».
  - Al guardar por primera vez se pide al navegador que conserve los datos. Firefox lo pregunta.

#### Tercera ronda, con el editor y Mis niveles probados por el autor

- [x] **T7.10 El editor, más claro de entender.** *(O, high)*
  - **Inicio.** La primera pista de un nivel sin inicio lo pone, se coloque como se coloque: trazada, de la paleta o pegada. Se deshace a la vez que ella.
  - **Zonas.** Lo que el código llama `bloque` se le llama **zona** al usuario (D34), y se explica en una línea: lo que se descubre de una vez. Todo lo suyo va junto: elegirla, pintarla, su número, la siguiente libre y los colores. La herramienta que se llamaba Zona pasa a **Selección múltiple**.
  - **Límites con un clic.** Poner o quitar «solo se entra» y una compuerta en un brazo, sin teclas y sin leer nada: como piezas de la paleta que se ponen sobre un brazo, y con un mando en cada brazo de la pista elegida.
  - **Avisos siempre al día y sin botones.** Desaparecen Validar, Ocultar y «Validar al editar». Una línea dice cómo está el nivel; al abrirla, la lista. A medio hacer no se riñe: se dice qué falta para poder jugarlo.
  - **Coordenadas de persona.** Columnas con letras y filas con números desde 1, como en el ajedrez: `G20`. Junto al tablero, por fuera, arriba y a la izquierda, grandes; si ese borde no se ve, pegadas a la ventana. Igual en avisos, panel e «Ir a», que también entiende `6,19`. En los archivos nada cambia.
  - **Panel.** Se puede volver al nivel, soltando lo elegido, con un botón a la vista.
  - **Barra superior.** Sin el bordillo rojo y blanco, que se confunde con el del tablero; «Editor» no parece un botón.
  - **Nombres.** En desarrollo también se guarda con un nombre libre: el del archivo sale de él, y se enseña.
  - **Duplicar** sale de Mis niveles y pasa al editor.
  Aceptación: poner una flecha y una compuerta con un clic cada una; leer la casilla de un aviso y encontrarla en el tablero sin «Ir a»; ni `bloque` ni `(6, 19)` aparecen en ningún texto para el usuario.
  **Hecho.** Lo vigila `pruebas/claridad.test.ts`. Decisiones:
  - **Límites: la pieza de la paleta y el panel, sin mandos sobre el tablero.** «Solo entrar» y «Compuerta» caen en el brazo más cercano al cursor, y se ve dónde antes de pulsar. Con la pista elegida, el panel la dibuja en grande con sus botones en cada lado. Sobre el propio tablero no cabían: a 64 px por casilla, un brazo mide 20 y taparían a las vecinas.
  - **Las puntas se unen solas.** Una pieza puesta junto al final de un camino se une a él. Antes, un túnel junto al camino quedaba suelto y había que pasar el trazo por encima.
  - **La línea de estado** (`estadoNivel.ts`): falta algo, se puede completar, o hay avisos. Mientras falte algo no se dan los demás avisos, y solo se marca un túnel a medias o un inicio sin pista. Se comprueba en otro hilo al parar de editar; con más de 4000 pistas se espera más.
  - `faltaLlave` es un aviso distinto de `sinRuta`.
  - **El inicio automático** no se pone en un abismo, en agua ni en un túnel.
  - `Guardar como` y las copias van al panel del nivel. Un nivel nuevo se abre entero si sus casillas miden al menos 38 px.
- [x] **T7.11 Aprender el editor.** *(O, medium)* Un tutorial corto que se hace, no que se lee: se construye un nivel mínimo y se juega. Se ofrece la primera vez, se salta cuando se quiera y se repite desde un botón de ayuda.
  Aceptación: alguien que no lo conoce termina en menos de tres minutos con un nivel jugable; saltarlo no deja nada a medias ni toca otros niveles.
  **Hecho.** `tutorial.ts`, los pasos, sin DOM; `Tutor.ts`, la tarjeta. Siete pasos: trazar, probar, zona nueva, trazarla, EUREKA, la llave que pide el editor y llegar al final. El paso sale de cómo está el nivel, así que deshacer devuelve al anterior, y trazarlo todo de un tirón también vale: enseña a pintar. Mientras dura no se guarda nada, tampoco un borrador. Al terminar se conserva, se tira o se sigue.

- [x] **T7.12 Modo de ayuda, y un tutorial que no espera.** *(O, medium)*
  - **El tutorial** habla de Probar y lo señala, pero no depende de que se pruebe: sigue con lo siguiente. Al final, lo mismo.
  - **El botón `?` pone el editor en modo de ayuda:** el puntero cambia y, al pulsar cualquier cosa, el editor dice para qué sirve en vez de hacerla: botones, piezas de la paleta, el panel, los avisos y también lo que hay en el tablero. Desde ahí se entra al tutorial. Se sale con `Esc`, con `?` o con su botón.
  - Desaparece la ayuda que salía al dejar el ratón quieto.
  Aceptación: con el modo puesto, nada de lo que se pulse cambia el nivel; no queda ningún mando sin explicación, y una prueba lo vigila.
  **Hecho.** `editor/ModoAyuda.ts`, y los textos en `editor/ayuda.ts`, para retocarlos sin tocar nada más. Decisiones:
  - Con la ayuda puesta, las pestañas de piezas se abren y la rueda mueve el tablero: si no, no se llegaría a lo que queda tapado. Al quitarla vuelven la pestaña y la vista que había.
  - En el tablero explica lo que hay en la casilla. De la llave fantasma solo dice que es un misterio.
  - El tutorial termina en cuanto el nivel se puede completar. Si se prueba desde su ventana final, al volver pregunta otra vez qué hacer con él.
  - Por debajo de 1420 px de ancho se oculta la palabra «Editor» junto al logo, para que quepan los nombres de los botones.

#### El juego, en la misma ronda

- [x] **T5.7 Lo que queda tras el golpe.** *(O, high)* Los objetos dañinos del mapa dejan su resto, y lo que usa el jugador, no: las púas usadas se recogen y quedan sus agujeros; donde estalló una bomba queda la mancha; donde hubo un muro, cascotes. Al volver a activarse la zona, lo permanente sale otra vez, y se ve salir.
  **El ladrón** tiene que asombrar: hoy es una imagen quieta. Vive mientras espera, reacciona cuando el carro se acerca y se lleva lo robado a la vista de todos.
  **El agua** no mata como el abismo: el carro cae, salpica y se hunde.
  Aceptación: una secuencia de capturas de cada uno; con movimiento reducido se entiende igual; ninguna regla cambia.
  **Hecho.** Lo decidido está en 5.9. `src/nucleo` no se ha tocado.
- [x] **T5.8 Túneles verticales.** *(O, high)* De llave y EUREKA, también de norte a sur, en la simulación, el mapa, el validador, el dibujo, el viaje en 3D y el editor. Los horizontales no cambian ni un byte.
  Aceptación: las pruebas de túneles valen girándolas; partidas al azar con los dos sentidos.
  **Hecho.** El formato y las reglas están en 5.5; el rótulo y el viaje, en 5.20. Las pruebas de túneles se pasan en los dos sentidos, y `traspuesto.test.ts` juega a la vez un nivel y su traspuesto, con las teclas también cambiadas: van a la par en cada paso, y el validador, el mapa y la niebla dicen lo mismo.
  - **En el editor** el vertical es otra pieza, y se pone, se mueve, se copia, se borra y se une al trazo igual que el horizontal. Cruzar uno con otro se lleva entero el que había.
  - **La paleta no crece:** los dos horizontales van uno sobre otro y los verticales, de pie a su lado, en el sitio que ya ocupaban. Estos no llevan nombre debajo; el modo de ayuda dice cuál es cada uno.
  - `Compuerta` y `Solo entrar` tienen ahora más de 20 px de aire a la derecha de su nombre a 1920 × 900.
- [x] **T6.7 Autoescuela.** *(O, high)* Un nivel del juego que enseña a jugar jugando, al principio del mapa y sin obligar a pasarlo. Sus instrucciones son **carteles**: un objeto con un texto corto que se lee al pasar, sin parar el carro. El editor los pone como cualquier otro objeto.
  Aceptación: enseña a moverse, las zonas y su puerta, los items, saltar, la llave y EUREKA; se completa en unos dos minutos; un cartel con cualquier texto se ve como texto.
  **Hecho.** Los carteles están en 5.23 y su formato, en 6.5. El nivel es `src/datos/niveles/autoescuela.json`: 80 pistas, 5 zonas y 16 carteles. Se edita con `?dev`.
  - **Está en el primer nodo del mapa, `p0`,** donde ya empezaba una partida nueva, y que antes se pasaba de largo. Una partida ya empezada sigue donde estaba. Desde T8.5, la partida nueva empieza a su lado, en el `cruce` (6.4).
  - **Es un nivel de práctica:** ni da ni quita nada (6.6).
  - **No se puede morir ni quedar atascado.** Todo el daño que hay suma 2 y se empieza con 3 de energía. Lo prueban 300 conductores torpes: desde donde acabe cada uno, siempre queda un camino hasta EUREKA.
  - **Equivocarse tiene premio.** La trampa del ladrón lleva al único secreto: un diamante, y su disculpa en un cartel.
  - **Pinchar se nota, y pasa siempre (T8.5).** Antes de las primeras púas no hay ningún salto, así que se pisan y se siente el frenazo. El cartel siguiente lo explica, y el primer «mecanismo de salto» sale justo antes de las segundas. Después hay dos llantas, por si tampoco se salvan esas.
  - **El diamante de la rampa es un acertijo.** Los carteles aseguran que hay un modo de cogerlo y dan una pista, pero no dicen cuál: lo pidió el usuario, para que descubrirlo sea suyo.
  - **Tiempo.** Un piloto que hace todo lo que se enseña y se para a leer cada cartel tarda menos de dos minutos. Con una persona no se ha medido.
  - **De paso:** el nombre de un nivel completado salía estirado en el mapa del mundo desde T7.9, por un estilo de Mis niveles que se colaba. Corregido.

### Fase 8 — Arte

Dirección en la sección 9.2.

- [ ] **T8.1 Guía del estilo Nuevo y muestra.** *(O, high)* Según 9.2: paleta, luz, grosor de línea y 6 piezas (carro, jefe, muro, moneda, recta y cruce) montadas en una escena de nivel real, con **2 variantes de ambiente**. Presentarla junto a la captura de v1 y a la del overworld para juzgar el contraste. **No seguir sin la aprobación del autor.**
  Aceptación: página con las piezas a tamaño real y a 4×; la escena supera las dos pruebas de legibilidad de 9.2; elección expresa del autor.
- [ ] **T8.2 Pintor del estilo Nuevo.** *(O, medium)* Un segundo `Estilo` junto a `ESTILO_V1`, que no se toca: mismas formas y colores base de v1, con esquinas suavizadas, borde limpio, luz interior en el bloque activo, textura leve y flechas nítidas. Añadir el decorado de fondo con las reglas de 9.2. Selector funcionando en Opciones.
  Aceptación: las uniones entre pistas no muestran cortes; se distinguen de un vistazo activo, descubierto y sentido de las flechas, también sin depender solo del color; la geometría de choque no cambia ni un píxel; el decorado no delata pistas sin descubrir.
- [ ] **T8.3 Objetos.** *(O, medium)* Un SVG por objeto en `arte/`, exportado a un atlas a 4×. Lista en 9.2. Hacerlo en tandas de 5 o 6 con página de muestra.
  Aceptación: cada objeto se reconoce a tamaño real sobre pista activa y apagada; los dibujos originales siguen en uso en el estilo Clásico, y una captura del Clásico antes y después de la fase es idéntica; el túnel de meta conserva su rótulo EUREKA.
- [ ] **T8.4 Overworld y HUD.** *(O, medium)* Conservar el overworld ilustrado y pulir nodos, iconos, menús y minimapa.
  Aceptación: capturas de menú, overworld y nivel; el paso del overworld a un nivel se nota como un cambio de mundo; el texto se lee a 1280×720.

#### Portada y menús, pedido por el autor el 31 de diciembre de 2026

**Será de lo próximo, pero no empezar hasta que el autor lo diga.** La pantalla de título y los menús le parecen de «un diseño muy pobre y poco llamativo».

- [x] **T8.5 Menús nuevos.** *(O, high)* Rediseñar todos los menús (5.16): el principal, Opciones, Controles, la pausa y los avisos. **La pantalla de título se queda como está:** lo que no le gusta al autor es el menú, «poco original, muy común, no tiene personalidad», y pone de ejemplo el cambio de aspecto del editor. Las tres portadas nuevas que se le propusieron no eran lo que pedía.
  Aceptación: visto bueno del autor; se manejan igual que antes, con teclado y con ratón; el texto se lee a 1280×720 y en la ventana más pequeña (5.19); con movimiento reducido no hay animaciones.
  **Hecho y aprobado el 31 de diciembre de 2026.** Está en 5.16, 5.24 y 5.25. Creció jugando: tras los menús, el autor pidió pantallas más limpias, y de ahí salieron el mapa del mundo con su escuela, su casa y su familia, el mecánico, los textos del tutorial y el máximo de 4 llantas.
- [x] **T8.6 Versión, cambios y autor.** *(O, medium)* Va con la anterior, porque ocupa sitio en la portada.
  - **Versión** a la vista en la portada. Sale de un solo sitio, el de `package.json`, que hoy dice `0.0.0` (P6).
  - **Registro de cambios** en `CHANGELOG.md`, escrito para quien juega y no para quien programa: qué hay nuevo, qué cambia y qué se ha arreglado. Desde entonces, lo que entra en `main` y se nota al jugar lleva su línea.
  - **Autor: Warlux**, su seudónimo, en la portada y en `package.json`. Su nombre real no se pone en ningún sitio.
  Aceptación: la versión de la portada, la de `package.json` y la última del registro son la misma, y una prueba lo vigila.
  **Hecho y aprobado el 31 de diciembre de 2026.** Está en 5.26. Empieza en `0.1.0`.
- [ ] **T8.7 Jugar con el dedo.** *(O, high)* Que se pueda jugar entero desde un celular (5.27).
  Aceptación: visto bueno del autor tras probarlo en el suyo; se completa la Escuela de manejo sin teclado, de pie y tumbado; con teclado no cambia nada.
  **Publicado en la `0.2.0`.** El autor lo ha probado en su celular, desde la web: «se ve bien». Pidió la palanca también en el mapa, y está en la `0.2.1`. Falta su visto bueno para cerrarla.

### Fase 9 — Cierre

- [ ] **T9.2 Rendimiento.** *(S, medium)* Medir n1 y un nivel sintético de 40×40. Objetivo: 60 fps y menos de 2 ms por paso de simulación.
  Aceptación: cifras medidas anotadas en el plan, con el equipo y el navegador usados.
- [x] **T9.3 Publicación.** *(S, low)* GitHub Pages en el repositorio nuevo, con un flujo de Actions que ejecute `verificar`. Pone el juego en internet: requiere el sí expreso del autor.
  Aceptación: la dirección pública carga y permite completar n1; un fallo en `verificar` impide publicar; `referencia/` no se publica.
  **Hecho el 31 de diciembre de 2026**, en https://warlux.github.io/road-to-eureka/. `publicar.yml` comprueba, compila y publica solo desde `main`: 44 s de comprobaciones y 11 s de publicación. En la web se ha entrado en la autoescuela, conducido, guardado la partida y abierto el editor, sin errores; `referencia/`, `docs/` y `src/` no están. Completar n1 allí no se ha probado: lo prueban los tests con el mismo código. Antes de hacer público el repositorio se revisó el historial entero: ni claves ni correos en los archivos.
  En **Settings → Pages**, **Source** tiene que ser **GitHub Actions**. Con «Deploy from a branch» se publica el código sin compilar y la página sale en blanco.
- [ ] **T9.4 Cerrar la versión Java.** *(S, low)* En `JuegoJava`: etiqueta `v1-java` y una línea en el README que enlace al juego nuevo. No se borra ni se mueve nada. También requiere el sí del autor.
  Aceptación: el README enlaza en ambos sentidos.

---

## 8. Con qué modelo y esfuerzo ejecutarlo

**Decisión del autor (2026-12-29): usar Opus 5.6 donde mejore el resultado**, con más esfuerzo si hace falta. Las fases 0 y 1 se hicieron con Sonnet 5.6 y salieron bien, porque eran datos con criterios exactos. Desde aquí hay reglas que se cruzan, integración y criterio visual.

| Sesión | Tareas | Modelo | Esfuerzo | Motivo |
|---|---|---|---|---|
| 1 | T2.1, T2.2, T2.3 | Opus 5.6 | high | El núcleo. Las tres comparten el mismo estado |
| 2 | T3.1, T3.2, T3.3 | Opus 5.6 | medium | Primera versión jugable |
| 3 | T3.4 | Sonnet 5.6 | low | Ajuste de valores con el autor jugando |
| 4 y 5 | T4.1 a T4.5 | Opus 5.6 | medium | Items, daño, interfaz del nivel y minimapa |
| 5b | T4.6, T4.7 | Opus 5.6 | medium | Señales y sensaciones, antes del jefe: su pelea las hereda |
| 5c | T4.8, T4.9 | Opus 5.6 | medium | Segunda ronda: vista fija, niebla, muerte y secretos |
| 5d | Tercera ronda de 5.9 y T9.1 | Opus 5.6 | medium | Sigue la misma sesión, que conoce el código |
| 6 | T5.1, T5.2, T5.3 | Opus 5.6 | medium | Combate |
| 6b | T5.4, T5.5, T5.6 | Opus 5.6 | medium | Modo jefe. Sigue la misma sesión de la fase 5 |
| 7 | T6.1, T6.2, T6.3 | Opus 5.6 | medium | Mapa, menús y guardado. Se subió de Sonnet: hay mucho de aspecto y es la cara del juego |
| 7b | T6.5, T6.6 | Opus 5.6 | medium | Observaciones del autor. Sigue la misma sesión de la fase 6 |
| 8 | T6.4 | Opus 5.6 | high | Revisión de paridad. En sesión aparte, para que no se revise a sí misma |
| 9 | T7.1, T7.2 | Opus 5.6 | medium | Base del editor |
| 10 | T7.3, T7.4, T7.5 | Opus 5.6 | medium | Lo que hace cómodo el editor |
| 11 | T7.6 | Sonnet 5.6 | medium | Archivos |
| 12 | T8.1 | Opus 5.6 | high | Criterio visual; necesita aprobación del autor |
| 13 | T8.2, T8.3, T8.4 | Opus 5.6 | medium | Aplicar la guía |
| 13b | T8.5, T8.6 | Opus 5.6 | high | Portada y menús; necesita que el autor elija. Puede ir antes que las demás de la fase |
| 14 | T9.2 | Sonnet 5.6 | medium | Mediciones |
| 15 | T9.3, T9.4 | Sonnet 5.6 | low | Publicación, con el sí del autor |

- **Revisión independiente:** quien revisa una sesión no es quien la hizo. En T1.4 eso permitió descubrir un error del propio plan.
- **Escalada:** si algo falla dos veces, subir el esfuerzo un nivel. Evitar `max`: rara vez compensa.
- **Coste a precio de API:** Opus 5.6 cuesta el doble por token que Sonnet 5.6 (4/20 USD por millón frente a 2/10).

Fuentes: [elegir modelo](https://platform.claude.com/docs/en/about-claude/models/choosing-a-model), [esfuerzo](https://platform.claude.com/docs/en/build-with-claude/effort), [precios](https://platform.claude.com/docs/en/models/overview).

---

## 9. Diseño

### 9.1 Editor

```text
┌ Nivel: [n1 ▾]  Guardar  Guardar como  Deshacer  Rehacer        ▶ Probar ┐
├──────────┬──────────────────────────────────────────────┬───────────────┤
│ Trazar   │                                              │ Pistas        │
│ Borrar   │                                              │ Objetos       │
│ Bloque 7 │            rejilla con zoom                  │ Especiales    │
│ Inicio   │                                              │ ───────────── │
│ Mover    │                                              │ Avisos (3)    │
└──────────┴──────────────────────────────────────────────┴───────────────┘
```

**Segunda versión, tras probarlo el autor (T7.7 a T7.9).** Lo que sigue manda sobre el esquema y las reglas de abajo donde no coincidan:

- **Resolución de partida:** el navegador a pantalla completa en 1920 × 1080, unos 1920 × 900 útiles. Debe seguir sirviendo en un portátil de 1366 × 650.
- **Claro y vivo.** Fuera el gris verdoso y la penumbra. La rejilla se parece al césped del juego y las pistas destacan sobre ella.
- **Barra superior** con el título del juego y «Editor».
- **Mover el mapa:** arrastrando con el ratón o el dedo desde un hueco, además de la rueda, el botón central y `Espacio`. Barras horizontal y vertical, siempre que el nivel no quepa.
- **Zoom a la vista,** sobre el propio lienzo: menos, porcentaje con su menú (ver entero, 100 %, 200 %…) y más. Los atajos siguen.
- **Seleccionar.** Objeto si se pulsa dentro de él; si no, la pista. Con la pista se marca su bloque, sin taparla. Doble clic: el bloque entero.
- **Panel de propiedades** de lo seleccionado: qué es, bloque, brazos, flechas, secreto de la pista y del objeto, y los avisos que le tocan. Con varias cosas, lo que tengan en común.
- **Avisos** también junto a su pista al seleccionarla, como un comentario.
- **Trazo libre** es la primera pieza de la pestaña Pistas, no una herramienta aparte.
- Los avisos solo hablan de lo que estropea la partida. Un callejón en el que se puede perder no es un aviso, ni un bloque en varios trozos.

- La paleta de 47 pistas se reduce a **trazar + clic para flechas**; quedan como piezas sueltas las rampas, puentes, túneles, abismo y agua.
- Un solo color por bloque y el número en la esquina, como ahora.
- **Coordenadas siempre a la vista:** números de columna arriba y de fila a la izquierda, fijos al desplazarse; en la barra inferior, la casilla bajo el cursor con su bloque, pieza e item, por ejemplo `G20 · zona 25 · rampa norte` (D33). Un campo «Ir a» centra y resalta una casilla. Los avisos y los mensajes usan ese mismo formato.
- Tamaño de nivel por botones en los bordes, con aviso si se recortan pistas.
- Atajos: `S` seleccionar, `B` bloque, `P` pintar, `T` trazar, `E` borrar, `Ctrl+Z`, `Ctrl+Y`, `Ctrl+S`, `F5` probar.

### 9.2 Arte

**Dos estilos a elegir, decisión del autor.** El **Clásico** es el que hay hoy, tal como lo diseñó: se conserva intacto y es el de partida. El **Nuevo**, más vistoso, es el que define esta sección y se elige en Opciones. Un estilo es un conjunto de `Estilo` del pintor, imágenes y efectos; las reglas, la geometría y la información que se da al jugador son idénticas en ambos. Se cambia sin reiniciar el nivel.

**Para el estilo Nuevo:** el overworld conserva su estilo ilustrado; los niveles conservan la sencillez original, algo más refinada. El contraste entre ambos es intencional: al entrar a un nivel se cambia de mundo. Los niveles pueden tener textura, ambientación y decorado, con una condición: **los elementos jugables se distinguen sin esfuerzo**.

| | Overworld | Niveles |
|---|---|---|
| Idea | Paisaje ilustrado, a la luz del día | Plano limpio que se va encendiendo |
| Pistas | Asfalto con bordillo rojo y blanco | Color base con textura leve, borde nítido, esquinas suavizadas |
| Fondo | Césped, bosque, relieve | Con ambiente, pero apagado; dos variantes a elegir en T8.1: césped suave como hoy, u oscuro para que resalte lo descubierto |
| Detalle | Alto y repartido | Concentrado en items, enemigos, flechas y puertas |

Reglas para los niveles:

- Verde = bloque activo y amarillo = descubierto, como en v1, con tonos menos saturados y una luz interior suave en el activo. La diferencia debe notarse también en brillo, no solo en color.
- **Jerarquía en tres capas.** Jugable: contorno oscuro, color saturado y sombra. Pista: color medio, sin contorno interior. Decorado: poco contraste, sin contorno y sin animación llamativa.
- Dentro del pasillo, solo textura (grano, desgaste). Los objetos decorativos van fuera: si algo con forma propia está en la pista, tiene efecto en el juego.
- **El decorado no puede delatar pistas ocultas.** Se reparte con una semilla por todo el nivel, también encima de las pistas sin descubrir, y desaparece bajo ellas al revelarlas.
- Dos pruebas de legibilidad para cualquier captura: en escala de grises y reducida al 50 %, los items, enemigos, flechas y puertas se siguen encontrando de un vistazo.
- El movimiento se reserva a lo relevante: descubrir un bloque, puerta que se cierra, escudo, aviso de mortero.
- El carro es el mismo en ambos mundos. Carro y jefe son **un solo dibujo que se rota**, no cuatro imágenes. Giro suavizado solo visual; la caja no rota.
- SVG como fuente para poder exportar a cualquier resolución.

Objetos (tamaño lógico): carro 20×20, sierra 20×20, jefe 40×40 (chasis y torreta separados, la torreta apunta al jugador), láser 70×12, bola de fuego 30×30, TNT 40×40, diana de mortero 40×40; y en cuadro de 40×40: bomba, clavos, escudo, diamante, llanta, llaveN, llaveFantasma, moneda, salto, sierra, TNT, ladrón, peaje, peaje pagado; muro 24×48 y muro grande 32×56, atravesados en la pista (D42; en v1, 71×47 y 79×55), tablero de puente 46×46, túnel y túnel meta 175×72 sobre 3 pistas, con variantes cerrada y abierta.

Alternativa si el SVG no convence: paquetes CC0 de Kenney (carreras y tanques cenitales), comprobando la licencia al descargarlos.

---

## 10. Decisiones del autor

### 10.1 Tomadas el 2026-12-29

| # | Decisión | Efecto en el plan |
|---|---|---|
| D1 | TypeScript + Phaser, por ser lo más adecuado para el navegador | Sección 3 |
| D2 | Overworld con su estilo actual. Para los niveles, **dos estilos a elegir**: el Clásico, que se conserva tal cual, y uno Nuevo más vistoso, donde lo jugable se distinga sin esfuerzo | Sección 9.2, T6.2, fase 8 |
| D3 | La llave se gasta en el túnel | 5.5, T1.4, T2.3 |
| D4 | El peaje sin dinero suficiente cobra todo lo que haya | 6.2. Es lo que ya hacía v1. Con 0 de dinero no hay más penalización |
| D5 | El mundo sigue en marcha durante el salto | 5.6 |
| D6 | Las inconsistencias de los niveles se admiten; el editor las señala con avisos que no bloquean | T1.4, T7.5 |
| D7 | Repositorio nuevo en la cuenta del autor, llamado `road-to-eureka` | Sección 4, T0.2, T0.3, T9.3, T9.4 |
| D8 | Los items que faltan van en una etapa posterior | Sección 11 |
| D9 | Minimapa de tamaño fijo que sigue al carro en la primera versión; al abrirlo se ve el nivel entero; un nivel pequeño cabe completo | 5.8, T4.5 |
| D10 | `prueba` es un nivel de desarrollo, no pensado para completarse. Solo el túnel EUREKA termina un nivel | 2.4, 5.5, 6.5, T1.4 |
| D11 | El item `coraza` de v1 es el escudo; `llaveS1` es la llave fantasma | 6.2 |
| D12 | El juego se llama **Road to Eureka** | Título, menú, página y repositorio |
| D13 | El editor muestra coordenadas | 9.1, T7.2, T3.2 |
| D14 | Usar Opus 5.6 donde mejore el resultado, con el esfuerzo que haga falta | Sección 8 |
| D15 | 188 px/s y 5 casillas a la vista | T3.4 |
| D16 | Señales y sensaciones: inicio marcado, topes, flecha atenuada, llave fantasma secreta, aturdimiento y recogidas con su momento | 5.9, T4.6, T4.7 |
| D17 | Todos ven 5,5 × 5 casillas; los marcadores salen del área de juego si hay sitio | 5.10, T4.8 |
| D18 | Secretos marcados en el nivel, con su aviso y su recuento al terminar | 5.11, T4.9, T6.3, T7.4 |
| D19 | Efectos de sonido antes del jefe, generados por código | 5.12, T9.1 |
| D20 | Modo jefe: dormido hasta llegar a su bloque, tres fases, vida arriba, guía hacia él y armas que reaparecen | 5.14, T5.5 |
| D21 | Solo se elige lo que se tiene; la sierra daña a enemigos ya en la primera versión | 5.13, 5.14, T5.4 |
| D22 | Un nivel completado no se repite; al terminar solo se continúa | 5.18, 6.4 |
| D23 | `n0` solo se ve con `?dev` | 6.4, T6.6 |
| D24 | En el aire se puede cambiar de item, pero no usarlo hasta aterrizar | 5.2 |
| D25 | Al cerrar la pestaña con un nivel de la partida a medias, el navegador pide confirmación: con WASD, `Control` + `W` la cierra y el juego no lo puede impedir | 6.6 |
| D26 | **Hito de paridad aprobado por el autor el 30 de diciembre de 2026**, con toda la lista de 10.3 | T6.4, 10.3 |
| D27 | El tablero de un puente tapa lo que pasa por debajo, y el puente se enciende entero. Es de madera vieja, para que se vea que se rompe | 5.4 |
| D28 | El validador solo avisa de lo que estropea la partida. Perder cuenta como salida. Un bloque en varios trozos, un brazo suelto o un callejón con abismo pueden ser a propósito | T1.4, T7.5 |
| D29 | Hay secretos de pista, al entrar, y de objeto, al recogerlo | 5.11, T7.7 |
| D30 | El editor se rediseña: claro, para 1920 × 900, con selección por objeto, pista o bloque, y panel de propiedades | 9.1, T7.7, T7.8 |
| D31 | «Mis niveles»: cada jugador crea y juega los suyos, fuera del mapa. El editor normal no enseña los del juego; con `?dev`, sí | 5.22, T7.9 |
| D32 | La diversión es el criterio: lo que se añada tiene que causar asombro, sorpresa, desafío, curiosidad, ingenio o ganas de crear | 5.21 |
| D33 | Las casillas se nombran como en el ajedrez, `G20`: letra de columna y número de fila desde 1 | T7.10 |
| D34 | De cara al usuario, un `bloque` es una **zona**, confirmado por el autor: «La más clara para cualquiera: al entrar en otra zona se cierra la puerta». La palabra está en un solo sitio, `nucleo/palabras.ts` | T7.10 |
| D35 | Los avisos del editor están siempre al día. No hay botones para validar ni para ocultarlos | T7.10 |
| D36 | Los objetos dañinos del mapa dejan un resto en el suelo, también si los rompe la sierra, y las púas usadas se ven apagadas. Lo que usa el jugador y los ataques del jefe no dejan nada | T5.7 |
| D37 | Habrá túneles verticales, también EUREKA | T5.8 |
| D38 | Dos tutoriales: uno en el editor y un nivel de autoescuela con carteles | T7.11, T6.7 |
| D39 | La ayuda del editor es un modo que se enciende con `?`, no textos al dejar el ratón quieto | T7.12 |
| D40 | El salto se alarga lo necesario para no caer sobre un objeto dañino | 5.6 |
| D41 | Pinchar frena: un 10 % menos de velocidad por cada llanta que falte de las 4, y al entrar en un nivel se sale con 4. Adelantado de la etapa 2 a petición del autor | 4.4, 6.2, 6.6 |
| D42 | Los muros se ven perpendiculares a su pista y más estrechos, y se choca justo donde se ven. Antes el carro se metía unos 15 px en el dibujo. Donde el camino gira o se cruza son un bloque que lo ocupa entero. El grande lleva un segundo piso. Pedido por el autor | 6.2, `muros.ts`, `pintor/muro.ts` |
| D43 | **La versión de paridad se congela** en la rama `paridad-java`, con lo que había en `main` el 31 de diciembre de 2026 (`ac1d382`): ahí no se añade nada. Desde entonces, todo se hace en ramas que se fusionan con `main` | 0, `CLAUDE.md` |
| D44 | **No es un juego de velocidad.** Lo principal es resolver los niveles y avanzar por el mapa | 11.4 |
| D45 | El juego se publica en **GitHub Pages**, con el repositorio público y todos los derechos reservados | T9.3 |
| D46 | **Menos es más:** las pantallas van limpias y las teclas no se recuerdan salvo que se pida o en un nivel de práctica. La Autoescuela pasa a llamarse **Escuela de manejo** | 5.24, 6.4 |
| D47 | Una partida nueva empieza en un **sitio neutro**: a la derecha, la escuela; hacia arriba, el Nivel 1 | 6.4 |
| D48 | **Este coche no lleva más de 4 llantas:** no hay repuestos. Cuántas caben es un dato de cada vehículo | 6.1, 6.2 |
| D49 | Los carteles los dice un personaje: **el mecánico** de la Escuela de manejo | 5.25 |

### 10.2 Pendientes

| # | Pregunta | Por defecto | Se necesita antes de |
|---|---|---|---|
| P2 | ¿El túnel queda abierto tras gastar la llave, o se gasta una por cada cruce? | Queda abierto (así se hizo en T2.3) | T2.3 |
| P5 | ¿Qué busca el juego? El autor aún lo está pensando | Pasar los niveles, hasta uno último con un jefe muy difícil (11.4) | Hacer más niveles del mapa |
| P6 | ¿Qué número de versión lleva el juego ahora, y se pueden leer los cambios desde la portada? | `0.1.0`, y `1.0.0` cuando se pueda llegar al final. Los cambios se leían en la portada hasta la `0.2.1`; ahora, solo en `CHANGELOG.md` | T8.6 |

### 10.3 Diferencias a propósito con v1

Lista única, para que el autor diga si está de acuerdo con todas. Las marcadas con † no estaban escritas en ningún sitio hasta T6.4.

**Conducir y saltar**

1. El carro se desliza por las paredes en vez de pegarse, y va igual de rápido en cualquier ordenador (C3, C9).
2. Las flechas dejan entrar siempre que se quiera, y no hay muros invisibles (C1, C2).
3. Al saltar, el resto del mundo sigue en marcha (D5).
4. El salto sale siempre y dura lo mismo, también en el sitio, y siempre gasta uno (5.6). Si iba a caer sobre un objeto dañino, se alarga para librarlo (D40).
5. Rampas y puentes rotos se cruzan volando; antes era instantáneo (5.6) †.
6. Quien cae sobre un muro se corre hasta quedar libre, y fuera de las pistas, muere; antes se atascaba o fallaba (5.6).

**Llaves y túneles**

7. La llave se gasta al abrir (D3), y el túnel queda abierto el resto del nivel; antes se volvía a cerrar al salir del bloque (P2).
8. Ya no se puede saltar a través de un túnel cerrado (5.5) †.
9. El nivel termina al entrar por la boca de EUREKA, no en el centro, con el viaje en 3D (5.20).
10. La llave fantasma se puede coger, pero es un secreto hasta tenerla y aún no abre nada (5.9).

**Golpes, muerte y vidas**

11. Chocar con un obstáculo aturde 350 ms y hace rebotar (5.9).
12. Morir dura 2,2 s, se puede acortar, y al reaparecer se borran los disparos y la TNT (5.9, 6.3).
13. La energía se llena y las llantas que falten se reponen al entrar en un nivel (6.6), y el escudo encendido no pasa de un nivel a otro †.
14. Tras un GAME OVER se vuelve con 3 vidas y la bolsa de antes de entrar (6.6).
15. El ladrón quita lo ganado, sin regalar llaves (L2).

**Jefe y armas**

16. El jefe duerme hasta que se llega a su bloque y no sale de él. Antes atacaba desde el principio y perseguía por todo el nivel (5.14).
17. Tiene tres fases cada vez más duras, y avisa antes de disparar (5.14).
18. Respeta las flechas y va por el camino más corto (L9).
19. Herido, se aturde medio segundo. Al reaparecer el carro, vuelve a su casilla (5.14, 6.3).
20. Golpeado por él, el carro se detiene un instante y es invencible 1,5 s (5.14).
21. La sierra también le hace daño, y se apaga (5.14).
22. Mortero y TNT dañan en un círculo y la mitad de tiempo. El láser es tan fino como se ve, y la bola apunta justo al carro (5.14, 6.1).
23. Si no quedan armas, a los 5 s aparece una (5.14).
24. Hay compuertas que cierran la arena; los niveles de v1 no las usan (5.14).
25. Al caer el último jefe se apaga todo lo que hubiera lanzado (5.14).

**Items y mandos**

26. Solo se eligen los items que se tienen, también con `1` a `5`; las dos llaves comparten casilla (5.13).
27. Mantener una tecla ya no repite el uso del item †.
28. Hay pausa, reinicio, mapa y silencio, y se juega también con WASD y con el ratón en los menús (T3.3, T4.4).

**Lo que se ve y se oye**

29. Se ven 5,5 × 5 casillas; en v1 eran 3 × 3 (5.10; la comparación †).
30. Minimapa, mapa entero y última muerte (5.8, 5.9).
31. Señales nuevas: inicio pintado, topes, niebla en lo desconocido, rampas vivas y brazos sin salida cerrados (5.3, 5.9).
32. Avisos de lo que se coge, se paga o se pierde, y una pausa breve con llaves y diamantes (5.9, 5.17).
33. Secretos, con su aviso y su recuento (5.11).
34. Sonido (5.12).
35. El marcador no enseña «Modelo» ni «Estabilizador», que no hacían nada (2.6) †.

**Fuera de los niveles**

36. Portada con menú y opciones en lugar de la intro de 4 s (5.16).
37. La partida se guarda sola; en v1 se perdía al cerrar (6.6).
38. Un nivel empieza siempre como nuevo, y salir a medias no da ni quita nada (L5, 6.6).
39. Al terminar hay una pantalla con lo encontrado; en v1 se volvía directo al mapa (5.18).
40. El mapa del mundo dice qué está abierto, completado o por venir, y se puede explorar (6.4).
41. `n0` solo se ve con `?dev`, y repetirlo no da nada (D23, 6.6).

---

## 11. Etapa 2: la visión completa

Cada fila será una o dos tareas, con su propio diseño corto antes de programar.

**Coches, coraza, tiendas y talleres tienen ya su plan: `PLAN_ETAPA_2.md`.** Donde esta sección diga otra cosa, vale aquel. En particular, la coraza y el estabilizador son lo mismo, y la coraza no resta daño: se gasta y se repara.

### 11.1 Items y atributos

«Visión» es del autor. «Propuesta» es una sugerencia para arrancar y falta confirmarla.

| Elemento | Visión | Hoy (v1) | Propuesta para la etapa 2 |
|---|---|---|---|
| Salto | Saltar obstáculos o encontrar atajos | Funciona | Niveles con atajos pensados para él |
| Escudo | Absorbe una instancia de daño, con animación | Funciona, llamado `coraza` | Hecho: 5.9 |
| Sierra | Daña a enemigos frontales o rompe obstáculos | Solo rompía obstáculos y puentes | Adelantado a T5.4 |
| TNT | Como la sierra, con efecto diferido | Solo daña al jefe y al jugador | Que rompa también los obstáculos de su zona |
| Llave | Abre túneles | Funciona | — |
| Llave fantasma | Abre túneles especiales o secretos | Se dibuja, pero no se puede obtener (L1) ni usar | Túnel que parece pared hasta llevar la llave |
| Estabilizador | Energía adicional | Existe el contador, sin efecto | Capa que se pierde antes que la energía |
| Llanta | Obstáculos que las pinchan y una penalización, quizá menos velocidad | Los clavos, pensados para esto, restan una, pero no tiene consecuencia | Hecho: D41 |
| Coraza (resistencia) | Cuántas unidades de daño se pierden ante obstáculos dañinos | No existe: el item `coraza` de v1 es el escudo | Atributo del vehículo que resta daño, con mínimo 1 por golpe. Confirmar antes si se quiere además del escudo |

Orden de daño propuesto, dentro de `recibirDanio`: escudo encendido (anula el golpe) → coraza (reduce unidades) → estabilizadores → energía. El abismo ignora todo.

La coraza solo se nota si hay golpes de más de 1 unidad: hoy únicamente `muroGrande` quita 2. Al implementarla hay que subir el daño de algunos obstáculos.

### 11.2 Tiendas y vehículos

- Tiendas en el overworld para comprar llantas, corazas y otros autos con más energía y estabilizadores. La clase `Tienda` está vacía en v1, y el dinero todavía no sirve para nada.
- Su casa será la de la escuela con otros colores y otro letrero (`pintor/casa.ts`), como pidió el autor.
- Da sentido al resto: conviene hacerla **después** de llantas, coraza y estabilizadores, para tener qué vender.
- Los vehículos son filas de datos en `vehiculos.ts`.

Orden sugerido: coraza y estabilizador → sierra y TNT → llave fantasma → tiendas → vehículos.

### 11.3 Otras ideas

- **Un tercer estilo en 3D.** Es posible sin tocar las reglas: `src/nucleo` no sabe cómo se dibuja, así que sería otra vista (por ejemplo con Three.js) que lee el mismo estado y los mismos eventos. No es un `Estilo` más del pintor, sino un proyecto aparte, y conviene esperar a que el juego esté completo. Mientras tanto hay una regla que lo mantiene abierto: ninguna regla del juego vive en `src/juego`.

- Al completar un nivel, enseñar el mapa con «descubierto 51 de 200». Contar solo casillas alcanzables, según el analizador: así el 100 % es posible.
- Flechas en rectas, curvas y cruces: el formato v2 ya lo admite.
- Invulnerabilidad breve al recibir daño, más jefes y mando. Los controles táctiles están en 11.4.

### 11.4 Hacia dónde va el juego

Ideas del autor, del 31 de diciembre de 2026. **Son para después y hay que refinarlas**: ninguna está aprobada para hacerse.

**La idea principal.** Resolver los niveles e ir avanzando por el mapa hasta el último, que tiene un jefe muy difícil. Al vencerlo, el juego termina. No se trata de quién pasa más rápido un nivel. Qué busca exactamente el juego sigue abierto (P5): podría ser, sin más, pasar los niveles.

| Idea | Qué es | Por resolver |
|---|---|---|
| **Obstáculos menores que un jefe** | Algo que se mueva o reaccione en las pistas, y que cuente la habilidad para sortearlo | Cuáles, cómo se avisan y cómo se sortean. Hoy, fuera de un jefe, los obstáculos están quietos |
| **Último nivel** | Un jefe muy difícil y, después, el final del juego | Qué lo hace más difícil sin ser injusto, y cómo se celebra el final |
| **Jugar niveles de otras personas** | Crear niveles y jugar los de los demás. Va en paralelo al mapa | Hoy un nivel se pasa a mano, con Exportar e Importar. Para encontrarlos dentro del juego hace falta un sitio donde guardarlos y decidir quién los revisa |
| **El fantasma de tu mejor carrera** | Al repetir un nivel, un coche transparente hace el recorrido de tu mejor vez | Tal como se propuso mide el tiempo, y el juego no va de eso. Hay que encontrarle otro sentido o dejarlo |
| **Jugar desde el celular** | Que se pueda jugar lo mejor posible sin teclado. **En marcha: 5.27** | Lo que quede tras probarlo el autor |
| **Español e inglés** | Elegir idioma en Opciones, y empezar con el del navegador | Los textos están repartidos por el código: primero hay que reunirlos, y cuantos más haya, más cuesta. Los carteles van dentro de cada nivel y necesitan su versión en cada idioma; los de los niveles propios se quedan como los escribió su autor. El mecánico tiene que tener la misma gracia en inglés, así que no vale traducir palabra por palabra. Primero el juego y después el editor, que es donde hay más texto |

Al elegir una, primero se prueba en un nivel de desarrollo y se decide jugando (5.21).

---

## 12. Riesgos

| Riesgo | Mitigación |
|---|---|
| El tacto cambia respecto a v1 | T3.4 temprano y con el autor jugando |
| Código escrito para Phaser 3 | Lista de la sección 3; Phaser aislado en `juego/` |
| Gastar la llave cambia niveles ya hechos | Comprobado: `n0` y `n1` siguen teniendo solución |
| Corregir C1 cambia la dificultad de n1 | Las flechas pasan a comportarse como están dibujadas. Rejugar n1 en T6.4 |
| Phaser 4 es reciente | El núcleo no depende de él: cambiar de motor afectaría solo a `juego/` |
| El editor crece demasiado | Alcance cerrado en la fase 7; lo demás va a la sección 11 |
| Dos formatos de nivel y dos repositorios | Tras T1.3 la fuente es v2, en el repositorio nuevo. No editar niveles en el editor Java desde entonces, o repetir la conversión |
