// Propuesta 2, «El menú se conduce»: la portada es un trozo del juego, a plena luz, y el coche va hasta la opción que eliges.
import { IMAGENES_ITEMS } from '../juego/imagenesItems.ts';
import imagenCesped from '../juego/imagenes/cesped.png';
import imagenInicio from '../juego/imagenes/inicio.png';
import type { FormaPista, Lado } from '../nucleo/pistas.ts';
import { LOGO, pintarLucesLogo, pintarTechoLogo } from '../pintor/logo.ts';
import { pintarPista, uniforme } from '../pintor/pintor.ts';
import { anchoTexto, AUTOR, azar, escribir, OPCIONES, pintarCarro, pintarFilas, rotular, sigue, VERSION, type Caja, type Ctx, type Escena, type EstadoMenu } from './comun.ts';

const forma = (brazos: string): FormaPista => ({ tipo: 'pista', brazos: [...brazos] as Lado[], flechas: [] });
const imagen = (ruta: string): HTMLImageElement => Object.assign(new Image(), { src: ruta });

export class Mapa implements Escena {
  readonly nombre = 'El menú se conduce';
  readonly idea = 'La portada ya es el juego: llevas el coche hasta donde quieres ir';
  readonly #canvas: HTMLCanvasElement;
  readonly #ctx: Ctx;
  readonly #cesped = imagen(imagenCesped);
  readonly #iconos = [imagen(imagenInicio), imagen(IMAGENES_ITEMS.llanta), imagen(IMAGENES_ITEMS.diamante), imagen(IMAGENES_ITEMS.sierra), imagen(IMAGENES_ITEMS.llaveN)];
  readonly #moneda = imagen(IMAGENES_ITEMS.moneda);
  #zonas: Caja[] = [];
  /** Del carro, en casillas desde el centro de la primera opción. */
  #x = 4;
  #y = 0;
  #giro = Math.PI / 2;
  readonly #sube = OPCIONES.map(() => 0);
  #polvo: { x: number; y: number; t: number }[] = [];

  constructor(canvas: HTMLCanvasElement) {
    this.#canvas = canvas;
    this.#ctx = canvas.getContext('2d')!;
  }

  zonas(): readonly Caja[] {
    return this.#zonas;
  }

  pintar(t: number, dt: number, m: EstadoMenu): void {
    const [w, h] = [innerWidth, innerHeight];
    const e = window.devicePixelRatio || 1;
    if (this.#canvas.width !== Math.round(w * e)) Object.assign(this.#canvas, { width: Math.round(w * e), height: Math.round(h * e) });
    if (this.#canvas.height !== Math.round(h * e)) this.#canvas.height = Math.round(h * e);
    Object.assign(this.#canvas.style, { width: `${w}px`, height: `${h}px`, imageRendering: 'auto' });
    const c = this.#ctx;
    c.setTransform(e, 0, 0, e, 0, 0);
    const lado = Math.floor(Math.min(h / 5.6, w / 11));
    const x0 = Math.round(w / 2 - 4.5 * lado); // esquina de la primera opción
    const yVia = Math.round(h * 0.47);
    this.#suelo(c, w, h, lado, t);
    this.#mover(m, dt);

    // La carretera principal cruza la pantalla entera; de ella baja una pista por opción.
    const de = -Math.ceil(x0 / lado) - 1;
    const hasta = Math.ceil((w - x0) / lado) + 1;
    const sombra = 0.06 * lado;
    const pistas = Array.from({ length: hasta - de }, (_, i) => i + de).flatMap((i) => {
      const opcion = i >= 0 && i <= 8 && i % 2 === 0 ? i / 2 : -1;
      return [{ x: x0 + i * lado, y: yVia, f: forma(opcion >= 0 ? 'SEO' : 'EO'), activa: true }, ...(opcion >= 0 ? [{ x: x0 + i * lado, y: yVia + lado, f: forma('N'), activa: opcion === m.elegida }] : [])];
    });
    c.fillStyle = 'rgba(20, 50, 15, 0.4)';
    c.fillRect(0, yVia + 0.27 * lado + sombra, w, 0.46 * lado);
    for (let i = 0; i < 5; i++) c.fillRect(x0 + 2 * i * lado + 0.27 * lado + sombra, yVia + 0.6 * lado, 0.46 * lado, 1.13 * lado + sombra);
    for (const p of pistas) pintarPista(c, p.f, uniforme(p.activa ? 'activo' : 'descubierto'), { x: p.x, y: p.y, lado });
    this.#logo(c, w, yVia, t);
    this.#adornos(c, w, h, lado, yVia, x0);

    // Los objetos de cada opción, que se van al llegar el carro.
    this.#zonas = OPCIONES.map((o, i) => {
      const cx = x0 + (2 * i + 0.5) * lado;
      const es = i === m.elegida;
      this.#sube[i] = sigue(this.#sube[i]!, es ? 1 : 0, dt, 12);
      const cerca = Math.hypot(this.#x - 2 * i, this.#y - 1) < 0.75;
      const icono = this.#iconos[i]!;
      if (icono.complete && !cerca) {
        const k = lado * (1.05 + 0.05 * Math.sin(t * 3 + i));
        c.drawImage(icono, cx - k / 2, yVia + 1.5 * lado - k / 2, k, k);
      }
      return this.#cartel(c, o, cx, yVia + 2.02 * lado, lado, this.#sube[i]!, es);
    });
    this.#coche(c, x0, yVia, lado, t);
    this.#nubes(c, w, h, t);

    const u = Math.max(2, Math.round(lado / 60));
    escribir(c, AUTOR, 4 * u, h - 11 * u, u, '#1d3b17', u);
    escribir(c, AUTOR, 4 * u, h - 11 * u, u, '#ffffff');
    escribir(c, VERSION, w - anchoTexto(VERSION) * u - 4 * u, h - 11 * u, u, '#1d3b17', u);
    escribir(c, VERSION, w - anchoTexto(VERSION) * u - 4 * u, h - 11 * u, u, '#ffe14d');
    if (m.panel) this.#panel(c, w, h, lado, m);
    if (m.sale !== null) {
      // El círculo del juego, que se cierra sobre el carro.
      const r = Math.max(0, 1 - Math.max(0, m.sale - 0.75) / 0.7) ** 2 * Math.hypot(w, h);
      c.fillStyle = '#030709';
      c.beginPath();
      c.rect(0, 0, w, h);
      c.arc(x0 + (this.#x + 0.5) * lado, yVia + (this.#y + 0.5) * lado, r, 0, 2 * Math.PI, true);
      c.fill('evenodd');
    }
  }

  /** Va por la carretera hasta la columna de la opción y baja a ella. */
  #mover(m: EstadoMenu, dt: number): void {
    const meta = 2 * m.elegida;
    const paso = 9 * dt;
    const [ax, ay] = [this.#x, this.#y];
    const enColumna = Math.abs(this.#x - meta) < 0.02;
    if (!enColumna && this.#y > 0.001) this.#y = Math.max(0, this.#y - paso);
    else if (!enColumna) this.#x += Math.sign(meta - this.#x) * Math.min(paso * 1.25, Math.abs(meta - this.#x));
    else this.#y = Math.min(m.sale === null ? 0.72 : 1, this.#y + paso * 0.7);
    const [dx, dy] = [this.#x - ax, this.#y - ay];
    if (Math.hypot(dx, dy) > 0.001) {
      const quiere = Math.atan2(dx, -dy);
      let falta = quiere - this.#giro;
      falta = Math.atan2(Math.sin(falta), Math.cos(falta));
      this.#giro += falta * Math.min(1, dt * 16);
      if (azar(this.#x * 91 + this.#y * 37) < 0.5) this.#polvo.push({ x: ax, y: ay, t: 0 });
    }
    for (const p of this.#polvo) p.t += dt;
    this.#polvo = this.#polvo.filter((p) => p.t < 0.5);
  }

  #coche(c: Ctx, x0: number, y0: number, lado: number, t: number): void {
    for (const p of this.#polvo) {
      c.fillStyle = `rgba(255, 255, 255, ${0.5 * (1 - p.t / 0.5)})`;
      c.beginPath();
      c.arc(x0 + (p.x + 0.5) * lado, y0 + (p.y + 0.5) * lado, lado * (0.06 + 0.16 * p.t), 0, 2 * Math.PI);
      c.fill();
    }
    const u = lado * 0.034;
    for (const s of [1, 0]) {
      c.save();
      c.translate(x0 + (this.#x + 0.5) * lado + s * lado * 0.03, y0 + (this.#y + 0.5) * lado + s * lado * 0.04 + (s ? 0 : Math.sin(t * 40) * 0.4));
      c.rotate(this.#giro);
      if (s) {
        c.fillStyle = 'rgba(0, 0, 0, 0.35)';
        c.fillRect(-6 * u, -7 * u, 12 * u, 14 * u);
      } else pintarCarro(c, u);
      c.restore();
    }
  }

  #suelo(c: Ctx, w: number, h: number, lado: number, t: number): void {
    c.fillStyle = '#6cc24e';
    c.fillRect(0, 0, w, h);
    const m = lado;
    for (let y = 0; y * m < h; y++) for (let x = 0; x * m < w; x++) if ((x + y) % 2) {
      c.fillStyle = '#62b745';
      c.fillRect(x * m, y * m, m, m);
    }
    if (this.#cesped.complete) {
      c.globalAlpha = 0.16;
      for (let y = 0; y * 2 * m < h; y++) for (let x = 0; x * 2 * m < w; x++) c.drawImage(this.#cesped, x * 2 * m, y * 2 * m, 2 * m, 2 * m);
      c.globalAlpha = 1;
    }
    for (let i = 0; i < 90; i++) {
      const [x, y] = [azar(i) * w, azar(i + 500) * h];
      const u = Math.max(2, lado / 55);
      if (i % 3) {
        c.fillStyle = '#4fa036';
        for (const k of [-1, 0, 1]) c.fillRect(x + k * 2 * u, y - (k ? 2 : 3) * u + Math.sin(t * 2 + i) * 0.5, u, (k ? 2 : 3) * u);
      } else {
        c.fillStyle = ['#ffffff', '#ffe14d', '#ff8fb1'][i % 9 / 3]!;
        for (const [a, b] of [[-1, 0], [1, 0], [0, -1], [0, 1]] as const) c.fillRect(x + a * u, y + b * u, u, u);
        c.fillStyle = '#f59f1b';
        c.fillRect(x, y, u, u);
      }
    }
  }

  #adornos(c: Ctx, w: number, h: number, lado: number, yVia: number, x0: number): void {
    const arbol = (x: number, y: number, r: number): void => {
      c.fillStyle = 'rgba(20, 50, 15, 0.35)';
      c.beginPath();
      c.ellipse(x + r * 0.25, y + r * 0.35, r * 1.05, r * 0.95, 0, 0, 2 * Math.PI);
      c.fill();
      for (const [k, d, color] of [[1, 0, '#1c5a2a'], [0.86, 0.07, '#2c7d38'], [0.6, 0.16, '#3f9c48'], [0.3, 0.25, '#63bd5a']] as const) {
        c.fillStyle = color;
        c.beginPath();
        for (let i = 0; i <= 16; i++) {
          const a = (i / 16) * 2 * Math.PI;
          const q = r * k * (i % 2 ? 0.9 : 1.05);
          c.lineTo(x - r * d + Math.cos(a) * q, y - r * d + Math.sin(a) * q);
        }
        c.fill();
      }
    };
    // Bosquecillos: a los lados, arriba y abajo, y entre las bajadas. Nunca sobre un camino, el título o un cartel.
    const bosque = (x: number, y: number, cuantos: number, semilla: number): void => {
      const lista = Array.from({ length: cuantos }, (_, i) => ({ x: x + (azar(semilla + i) - 0.5) * lado * 1.5, y: y + (azar(semilla + i + 50) - 0.5) * lado * 0.5, r: lado * (0.22 + 0.16 * azar(semilla + i + 80)) }));
      for (const a of lista.sort((p, q) => p.y - q.y)) arbol(a.x, a.y, a.r);
    };
    bosque(lado * 0.5, 0.05 * h, 5, 1);
    bosque(lado * 2.4, 0.03 * h, 3, 11);
    bosque(w - lado * 0.6, 0.04 * h, 5, 21);
    bosque(w - lado * 2.6, 0.03 * h, 3, 31);
    bosque(lado * 0.4, h * 0.75, 6, 41);
    bosque(w - lado * 0.4, h * 0.8, 6, 51);
    for (let i = 0; i < 4; i++) arbol(x0 + (2 * i + 1.5) * lado + (azar(i + 4) - 0.5) * lado * 0.3, yVia + 1.45 * lado, lado * (0.2 + 0.08 * azar(i + 61)));
  }

  /** El rótulo de la meta, enorme, puesto sobre el césped. */
  #logo(c: Ctx, w: number, yVia: number, t: number): void {
    const u = Math.max(3, Math.floor(Math.min((yVia * 0.94) / LOGO.alto, (w * 0.56) / LOGO.ancho)));
    const [x, y] = [Math.round((w - LOGO.ancho * u) / 2), Math.round((yVia - LOGO.alto * u) * 0.45)];
    // Un camino de verdad, que cruza el túnel de lado a lado, con monedas que esperan.
    c.fillStyle = 'rgba(20, 50, 15, 0.4)';
    c.fillRect(0, y + 11.5 * u, w, 10 * u);
    c.fillStyle = '#000000';
    c.fillRect(0, y + 10.5 * u, w, 10 * u);
    c.fillStyle = '#fef200';
    c.fillRect(0, y + 11 * u, w, 9 * u);
    const moneda = this.#moneda;
    if (moneda.complete) for (const l of [-1, 1]) for (let i = 0; i < 3; i++) {
      const mx = w / 2 + l * (LOGO.ancho * 0.5 + 2 + i * 13) * u;
      const g = Math.abs(Math.cos(t * 2.4 + i * 0.7));
      c.fillStyle = '#5b3a00';
      c.beginPath();
      c.ellipse(mx, y + 15.5 * u, 4.5 * u * g + u * 0.35, 4.75 * u, 0, 0, 2 * Math.PI);
      c.fill();
      c.drawImage(moneda, 30, 30, 40, 40, mx - 4.4 * u * g, y + 11.1 * u, 8.8 * u * g, 8.8 * u);
    }
    c.save();
    c.translate(x, y);
    c.fillStyle = 'rgba(20, 50, 15, 0.4)';
    c.fillRect(11 * u, 11 * u, 49 * u, 13 * u);
    pintarTechoLogo(c, u);
    // Las letras se encienden de una en una, como si pasara el carro por debajo.
    c.save();
    c.beginPath();
    c.rect(0, 0, ((t * 26) % 130) * u, LOGO.alto * u);
    c.clip();
    pintarLucesLogo(c, u);
    c.restore();
    c.restore();
    rotular(c, 'ROAD TO', Math.round((w - anchoTexto('ROAD TO') * u) / 2), y + 1 * u - u * 0.4, u, { color: '#ffffff', borde: '#0c100e', canto: '#9fb4c9', fondo: Math.round(u * 0.6) });
  }

  #cartel(c: Ctx, t: string, cx: number, y: number, lado: number, sube: number, es: boolean): Caja {
    const u = Math.max(2, Math.round(lado / 38));
    const [w, h] = [anchoTexto(t) * u + 10 * u, 15 * u];
    const [x, yy] = [Math.round(cx - w / 2), Math.round(y - sube * 2 * u)];
    c.fillStyle = 'rgba(20, 50, 15, 0.4)';
    c.fillRect(x + u, yy + 2 * u + sube * u, w, h);
    c.fillStyle = '#1a1208';
    c.fillRect(x - u, yy - u, w + 2 * u, h + 2 * u);
    c.fillStyle = es ? '#ffd21f' : '#a9683f';
    c.fillRect(x, yy, w, h);
    c.fillStyle = es ? '#fff0a0' : '#c98a5c';
    c.fillRect(x, yy, w, u);
    c.fillStyle = es ? '#d99a08' : '#7f4a2b';
    c.fillRect(x, yy + h - u, w, u);
    if (!es) for (const k of [0.36, 0.68]) c.fillRect(x, Math.round(yy + h * k), w, Math.max(1, u / 3));
    c.fillStyle = es ? '#a06a00' : '#5b3420';
    for (const [a, b] of [[2, 2], [w / u - 3, 2], [2, 12], [w / u - 3, 12]] as const) c.fillRect(x + a * u, yy + b * u, u, u);
    escribir(c, t, Math.round(cx - (anchoTexto(t) * u) / 2), yy + 4 * u, u, es ? '#2b1a05' : '#fff3d6');
    return { x, y: yy - 2.4 * lado, w, h: h + 2.4 * lado };
  }

  /** Sombras de nubes que pasan. */
  #nubes(c: Ctx, w: number, h: number, t: number): void {
    c.fillStyle = 'rgba(10, 40, 30, 0.1)';
    for (let i = 0; i < 4; i++) {
      const x = ((azar(i + 3) * w + t * (14 + 5 * i)) % (w * 1.5)) - w * 0.25;
      const y = azar(i + 13) * h;
      c.beginPath();
      for (const [a, b, r] of [[0, 0, 110], [110, 20, 90], [-105, 25, 80], [40, -45, 80]] as const) c.moveTo(x + a + r * 1.4, y + b), c.ellipse(x + a, y + b, r * 1.4, r * 0.8, 0, 0, 2 * Math.PI);
      c.fill();
    }
  }

  #panel(c: Ctx, w: number, h: number, lado: number, m: EstadoMenu): void {
    c.fillStyle = 'rgba(10, 30, 10, 0.5)';
    c.fillRect(0, 0, w, h);
    const u = Math.max(2, Math.round(lado / 32));
    const [pw, ph] = [170 * u, (m.panel === 'opciones' ? 84 : 104) * u];
    const [x, y] = [Math.round((w - pw) / 2), Math.round((h - ph) / 2)];
    c.fillStyle = '#1a1208';
    c.fillRect(x - 2 * u, y - 2 * u, pw + 4 * u, ph + 4 * u);
    for (let i = 0; i * 14 * u < ph; i++) {
      c.fillStyle = i % 2 ? '#a9683f' : '#b27147';
      c.fillRect(x, y + i * 14 * u, pw, Math.min(14 * u, ph - i * 14 * u));
      c.fillStyle = '#7f4a2b';
      c.fillRect(x, y + i * 14 * u, pw, u / 2);
    }
    c.fillStyle = '#5b3420';
    for (const [a, b] of [[4, 4], [164, 4], [4, ph / u - 6], [164, ph / u - 6]] as const) c.fillRect(x + a * u, y + b * u, 2 * u, 2 * u);
    pintarFilas(c, m, { x: x + 16 * u, y: y + 10 * u, w: pw - 32 * u, h: ph }, u, { titulo: '#ffffff', texto: '#ffe9c9', apagado: '#7f4a2b', elegido: '#ffe14d' });
  }
}
