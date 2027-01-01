// Dibujo de los items sobre las pistas (plan, T4.1 y 9.2).
import type * as Phaser from 'phaser';
import { CARRO, PISTA } from '../nucleo/constantes.ts';
import type { PistaNivel } from '../nucleo/nivel.ts';
import type { EstadoSim, SoloLectura } from '../nucleo/sim/estado.ts';
import { CONTORNO_ITEM, DESCUBRIR_MS, ITEM_APAGADO, PUAS } from './ajustes.ts';
import { dibujoEn, escalaDe, IMAGENES_ITEMS, muroDe, peajeDe, peajeEn, type DibujoItem, type DibujoPista } from './imagenesItems.ts';
import { pintarMuro } from '../pintor/muro.ts';
import type { Destino } from '../pintor/pintor.ts';
import { pintarPeaje, pintarPuas, tumbarPeaje } from '../pintor/restos.ts';
import { Asomo } from './restos.ts';
import { estadoBloque } from './vision.ts';

/** Da la clave de una textura de una casilla, creándola con `pintar` si no existe. */
export type Texturas = (clave: string, casillas: number, pintar: (ctx: CanvasRenderingContext2D, d: Destino) => void) => string;

export const claveImagen = (dibujo: DibujoPista): string => `item-${dibujo}`;

/** Distancia hasta la que se ve algo en el área de juego, en casillas. */
const A_LA_VISTA = 3;

/** Dibujo que corresponde a la pista `i`, o `null` si no hay nada que ver en ella. */
export function dibujoDe(pistas: readonly PistaNivel[], estado: SoloLectura<EstadoSim>, i: number): DibujoPista | null {
  const { bloque } = pistas[i]!;
  const item = estado.repuestos[i] ?? pistas[i]!.item;
  const gastado = estado.itemsGastados[i];
  if (!item || gastado === 'destruido' || estadoBloque(estado, bloque) === 'oculto') return null;
  if (item === 'peaje' && gastado) return peajeEn(pistas[i]!, 'peajePagado');
  if (gastado) return null; // queda su resto: `restos.ts`
  return dibujoEn(pistas[i]!, item);
}

/** Imagen ampliada con un contorno oscuro: así se distingue sobre el verde y sobre el amarillo. `lado`: el total, con su `margen`, en px de mundo. */
export function conContorno(imagen: CanvasImageSource, lado = 100, margen = 0): HTMLCanvasElement {
  const AMPLIACION = 4; // sin suavizar, para que los píxeles sigan nítidos al ajustarla luego a la casilla
  const lienzo = (): [HTMLCanvasElement, CanvasRenderingContext2D] => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = lado * AMPLIACION;
    const ctx = canvas.getContext('2d')!;
    ctx.imageSmoothingEnabled = false;
    return [canvas, ctx];
  };
  const [silueta, s] = lienzo();
  const [m, ancho] = [margen * AMPLIACION, (lado - 2 * margen) * AMPLIACION];
  s.drawImage(imagen, m, m, ancho, ancho);
  s.globalCompositeOperation = 'source-in';
  s.fillStyle = CONTORNO_ITEM.color;
  s.fillRect(0, 0, silueta.width, silueta.height);
  const [salida, ctx] = lienzo();
  const r = CONTORNO_ITEM.grosor * AMPLIACION;
  for (let a = 0; a < 16; a++) ctx.drawImage(silueta, r * Math.cos((a * Math.PI) / 8), r * Math.sin((a * Math.PI) / 8));
  ctx.drawImage(imagen, m, m, ancho, ancho);
  return salida;
}

/** Se recogen al usarlos y vuelven a salir cuando su zona se activa otra vez (T5.7). */
const asoma = (item: string | undefined): item is 'clavos' | 'peaje' => item === 'clavos' || item === 'peaje';

export class CapaItems {
  readonly #escena: Phaser.Scene;
  readonly #pistas: readonly PistaNivel[];
  readonly #texturas: Texturas;
  readonly #capa: number;
  readonly #imagenes = new Map<number, Phaser.GameObjects.Image>();
  readonly #contornos = new Map<string, HTMLCanvasElement>();
  /** Púas y cadenas de peaje. */
  readonly #asomo = new Asomo();
  #estado: SoloLectura<EstadoSim> | null = null;
  #lado = 0;

  static cargar(escena: Phaser.Scene): void {
    for (const [dibujo, ruta] of Object.entries(IMAGENES_ITEMS)) escena.load.image(claveImagen(dibujo as DibujoItem), ruta);
  }

  constructor(escena: Phaser.Scene, pistas: readonly PistaNivel[], texturas: Texturas, capa: number) {
    this.#escena = escena;
    this.#pistas = pistas;
    this.#texturas = texturas;
    this.#capa = capa;
    pistas.forEach((p, i) => {
      if (p.item && dibujoEn(p, p.item) && p.item !== 'robaObjetos') this.#imagenes.set(i, this.#nueva(capa).setVisible(false));
    });
  }

  /**
   * Coloca cada item según el estado de su bloque. Con `aparecer`, los nuevos surgen a la vez que su pista. Devuelve
   * cuántas púas empiezan a salir a la vista, para que se oiga.
   */
  pintar(estado: SoloLectura<EstadoSim>, lado: number, aparecer: boolean): number {
    this.#lado = lado;
    this.#estado = estado;
    let salen = 0;
    for (const [i, imagen] of this.#imagenes) {
      const p = this.#pistas[i]!;
      if (this.#asomar(i, estado)) salen++;
      const nuevo = aparecer && !imagen.visible;
      this.#colocar(i, imagen);
      const encendido = estadoBloque(estado, p.bloque) === 'activo';
      imagen
        .setPosition((p.x + 0.5) * lado, (p.y + 0.5) * lado)
        .setTint(encendido ? 0xffffff : ITEM_APAGADO.tinte)
        .setAlpha(encendido ? 1 : ITEM_APAGADO.opacidad);
      if (nuevo && imagen.visible) this.#escena.tweens.add({ targets: imagen, alpha: { from: 0, to: imagen.alpha }, duration: DESCUBRIR_MS });
    }
    return salen;
  }

  /** Mueve lo que se esté recogiendo o saliendo. En cada fotograma. */
  avanzar(delta: number): void {
    const { enMarcha } = this.#asomo;
    this.#asomo.avanzar(delta);
    for (const i of enMarcha) this.#colocar(i, this.#imagenes.get(i)!);
  }

  /** Empieza otra partida: lo que cambie respecto a la anterior no se anima. */
  limpiar(): void {
    this.#asomo.limpiar();
  }

  /** Apunta si unas púas o una cadena están fuera o recogidas. Devuelve `true` si unas púas a la vista empiezan a salir. */
  #asomar(i: number, estado: SoloLectura<EstadoSim>): boolean {
    const { x, y, item, bloque } = this.#pistas[i]!;
    if (!asoma(item)) return false;
    const { carro, itemsGastados } = estado;
    const lejos = Math.hypot((x + 0.5) * PISTA - carro.x - CARRO / 2, (y + 0.5) * PISTA - carro.y - CARRO / 2) / PISTA;
    const fuera = itemsGastados[i] === undefined;
    const espera = fuera ? Math.min(PUAS.esperaMax, PUAS.porCasilla * Math.max(0, lejos - 1)) : item === 'clavos' ? PUAS.pinchanMs : 0;
    return this.#asomo.poner(i, fuera, espera) && item === 'clavos' && lejos < A_LA_VISTA && estadoBloque(estado, bloque) !== 'oculto';
  }

  /** Si se ve, y con qué dibujo. */
  #colocar(i: number, imagen: Phaser.GameObjects.Image): void {
    const estado = this.#estado!;
    const { item, bloque } = this.#pistas[i]!;
    if (!asoma(item) || estado.itemsGastados[i] === 'destruido') {
      const dibujo = dibujoDe(this.#pistas, estado, i);
      imagen.setVisible(dibujo !== null);
      if (dibujo) imagen.setTexture(this.#textura(dibujo));
      return;
    }
    // Con pocas alturas basta: así son unas pocas texturas para todas las del nivel.
    const alto = Math.round(this.#asomo.de(i) * PUAS.tamanos) / PUAS.tamanos;
    imagen.setVisible(estadoBloque(estado, bloque) !== 'oculto' && (item === 'peaje' || alto > 0));
    if (imagen.visible) imagen.setTexture(alto === 1 ? this.#textura(dibujoEn(this.#pistas[i]!, item)!) : this.#texturaAsomo(item, alto, peajeEn(this.#pistas[i]!, 'peaje') !== 'peaje'));
  }

  /** El item de la pista `i` sale del suelo. */
  surgir(i: number): void {
    const imagen = this.#imagenes.get(i);
    if (imagen?.visible) this.#escena.tweens.add({ targets: imagen, scale: { from: 0, to: 1 }, ease: 'Back.easeOut', duration: 520 });
  }

  /** Se está leyendo el cartel de la pista `i`: da un saltito, para que se vea cuál es. */
  saludar(i: number): void {
    const imagen = this.#imagenes.get(i);
    if (!imagen?.visible || this.#escena.tweens.isTweening(imagen)) return;
    this.#escena.tweens.add({ targets: imagen, y: { from: imagen.y, to: imagen.y - 0.07 * this.#lado }, yoyo: true, ease: 'Quad.easeOut', duration: 130 });
  }

  /** Una imagen suelta de un item, del tamaño de una casilla. */
  imagen(dibujo: DibujoPista): Phaser.GameObjects.Image {
    return this.#nueva(this.#capa, dibujo);
  }

  #nueva(capa: number, dibujo?: DibujoPista): Phaser.GameObjects.Image {
    return this.#escena.add.image(0, 0, dibujo ? this.#textura(dibujo) : '__DEFAULT').setDepth(capa);
  }

  #original(dibujo: DibujoItem): HTMLImageElement {
    return this.#escena.textures.get(claveImagen(dibujo)).getSourceImage() as HTMLImageElement;
  }

  #textura(dibujo: DibujoPista): string {
    const muro = muroDe(dibujo);
    const peaje = peajeDe(dibujo);
    return this.#conContorno(claveImagen(dibujo), () => {
      if (!muro && !peaje) return this.#original(dibujo as DibujoItem);
      const lienzo = document.createElement('canvas');
      lienzo.width = lienzo.height = PISTA;
      if (muro) pintarMuro(lienzo.getContext('2d')!, muro.item, muro.camino);
      else tumbarPeaje(lienzo.getContext('2d')!, this.#original(peaje!));
      return lienzo;
    }, (PISTA * (1 - escalaDe(dibujo))) / 2);
  }

  /** Unas púas o un peaje a medio salir. `tumbado`: el peaje está en un camino de norte a sur. */
  #texturaAsomo(item: 'clavos' | 'peaje', alto: number, tumbado: boolean): string {
    return this.#conContorno(`${claveImagen(item)}-${alto}${item === 'peaje' && tumbado ? '-V' : ''}`, () => {
      const ESCALA = 4;
      const nuevo = (): [HTMLCanvasElement, CanvasRenderingContext2D] => {
        const lienzo = document.createElement('canvas');
        lienzo.width = lienzo.height = PISTA * ESCALA;
        return [lienzo, lienzo.getContext('2d')!];
      };
      const [lienzo, ctx] = nuevo();
      if (item === 'clavos') pintarPuas(ctx, this.#original('clavos'), alto, ESCALA);
      else pintarPeaje(ctx, this.#original('peaje'), this.#original('peajePagado'), alto, ESCALA);
      if (item === 'clavos' || !tumbado) return lienzo;
      const [otro, suyo] = nuevo();
      tumbarPeaje(suyo, lienzo);
      return otro;
    });
  }

  /** `margen`: lo que se deja alrededor, en px de mundo. */
  #conContorno(clave: string, dibujar: () => CanvasImageSource, margen = 0): string {
    return this.#texturas(clave, 1, (ctx) => {
      let contorno = this.#contornos.get(clave);
      if (!contorno) this.#contornos.set(clave, (contorno = conContorno(dibujar(), PISTA, margen)));
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(contorno, 0, 0, this.#lado, this.#lado);
    });
  }
}
