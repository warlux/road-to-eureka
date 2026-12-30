// Señales del camino (plan, T4.6 y 5.9): el inicio pintado en el suelo, los topes y las flechas que se cruzan.
import * as Phaser from 'phaser';
import { CARRO, PISTA } from '../nucleo/constantes.ts';
import type { Buscar, Nivel } from '../nucleo/nivel.ts';
import { BRAZO, LADOS, VECINO, type Lado } from '../nucleo/pistas.ts';
import type { EstadoSim, SoloLectura } from '../nucleo/sim/estado.ts';
import { ESTILO_V1 } from '../pintor/estilo.ts';
import { GIRO } from '../pintor/pintor.ts';
import { FLECHA_CRUZADA, INICIO, ITEM_APAGADO, TOPE } from './ajustes.ts';
import imagenInicio from './imagenes/inicio.png';
import { brazosCruzados, estadoBloque, estadoPista } from './vision.ts';

const color = (css: string): number => Phaser.Display.Color.HexStringToColor(css).color;

/** Acerca `valor` a `meta` a un ritmo de 1 cada `ms`. */
const acercar = (valor: number, meta: number, delta: number, ms: number): number =>
  valor < meta ? Math.min(meta, valor + delta / ms) : Math.max(meta, valor - delta / ms);

export class CapaSenales {
  readonly #escena: Phaser.Scene;
  readonly #nivel: Nivel;
  readonly #en: Buscar;
  readonly #inicio: Phaser.GameObjects.Image;
  readonly #topes: Readonly<Record<Lado, Phaser.GameObjects.Image>>;
  /** Opacidad de cada tope. */
  #fuerza: Record<Lado, number> = { N: 0, S: 0, E: 0, O: 0 };
  /** Velo del color del pasillo sobre cada flecha que se cruza: así se atenúa sin rehacer la pista. */
  readonly #velos = new Map<string, { readonly velo: Phaser.GameObjects.Rectangle; fuerza: number }>();
  readonly #capaSuelo: number;

  static cargar(escena: Phaser.Scene): void {
    escena.load.image('inicio', imagenInicio);
  }

  constructor(escena: Phaser.Scene, nivel: Nivel, en: Buscar, capas: { readonly suelo: number; readonly topes: number }) {
    this.#escena = escena;
    this.#nivel = nivel;
    this.#en = en;
    this.#capaSuelo = capas.suelo;
    this.#inicio = escena.add.image(0, 0, 'inicio').setDepth(capas.suelo + 0.1);
    if (!escena.textures.exists('tope')) crearTexturaTope(escena);
    // El dibujo mira al norte, con su línea más fuerte en el origen.
    const tope = (l: Lado) => escena.add.image(0, 0, 'tope').setOrigin(0.5, TOPE.fuera / (TOPE.fuera + TOPE.dentro)).setRotation(GIRO[l]).setDepth(capas.topes).setVisible(false);
    this.#topes = { N: tope('N'), S: tope('S'), E: tope('E'), O: tope('O') };
  }

  /** Al empezar el nivel de nuevo. */
  limpiar(): void {
    this.#fuerza = { N: 0, S: 0, E: 0, O: 0 };
    for (const { velo } of this.#velos.values()) velo.destroy();
    this.#velos.clear();
  }

  /** `lado`: tamaño de una casilla. `x`, `y`: centro del carro. Todo en px de pantalla. */
  pintar(estado: SoloLectura<EstadoSim>, lado: number, x: number, y: number, delta: number): void {
    this.#pintarInicio(estado, lado);
    this.#pintarTopes(estado, lado / PISTA, x, y, delta);
    this.#pintarFlechas(estado, lado, delta);
  }

  #pintarInicio(estado: SoloLectura<EstadoSim>, lado: number): void {
    const { inicio, pistas } = this.#nivel;
    const p = inicio && pistas[this.#en(inicio.x, inicio.y) ?? -1];
    if (!p) return;
    const encendido = estadoBloque(estado, p.bloque) === 'activo';
    this.#inicio
      .setPosition((p.x + 0.5) * lado, (p.y + 0.5) * lado)
      .setDisplaySize(INICIO.tamano * lado, INICIO.tamano * lado)
      .setTint(encendido ? 0xffffff : ITEM_APAGADO.tinte)
      .setAlpha(encendido ? INICIO.opacidad : INICIO.opacidad * ITEM_APAGADO.opacidad);
  }

  #pintarTopes({ topes, carro, fin }: SoloLectura<EstadoSim>, escala: number, x: number, y: number, delta: number): void {
    const desliza = Math.hypot(carro.x - carro.previa.x, carro.y - carro.previa.y) > 0.01;
    for (const l of LADOS) {
      const topado = topes.includes(l) && !fin;
      const meta = topado ? (desliza ? TOPE.deslizando : TOPE.opacidad) : 0;
      // Lo que tarda en entrar y en salir es de 0 a su opacidad completa.
      const ms = (meta > this.#fuerza[l] ? TOPE.entradaMs : TOPE.salidaMs) / TOPE.opacidad;
      this.#fuerza[l] = acercar(this.#fuerza[l], meta, delta, ms);
      const [dx, dy] = VECINO[l];
      const cara = (CARRO / 2) * escala;
      this.#topes[l]
        .setVisible(this.#fuerza[l] > 0)
        .setAlpha(this.#fuerza[l])
        .setPosition(x + dx * cara, y + dy * cara)
        .setDisplaySize(TOPE.ancho * escala, (TOPE.fuera + TOPE.dentro) * escala);
    }
  }

  #pintarFlechas(estado: SoloLectura<EstadoSim>, lado: number, delta: number): void {
    const { pistas } = this.#nivel;
    const cruzados = brazosCruzados(pistas, this.#en, estado);
    for (const { pista, lado: l } of cruzados) {
      const clave = `${pista}:${l}`;
      if (this.#velos.has(clave)) continue;
      const velo = this.#escena.add.rectangle(0, 0, 1, 1).setOrigin(0).setDepth(this.#capaSuelo);
      this.#velos.set(clave, { velo, fuerza: 0 });
    }
    for (const [clave, v] of this.#velos) {
      const [i, l] = clave.split(':') as [string, Lado];
      const dentro = cruzados.some((c) => `${c.pista}:${c.lado}` === clave);
      v.fuerza = acercar(v.fuerza, dentro ? 1 : 0, delta, FLECHA_CRUZADA.cambioMs);
      if (!dentro && v.fuerza === 0) {
        v.velo.destroy();
        this.#velos.delete(clave);
        continue;
      }
      const p = pistas[Number(i)]!;
      const e = estadoPista(pistas, this.#en, estado, Number(i)).brazos[l];
      // Igual que el pintor: bordes en px enteros.
      const c = BRAZO[l];
      const px = (n: number): number => Math.round((n * lado) / PISTA + 1e-6);
      v.velo
        .setPosition(p.x * lado + px(c.x), p.y * lado + px(c.y))
        .setSize(px(c.x + c.w) - px(c.x), px(c.y + c.h) - px(c.y))
        .setFillStyle(color(ESTILO_V1.pasillo[e === 'activo' ? 'activo' : 'descubierto']))
        .setAlpha(v.fuerza * FLECHA_CRUZADA.atenuacion)
        .setVisible(e !== 'oculto');
    }
  }
}

/** Línea roja que se desvanece hacia fuera, hacia dentro y hacia sus puntas. */
function crearTexturaTope(escena: Phaser.Scene): void {
  const [w, h] = [64, 32];
  const textura = escena.textures.createCanvas('tope', w, h)!;
  const ctx = textura.getContext();
  const fondo = ctx.createLinearGradient(0, 0, 0, h);
  fondo.addColorStop(0, `${TOPE.color}00`);
  fondo.addColorStop(TOPE.fuera / (TOPE.fuera + TOPE.dentro), TOPE.color);
  fondo.addColorStop(1, `${TOPE.color}00`);
  ctx.fillStyle = fondo;
  ctx.fillRect(0, 0, w, h);
  ctx.globalCompositeOperation = 'destination-in';
  const ancho = ctx.createLinearGradient(0, 0, w, 0);
  ancho.addColorStop(0, '#0000');
  ancho.addColorStop(0.2, '#000');
  ancho.addColorStop(0.8, '#000');
  ancho.addColorStop(1, '#0000');
  ctx.fillStyle = ancho;
  ctx.fillRect(0, 0, w, h);
  textura.refresh();
}
