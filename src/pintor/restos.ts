// Lo que queda en el suelo de lo que ha hecho daño (plan, T5.7). No depende de Phaser.
//
// Un resto es suelo: va plano, sin el contorno oscuro que llevan los objetos vivos, con colores apagados y pegado al centro de la
// pista. Medidas en px de mundo, con el origen en la esquina de la casilla.
import { siguienteAzar } from '../nucleo/azar.ts';
import { PISTA } from '../nucleo/constantes.ts';
import type { Tablero } from '../nucleo/pistas.ts';
import type { Destino } from './pintor.ts';

export type Resto = 'agujeros' | 'tocones' | 'quemadura' | 'bombaRota' | 'cascotes' | 'escombros' | 'cadena' | 'peajeRoto' | 'jirones' | 'chatarra';
export const RESTOS: readonly Resto[] = ['agujeros', 'tocones', 'quemadura', 'bombaRota', 'cascotes', 'escombros', 'cadena', 'peajeRoto', 'jirones', 'chatarra'];

/** Aspectos distintos de un mismo resto: dos muros seguidos no caen igual. */
export const VARIANTES = 3;

type Ctx = CanvasRenderingContext2D;
type Punto = readonly [number, number];
/** Número al azar entre `a` y `b`, siempre el mismo para la misma variante. */
type Azar = (a: number, b: number) => number;

const C = PISTA / 2;

/** Base de cada púa del dibujo original: donde se clava en el suelo. */
export const BASE_PUAS: readonly Punto[] = [38, 46, 54, 62].flatMap((y, fila): Punto[] => {
  const dx = fila % 2;
  return [...[43, 57].map((x): Punto => [x - dx, y]), ...[36, 50, 64].map((x): Punto => [x - dx, y + 2])];
});

/** Trozo de `imagen` que hay que mover para que suba la cadena del peaje. */
export const CADENA = { x: 45, y: 10, w: 6, h: 55 } as const;

function elipse(ctx: Ctx, x: number, y: number, rx: number, ry: number, color: string, giro = 0): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, giro, 0, 2 * Math.PI);
  ctx.fill();
}

/** Mancha difusa de borde irregular. */
function mancha(ctx: Ctx, azar: Azar, r: number, rgb: string, fuerza: number, achatado = 1): void {
  const disco = (x: number, y: number, radio: number, alfa: number): void => {
    const g = ctx.createRadialGradient(x, y, 0, x, y, radio);
    for (const [donde, parte] of [[0, 1], [0.45, 0.85], [1, 0]] as const) g.addColorStop(donde, `rgba(${rgb}, ${alfa * parte})`);
    ctx.fillStyle = g;
    ctx.fillRect(x - radio, y - radio, 2 * radio, 2 * radio);
  };
  ctx.save();
  ctx.translate(C, C);
  ctx.scale(1, achatado);
  disco(0, 0, r * 0.8, fuerza);
  for (let i = 0; i < 9; i++) {
    const a = ((i + azar(-0.35, 0.35)) / 9) * 2 * Math.PI;
    const d = r * azar(0.45, 0.68);
    disco(Math.cos(a) * d, Math.sin(a) * d, r * azar(0.24, 0.42), fuerza * 0.6);
  }
  ctx.restore();
}

/** Un trozo tumbado, con un poco de canto. */
function trozo(ctx: Ctx, x: number, y: number, giro: number, puntos: readonly Punto[], color: string, canto: string): void {
  for (const [dy, c] of [[1.1, canto], [0, color]] as const) {
    ctx.save();
    ctx.translate(x, y + dy);
    ctx.rotate(giro);
    ctx.fillStyle = c;
    ctx.beginPath();
    for (const [px, py] of puntos) ctx.lineTo(px, py);
    ctx.fill();
    ctx.restore();
  }
}

const LADRILLO = { claros: ['#a8483c', '#96392f', '#b45a49', '#8a3a33'], canto: '#57201b' } as const;

/** Ladrillo entero o partido, de `w` × `h`. */
function ladrillo(azar: Azar, w: number, h: number): Punto[] {
  const roto = azar(0, 1) < 0.6;
  const [a, b] = [w / 2, h / 2];
  return roto ? [[-a, -b], [a * azar(0.1, 0.5), -b], [a * azar(0.5, 0.9), b], [-a, b]] : [[-a, -b], [a, -b], [a, b], [-a, b]];
}

/** Los ladrillos quedan sobre todo en los bordes: el centro se ve libre, porque por ahí se pasa. */
function cascotes(ctx: Ctx, azar: Azar, cuantos: number, ancho: number): void {
  mancha(ctx, azar, ancho * 0.62, '74, 34, 22', 0.4, 0.72);
  for (let i = 0; i < cuantos; i++) {
    const a = ((i + azar(-0.4, 0.4)) / cuantos) * 2 * Math.PI;
    const d = azar(0.5, 1);
    const [x, y] = [C + Math.cos(a) * d * ancho * 0.52, C + 1 + Math.sin(a) * d * ancho * 0.36];
    const color = LADRILLO.claros[i % LADRILLO.claros.length]!;
    trozo(ctx, x, y, azar(-0.9, 0.9), ladrillo(azar, azar(5, 7.5), azar(3, 3.8)), color, LADRILLO.canto);
  }
  for (let i = 0; i < cuantos * 1.6; i++) {
    const a = azar(0, 2 * Math.PI);
    const d = azar(0.15, 1.12);
    elipse(ctx, C + Math.cos(a) * d * ancho * 0.52, C + Math.sin(a) * d * ancho * 0.38, azar(0.5, 1.1), azar(0.4, 0.9), i % 3 ? '#7a342b' : '#5a2a22');
  }
}

function agujeros(ctx: Ctx): void {
  for (const [x, y] of BASE_PUAS) {
    elipse(ctx, x + 0.5, y, 2.1, 1.35, 'rgba(70, 38, 12, 0.35)'); // la tierra levantada
    elipse(ctx, x + 0.5, y, 1.35, 0.85, '#2c1608');
  }
}

/** Eslabones de la cadena, tumbada en el suelo entre los dos postes. */
function cadena(ctx: Ctx, azar: Azar, desde: number, hasta: number, opacidad = 1): void {
  ctx.save();
  ctx.globalAlpha = opacidad;
  const PASO = 2.3;
  const [amplitud, fase] = [azar(4.5, 6.5), azar(0, 6)];
  const curva = (y: number): Punto => {
    const t = (y - desde) / (hasta - desde);
    return [48 + Math.sin(fase + t * 7) * amplitud * Math.sin(Math.PI * t) ** 0.6, y];
  };
  for (let y = desde, n = 0; y < hasta; y += PASO, n++) {
    const [[x0, y0], [x1, y1]] = [curva(y), curva(y + PASO)];
    const giro = Math.atan2(y1 - y0, x1 - x0);
    ctx.fillStyle = 'rgba(30, 24, 10, 0.4)';
    ctx.fillRect(x0 - 0.6, y0 + 0.9, 2.4, 1.6);
    elipse(ctx, (x0 + x1) / 2, (y0 + y1) / 2, 1.7, n % 2 ? 0.7 : 1.2, n % 2 ? '#3a3a3a' : '#5e5e5e', giro);
  }
  ctx.restore();
}

/** Una oruga suelta: sus eslabones, en fila hasta donde se partió. */
function oruga(ctx: Ctx, azar: Azar, x: number, y: number, giro: number, eslabones: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(giro);
  let [px, py, vuelta] = [0, (-eslabones * 3.3) / 2, 0];
  for (let i = 0; i < eslabones; i++) {
    // Hacia el final se tuerce: se salió de sus ruedas.
    if (i > eslabones * 0.55) vuelta += azar(0.08, 0.3);
    px -= Math.sin(vuelta) * 3.3;
    py += Math.cos(vuelta) * 3.3;
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(vuelta);
    ctx.fillStyle = '#191d1a';
    ctx.fillRect(-3.9, -1.3, 7.8, 2.8);
    ctx.fillStyle = i % 2 ? '#3d463f' : '#333b35';
    ctx.fillRect(-3.3, -1, 6.6, 1.5);
    ctx.restore();
  }
  ctx.restore();
}

const CHAPA = { claros: ['#4c8259', '#3f7049', '#5a9066'], canto: '#1b3322' } as const;

/** Lo que mide la cadena del peaje con sus dos postes en el dibujo original, y dónde queda su centro cuando va de lado a lado. */
const BARRERA = { x: 44, y: 17, w: 8, h: 60, centro: { x: 50, y: 46 } } as const;

/** Lo que cruza el camino está dibujado para uno de este a oeste: en uno de norte a sur, se gira. */
function cruzando(ctx: Ctx, camino: Tablero | null, dibujar: () => void): void {
  ctx.save();
  if (camino === 'V') {
    ctx.translate(BARRERA.centro.x, BARRERA.centro.y);
    ctx.rotate(-Math.PI / 2);
    ctx.translate(-BARRERA.x - BARRERA.w / 2, -BARRERA.y - BARRERA.h / 2);
  }
  dibujar();
  ctx.restore();
}

const PINTAR: Readonly<Record<Resto, (ctx: Ctx, azar: Azar, camino: Tablero | null) => void>> = {
  agujeros,

  /** Cortadas a ras: los agujeros, y las púas por el suelo. */
  tocones(ctx, azar) {
    agujeros(ctx);
    for (let i = 0; i < 9; i++) {
      const a = ((i + azar(-0.4, 0.4)) / 9) * 2 * Math.PI;
      const d = azar(0.55, 1);
      const [x, y] = [C + Math.cos(a) * d * 21, C + Math.sin(a) * d * 16];
      trozo(ctx, x, y, azar(-1.4, 1.4), [[-2.6, 0], [2.2, -0.9], [2.6, 0.9]], '#8b4a52', '#45141b');
    }
  },

  quemadura(ctx, azar) {
    mancha(ctx, azar, 21, '30, 17, 8', 0.62);
    // El estallido salpica hacia fuera.
    ctx.fillStyle = 'rgba(30, 17, 8, 0.42)';
    for (let i = 0; i < 11; i++) {
      const a = ((i + azar(-0.35, 0.35)) / 11) * 2 * Math.PI;
      const [d0, d1, ancho] = [azar(9, 12), azar(16, 23), azar(0.05, 0.11)];
      ctx.beginPath();
      for (const [r, da] of [[d0, -ancho], [d1, 0], [d0, ancho]] as const) ctx.lineTo(C + Math.cos(a + da) * r, C + Math.sin(a + da) * r);
      ctx.fill();
    }
    mancha(ctx, azar, 8, '96, 82, 66', 0.4); // ceniza
    for (let i = 0; i < 5; i++) {
      const a = azar(0, 2 * Math.PI);
      const d = azar(9, 19);
      trozo(ctx, C + Math.cos(a) * d, C + Math.sin(a) * d, azar(0, 3), [[-1.6, -0.9], [1.5, -0.6], [0.6, 1.2]], '#4a4650', '#1c1a20');
    }
  },

  /** Abierta en dos, con la pólvora fuera. */
  bombaRota(ctx, azar) {
    mancha(ctx, azar, 11, '40, 32, 26', 0.5, 0.6);
    for (const [x, y, giro] of [[C - 6.5, C + 1, azar(-0.6, -0.2)], [C + 6, C - 1.5, azar(2.6, 3.1)]] as const) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(giro);
      for (const [r, dy, color] of [[4.9, 1, '#211f29'], [4.9, 0, '#55525f'], [3.1, -0.2, '#2f2c37']] as const) {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(0, dy, r, Math.PI / 2, 1.5 * Math.PI);
        ctx.fill();
      }
      ctx.restore();
    }
    for (let i = 0; i < 16; i++) elipse(ctx, C + azar(-9, 9), C + azar(-4, 6), azar(0.4, 0.8), azar(0.4, 0.7), '#2a231d');
  },

  cascotes: (ctx, azar) => cascotes(ctx, azar, 9, 38),
  escombros: (ctx, azar) => {
    cascotes(ctx, azar, 17, 44);
    // Alguno cayó con su vecino pegado.
    for (const s of [-1, 1]) {
      const [x, y, giro] = [C + s * azar(13, 17), C + s * azar(5, 9), azar(-0.5, 0.5)];
      for (const [dx, dy, w] of [[-1.6, -2, 7], [1.4, 2, 7]] as const) {
        const [px, py] = [x + dx * Math.cos(giro) - dy * Math.sin(giro), y + dx * Math.sin(giro) + dy * Math.cos(giro)];
        trozo(ctx, px, py, giro, [[-w / 2, -1.7], [w / 2, -1.7], [w / 2, 1.7], [-w / 2, 1.7]], LADRILLO.claros[s > 0 ? 2 : 0]!, LADRILLO.canto);
      }
    }
  },

  /** Pagado: la cadena está en el suelo, y se pasa por encima. */
  cadena: (ctx, azar, camino) => cruzando(ctx, camino, () => cadena(ctx, azar, 33, 63)),

  peajeRoto(ctx, azar, camino) {
    cruzando(ctx, camino, () => {
      cadena(ctx, azar, 41, 50, 0.9);
      cadena(ctx, azar, 55, 62, 0.9);
    });
    // Los bloques de los lados, hechos añicos en su sitio.
    for (const [bx, by] of [[19, 31], [78, 31], [19, 67], [78, 67]] as const) {
      elipse(ctx, bx, by, 7, 4.5, 'rgba(24, 22, 40, 0.35)');
      for (let i = 0; i < 4; i++) trozo(ctx, bx + azar(-5, 5), by + azar(-3, 3), azar(-1, 1), [[-2.4, -1.5], [1.8, -1.9], [2.4, 1.3], [-1.6, 1.7]], i % 2 ? '#4b5288' : '#3b417a', '#1a1c3a');
    }
    cruzando(ctx, camino, () => {
      for (const y of [36, 65]) trozo(ctx, 48 + azar(-3, 3), y, azar(-1.3, 1.3), [[-3.6, -1.4], [3, -1.4], [3.6, 0], [3, 1.4], [-3.6, 1.4]], '#7b7b74', '#33332c');
    });
  },

  /** Un jefe vencido: su sitio quemado, las orugas fuera, el casco reventado y el cañón doblado. */
  chatarra(ctx, azar) {
    mancha(ctx, azar, 29, '26, 17, 10', 0.72);
    oruga(ctx, azar, C - azar(15, 17), C + azar(-3, 1), azar(-0.3, -0.1), 8);
    oruga(ctx, azar, C + azar(14, 16), C + azar(1, 5), azar(0.15, 0.4), 6);
    // El casco, en tres planchas separadas.
    const plancha = (x: number, y: number, giro: number, puntos: readonly Punto[], i: number): void => trozo(ctx, C + x, C + y, giro, puntos, CHAPA.claros[i % CHAPA.claros.length]!, CHAPA.canto);
    plancha(azar(-6, -4), azar(7, 9), azar(-0.35, 0), [[-7, -5.5], [5, -6], [7.5, -1], [4, 5], [-6, 5.5]], 0);
    plancha(azar(5, 7), azar(6, 8), azar(0.2, 0.6), [[-3.5, -4.5], [3.5, -5], [5, 3], [-1, 5]], 1);
    plancha(azar(3, 6), azar(-13, -10), azar(-0.8, -0.3), [[-6, -2.5], [4.5, -3.5], [6, 2], [-4.5, 3.5]], 2);
    // La torreta, volcada, con su escotilla abierta.
    const [tx, ty] = [C + azar(-3, -1), C + azar(-4, -2)];
    for (const [r, dy, color] of [[7.6, 1.2, CHAPA.canto], [7.6, 0, '#47794f'], [5.4, 0, '#3a6743'], [3, 0.4, '#101510']] as const) elipse(ctx, tx, ty + dy, r, r * 0.94, color);
    // El cañón, doblado por la mitad.
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const [cx, cy, dobla] = [tx - 4, ty - 6, azar(0.9, 1.4)];
    for (const [ancho, color, baja] of [[4.6, '#1b2a20', 0.9], [3.4, '#5b6b60', 0], [1.1, '#8b9a8f', -0.6]] as const) {
      ctx.strokeStyle = color;
      ctx.lineWidth = ancho;
      ctx.beginPath();
      ctx.moveTo(cx, cy + baja);
      ctx.lineTo(cx - 4, cy - 7 + baja);
      ctx.lineTo(cx - 4 - 9 * Math.sin(dobla), cy - 7 - 9 * Math.cos(dobla) + baja);
      ctx.stroke();
    }
    // Tuercas, una rueda y ceniza.
    for (let i = 0; i < 9; i++) {
      const a = ((i + azar(-0.4, 0.4)) / 9) * 2 * Math.PI;
      const d = azar(17, 25);
      trozo(ctx, C + Math.cos(a) * d, C + Math.sin(a) * d * 0.9, azar(0, 3), [[-1.7, -1], [1.5, -0.9], [1.1, 1.2], [-1.2, 1]], i % 3 ? '#59655c' : CHAPA.claros[1], '#1c231e');
    }
    const [rx, ry] = [C + azar(8, 12), C + azar(-5, -2)];
    for (const [r, color] of [[3.6, '#161a17'], [2.5, '#4a554d'], [1, '#161a17']] as const) elipse(ctx, rx, ry, r, r * 0.92, color);
  },

  /** El ladrón se ha ido: su sombra morada y unos hilos del manto. */
  jirones(ctx, azar) {
    mancha(ctx, azar, 19, '122, 0, 138', 0.8, 0.85);
    ctx.lineCap = 'round';
    for (let i = 0; i < 6; i++) {
      const a = ((i + azar(-0.3, 0.3)) / 6) * 2 * Math.PI;
      const d = azar(9, 15);
      const [x, y, giro] = [C + Math.cos(a) * d, C + Math.sin(a) * d * 0.85, azar(-1.5, 1.5)];
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(giro);
      ctx.fillStyle = i % 2 ? '#c424b8' : '#8a1486';
      ctx.beginPath();
      ctx.moveTo(-4, 0);
      ctx.quadraticCurveTo(-1, -2.6, 4.2, -0.8);
      ctx.quadraticCurveTo(0.6, -0.4, -4, 0);
      ctx.fill();
      ctx.restore();
    }
  },
};

/** Pinta un resto en la casilla `d`. `camino`: el eje de su pista, que cambia el del peaje. */
export function pintarResto(ctx: Ctx, resto: Resto, variante: number, d: Destino, camino: Tablero | null = null): void {
  const serie = { azar: 97 * (variante % VARIANTES) + 7 * RESTOS.indexOf(resto) + 1 };
  ctx.save();
  ctx.translate(d.x, d.y);
  ctx.scale(d.lado / PISTA, d.lado / PISTA);
  PINTAR[resto](ctx, (a, b) => a + siguienteAzar(serie) * (b - a), camino);
  ctx.restore();
}

/**
 * Las púas, asomando `alto`: 0 están bajo el suelo y 1, como en el dibujo original. Cada una sale por su agujero. `lienzo` mide
 * `escala` px por px de mundo.
 */
export function pintarPuas(ctx: Ctx, imagen: CanvasImageSource, alto: number, escala: number): void {
  ctx.imageSmoothingEnabled = false;
  const LARGO = 5;
  for (const [x, y] of BASE_PUAS) {
    const h = Math.min(LARGO, LARGO * alto);
    if (h > 0) ctx.drawImage(imagen, x - 2, y - LARGO + 1, 5, h, (x - 2) * escala, (y + 1 - LARGO * alto) * escala, 5 * escala, (alto > 1 ? LARGO * alto : h) * escala);
  }
}

/** El peaje, con la cadena levantada en `alto`, de 0 a 1. Sube desde el poste de abajo. */
export function pintarPeaje(ctx: Ctx, cerrado: CanvasImageSource, pagado: CanvasImageSource, alto: number, escala: number): void {
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(pagado, 0, 0, PISTA * escala, PISTA * escala);
  const { x, y, w, h } = CADENA;
  const sube = h * Math.min(1, Math.max(0, alto));
  if (sube > 0) ctx.drawImage(cerrado, x, y + h - sube, w, sube, x * escala, (y + h - sube) * escala, w * escala, sube * escala);
}

/**
 * El peaje de un camino de norte a sur, a partir del de uno de este a oeste: los bloques de los lados se quedan donde están, y la cadena con sus
 * postes se tumba para que cierre el paso. `ctx` mide lo mismo que `peaje`.
 */
export function tumbarPeaje(ctx: Ctx, peaje: HTMLImageElement | HTMLCanvasElement): void {
  const e = peaje.width / PISTA;
  const trozoDe = (x: number, y: number, w: number, h: number): void => ctx.drawImage(peaje, x * e, y * e, w * e, h * e, x, y, w, h);
  const { x, y, w, h } = BARRERA;
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.scale(e, e);
  trozoDe(0, 0, x, PISTA);
  trozoDe(x + w, 0, PISTA - x - w, PISTA);
  cruzando(ctx, 'V', () => trozoDe(x, y, w, h));
  ctx.restore();
}
