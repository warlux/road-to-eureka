// La carretera del mapa del mundo (plan, 6.4), dibujada a partir de su trazado: asfalto, bordillo de circuito y rayas en medio. El mismo
// aspecto que tenía en la imagen de v1. Para cambiar el mapa basta con cambiar `carreteras` y `plazas` en `datos/overworld.json`.
import type { PuntoMundo as Punto } from '../nucleo/overworld.ts';
import type { Ctx } from './casa.ts';
import { azar } from './tierra.ts';

/** Los puntos por los que pasa su centro. Entre uno y otro va siempre recta, a lo ancho o a lo alto. */
export type Carretera = readonly Punto[];

/** En px del mapa. `asfalto` y `total`, a cada lado del centro: la diferencia es el bordillo, con su filo negro. */
export const CARRETERA = { asfalto: 40, total: 50, franja: 50, /** Lo que se abre una plaza a cada lado de su carretera: así es un octógono regular. */ plaza: 57, raya: { largo: 34, hueco: 15, ancho: 6, margen: 14 } } as const;
const CESPED = '#22b14c';
/** De dentro afuera: el filo negro y el relieve. */
const BORDILLO = {
  rojo: ['#000', '#57060b', '#930b11', '#c40f18', '#c40f18', '#930b11', '#71090e'],
  blanco: ['#000', '#6e6e6e', '#b9b9b9', '#ffffff', '#ffffff', '#b9b9b9', '#8e8e8e'],
} as const;
const RELIEVE = [0, 0.1, 0.3, 0.5, 0.65, 0.85, 1] as const;

const rumbo = ([x0, y0]: Punto, [x1, y1]: Punto): Punto => [Math.sign(x1 - x0), Math.sign(y1 - y0)];

/** Los contornos del asfalto, cerrados y sin puntos de más. Recorriéndolos, el asfalto queda siempre a la derecha. */
export function contornos(carreteras: readonly Carretera[], plazas: readonly Punto[] = []): Punto[][] {
  const m = CARRETERA.asfalto;
  const cajas = carreteras.flatMap((c) => c.slice(1).map(([x, y], i) => {
    const [a, b] = c[i]!;
    return { x0: Math.min(a, x) - m, x1: Math.max(a, x) + m, y0: Math.min(b, y) - m, y1: Math.max(b, y) + m };
  }));
  const cortes = (v: number[]): number[] => [...new Set(v)].sort((a, b) => a - b);
  const [xs, ys] = [cortes(cajas.flatMap((c) => [c.x0, c.x1])), cortes(cajas.flatMap((c) => [c.y0, c.y1]))];
  const dentro = (i: number, j: number): boolean => cajas.some((c) => c.x0 <= xs[i]! && c.x1 >= xs[i + 1]! && c.y0 <= ys[j]! && c.y1 >= ys[j + 1]!);

  /** Cada lado del contorno, por donde empieza. */
  const lados = new Map<string, readonly [Punto, Punto]>();
  const lado = (a: Punto, b: Punto): void => void lados.set(a.join(), [a, b]);
  for (let i = 0; i + 1 < xs.length; i++) for (let j = 0; j + 1 < ys.length; j++) {
    if (!dentro(i, j)) continue;
    const [x0, x1, y0, y1] = [xs[i]!, xs[i + 1]!, ys[j]!, ys[j + 1]!];
    if (!dentro(i, j - 1)) lado([x0, y0], [x1, y0]);
    if (!dentro(i + 1, j)) lado([x1, y0], [x1, y1]);
    if (!dentro(i, j + 1)) lado([x1, y1], [x0, y1]);
    if (!dentro(i - 1, j)) lado([x0, y1], [x0, y0]);
  }
  const vueltas: Punto[][] = [];
  while (lados.size) {
    const puntos: Punto[] = [];
    let sigue = lados.values().next().value;
    while (sigue) {
      lados.delete(sigue[0].join());
      puntos.push(sigue[0]);
      sigue = lados.get(sigue[1].join());
    }
    const n = puntos.length;
    vueltas.push(puntos.filter((p, i) => rumbo(puntos[(i + n - 1) % n]!, p).join() !== rumbo(p, puntos[(i + 1) % n]!).join()));
  }
  return plazas.reduce((v, centro) => v.map((puntos) => conPlaza(puntos, centro)), vueltas);
}

/** Cambia el final recto de la carretera que acaba en `centro` por un octógono. */
function conPlaza(puntos: readonly Punto[], [cx, cy]: Punto): Punto[] {
  const [m, c] = [CARRETERA.asfalto, CARRETERA.plaza];
  const n = puntos.length;
  const esquina = ([x, y]: Punto): boolean => Math.abs(x - cx) === m && Math.abs(y - cy) === m;
  const i = puntos.findIndex((p, k) => esquina(p) && esquina(puntos[(k + 1) % n]!));
  if (i < 0) return [...puntos];
  const [[ax, ay], [bx, by]] = [puntos[i]!, puntos[(i + 1) % n]!];
  // `u`: hacia donde iba la carretera. `w`: hacia el lado por el que llega el contorno.
  const [ux, uy] = [(ax + bx - 2 * cx) / (2 * m), (ay + by - 2 * cy) / (2 * m)];
  const [wx, wy] = [(ax - bx) / (2 * m), (ay - by) / (2 * m)];
  const octogono = ([[m, -m - c], [m + c, -m], [m + c, m], [m, m + c], [-m, m + c], [-m - c, m], [-m - c, -m], [-m, -m - c]] as const)
    .map(([w, u]): Punto => [cx + wx * w + ux * u, cy + wy * w + uy * u]);
  const resto = Array.from({ length: n - 2 }, (_, k) => puntos[(i + 2 + k) % n]!);
  return [...octogono, ...resto];
}

/** Los tramos rectos, partidos donde se cruzan con otra carretera: las rayas dejan libre cada cruce. */
function rectas(carreteras: readonly Carretera[]): (readonly [Punto, Punto])[] {
  const puntos = carreteras.flat();
  return carreteras.flatMap((c) => c.slice(1).flatMap((hasta, i) => {
    const desde = c[i]!;
    const lejos = ([x, y]: Punto): number => Math.abs(x - desde[0]) + Math.abs(y - desde[1]);
    const medio = puntos.filter((p) => rumbo(desde, p).join() === rumbo(desde, hasta).join() && lejos(p) < lejos(hasta));
    const todos = [desde, ...medio.sort((a, b) => lejos(a) - lejos(b)), hasta];
    return todos.slice(1).map((p, k) => [todos[k]!, p] as const).filter(([a, b]) => a.join() !== b.join());
  }));
}

/** Gris cálido con grano, piedrecitas y manchas muy suaves. Cubre todo el lienzo repitiendo un cuadro. */
function asfalto(ctx: Ctx): void {
  const L = 256;
  const { width, height } = ctx.canvas;
  const cuadro = ctx.createImageData(L, L);
  const { data } = cuadro;
  const onda = (v: number, veces: number): number => Math.sin((2 * Math.PI * v * veces) / L);
  for (let y = 0; y < L; y++) for (let x = 0; x < L; x++) {
    const i = 4 * (y * L + x);
    const mancha = 0.5 + 0.25 * (onda(x + 40 * onda(y, 1), 2) + onda(y + 30 * onda(x, 2), 3));
    const grano = (azar(x * 7.13 + y * 131.7) - 0.5) * 7 + (azar(x * 3.7) - 0.5) * 3;
    data[i] = 183 + 3 * mancha + grano;
    data[i + 1] = 173 + 9 * mancha + grano;
    data[i + 2] = 164 + 6 * mancha + grano;
    data[i + 3] = 255;
  }
  ctx.putImageData(cuadro, 0, 0);
  for (let i = 0; i < 46; i++) {
    ctx.fillStyle = `rgba(150, 136, 138, ${0.3 + 0.35 * azar(i + 30)})`;
    ctx.beginPath();
    ctx.ellipse(6 + azar(i + 900) * (L - 12), 6 + azar(i + 960) * (L - 12), 1.2 + 1.4 * azar(i + 60), 0.9 + 0.8 * azar(i + 90), azar(i) * 3, 0, 2 * Math.PI);
    ctx.fill();
  }
  for (let x = 0; x < width; x += L) for (let y = 0; y < height; y += L) if (x || y) ctx.drawImage(ctx.canvas, 0, 0, L, L, x, y, L, L);
}

/** El bordillo de un contorno, a franjas rojas y blancas. La misma franja dobla cada esquina. Los lados pueden ir en cualquier dirección. */
function bordillo(ctx: Ctx, puntos: readonly Punto[]): void {
  const n = puntos.length;
  const ancho = CARRETERA.total - CARRETERA.asfalto;
  const de = (i: number): Punto => puntos[(i + n) % n]!;
  const medida = (i: number): number => Math.hypot(de(i + 1)[0] - de(i)[0], de(i + 1)[1] - de(i)[1]);
  /** Hacia dónde va el lado que empieza en el punto `i`, y hacia fuera del asfalto desde él. */
  const hacia = (i: number): Punto => [(de(i + 1)[0] - de(i)[0]) / medida(i), (de(i + 1)[1] - de(i)[1]) / medida(i)];
  const fuera = (i: number): Punto => {
    const [dx, dy] = hacia(i);
    return [dy, -dx];
  };
  /** Donde se juntan, a `d` px del asfalto, los dos lados de un punto. */
  const esquina = (i: number, d: number): Punto => {
    const [[x, y], [ax, ay], [bx, by]] = [de(i), fuera(i - 1), fuera(i)];
    const k = d / (1 + ax * bx + ay * by);
    return [x + (ax + bx) * k, y + (ay + by) * k];
  };
  const trazar = (puntos: readonly Punto[]): void => {
    ctx.beginPath();
    for (const [x, y] of puntos) ctx.lineTo(x, y);
    ctx.closePath();
  };
  let roja = true;
  for (let i = 0; i < n; i++) {
    const [a, b, f] = [de(i), de(i + 1), fuera(i)];
    const [dx, dy] = hacia(i);
    const largo = medida(i);
    let franjas = Math.max(1, Math.round(largo / CARRETERA.franja));
    // La última tiene que acabar del color con el que empezó la primera.
    if (i === n - 1 && (franjas % 2 === 1) !== roja) franjas += franjas > 1 && largo / CARRETERA.franja < franjas ? -1 : 1;
    ctx.save();
    // Empieza un poco antes, sobre el lado anterior: si no, el césped asomaría por la costura de la esquina.
    const [e0, e1] = [esquina(i, ancho), esquina(i + 1, ancho)];
    trazar([[a[0] - dx, a[1] - dy], b, e1, [e0[0] - dx, e0[1] - dy]]);
    ctx.clip();
    for (let k = 0; k < franjas; k++) {
      const pintura = ctx.createLinearGradient(a[0], a[1], a[0] + f[0] * ancho, a[1] + f[1] * ancho);
      BORDILLO[roja ? 'rojo' : 'blanco'].forEach((color, c) => pintura.addColorStop(RELIEVE[c]!, color));
      // El filo es un corte, no un degradado.
      pintura.addColorStop(0.1, BORDILLO[roja ? 'rojo' : 'blanco'][1]);
      ctx.fillStyle = pintura;
      // La primera y la última llegan hasta el final de su esquina.
      const [s0, s1] = [k ? (k * largo) / franjas : -ancho, k < franjas - 1 ? ((k + 1) * largo) / franjas : largo + ancho];
      const punto = (s: number, d: number): Punto => [a[0] + dx * s + f[0] * d, a[1] + dy * s + f[1] * d];
      trazar([punto(s0, 0), punto(s1, 0), punto(s1, ancho), punto(s0, ancho)]);
      ctx.fill();
      if (k < franjas - 1) roja = !roja;
    }
    ctx.restore();
    ctx.fillStyle = '#000';
    trazar([a, b, esquina(i + 1, 1), esquina(i, 1)]);
    ctx.fill();
  }
}

/** `plaza`: la recta acaba en una, y las rayas no entran en ella. */
function rayas(ctx: Ctx, [a, b]: readonly [Punto, Punto], plaza: boolean): void {
  const { largo, hueco, ancho, margen } = CARRETERA.raya;
  const [dx, dy] = rumbo(a, b);
  const sitio = Math.abs(b[0] - a[0]) + Math.abs(b[1] - a[1]) - 2 * margen - (plaza ? CARRETERA.asfalto + CARRETERA.plaza - margen : 0);
  const cuantas = Math.floor((sitio + hueco) / (largo + hueco));
  // Centradas: lo que sobra se reparte entre los dos extremos.
  const empieza = margen + (sitio - cuantas * (largo + hueco) + hueco) / 2;
  ctx.fillStyle = '#e1e1e1';
  for (let i = 0; i < cuantas; i++) {
    const s = empieza + i * (largo + hueco) + largo / 2;
    const [w, h] = dx ? [largo, ancho] : [ancho, largo];
    ctx.fillRect(a[0] + dx * s - w / 2, a[1] + dy * s - h / 2, w, h);
  }
}

/** Llena el lienzo, que mide lo que el mapa y no lleva ninguna transformación: césped y carreteras. */
export function pintarCarreteras(ctx: Ctx, carreteras: readonly Carretera[], plazas: readonly Punto[]): void {
  asfalto(ctx);
  const vueltas = contornos(carreteras, plazas);
  // El césped tapa todo lo que no es carretera.
  ctx.beginPath();
  ctx.rect(-100, -100, ctx.canvas.width + 200, ctx.canvas.height + 200);
  for (const puntos of vueltas) {
    puntos.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
  }
  ctx.fillStyle = CESPED;
  ctx.fill('evenodd');
  for (const recta of rectas(carreteras)) rayas(ctx, recta, plazas.some((p) => p.join() === recta[1].join()));
  for (const puntos of vueltas) bordillo(ctx, puntos);
}
