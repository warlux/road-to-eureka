// Propuesta 1, «Rumbo a EUREKA»: la carretera va hacia el túnel, al atardecer, y el título es el propio túnel.
import { anchoTexto, AUTOR, azar, escribir, OPCIONES, pintarFilas, pixelar, rotular, sigue, VERSION, type Caja, type Ctx, type Escena, type EstadoMenu } from './comun.ts';

const CIELO: readonly (readonly [number, string])[] = [[0, '#1b1147'], [20, '#2f1a66'], [38, '#54207a'], [54, '#8a2a80'], [68, '#c63d75'], [80, '#ee6352'], [90, '#ff8f45'], [98, '#ffc35a']];
const HORIZONTE = 106;
const OJO = HORIZONTE - 7;

export class Carretera implements Escena {
  readonly nombre = 'Rumbo a EUREKA';
  readonly idea = 'El título es el túnel, y vas hacia él';
  readonly #canvas: HTMLCanvasElement;
  readonly #ctx: Ctx;
  #zonas: Caja[] = [];
  #pos = 0;
  #x = 0;
  readonly #saca = OPCIONES.map(() => 0);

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
    const cx = Math.round(w / 2);
    const sale = m.sale === null ? 0 : Math.min(1, m.sale / 1.5);
    this.#pos += dt * (9 + 60 * sale * sale);
    this.#cielo(c, w, cx, t);
    this.#suelo(c, w, h, cx);
    this.#tunel(c, cx, t);
    this.#arboles(c, w, h, cx);
    // El carro va por el carril izquierdo y se mueve un poco al cambiar de opción. Al salir, se mete en el túnel.
    const giro = Math.sin(t * 1.1) * 3 + (m.elegida - 2) * 2;
    this.#x = sigue(this.#x, giro, dt, 5);
    const lejos = sale * sale;
    const k = 1.3 * (1 - 0.89 * lejos);
    const y = h - 14 - (h - 14 - HORIZONTE - 3) * (1 - (1 - lejos) ** 2);
    this.#carro(c, cx + (this.#x - 40) * (1 - lejos), y, k, t);
    this.#senales(c, w, h, s, m, dt);
    escribir(c, AUTOR, 7, 7, 1, '#ffffff');
    escribir(c, VERSION, 7, 19, 1, '#ffb84d');
    if (m.sale !== null && m.sale > 1.2) {
      c.fillStyle = `rgba(0, 0, 0, ${Math.min(1, (m.sale - 1.2) * 4)})`;
      c.fillRect(0, 0, w, h);
    }
  }

  #cielo(c: Ctx, w: number, cx: number, t: number): void {
    CIELO.forEach(([y, color], i) => {
      c.fillStyle = color;
      c.fillRect(0, y, w, (CIELO[i + 1]?.[0] ?? HORIZONTE + 2) - y);
      // Entre franja y franja, una fila a cuadros.
      if (i) for (let x = i % 2; x < w; x += 2) c.fillRect(x, y - 1, 1, 1), c.fillRect(x + 1, y - 2, x % 4 ? 0 : 1, 1);
    });
    for (let i = 0; i < 50; i++) {
      const brillo = Math.sin(t * 2 + i * 1.7);
      if (brillo < -0.2) continue;
      c.fillStyle = brillo > 0.7 ? '#ffffff' : '#a48be0';
      c.fillRect(Math.floor(azar(i) * w), Math.floor(azar(i + 99) * 44), 1, 1);
    }
    c.fillStyle = '#ffe98a';
    disco(c, cx - 158, 88, 27);
    c.fillStyle = '#fff7cf';
    disco(c, cx - 158, 88, 21);
    for (const [color, alto, paso, seno] of [['#8a2f78', 24, 0.021, 1.3], ['#5a2468', 15, 0.043, 4.1]] as const) {
      c.fillStyle = color;
      for (let x = 0; x < w; x++) {
        const a = Math.round(alto * (0.55 + 0.3 * Math.sin((x - cx) * paso + seno) + 0.15 * Math.sin((x - cx) * paso * 2.7)));
        c.fillRect(x, HORIZONTE - a, 1, a + 2);
      }
    }
  }

  #suelo(c: Ctx, w: number, h: number, cx: number): void {
    for (let y = HORIZONTE; y < h; y++) {
      const d = 640 / (y - OJO);
      const par = Math.floor((d + this.#pos) / 3) % 2 === 0;
      const medio = 22 + ((y - HORIZONTE) / (225 - HORIZONTE)) * 150;
      const bordillo = medio * 0.09;
      c.fillStyle = par ? '#2ea63f' : '#25933a';
      c.fillRect(0, y, w, 1);
      c.fillStyle = par ? '#e3242b' : '#ffffff';
      c.fillRect(Math.round(cx - medio - bordillo), y, Math.round(2 * (medio + bordillo)), 1);
      c.fillStyle = par ? '#5b5468' : '#554e62';
      c.fillRect(Math.round(cx - medio), y, Math.round(2 * medio), 1);
      if (Math.floor((d + this.#pos) / 1.5) % 4 < 2) {
        c.fillStyle = '#f6f0d8';
        c.fillRect(Math.round(cx - medio * 0.02), y, Math.max(1, Math.round(medio * 0.04)), 1);
      }
    }
  }

  /** La fachada: la montaña, la boca y el rótulo, que es el título. */
  #tunel(c: Ctx, cx: number, t: number): void {
    for (let x = -150; x <= 150; x++) {
      const a = Math.round(62 * Math.cos((x / 150) * (Math.PI / 2)) ** 0.8 + 3 * Math.sin(x * 0.4) + 2 * Math.sin(x * 0.17));
      c.fillStyle = '#1d5c36';
      c.fillRect(cx + x, HORIZONTE - a, 1, a + 1);
      c.fillStyle = '#2b7a45';
      c.fillRect(cx + x, HORIZONTE - a, 1, 3);
    }
    c.fillStyle = '#120d12';
    c.fillRect(cx - 40, 82, 80, HORIZONTE - 82 + 1);
    c.fillStyle = '#d29a78';
    for (const x of [cx - 46, cx + 40]) c.fillRect(x, 82, 6, HORIZONTE - 82 + 1);
    // Luces del fondo, que llaman.
    c.fillStyle = '#ffd866';
    for (const k of [0.25, 0.5, 0.78]) for (const l of [-1, 1]) c.fillRect(Math.round(cx + l * 34 * k), Math.round(HORIZONTE - 20 * k), 2, 1);
    const U = 4;
    const [aw, ah] = [anchoTexto('EUREKA') * U + 34, 44];
    const [x, y] = [cx - Math.round(aw / 2), 42];
    c.fillStyle = '#120a08';
    c.fillRect(x - 2, y - 2, aw + 4, ah + 4);
    c.fillStyle = '#b97a57';
    c.fillRect(x, y, aw, ah);
    c.fillStyle = '#d9a583';
    c.fillRect(x, y, aw, 3);
    c.fillStyle = '#8f5a3d';
    c.fillRect(x, y + ah - 3, aw, 3);
    // Bombillas que corren alrededor, como en una feria.
    const n = 34;
    for (let i = 0; i < n; i++) {
      const p = (i / n) * 2 * (aw + ah - 8);
      const [bx, by] = p < aw - 4 ? [p, 0] : p < aw + ah - 8 ? [aw - 4, p - aw + 4] : p < 2 * aw + ah - 12 ? [2 * aw + ah - 12 - p, ah - 4] : [0, 2 * (aw + ah - 8) - p];
      c.fillStyle = (i + Math.floor(t * 7)) % 3 === 0 ? '#fffbe0' : '#e8952e';
      c.fillRect(Math.round(x + 1 + bx), Math.round(y + 1 + by), 2, 2);
    }
    rotular(c, 'EUREKA', cx - Math.round((anchoTexto('EUREKA') * U) / 2), y + 8, U, { color: '#ffe14d', borde: '#3b1d10', canto: '#c2571a', fondo: 2 });
    rotular(c, 'ROAD TO', cx - Math.round((anchoTexto('ROAD TO') * U) / 2), 7, U, { color: '#ffffff', borde: '#160c33', canto: '#7a6bd0', fondo: 2 });
  }

  #arboles(c: Ctx, w: number, h: number, cx: number): void {
    const FONDO = 90;
    const lista = Array.from({ length: 16 }, (_, i) => ({ i, d: FONDO - ((this.#pos * 0.9 + i * (FONDO / 16)) % FONDO) + 3.5 })).sort((a, b) => b.d - a.d);
    for (const { i, d } of lista) {
      const y = OJO + 640 / d;
      if (y < HORIZONTE + 2 || y > h + 60) continue;
      const k = (y - OJO) / 120;
      const medio = 22 + ((y - HORIZONTE) / (225 - HORIZONTE)) * 150;
      const x = cx + (i % 2 ? 1 : -1) * medio * (1.45 + 0.9 * azar(i));
      if (x < -60 || x > w + 60) continue;
      c.fillStyle = '#4a2c1c';
      c.fillRect(Math.round(x - 2.5 * k), Math.round(y - 12 * k), Math.max(1, Math.round(5 * k)), Math.round(12 * k));
      for (const [desde, ancho, color] of [[8, 22, '#0f5a35'], [22, 17, '#13693e'], [36, 11, '#187a48']] as const) {
        c.fillStyle = color;
        const alto = Math.round(24 * k);
        for (let j = 0; j < alto; j++) {
          const m2 = ancho * k * (1 - j / alto);
          c.fillRect(Math.round(x - m2), Math.round(y - desde * k - j), Math.max(1, Math.round(2 * m2)), 1);
        }
      }
    }
  }

  /** Por detrás. `y`: donde apoya. */
  #carro(c: Ctx, x: number, y: number, k: number, t: number): void {
    const bota = k > 0.9 ? Math.round(Math.sin(t * 23) * 0.6) : 0;
    const r = (rx: number, ry: number, rw: number, rh: number, color: string): void => {
      c.fillStyle = color;
      c.fillRect(Math.round(x + rx * k), Math.round(y + (ry + bota) * k), Math.max(1, Math.round(rw * k)), Math.max(1, Math.round(rh * k)));
    };
    c.fillStyle = 'rgba(0, 0, 0, 0.4)';
    c.fillRect(Math.round(x - 33 * k), Math.round(y - 1), Math.round(66 * k), Math.max(1, Math.round(4 * k)));
    for (const l of [-30, 19]) r(l, -11, 11, 12, '#0b0b0b');
    r(-15, -33, 30, 2, '#ff5a52');
    r(-18, -31, 36, 3, '#ed1c24');
    r(-20, -28, 40, 8, '#ed1c24');
    r(-16, -29, 32, 8, '#23304f');
    r(-13, -28, 9, 3, '#8fd0ff');
    r(-29, -20, 58, 4, '#ff4a42');
    r(-31, -17, 62, 12, '#ed1c24');
    r(-31, -8, 62, 4, '#a30d18');
    r(-27, -4, 54, 3, '#2a1015');
    for (const l of [-29, 17]) {
      r(l, -15, 12, 5, '#7a0510');
      r(l + 1, -14, 10, 3, '#ffd84a');
    }
    r(-9, -15, 18, 8, '#f4f1e6');
    if (k > 1.25) escribir(c, 'WLX', Math.round(x) - 8, Math.round(y - 14 * k + bota) + 1, 1, '#23304f');
    for (const l of [-20, 15]) r(l, -2, 5, 2, '#777');
  }

  /** El menú: un poste de señales de carretera. */
  #senales(c: Ctx, w: number, h: number, s: number, m: EstadoMenu, dt: number): void {
    const [ancho, alto, paso] = [112, 18, 22];
    const x = Math.min(w - ancho - 18, Math.round(w / 2 + w * 0.25));
    const y = h - 10 - 5 * paso;
    c.fillStyle = '#2c2838';
    c.fillRect(x + ancho / 2 - 4, y - 8, 8, h);
    c.fillStyle = '#8c879c';
    c.fillRect(x + ancho / 2 - 3, y - 9, 3, h);
    this.#zonas = [];
    if (m.panel) {
      const p = { x: Math.round(w / 2 - 105), y: 88, w: 210, h: m.panel === 'opciones' ? 84 : 104 };
      c.fillStyle = 'rgba(10, 6, 30, 0.55)';
      c.fillRect(0, 0, w, h);
      placa(c, p.x, p.y, p.w, p.h, '#1457c8', '#ffffff');
      return pintarFilas(c, m, { x: p.x + 16, y: p.y + 10, w: p.w - 32, h: p.h }, 1, { titulo: '#ffffff', texto: '#cfe0ff', apagado: '#0d3f96', elegido: '#ffe14d' });
    }
    OPCIONES.forEach((o, i) => {
      const es = i === m.elegida;
      this.#saca[i] = sigue(this.#saca[i]!, es ? 1 : 0, dt, 14);
      const sx = Math.round(x - 14 * this.#saca[i]!);
      const sy = y + i * paso;
      flecha(c, sx - 1, sy - 1, ancho + 2, alto + 2, '#0b0b16');
      flecha(c, sx, sy, ancho, alto, '#ffffff');
      flecha(c, sx + 2, sy + 1, ancho - 3, alto - 2, es ? '#ffd21f' : i === 0 ? '#1f9d4a' : '#1457c8');
      escribir(c, o, sx + 17, sy + 6, 1, es ? '#1a1208' : '#ffffff');
      this.#zonas.push({ x: sx * s, y: sy * s, w: ancho * s, h: alto * s });
    });
  }
}

function disco(c: Ctx, x: number, y: number, r: number): void {
  for (let j = -r; j <= r; j++) {
    const m = Math.round(Math.sqrt(r * r - j * j));
    c.fillRect(x - m, y + j, 2 * m, 1);
  }
}

function placa(c: Ctx, x: number, y: number, w: number, h: number, color: string, filo: string): void {
  c.fillStyle = '#0b0b16';
  c.fillRect(x - 1, y + 1, w + 2, h - 2);
  c.fillRect(x + 1, y - 1, w - 2, h + 2);
  c.fillStyle = filo;
  c.fillRect(x + 1, y, w - 2, h);
  c.fillRect(x, y + 1, w, h - 2);
  c.fillStyle = color;
  c.fillRect(x + 2, y + 2, w - 4, h - 4);
}

/** Tabla acabada en punta, que señala hacia la carretera. */
function flecha(c: Ctx, x: number, y: number, w: number, h: number, color: string): void {
  c.fillStyle = color;
  for (let j = 0; j < h; j++) {
    const m = Math.round(Math.abs(j - (h - 1) / 2));
    c.fillRect(x + m, y + j, w - m, 1);
  }
}
