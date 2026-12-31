// El ladrón (plan, T5.7): respira y sigue al carro con los ojos, despierta cuando lo tiene cerca y, al robar, se abalanza sobre él, se
// traga lo suyo y huye. Es el dibujo original separado en piezas: manto, ojos y boca. Qué hace en cada momento está en `robo.ts`.
import * as Phaser from 'phaser';
import { CARRO, PISTA } from '../nucleo/constantes.ts';
import type { PistaNivel } from '../nucleo/nivel.ts';
import type { EstadoSim, SoloLectura } from '../nucleo/sim/estado.ts';
import { muerto } from '../nucleo/sim/danio.ts';
import { ITEM_APAGADO, LADRON, ROBO, VISTA } from './ajustes.ts';
import { claveImagen, conContorno } from './CapaItems.ts';
import { poseDelRobo, type Boca } from './robo.ts';
import { claveMancha, crearManchas, ruido, Sellos } from './Sellos.ts';
import { estadoBloque } from './vision.ts';

type Imagen = Phaser.GameObjects.Image;
interface Punto {
  readonly x: number;
  readonly y: number;
}

/** Px de textura por px de mundo. */
const A = 4;
/** Fotogramas del manto: ondeando en calma y agitado. */
const CALMA = 10;
const AGITADO = 8;
const COLOR = { manto: '#c80dba', borde: '#9e0a94', cara: '#66065f', cuenca: '#36022f', ojo: '#e7121d', brillo: '#ffb08a' } as const;
const MORADO = 0xa3149c;

// Centros de sus piezas respecto al de la casilla, en px de mundo, como en el dibujo original.
const OJOS = [{ x: -5.5, y: -6.5 }, { x: 8.5, y: -6.5 }] as const;
const BOCA = { x: 0.5, y: 7.5 } as const;
const MANOS = [{ x: -17, y: 15, giro: -0.5 }, { x: 17, y: 15, giro: 0.5 }] as const;

interface Ficha {
  readonly raiz: Phaser.GameObjects.Container;
  readonly manto: Imagen;
  readonly halo: Imagen;
  readonly cuencas: readonly Imagen[];
  readonly ojos: readonly Imagen[];
  readonly boca: Imagen;
  readonly manos: readonly Imagen[];
  /** De 0, tranquilo, a 1, al acecho. */
  alerta: number;
  /** Ms que lleva a la vista. */
  t: number;
  /** De 0 a 1, al descubrirse su zona. */
  aparece: number;
}

interface Robo {
  readonly pista: number;
  readonly piezas: number;
  /** Donde estaba el carro, en casillas. */
  readonly carro: Punto;
  /** Hacia dónde huye. */
  readonly rumbo: Punto;
  t: number;
}

export class CapaLadrones {
  readonly #escena: Phaser.Scene;
  readonly #pistas: readonly PistaNivel[];
  /** Pistas con ladrón. */
  readonly #cuales: readonly number[];
  readonly #fichas = new Map<number, Ficha>();
  readonly #capas: { readonly quieto: number; readonly robando: number };
  readonly #sombra: Phaser.GameObjects.Rectangle;
  readonly #estela: Sellos;
  readonly #movimientoReducido = window.matchMedia('(prefers-reduced-motion: reduce)');
  #robo: Robo | null = null;
  /** Centro de la boca del que está robando, en casillas. */
  boca: Punto | null = null;

  constructor(escena: Phaser.Scene, pistas: readonly PistaNivel[], capas: { readonly quieto: number; readonly robando: number }) {
    this.#escena = escena;
    this.#pistas = pistas;
    this.#cuales = pistas.flatMap((p, i) => (p.item === 'robaObjetos' ? [i] : []));
    this.#capas = capas;
    crearManchas(escena);
    this.#estela = new Sellos(escena);
    this.#sombra = escena.add.rectangle(0, 0, 1, 1, 0x12001a).setOrigin(0).setScrollFactor(0).setDepth(capas.robando - 0.2).setVisible(false);
    if (this.#cuales.length) crearTexturas(escena);
  }

  /** Empieza otra partida. */
  limpiar(): void {
    for (const { raiz } of this.#fichas.values()) raiz.destroy();
    this.#fichas.clear();
    this.#robo = null;
    this.boca = null;
    this.#sombra.setVisible(false);
    this.#estela.limpiar();
  }

  /** El de la pista `i` acaba de tocar al carro. `piezas`: las que se lleva. */
  robar(i: number, piezas: number, { carro, topes }: SoloLectura<EstadoSim>): void {
    const { x: vx, y: vy } = { x: carro.x - carro.previa.x, y: carro.y - carro.previa.y };
    // Huye por donde ha venido el carro, que sigue hacia delante; si estaba parado, hacia arriba.
    const largo = Math.hypot(vx, vy);
    const rumbo = largo > 0.01 && !topes.length ? { x: -vx / largo, y: -vy / largo } : { x: 0, y: -1 };
    this.#robo = { pista: i, piezas, rumbo, t: 0, carro: { x: (carro.x + CARRO / 2) / PISTA, y: (carro.y + CARRO / 2) / PISTA } };
  }

  /** `carro`: su centro, en casillas. `lado`: tamaño de una casilla. Devuelve `true` si alguno acaba de despertar. */
  pintar(estado: SoloLectura<EstadoSim>, carro: Punto, lado: number, delta: number): boolean {
    const quieto = this.#movimientoReducido.matches;
    let despierta = false;
    for (const i of this.#cuales) {
      const p = this.#pistas[i]!;
      const centro = { x: p.x + 0.5, y: p.y + 0.5 };
      const sitio = { x: centro.x - (LADRON.centro.x * LADRON.ancho) / PISTA, y: centro.y - (LADRON.centro.y * LADRON.alto) / PISTA };
      const visto = estadoBloque(estado, p.bloque);
      const cerca = Math.abs(centro.x - carro.x) < VISTA.ancho / 2 + 0.7 && Math.abs(centro.y - carro.y) < VISTA.alto / 2 + 0.7;
      const robando = this.#robo?.pista === i;
      if (!robando && (visto === 'oculto' || estado.itemsGastados[i] || !cerca)) {
        const ficha = this.#fichas.get(i);
        if (visto === 'oculto' || estado.itemsGastados[i]) {
          ficha?.raiz.destroy();
          this.#fichas.delete(i);
        } else ficha?.raiz.setVisible(false);
        continue;
      }
      let ficha = this.#fichas.get(i);
      if (!ficha) this.#fichas.set(i, (ficha = this.#nueva(i)));
      ficha.raiz.setVisible(true);
      ficha.t += delta;
      ficha.aparece = Math.min(1, ficha.aparece + delta / 200);
      if (robando) {
        this.#pintarRobo(ficha, this.#robo!, sitio, lado, delta, quieto);
        continue;
      }
      const d = Math.hypot(centro.x - carro.x, centro.y - carro.y);
      const acecha = visto === 'activo' && d < ROBO.acecha && !muerto(estado);
      if (acecha && ficha.alerta === 0) despierta = true;
      ficha.alerta = Math.min(1, Math.max(0, ficha.alerta + ((acecha ? 1 : -0.4) * delta) / ROBO.despiertaMs));
      this.#pintarQuieto(ficha, i, { x: (carro.x - centro.x) / Math.max(0.6, d), y: (carro.y - centro.y) / Math.max(0.6, d) }, d, sitio, lado, visto === 'activo', quieto);
    }
    this.#pintarEstela(lado, quieto);
    return despierta;
  }

  /** `hacia`: dónde está el carro, con largo 1 salvo si está encima. `d`: a cuántas casillas. */
  #pintarQuieto(f: Ficha, i: number, hacia: Punto, d: number, centro: Punto, lado: number, activo: boolean, quieto: boolean): void {
    const { alerta } = f;
    const t = f.t + i * 397; // cada uno a su ritmo
    const [ciclo, cuantos, clave] = alerta > 0.35 ? [620, AGITADO, 'a'] : [2600, CALMA, 'c'];
    f.manto.setTexture(`ladron-${clave}${quieto ? 0 : Math.floor(((t % ciclo) / ciclo) * cuantos)}`);
    const respira = quieto ? 0 : Math.sin((t / 2600) * 2 * Math.PI);
    // Cuanto más cerca, más grande y más se echa hacia el carro, sin salirse de la pista.
    const crece = 1 + LADRON.acecha * alerta * (0.6 + 0.4 * Math.max(0, 1 - d)) + 0.03 * respira * (1 - alerta);
    const temblor = quieto ? 0 : 0.55 * alerta * Math.sin(t / 21);
    const escala = lado / PISTA;
    f.raiz
      .setDepth(this.#capas.quieto)
      .setPosition((centro.x * PISTA + hacia.x * 4 * alerta + temblor) * escala, (centro.y * PISTA + hacia.y * 3.2 * alerta) * escala)
      .setScale(LADRON.ancho * crece * escala, LADRON.alto * crece * (1 + 0.02 * respira) * escala)
      .setRotation(0)
      .setAlpha(f.aparece * (activo ? 1 : ITEM_APAGADO.opacidad));
    const ciclo2 = 2900 + ((i * 617) % 1900);
    const parpadea = !quieto && alerta < 0.5 && t % ciclo2 < 130;
    const abiertos = parpadea ? 0.1 : (activo ? 1 : 0.6) + 0.75 * alerta;
    this.#mirar(f, hacia, abiertos, 1 + 0.25 * alerta);
    f.halo.setAlpha(0.55 * alerta);
    this.#ponerBoca(f, alerta > 0.5 ? 'sonrisa' : 'quieta', alerta > 0.5 ? alerta : 1 - 0.12 * respira);
    // Las manos asoman del manto y se le van hacia lo ajeno.
    f.manos.forEach((mano, n) => {
      const m = MANOS[n]!;
      const inquieta = quieto ? 0 : 0.22 * Math.sin(t / 74 + n * 2.1);
      mano
        .setVisible(alerta > 0.02)
        .setPosition(m.x * (0.75 + 0.25 * alerta) + hacia.x * 5 * alerta, m.y * (0.8 + 0.2 * alerta) + hacia.y * 4 * alerta)
        .setRotation(m.giro * (1 - Math.abs(hacia.y)) + inquieta)
        .setScale(((n ? -1 : 1) * alerta) / A, alerta / A);
    });
    const tinte = activo ? 0xffffff : ITEM_APAGADO.tinte;
    for (const pieza of [f.manto, f.boca, ...f.cuencas, ...f.ojos, ...f.manos]) pieza.setTint(tinte);
  }

  #pintarRobo(f: Ficha, robo: Robo, centro: Punto, lado: number, delta: number, quieto: boolean): void {
    robo.t += delta;
    const { t, piezas, carro, rumbo } = robo;
    const pose = poseDelRobo(t, piezas, quieto);
    const escala = lado / PISTA;
    if (pose.acabado) {
      f.raiz.destroy();
      this.#fichas.delete(robo.pista);
      this.#robo = null;
      this.boca = null;
      this.#sombra.setVisible(false);
      return;
    }
    // Sale de su tamaño de siempre y se hincha al echarse encima.
    const talla = LADRON.alto + (LADRON.robando - LADRON.alto) * pose.encima;
    const [ancho, alto] = [pose.ancho * talla * (LADRON.ancho / LADRON.alto), pose.alto * talla];
    // Encima del carro, lo que cae sobre él es la boca.
    const destino = { x: carro.x - (BOCA.x * ancho) / PISTA, y: carro.y - (BOCA.y * alto) / PISTA };
    const x = centro.x + (destino.x - centro.x) * pose.encima + rumbo.x * pose.huye;
    // Al hundirse, la base no se mueve.
    const y = centro.y + (destino.y - centro.y) * pose.encima + rumbo.y * pose.huye + (piezas ? 0 : 0.24 * talla * Math.max(0, 1 - pose.alto) * (1 - pose.encima));
    f.manto.setTexture(`ladron-a${quieto ? 0 : Math.floor(((f.t % 420) / 420) * AGITADO)}`);
    f.raiz
      .setDepth(this.#capas.robando)
      .setPosition(x * lado, y * lado)
      .setScale(ancho * escala, alto * escala)
      .setRotation(pose.huye ? rumbo.x * 0.35 : 0)
      .setAlpha(pose.opacidad);
    for (const pieza of [f.manto, f.boca, ...f.cuencas, ...f.ojos, ...f.manos]) pieza.setTint(0xffffff);
    const mira = pose.mirada !== null ? { x: pose.mirada, y: 0 } : pose.huye ? rumbo : { x: 0, y: 1 };
    this.#mirar(f, mira, pose.boca === 'pena' ? 0.7 : pose.boca === 'sonrisa' ? 0.9 : 2, 1.35);
    f.halo.setAlpha(pose.boca === 'pena' ? 0 : 0.8);
    this.#ponerBoca(f, pose.boca, pose.bocaAbierta);
    f.manos.forEach((mano, n) => {
      const m = MANOS[n]!;
      // Abrazan al carro; si no encuentran nada, lo palpan; al final caen.
      const palpa = !piezas && !quieto ? Math.sin(t / 26 + n * Math.PI) * 3 : 0;
      const cae = pose.boca === 'pena' ? 5 : 0;
      mano
        .setVisible(true)
        .setPosition(m.x * 0.95, m.y - 3 + palpa * (cae ? 0 : 1) + cae)
        .setRotation(m.giro * (cae ? 1.6 : 0.4))
        .setScale((n ? -1 : 1) / A, 1 / A);
    });
    this.boca = { x: x + (BOCA.x * ancho) / PISTA, y: y + (BOCA.y * alto) / PISTA };
    const { width, height } = this.#escena.scale;
    this.#sombra.setVisible(pose.sombra > 0).setSize(width, height).setAlpha(0.62 * pose.sombra);
  }

  /** Jirones que va dejando al huir. */
  #pintarEstela(lado: number, quieto: boolean): void {
    this.#estela.empezar();
    const r = this.#robo;
    if (r?.piezas && !quieto && r.t > ROBO.huyeMs) {
      for (let n = 1; n <= 9; n++) {
        const antes = r.t - n * 26;
        if (antes < ROBO.huyeMs) break;
        const { huye, encima } = poseDelRobo(antes, r.piezas);
        const lejos = huye * encima;
        const [dx, dy] = [0.16 * (ruido(n, 3) - 0.5), 0.16 * (ruido(3, n) - 0.5)];
        this.#estela.poner(this.#capas.robando - 0.1, n % 2 ? 'humo0' : 'humo1', (r.carro.x + r.rumbo.x * lejos + dx) * lado, (r.carro.y + r.rumbo.y * lejos + dy) * lado, (0.34 - n * 0.02) * lado, { color: MORADO, alfa: 1 - n / 10, giro: n * 1.7 });
      }
    }
    this.#estela.terminar();
  }

  /** `hacia`: de largo 1 como mucho. `abiertos`: alto de los ojos respecto al del dibujo. */
  #mirar(f: Ficha, hacia: Punto, abiertos: number, tamano: number): void {
    f.ojos.forEach((ojo, n) => {
      const o = OJOS[n]!;
      ojo.setPosition(o.x + hacia.x * 1.9, o.y + hacia.y * 1.3).setScale(tamano / A, (tamano * Math.min(1.5, abiertos)) / A);
      f.cuencas[n]!.setPosition(o.x, o.y).setScale(1 / A, (0.5 + 0.5 * Math.min(1.7, abiertos)) / A);
    });
  }

  #ponerBoca({ boca }: Ficha, cual: Boca, abierta: number): void {
    boca.setTexture(`ladron-boca-${cual}`).setPosition(BOCA.x, BOCA.y).setScale(1 / A, Math.max(0.15, abierta) / A);
  }

  #nueva(i: number): Ficha {
    const nueva = (clave: string): Imagen => this.#escena.add.image(0, 0, clave).setScale(1 / A);
    const manto = nueva('ladron-c0');
    const halo = this.#escena.add.image(1.5, -6.5, claveMancha('suave')).setTint(0xff2a18).setScale(0.3, 0.16).setAlpha(0).setBlendMode(Phaser.BlendModes.ADD);
    const [cuencas, ojos] = [OJOS.map(() => nueva('ladron-cuenca')), OJOS.map(() => nueva('ladron-ojo'))];
    const boca = nueva('ladron-boca-quieta');
    const manos = MANOS.map(() => nueva('ladron-mano').setVisible(false));
    const raiz = this.#escena.add.container(0, 0, [manto, ...cuencas, halo, ...ojos, boca, ...manos]);
    return { raiz, manto, halo, cuencas, ojos, boca, manos, alerta: 0, t: ruido(i, 9) * 2600, aparece: 0 };
  }
}

/** Una textura de `w` × `h` px de mundo, dibujada desde su centro. */
function crear(escena: Phaser.Scene, clave: string, w: number, h: number, pintar: (ctx: CanvasRenderingContext2D) => void): void {
  const textura = escena.textures.createCanvas(clave, w * A, h * A)!;
  const ctx = textura.getContext();
  ctx.scale(A, A);
  ctx.translate(w / 2, h / 2);
  pintar(ctx);
  textura.refresh();
}

const poligono = (ctx: CanvasRenderingContext2D, puntos: readonly (readonly [number, number])[], color: string): void => {
  ctx.fillStyle = color;
  ctx.beginPath();
  for (const [x, y] of puntos) ctx.lineTo(x, y);
  ctx.fill();
};

function crearTexturas(escena: Phaser.Scene): void {
  if (escena.textures.exists('ladron-c0')) return;
  const original = escena.textures.get(claveImagen('robaObjetos')).getSourceImage() as HTMLImageElement;
  const sinCara = borrarCara(original);
  for (const [clave, cuantos] of [['c', CALMA], ['a', AGITADO]] as const) {
    for (let n = 0; n < cuantos; n++) escena.textures.addCanvas(`ladron-${clave}${n}`, conContorno(ondear(sinCara, (2 * Math.PI * n) / cuantos, clave === 'a')));
  }
  crear(escena, 'ladron-cuenca', 11, 7, (ctx) => {
    ctx.fillStyle = COLOR.cuenca;
    ctx.beginPath();
    ctx.ellipse(0, 0, 5.2, 2.6, -0.12, 0, 2 * Math.PI);
    ctx.fill();
  });
  // La misma forma rasgada que en el original, con una chispa.
  crear(escena, 'ladron-ojo', 7, 5, (ctx) => {
    ctx.fillStyle = COLOR.ojo;
    for (const [x, y, w] of [[-1.5, -1.5, 4], [-2.5, -0.5, 5], [-2.5, 0.5, 4]] as const) ctx.fillRect(x, y, w, 1);
    ctx.fillStyle = COLOR.brillo;
    ctx.fillRect(-0.5, -0.5, 1.5, 1);
  });
  crear(escena, 'ladron-boca-quieta', 19, 7, (ctx) => {
    ctx.fillStyle = '#000';
    for (const [x, y, w] of [[-8.5, -2.5, 9], [-8.5, -1.5, 17], [-8.5, -0.5, 17], [-8.5, 0.5, 17], [-8.5, 1.5, 5], [-0.5, 1.5, 8]] as const) ctx.fillRect(x, y, w, 1);
  });
  crear(escena, 'ladron-boca-sonrisa', 26, 14, (ctx) => {
    poligono(ctx, [[-12, -4], [-7, -1], [0, 0], [7, -1], [12, -4], [9, 2.5], [4, 5], [-4, 5], [-9, 2.5]], '#0a0008');
    for (let i = -4; i <= 4; i++) {
      const y = -(Math.abs(i) ** 1.6) * 0.24 - 0.2;
      poligono(ctx, [[i * 2.2 - 1.1, y], [i * 2.2 + 1.1, y], [i * 2.2, y + 2.7]], '#fff2d8');
    }
  });
  crear(escena, 'ladron-boca-abierta', 30, 26, (ctx) => {
    const labio = [[-11, -7], [-5, -9], [5, -9], [11, -7], [13, 0], [10, 8], [4, 11], [-4, 11], [-10, 8], [-13, 0]] as const;
    poligono(ctx, labio.map(([x, y]) => [x * 1.08, y * 1.08]), COLOR.borde);
    poligono(ctx, labio, '#0a0008');
    ctx.fillStyle = '#7a0c22';
    ctx.beginPath();
    ctx.ellipse(0, 7, 6.5, 3.2, 0, 0, 2 * Math.PI);
    ctx.fill();
    for (const s of [-1, 1]) {
      for (const [x, largo] of [[2, 3.4], [5.6, 5.4], [9.2, 3.6]] as const) poligono(ctx, [[s * (x - 1.8), -8.6 + x * 0.12], [s * (x + 1.8), -8.6 + x * 0.16], [s * x, -8.6 + largo]], '#fff2d8');
      for (const [x, largo] of [[3.6, 3], [7.4, 3.4]] as const) poligono(ctx, [[s * (x - 1.6), 10.4 - x * 0.2], [s * (x + 1.6), 10.4 - x * 0.35], [s * x, 10 - largo - x * 0.2]], '#e8d6b8');
    }
  });
  crear(escena, 'ladron-boca-pena', 18, 9, (ctx) => {
    ctx.strokeStyle = '#000';
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-6, 2);
    ctx.quadraticCurveTo(0, -4.5, 6, 2);
    ctx.stroke();
  });
  // Mano de cuatro dedos largos, hacia arriba.
  crear(escena, 'ladron-mano', 18, 20, (ctx) => {
    ctx.lineCap = 'round';
    for (const [grosor, color] of [[1.5, '#1a1208'], [0, COLOR.borde], [-1.1, COLOR.manto]] as const) {
      ctx.strokeStyle = ctx.fillStyle = color;
      ctx.lineWidth = 2.7 + 2 * grosor * (grosor > 0 ? 1 : 0.6);
      for (const [x, y, cx, cy] of [[-6, -2, -5.5, 1], [-3, -7, -3.4, -2], [1, -7.6, 0.6, -2], [4.6, -5.4, 3.6, -1]] as const) {
        ctx.beginPath();
        ctx.moveTo(0, 4);
        ctx.quadraticCurveTo(cx, cy, x, y);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.ellipse(0, 4.4, 4.4 + grosor * 0.7, 3.7 + grosor * 0.7, 0, 0, 2 * Math.PI);
      ctx.fill();
    }
  });
}

/** El dibujo original sin ojos ni boca: van aparte para poder moverlos. */
function borrarCara(imagen: HTMLImageElement): ImageData {
  const lienzo = document.createElement('canvas');
  lienzo.width = lienzo.height = PISTA;
  const ctx = lienzo.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(imagen, 0, 0);
  const datos = ctx.getImageData(0, 0, PISTA, PISTA);
  const [r, g, b] = [1, 3, 5].map((i) => Number.parseInt(COLOR.cara.slice(i, i + 2), 16));
  const { data } = datos;
  for (let i = 0; i < data.length; i += 4) {
    const rojo = data[i]! > 200 && data[i + 1]! < 60 && data[i + 2]! < 80;
    const negro = data[i]! + data[i + 1]! + data[i + 2]! < 30;
    if (data[i + 3] && (rojo || negro)) data.set([r!, g!, b!, 255], i);
  }
  return datos;
}

/** El manto ondea alrededor de la cara, que no se deforma. `fase`: de 0 a 2π, y vuelve al principio. */
function ondear({ data }: ImageData, fase: number, agitado: boolean): HTMLCanvasElement {
  const lado = PISTA * A;
  const lienzo = document.createElement('canvas');
  lienzo.width = lienzo.height = lado;
  const ctx = lienzo.getContext('2d')!;
  const salida = ctx.createImageData(lado, lado);
  const origen = new Uint32Array(data.buffer);
  const destino = new Uint32Array(salida.data.buffer);
  const [amplitud, abre] = agitado ? [2.7, 0.1] : [1.5, 0];
  for (let j = 0; j < lado; j++) {
    for (let i = 0; i < lado; i++) {
      const [dx, dy] = [i / A - 50.5, j / A - 48];
      const angulo = Math.atan2(dy, dx);
      const lejos = Math.min(1, Math.max(0, (Math.hypot(dx / 1.05, dy / 1.3) - 13) / 14));
      const w = lejos * lejos * (3 - 2 * lejos);
      const x = 50.5 + dx / (1 + abre * w) + amplitud * w * Math.sin(fase + angulo * 3);
      const y = 48 + dy / (1 + abre * w) + amplitud * w * Math.cos(fase + angulo * 2 + 1);
      const [px, py] = [Math.floor(x), Math.floor(y)];
      if (px >= 0 && py >= 0 && px < PISTA && py < PISTA) destino[j * lado + i] = origen[py * PISTA + px]!;
    }
  }
  ctx.putImageData(salida, 0, 0);
  return lienzo;
}
