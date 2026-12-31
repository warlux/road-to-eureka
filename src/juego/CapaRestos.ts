// Dibuja lo que queda tras el golpe (plan, T5.7): va por encima de la pista y por debajo de todo lo que está vivo.
import type * as Phaser from 'phaser';
import type { PistaNivel } from '../nucleo/nivel.ts';
import type { EstadoSim, SoloLectura } from '../nucleo/sim/estado.ts';
import { pintarResto, VARIANTES, type Resto } from '../pintor/restos.ts';
import { ITEM_APAGADO } from './ajustes.ts';
import type { Texturas } from './CapaItems.ts';
import { esperaDe, Quemaduras, restoDe } from './restos.ts';
import { claveMancha } from './Sellos.ts';
import { estadoBloque } from './vision.ts';

type Imagen = Phaser.GameObjects.Image;
/** Lo que tarda en verse entero un resto recién hecho. */
const ENTRA_MS = 160;

export class CapaRestos {
  readonly #escena: Phaser.Scene;
  readonly #pistas: readonly PistaNivel[];
  readonly #texturas: Texturas;
  readonly #capa: number;
  /** Por pista. `opacidad`: la suya, cuando ya se ve entero. */
  readonly #imagenes = new Map<number, { readonly imagen: Imagen; opacidad: number }>();
  /** Ms que lleva cada resto recién hecho, negativos mientras espera a verse. */
  readonly #nuevos = new Map<number, number>();
  readonly #quemaduras = new Quemaduras();
  readonly #manchas: Imagen[] = [];

  constructor(escena: Phaser.Scene, pistas: readonly PistaNivel[], texturas: Texturas, capa: number) {
    this.#escena = escena;
    this.#pistas = pistas;
    this.#texturas = texturas;
    this.#capa = capa;
  }

  /** Empieza otra partida. */
  limpiar(): void {
    for (const { imagen } of this.#imagenes.values()) imagen.destroy();
    this.#imagenes.clear();
    this.#nuevos.clear();
    this.#quemaduras.lista = [];
  }

  /** Cuando cambia lo que se ve del laberinto. `lado`: tamaño de una casilla. */
  colocar(estado: SoloLectura<EstadoSim>, lado: number): void {
    const quedan = new Set<number>();
    for (const clave of Object.keys(estado.itemsGastados)) {
      const i = Number(clave);
      const resto = restoDe(this.#pistas, estado, i);
      if (!resto) continue;
      quedan.add(i);
      const p = this.#pistas[i]!;
      let ficha = this.#imagenes.get(i);
      if (!ficha) this.#imagenes.set(i, (ficha = { imagen: this.#escena.add.image(0, 0, '__DEFAULT').setOrigin(0).setDepth(this.#capa), opacidad: 1 }));
      const encendido = estadoBloque(estado, p.bloque) === 'activo';
      ficha.opacidad = encendido ? 1 : ITEM_APAGADO.opacidad;
      ficha.imagen
        .setTexture(this.#textura(resto, (p.x * 7 + p.y * 3) % VARIANTES))
        .setPosition(p.x * lado, p.y * lado)
        .setTint(encendido ? 0xffffff : ITEM_APAGADO.tinte)
        .setAlpha(this.#nuevos.has(i) ? 0 : ficha.opacidad);
    }
    for (const [i, { imagen }] of this.#imagenes) {
      if (quedan.has(i)) continue;
      imagen.destroy();
      this.#imagenes.delete(i);
      this.#nuevos.delete(i);
    }
  }

  /** Lo de la pista `i` acaba de ocurrir: su resto espera a que termine lo que lo deja, `espera` ms si se sabe. */
  nacer(i: number, estado: SoloLectura<EstadoSim>, espera?: number): void {
    const fin = estado.itemsGastados[i];
    const resto = restoDe(this.#pistas, estado, i);
    if (!fin || !resto) return;
    this.#nuevos.set(i, -(espera ?? esperaDe(resto, fin === 'destruido')));
    this.#imagenes.get(i)?.imagen.setAlpha(0);
  }

  /** Una explosión marca el suelo. En casillas. */
  quemar(x: number, y: number, de: 'tnt' | 'derrota'): void {
    this.#quemaduras.agregar(x, y, de);
  }

  /** En cada fotograma. */
  avanzar(delta: number, lado: number): void {
    for (const [i, lleva] of this.#nuevos) {
      const t = lleva + delta;
      const ficha = this.#imagenes.get(i);
      ficha?.imagen.setAlpha(ficha.opacidad * Math.min(1, Math.max(0, t / ENTRA_MS)));
      if (t >= ENTRA_MS) this.#nuevos.delete(i);
      else this.#nuevos.set(i, t);
    }
    this.#quemaduras.avanzar(delta);
    const { lista } = this.#quemaduras;
    for (let n = 0; n < Math.max(lista.length, this.#manchas.length); n++) {
      const q = lista[n];
      const imagen = (this.#manchas[n] ??= this.#escena.add.image(0, 0, claveMancha('mancha')).setTint(0x2a1c10).setDepth(this.#capa - 0.1));
      imagen.setVisible(q !== undefined);
      if (!q) continue;
      const queda = q.sobra === null ? 1 : 1 - q.sobra / Quemaduras.BORRA_MS;
      imagen
        .setPosition(q.x * lado, q.y * lado)
        .setScale((q.radio * lado) / 64)
        .setRotation(q.x * 40 + q.y * 17)
        .setAlpha(0.46 * queda * Math.min(1, Math.max(0, q.t / ENTRA_MS)));
    }
  }

  #textura(resto: Resto, variante: number): string {
    return this.#texturas(`resto:${resto}:${variante}`, 1, (ctx, d) => pintarResto(ctx, resto, variante, d));
  }
}
