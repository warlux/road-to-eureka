// Dibuja lo que queda tras el golpe (plan, T5.7): va por encima de la pista y por debajo de todo lo que está vivo.
import type * as Phaser from 'phaser';
import { JEFE_CAJA, PISTA } from '../nucleo/constantes.ts';
import { ejeDelCamino } from '../nucleo/muros.ts';
import type { PistaNivel } from '../nucleo/nivel.ts';
import type { Tablero } from '../nucleo/pistas.ts';
import type { EstadoSim, SoloLectura } from '../nucleo/sim/estado.ts';
import { GIRO } from '../pintor/pintor.ts';
import { pintarResto, VARIANTES, type Resto } from '../pintor/restos.ts';
import { DERROTA, ITEM_APAGADO } from './ajustes.ts';
import type { Texturas } from './CapaItems.ts';
import { esperaDe, restoDe } from './restos.ts';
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
  /** La chatarra de cada jefe vencido, por su casa. `t`: ms que lleva, negativos mientras dura su explosión. */
  readonly #jefes = new Map<number, { readonly imagen: Imagen; opacidad: number; t: number }>();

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
    for (const { imagen } of this.#jefes.values()) imagen.destroy();
    this.#jefes.clear();
  }

  /** Cuando cambia lo que se ve del laberinto. `lado`: tamaño de una casilla. */
  colocar(estado: SoloLectura<EstadoSim>, lado: number): void {
    this.#colocarJefes(estado, lado);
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
        .setTexture(this.#textura(resto, (p.x * 7 + p.y * 3) % VARIANTES, ejeDelCamino(p)))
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

  /** La chatarra queda donde cayó, no en el centro de una pista, y vuelta hacia donde iba. */
  #colocarJefes(estado: SoloLectura<EstadoSim>, lado: number): void {
    for (const { casa, x, y, mira } of estado.vencidos) {
      const visto = estadoBloque(estado, this.#pistas[casa]!.bloque);
      let ficha = this.#jefes.get(casa);
      if (!ficha) this.#jefes.set(casa, (ficha = { imagen: this.#escena.add.image(0, 0, '__DEFAULT').setDepth(this.#capa), opacidad: 1, t: ENTRA_MS }));
      ficha.opacidad = visto === 'activo' ? 1 : ITEM_APAGADO.opacidad;
      ficha.imagen
        .setTexture(this.#textura('chatarra', casa % VARIANTES))
        .setPosition(((x + JEFE_CAJA.w / 2) / PISTA) * lado, ((y + JEFE_CAJA.h / 2) / PISTA) * lado)
        .setRotation(GIRO[mira])
        .setTint(visto === 'activo' ? 0xffffff : ITEM_APAGADO.tinte)
        .setAlpha(ficha.t < ENTRA_MS ? 0 : ficha.opacidad)
        .setVisible(visto !== 'oculto');
    }
  }

  /** Acaba de caer un jefe: su chatarra se ve cuando termina de estallar. */
  caer(casa: number): void {
    const ficha = this.#jefes.get(casa);
    if (!ficha) return;
    ficha.t = -DERROTA.estallaMs;
    ficha.imagen.setAlpha(0);
  }

  /** Lo de la pista `i` acaba de ocurrir: su resto espera a que termine lo que lo deja, `espera` ms si se sabe. */
  nacer(i: number, estado: SoloLectura<EstadoSim>, espera?: number): void {
    const fin = estado.itemsGastados[i];
    const resto = restoDe(this.#pistas, estado, i);
    if (!fin || !resto) return;
    this.#nuevos.set(i, -(espera ?? esperaDe(resto, fin === 'destruido')));
    this.#imagenes.get(i)?.imagen.setAlpha(0);
  }

  /** En cada fotograma. */
  avanzar(delta: number): void {
    for (const ficha of this.#jefes.values()) {
      if (ficha.t >= ENTRA_MS) continue;
      ficha.t += delta;
      ficha.imagen.setAlpha(ficha.opacidad * Math.min(1, Math.max(0, ficha.t / ENTRA_MS)));
    }
    for (const [i, lleva] of this.#nuevos) {
      const t = lleva + delta;
      const ficha = this.#imagenes.get(i);
      ficha?.imagen.setAlpha(ficha.opacidad * Math.min(1, Math.max(0, t / ENTRA_MS)));
      if (t >= ENTRA_MS) this.#nuevos.delete(i);
      else this.#nuevos.set(i, t);
    }
  }

  #textura(resto: Resto, variante: number, camino: Tablero | null = null): string {
    // Solo el del peaje cambia con el camino.
    const eje = resto === 'cadena' || resto === 'peajeRoto' ? camino : null;
    return this.#texturas(`resto:${resto}:${variante}:${eje}`, 1, (ctx, d) => pintarResto(ctx, resto, variante, d, eje));
  }
}
