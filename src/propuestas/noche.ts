// Propuesta 3, «Luces largas»: de noche, a toda velocidad. Cada opción es un carril, y tus faros la encienden.
import { anchoTexto, AUTOR, puntos, azar, escribir, OPCIONES, pintarCarro, pintarFilas, pixelar, sigue, VERSION, type Caja, type Ctx, type Escena, type EstadoMenu } from './comun.ts';

/** El hilo de luz por dentro del tubo, seguido de punta a punta. */
function nucleo(c: Ctx, l: string, x: number, y: number, u: number, color: string): void {
  c.fillStyle = color;
  const g = puntos(l);
  const m = Math.floor(u / 2) - (u > 3 ? 1 : 0);
  const a = u - 2 * m;
  g.forEach((fila, j) => [...fila].forEach((p, k) => {
    if (p !== '#') return;
    c.fillRect(x + k * u + m, y + j * u + m, fila[k + 1] === '#' ? u : a, a);
    if (g[j + 1]?.[k] === '#') c.fillRect(x + k * u + m, y + j * u + m, a, u);
  }));
}

const VIA = 84;
const CARRIL = 24;

export class Noche implements Escena {
  readonly nombre = 'Luces largas';
  readonly idea = 'De noche y a toda velocidad: tus faros encienden la opción';
  readonly #canvas: HTMLCanvasElement;
  readonly #ctx: Ctx;
  #zonas: Caja[] = [];
  #pos = 0;
  #y = VIA + CARRIL / 2;
  #vy = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.#canvas = canvas;
    this.#ctx = canvas.getContext('2d')!;
  }

  zonas(): readonly Caja[] {
    return this.#zonas;
  }

  pintar(t: number, dt: number, m: EstadoMenu): void {
    const { w, h, s } = pixelar(this.#canvas, 225);
    const c = this.#ctx;
    const sale = m.sale ?? 0;
    this.#pos += dt * (190 + 900 * Math.min(1, sale) ** 2);
    const meta = VIA + (m.elegida + 0.5) * CARRIL;
    const antes = this.#y;
    this.#y = sigue(this.#y, meta, dt, 11);
    this.#vy = sigue(this.#vy, (this.#y - antes) / Math.max(dt, 0.001), dt, 14);
    const cx = 62 + (sale > 0.25 ? (sale - 0.25) ** 2 * 900 : -8 * Math.sin(Math.min(1, sale * 4) * Math.PI));

    this.#cielo(c, w, t);
    this.#titulo(c, w, t);
    const fin = VIA + 5 * CARRIL;
    c.fillStyle = '#1b1c33';
    c.fillRect(0, VIA, w, fin - VIA);
    c.fillStyle = '#0e1a1c';
    c.fillRect(0, fin, w, h - fin);
    for (const y of [VIA - 5, fin]) {
      for (let x = -((this.#pos * 1) % 36); x < w; x += 36) {
        c.fillStyle = '#a5162c';
        c.fillRect(Math.round(x), y, 18, 5);
        c.fillStyle = '#c9c6dd';
        c.fillRect(Math.round(x) + 18, y, 18, 5);
      }
    }
    for (let i = 1; i < 5; i++) {
      c.fillStyle = '#4b4d78';
      for (let x = -(this.#pos % 40); x < w; x += 40) c.fillRect(Math.round(x), VIA + i * CARRIL, 18, 1);
    }
    // Estelas de velocidad en el asfalto.
    c.fillStyle = '#292b4c';
    for (let i = 0; i < 22; i++) {
      const x = w - ((this.#pos * (1.1 + azar(i)) + azar(i + 30) * 2 * w) % (w * 1.4));
      c.fillRect(Math.round(x), VIA + 2 + Math.floor(azar(i + 60) * (5 * CARRIL - 4)), 14 + Math.round(20 * azar(i + 9)), 1);
    }

    const tx = Math.round(Math.max(132, w * 0.33));
    const opciones = (color: string): void => OPCIONES.forEach((o, i) => escribir(c, o, tx, VIA + i * CARRIL + 5, 2, color));
    opciones('#5c5f99');
    // Los faros: un haz por cada uno. Dentro de él, todo se enciende.
    const y = this.#y;
    const haz = (abre: number, largo: number): void => {
      c.beginPath();
      // Entre los dos haces también llega la luz.
      c.moveTo(cx + 17, y);
      c.lineTo(cx + 75, y - 7);
      c.lineTo(cx + 15 + largo, y - 7);
      c.lineTo(cx + 15 + largo, y + 7);
      c.lineTo(cx + 75, y + 7);
      c.closePath();
      for (const f of [-7, 7]) {
        c.moveTo(cx + 15, y + f);
        c.lineTo(cx + 15 + largo, y + f - abre + this.#vy * 0.12);
        c.lineTo(cx + 15 + largo, y + f + abre + this.#vy * 0.12);
        c.closePath();
      }
    };
    c.save();
    c.beginPath();
    c.rect(0, VIA, w, fin - VIA);
    c.clip();
    c.globalCompositeOperation = 'lighter';
    for (const [abre, largo, alfa] of [[17, 420, 0.1], [12, 330, 0.13], [7, 240, 0.16]] as const) {
      const g = c.createLinearGradient(cx + 15, 0, cx + 15 + largo, 0);
      g.addColorStop(0, `rgba(255, 236, 160, ${alfa * 2.4})`);
      g.addColorStop(1, 'rgba(255, 236, 160, 0)');
      c.fillStyle = g;
      haz(abre, largo);
      c.fill();
    }
    c.globalCompositeOperation = 'source-over';
    haz(16, 440);
    c.clip();
    opciones('#fff3b0');
    // Ojos de gato: solo brillan con luz.
    for (let i = 1; i < 5; i++) for (let x = 29 - (this.#pos % 40); x < w; x += 40) {
      c.fillStyle = '#ffffff';
      c.fillRect(Math.round(x), VIA + i * CARRIL - 1, 2, 2);
    }
    c.restore();
    const luz = m.elegida;
    c.fillStyle = '#ffd21f';
    escribir(c, '>', tx - 12 + Math.round(Math.sin(t * 8) * 1.5), VIA + luz * CARRIL + 5, 2, '#ffd21f');

    this.#carro(c, cx, y, t);
    this.#zonas = OPCIONES.map((_, i) => ({ x: 0, y: (VIA + i * CARRIL) * s, w: w * s, h: CARRIL * s }));
    escribir(c, AUTOR, 6, h - 10, 1, '#8f8fd0');
    escribir(c, VERSION, w - anchoTexto(VERSION) - 6, h - 10, 1, '#8f8fd0');
    if (m.panel) this.#panel(c, w, h, m);
    if (sale > 0.9) {
      c.fillStyle = `rgba(255, 247, 214, ${Math.min(1, (sale - 0.9) * 3)})`;
      c.fillRect(0, 0, w, h);
    }
  }

  #carro(c: Ctx, x: number, y: number, t: number): void {
    // Las luces de freno dejan su reflejo detrás.
    for (const [l, a] of [[26, 0.35], [14, 0.6]] as const) {
      c.fillStyle = `rgba(255, 40, 60, ${a})`;
      for (const f of [-8, 6]) c.fillRect(Math.round(x - 14 - l), Math.round(y + f), l, 2);
    }
    c.save();
    c.translate(Math.round(x), Math.round(y + Math.sin(t * 31) * 0.5));
    c.rotate(Math.PI / 2 + Math.max(-0.5, Math.min(0.5, this.#vy * 0.004)));
    pintarCarro(c, 2);
    c.restore();
    c.fillStyle = '#fffbe0';
    for (const f of [-8, 6]) c.fillRect(Math.round(x + 13), Math.round(y + f), 3, 3);
  }

  #cielo(c: Ctx, w: number, t: number): void {
    for (const [y, a, color] of [[0, 26, '#0a0a20'], [26, 20, '#101033'], [46, 16, '#1a1547'], [62, 12, '#2c1b5e'], [74, 6, '#4a2273']] as const) {
      c.fillStyle = color;
      c.fillRect(0, y, w, a);
    }
    for (let i = 0; i < 80; i++) {
      const b = Math.sin(t * 1.6 + i * 2.3);
      c.fillStyle = b > 0.6 ? '#ffffff' : '#6d6ab0';
      c.fillRect(Math.floor(azar(i + 200) * w), Math.floor(azar(i + 300) * 66), 1, 1);
    }
    c.fillStyle = '#f4f0ff';
    for (let j = -11; j <= 11; j++) {
      const m = Math.round(Math.sqrt(121 - j * j));
      c.fillRect(w - 58 - m, 22 + j, 2 * m, 1);
    }
    c.fillStyle = '#d5cdf2';
    for (const [x, y, a] of [[-6, -3, 4], [3, 3, 5], [2, -6, 2]] as const) c.fillRect(w - 58 + x, 22 + y, a, a - 1);
    // La ciudad, a lo lejos.
    for (const [prisa, color, ventana, alto] of [[0.03, '#17123a', '#6a5a2c', 26], [0.07, '#0c0a24', '#ffcf5a', 18]] as const) {
      const paso = 17;
      const corre = this.#pos * prisa;
      for (let i = Math.floor(corre / paso); (i * paso - corre) < w; i++) {
        const x = Math.round(i * paso - corre);
        const a = 6 + Math.round(azar(i * 3 + alto) * alto);
        const an = 11 + Math.round(azar(i + 5) * 6);
        c.fillStyle = color;
        c.fillRect(x, VIA - 5 - a, an, a);
        c.fillStyle = ventana;
        for (let v = 0; v < 7; v++) if (azar(i * 13 + v) > 0.5) c.fillRect(x + 2 + (v % 3) * 3, VIA - 5 - a + 3 + Math.floor(v / 3) * 4, 1, 2);
      }
    }
  }

  /** El título, en neón. Una letra parpadea, como en los de verdad. */
  #titulo(c: Ctx, w: number, t: number): void {
    const U = 5;
    const ancho = anchoTexto('EUREKA') * U;
    const a2 = anchoTexto('ROAD TO') * 3;
    const junto = w > a2 + ancho + 150;
    const x = Math.round((w - ancho - (junto ? a2 + 16 : 0)) / 2);
    const [ex, ey] = [x + (junto ? a2 + 16 : 0), 22];
    const [rx, ry] = junto ? [x, ey + 14] : [Math.round((w - a2) / 2), 2];
    const neon = (texto: string, nx: number, ny: number, u: number, halo: string, tubo: string, falla: number): void => {
      let cx = nx;
      [...texto].forEach((l, i) => {
        const apagada = i === falla && (Math.sin(t * 2.3) > 0.93 || Math.sin(t * 19) * Math.sin(t * 3.1) > 0.82);
        const an = l === ' ' ? 3 * u : (anchoTexto(l) + 1) * u;
        if (l !== ' ') {
          if (!apagada) {
            c.globalAlpha = 0.16;
            escribir(c, l, cx, ny, u, halo, u * 1.1);
            c.globalAlpha = 0.32;
            escribir(c, l, cx, ny, u, halo, u * 0.55);
            c.globalAlpha = 1;
          }
          escribir(c, l, cx, ny, u, apagada ? '#3b2a55' : halo);
          if (!apagada) nucleo(c, l, cx, ny, u, tubo);
        }
        cx += an;
      });
    };
    neon('ROAD TO', rx, ry, 3, '#22d3ff', '#e6fbff', -1);
    neon('EUREKA', ex, ey, U, '#ff2f8e', '#ffe3f0', 4);
  }

  #panel(c: Ctx, w: number, h: number, m: EstadoMenu): void {
    c.fillStyle = 'rgba(6, 5, 22, 0.75)';
    c.fillRect(0, 0, w, h);
    const [pw, ph] = [210, m.panel === 'opciones' ? 84 : 104];
    const [x, y] = [Math.round((w - pw) / 2), 82];
    for (const [g, color] of [[4, 'rgba(34, 211, 255, 0.18)'], [2, 'rgba(34, 211, 255, 0.4)'], [1, '#22d3ff']] as const) {
      c.fillStyle = color;
      c.fillRect(x - g, y - g, pw + 2 * g, ph + 2 * g);
    }
    c.fillStyle = '#0b0a22';
    c.fillRect(x, y, pw, ph);
    pintarFilas(c, m, { x: x + 16, y: y + 10, w: pw - 32, h: ph }, 1, { titulo: '#ff6fb0', texto: '#a9c9ff', apagado: '#26264f', elegido: '#ffe14d' });
  }
}
