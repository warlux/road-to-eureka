// Dibuja el mapa del mundo de v1 y mueve el carro por él (plan, 6.4 y T6.1). Las reglas están en `nucleo/overworld.ts`.
// Todo se coloca en px de pantalla, como en `EscenaNivel`: `#escala` son los px de pantalla de cada px del mapa.
import * as Phaser from 'phaser';
import {
  avanzarViaje, camino, estadoNodo, NODO, nodoDe, partir, posicionViaje, salidasAbiertas, sePuedeEntrar, tramosCerrados,
  type Completados, type EstadoNodo, type Llegada, type NodoMundo, type Overworld, type Viaje,
} from '../nucleo/overworld.ts';
import { VECINO, type Lado } from '../nucleo/pistas.ts';
import { ESCUELA, pintarEscuela } from '../pintor/escuela.ts';
import { GIRO } from '../pintor/pintor.ts';
import { MUNDO_VISTA } from './ajustes.ts';
import { DELTA_MAX_MS } from './bucle.ts';
import imagenCarro from './imagenes/mundo/carro.png';
import imagenMundo from './imagenes/mundo/mundo.png';
import imagenNodo from './imagenes/mundo/nodo.png';
import imagenNodoCompletado from './imagenes/mundo/nodoCompletado.png';
import imagenNodoElegido from './imagenes/mundo/nodoElegido.png';

export interface OpcionesMundo {
  readonly mundo: Overworld;
  readonly viaje: Viaje;
  readonly completados: Completados;
  /** Los que ya estaban completados la última vez que se vio el mapa: lo que se haya abierto desde entonces se ve abrirse. */
  readonly vistos: Completados;
  /** Dirección pulsada, o `null`. */
  readonly leerLado: () => Lado | null;
  /** Direcciones que se mantienen pulsadas, para mover la vista. */
  readonly leerPaneo: () => { readonly dx: number; readonly dy: number };
  readonly enPausa: () => boolean;
  readonly alDibujar: (escena: EscenaMundo, novedades: readonly NovedadMundo[]) => void;
}

export type NovedadMundo =
  | { readonly tipo: 'parte' }
  | ({ readonly tipo: 'llega' } & Llegada)
  /** Quiere ir por donde aún no se puede. */
  | { readonly tipo: 'cerrado'; readonly tras: string }
  | { readonly tipo: 'caminoAbierto' };

const CAPA = { mapa: 0, escuela: 0.5, tramo: 1, nodo: 2, marca: 3, flechas: 4, barrera: 5, carro: 6 };
const COLOR = { oro: 0xffd21f, oscuro: 0x1a1208, rojo: 0xb30d17, blanco: 0xf4f4f4, verde: 0x1f9d3a, gris: 0x39434a };
const CENTRO = NODO / 2;

type Imagen = Phaser.GameObjects.Image;

export class EscenaMundo extends Phaser.Scene {
  readonly #opciones: OpcionesMundo;
  readonly #movimientoReducido = window.matchMedia('(prefers-reduced-motion: reduce)');
  #escala = 0;
  #fondo!: Imagen;
  /** Junto a la carretera, la escuela de manejo: el nivel de práctica. */
  #escuela: { readonly imagen: Imagen; readonly x: number; readonly y: number } | null = null;
  #nodos: { readonly nodo: NodoMundo; readonly imagen: Imagen }[] = [];
  #marcas!: Phaser.GameObjects.Graphics;
  #tramos!: Phaser.GameObjects.Graphics;
  #flechas!: Phaser.GameObjects.Graphics;
  #barreras!: Phaser.GameObjects.Graphics;
  #carro!: Imagen;
  #giro = 0;
  /** Centro de la cámara, en px del mapa. */
  #camara: { x: number; y: number } | null = null;
  /** Hacia dónde mira la vista cuando se ha separado del carro, en px del mapa. */
  #libre: { x: number; y: number } | null = null;
  /** La vista se mueve con las flechas, en vez del carro. */
  #conTeclas = false;
  /** Lado que estaba pulsado en el fotograma anterior: mantenerlo no insiste. */
  #lado: Lado | null = null;
  /** Lados que faltan para llegar al nodo que se ha pulsado con el ratón. */
  #ruta: Lado[] = [];
  /** Ms desde que se ve. */
  #t = 0;
  /** Ms desde que empezaron a abrirse los tramos nuevos. `null` si no hay ninguno por abrir. */
  #abriendo: number | null = null;

  constructor(opciones: OpcionesMundo) {
    super('mundo');
    this.#opciones = opciones;
    this.#giro = GIRO[opciones.viaje.mira];
    if (tramosCerrados(opciones.mundo, opciones.vistos).length > tramosCerrados(opciones.mundo, opciones.completados).length) this.#abriendo = -MUNDO_VISTA.abreTrasMs;
  }

  preload(): void {
    for (const [clave, ruta] of Object.entries({
      mundo: imagenMundo, 'mundo-carro': imagenCarro, nodo: imagenNodo, nodoElegido: imagenNodoElegido, nodoCompletado: imagenNodoCompletado,
    })) this.load.image(clave, ruta);
  }

  create(): void {
    this.#fondo = this.add.image(0, 0, 'mundo').setOrigin(0).setDepth(CAPA.mapa);
    this.#nodos = this.#opciones.mundo.nodos.filter((n) => n.nivel).map((nodo) => ({ nodo, imagen: this.add.image(0, 0, 'nodo').setDepth(CAPA.nodo) }));
    const practica = this.#opciones.mundo.nodos.find((n) => n.practica);
    if (practica) {
      if (!this.textures.exists('escuela')) {
        const textura = this.textures.createCanvas('escuela', ESCUELA.ancho, ESCUELA.alto)!;
        pintarEscuela(textura.getContext());
        textura.refresh();
      }
      const [x, y] = [practica.x + CENTRO - ESCUELA.x, practica.y + CENTRO - ESCUELA.y];
      this.#escuela = { imagen: this.add.image(0, 0, 'escuela').setOrigin(0).setDepth(CAPA.escuela), x, y };
    }
    const capa = (depth: number) => this.add.graphics().setDepth(depth);
    this.#tramos = capa(CAPA.tramo);
    this.#marcas = capa(CAPA.marca);
    this.#flechas = capa(CAPA.flechas);
    this.#barreras = capa(CAPA.barrera);
    this.#carro = this.add.image(0, 0, 'mundo-carro').setDepth(CAPA.carro);
  }

  get viaje(): Readonly<Viaje> {
    return this.#opciones.viaje;
  }

  /** Mientras no se ha visto abrirse, el camino sigue pareciendo cerrado. */
  get completadosVisibles(): Completados {
    return this.#abriendo !== null && this.#abriendo < MUNDO_VISTA.barreraMs ? this.#opciones.vistos : this.#opciones.completados;
  }

  estadoDe(nodo: NodoMundo): EstadoNodo {
    return estadoNodo(this.#opciones.mundo, nodo, this.completadosVisibles);
  }

  /** Nodo con nivel en el que está parado el carro. */
  get parada(): NodoMundo | null {
    const { mundo, viaje } = this.#opciones;
    const nodo = nodoDe(mundo, viaje.nodo);
    return viaje.hacia || !nodo.nivel ? null : nodo;
  }

  /** La vista está separada del carro. */
  get explorando(): boolean {
    return this.#libre !== null;
  }

  /** Separa la vista del carro para moverla con las flechas. */
  explorar(): void {
    this.#conTeclas = true;
    this.#libre = { ...this.#camara! };
  }

  /** La vista vuelve al carro, con suavidad. */
  volver(): void {
    this.#conTeclas = false;
    this.#libre = null;
  }

  /** Arrastra el mapa esos px de la página. */
  arrastrar(dx: number, dy: number): void {
    const e = this.#escala * this.scale.zoom;
    const { x, y } = this.#libre ?? this.#camara!;
    this.#libre = this.#dentro({ x: x - dx / e, y: y - dy / e });
    this.#camara = { ...this.#libre }; // pegado al ratón
  }

  /** Centro de cámara más cercano que no enseña nada fuera de la imagen. */
  #dentro({ x, y }: { readonly x: number; readonly y: number }): { x: number; y: number } {
    const { ancho, alto } = this.#opciones.mundo;
    const [medioX, medioY] = [this.scale.width / this.#escala / 2, this.scale.height / this.#escala / 2];
    return { x: Phaser.Math.Clamp(x, medioX, ancho - medioX), y: Phaser.Math.Clamp(y, medioY, alto - medioY) };
  }

  /** Va hasta un nodo por el camino más corto. `false` si no se puede. */
  irA(nodo: NodoMundo): boolean {
    const { mundo, viaje, completados } = this.#opciones;
    this.volver();
    if (viaje.hacia) return true;
    const ruta = camino(mundo, viaje.nodo, nodo.id, completados);
    this.#ruta = ruta ?? [];
    return ruta !== null;
  }

  /** Punto del mapa a px de la página respecto a la esquina del canvas. */
  enPagina(x: number, y: number): { x: number; y: number } {
    const { scrollX, scrollY } = this.cameras.main;
    const { zoom } = this.scale;
    return { x: (x * this.#escala - scrollX) * zoom, y: (y * this.#escala - scrollY) * zoom };
  }

  /** Nodo con nivel que hay en un punto de la página, respecto a la esquina del canvas. */
  nodoEn(x: number, y: number): NodoMundo | null {
    const radio = CENTRO * this.#escala * this.scale.zoom;
    return this.#nodos.find(({ nodo }) => {
      const p = this.enPagina(nodo.x + CENTRO, nodo.y + CENTRO);
      return Math.hypot(p.x - x, p.y - y) <= radio;
    })?.nodo ?? null;
  }

  get carroEnPagina(): { x: number; y: number } {
    const { x, y } = posicionViaje(this.#opciones.mundo, this.#opciones.viaje);
    return this.enPagina(x, y);
  }

  override update(): void {
    const pausa = this.#opciones.enPausa();
    const delta = pausa ? 0 : Math.min(this.game.loop.rawDelta, DELTA_MAX_MS);
    this.#t += delta;
    const novedades = pausa ? [] : this.#mover(delta);
    this.#dibujar(delta);
    this.#opciones.alDibujar(this, novedades);
  }

  #mover(delta: number): NovedadMundo[] {
    const { mundo, viaje, completados, leerLado } = this.#opciones;
    const novedades: NovedadMundo[] = [];
    if (this.#abriendo !== null) {
      const antes = this.#abriendo;
      this.#abriendo += delta;
      if (antes < 0 && this.#abriendo >= 0) novedades.push({ tipo: 'caminoAbierto' });
      if (this.#abriendo > MUNDO_VISTA.barreraMs + MUNDO_VISTA.estelaMs) this.#abriendo = null;
    }

    for (const llegada of avanzarViaje(mundo, viaje, delta, completados)) {
      novedades.push({ tipo: 'llega', ...llegada });
      if (llegada.sigue) this.#ruta.shift(); // el nodo de paso ya ha tomado ese lado
    }
    if (this.#conTeclas) this.#panear(delta);
    const lado = this.#conTeclas ? null : leerLado();
    const pulsado = lado !== this.#lado ? lado : null;
    // En marcha se espera: lo que siga pulsado al llegar, cuenta entonces.
    if (!viaje.hacia || lado === null || lado === viaje.mira) this.#lado = lado;
    if (pulsado) this.#ruta = [];
    const quiere = viaje.hacia ? null : (pulsado ?? this.#ruta.shift() ?? null);
    if (quiere) {
      this.volver();
      const nodo = nodoDe(mundo, viaje.nodo);
      const que = partir(mundo, viaje, quiere, completados);
      if (que === 'parte') novedades.push({ tipo: 'parte' });
      if (que === 'cerrado') novedades.push({ tipo: 'cerrado', tras: nodo.salidas[quiere]!.tras! });
    }
    return novedades;
  }

  #panear(delta: number): void {
    const { dx, dy } = this.#opciones.leerPaneo();
    const d = (MUNDO_VISTA.paneo * delta) / 1000 / (dx && dy ? Math.SQRT2 : 1);
    this.#libre = this.#dentro({ x: this.#libre!.x + dx * d, y: this.#libre!.y + dy * d });
  }

  #dibujar(delta: number): void {
    const { mundo, viaje } = this.#opciones;
    const { width, height } = this.scale;
    const e = (this.#escala = height / MUNDO_VISTA.alto);
    this.#fondo.setScale(e);
    this.#escuela?.imagen.setPosition(this.#escuela.x * e, this.#escuela.y * e).setScale(e);

    const carro = posicionViaje(mundo, viaje);
    const dentro = this.#dentro(this.#libre ?? carro);
    const sigue = this.#camara && !this.#movimientoReducido.matches ? 1 - Math.exp(-delta / MUNDO_VISTA.camaraMs) : 1;
    const camara = (this.#camara ??= { ...dentro });
    camara.x += (dentro.x - camara.x) * sigue;
    camara.y += (dentro.y - camara.y) * sigue;
    // Redondear podría asomar medio px por un borde.
    this.cameras.main.setScroll(
      Phaser.Math.Clamp(Math.round(camara.x * e - width / 2), 0, Math.floor(mundo.ancho * e - width)),
      Phaser.Math.Clamp(Math.round(camara.y * e - height / 2), 0, Math.floor(mundo.alto * e - height)),
    );

    this.#giro = Phaser.Math.Angle.RotateTo(this.#giro, GIRO[viaje.mira], (MUNDO_VISTA.giro * delta) / 1000);
    this.#carro.setPosition(carro.x * e, carro.y * e).setScale(e).setRotation(this.#giro);
    this.#dibujarNodos(e);
    this.#dibujarFlechas(e);
    this.#dibujarBarreras(e);
  }

  /** Oro: se puede jugar. Gris: ya no. Oscuro: todavía no. Una señal en la esquina lo dice también sin color. */
  #dibujarNodos(e: number): void {
    const { mundo } = this.#opciones;
    const parada = this.parada;
    const g = this.#marcas.clear();
    for (const { nodo, imagen } of this.#nodos) {
      const estado = this.estadoDe(nodo);
      const entra = sePuedeEntrar(mundo, nodo, this.completadosVisibles);
      const [x, y] = [(nodo.x + CENTRO) * e, (nodo.y + CENTRO) * e];
      const late = entra && !this.#movimientoReducido.matches ? 1 + 0.035 * Math.sin(this.#t / 320) : 1;
      imagen
        .setTexture(entra ? (parada === nodo ? 'nodoElegido' : 'nodo') : 'nodoCompletado')
        .setPosition(x, y)
        .setScale(e * late)
        .setTint(estado === 'cerrado' ? 0x5c6670 : 0xffffff);
      if (estado === 'cerrado') this.#candado(g, x, y, e);
      if (estado === 'proximamente' && parada !== nodo) for (const i of [-1, 0, 1]) g.fillStyle(COLOR.gris).fillCircle(x + i * 17 * e, y, 5.5 * e);
      if (estado === 'completado') {
        const [cx, cy] = [x + 33 * e, y - 33 * e];
        g.fillStyle(COLOR.blanco).fillCircle(cx, cy, 17 * e).fillStyle(COLOR.verde).fillCircle(cx, cy, 14 * e);
        g.lineStyle(4.5 * e, COLOR.blanco).beginPath().moveTo(cx - 7 * e, cy).lineTo(cx - 2 * e, cy + 5.5 * e).lineTo(cx + 7.5 * e, cy - 5.5 * e).strokePath();
      }
    }
  }

  #candado(g: Phaser.GameObjects.Graphics, x: number, y: number, e: number): void {
    g.lineStyle(6 * e, COLOR.blanco).beginPath().arc(x, y - 6 * e, 10 * e, Math.PI, 0).strokePath();
    g.fillStyle(COLOR.blanco).fillRoundedRect(x - 16 * e, y - 6 * e, 32 * e, 25 * e, 4 * e);
    g.fillStyle(COLOR.gris).fillCircle(x, y + 4 * e, 4 * e).fillRect(x - 1.8 * e, y + 4 * e, 3.6 * e, 9 * e);
  }

  /** Hacia dónde se puede ir desde donde está parado. */
  #dibujarFlechas(e: number): void {
    const { mundo, viaje } = this.#opciones;
    const g = this.#flechas.clear();
    if (viaje.hacia) return;
    const nodo = nodoDe(mundo, viaje.nodo);
    const pulso = this.#movimientoReducido.matches ? 0 : 4 * Math.sin(this.#t / 190);
    for (const l of salidasAbiertas(nodo, this.completadosVisibles)) {
      const [dx, dy] = VECINO[l];
      /** Punto a `a` px hacia delante y `b` de lado. */
      const p = (a: number, b: number): Phaser.Math.Vector2 => {
        const d = 66 + pulso + a;
        return new Phaser.Math.Vector2((nodo.x + CENTRO + dx * d - dy * b) * e, (nodo.y + CENTRO + dy * d + dx * b) * e);
      };
      const punta = [p(15, 0), p(-3, 17), p(2, 0), p(-3, -17)];
      g.lineStyle(5 * e, COLOR.oscuro).strokePoints(punta, true, true).fillStyle(COLOR.oro).fillPoints(punta, true);
    }
  }

  /** Vallas de los caminos cerrados. Al abrirse, sus dos mitades se apartan y una estela recorre lo que se ha abierto. */
  #dibujarBarreras(e: number): void {
    const { mundo, vistos, completados } = this.#opciones;
    const g = this.#barreras.clear();
    const estela = this.#tramos.clear();
    const cerrados = tramosCerrados(mundo, completados);
    for (const t of tramosCerrados(mundo, this.#abriendo === null ? completados : vistos)) {
      const seAbre = !cerrados.some((c) => c.nodo === t.nodo && c.lado === t.lado);
      const abre = seAbre ? Phaser.Math.Clamp(this.#abriendo! / MUNDO_VISTA.barreraMs, 0, 1) : 0;
      const destino = nodoDe(mundo, t.nodo.salidas[t.lado]!.a);
      const [x, y] = [(t.nodo.x + destino.x) / 2 + CENTRO, (t.nodo.y + destino.y) / 2 + CENTRO];
      const vertical = VECINO[t.lado][0] !== 0; // la valla cruza el camino
      const aparta = 46 * abre ** 2;
      const alpha = 1 - abre ** 3;
      if (alpha > 0) {
        for (const m of [-1, 1]) {
          for (let i = 0; i < 3; i++) {
            const a = m === 1 ? i * 14 : -(i + 1) * 14;
            const caja = (margen: number, color: number): void => {
              const [u, v, w, h] = [a + m * aparta - margen, -8 - margen, 14 + 2 * margen, 16 + 2 * margen];
              g.fillStyle(color, alpha);
              if (vertical) g.fillRect((x + v) * e, (y + u) * e, h * e, w * e);
              else g.fillRect((x + u) * e, (y + v) * e, w * e, h * e);
            };
            caja(2.5, COLOR.oscuro);
          }
          for (let i = 0; i < 3; i++) {
            const a = (m === 1 ? i * 14 : -(i + 1) * 14) + m * aparta;
            g.fillStyle((i + (m === 1 ? 0 : 1)) % 2 ? COLOR.rojo : COLOR.blanco, alpha);
            if (vertical) g.fillRect((x - 8) * e, (y + a) * e, 16 * e, 14 * e);
            else g.fillRect((x + a) * e, (y - 8) * e, 14 * e, 16 * e);
          }
        }
      }
      if (seAbre && !this.#movimientoReducido.matches) this.#dibujarEstela(estela, t.nodo, t.lado, this.#abriendo! - MUNDO_VISTA.barreraMs * 0.6, e);
    }
  }

  #dibujarEstela(g: Phaser.GameObjects.Graphics, nodo: NodoMundo, lado: Lado, t: number, e: number): void {
    if (t < 0) return;
    const { mundo, completados } = this.#opciones;
    // Un carro imaginario que hace el recorrido entero.
    const viaje: Viaje = { nodo: nodo.id, hacia: lado, avance: 0, mira: lado };
    const PUNTOS = 26;
    for (let i = 0; i < PUNTOS; i++) {
      const v = { ...viaje };
      const cuando = t - (PUNTOS - 1 - i) * 16;
      if (cuando < 0) continue;
      avanzarViaje(mundo, v, cuando, completados);
      if (!v.hacia) continue;
      const { x, y } = posicionViaje(mundo, v);
      g.fillStyle(COLOR.oro, (0.75 * (i + 1)) / PUNTOS).fillCircle(x * e, y * e, (4 + (14 * i) / PUNTOS) * e);
    }
  }
}
