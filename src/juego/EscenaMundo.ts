// El mapa del mundo (plan, 6.4 y T6.1): mueve el carro y la vista, y coordina lo demás, que dibuja cada uno lo suyo: `CaminosMundo`, las casillas y
// las vallas; `SitiosMundo`, la escuela y las tiendas; `HogarMundo`, la casa del principio, y `GruaMundo`. Las reglas están en `nucleo/overworld.ts`.
// Todo se coloca en px de pantalla, como en `EscenaNivel`: `#escala` son los px de pantalla de cada px del mapa.
import * as Phaser from 'phaser';
import {
  avanzarViaje, camino, estadoNodo, nodoDe, partir, posicionViaje, sePuedeEntrar, tramosCerrados,
  type Completados, type EstadoNodo, type Llegada, type NodoMundo, type Overworld, type Viaje,
} from '../nucleo/overworld.ts';
import type { Lado } from '../nucleo/pistas.ts';
import { pintarCarreteras } from '../pintor/carretera.ts';
import { CARRO_MUNDO } from '../pintor/carroMundo.ts';
import { pintarCoche } from '../pintor/coches.ts';
import { GIRO } from '../pintor/pintor.ts';
import { CASA_SITIO } from '../pintor/sitios.ts';
import { MUNDO_VISTA } from './ajustes.ts';
import { DELTA_MAX_MS } from './bucle.ts';
import { CaminosMundo } from './CaminosMundo.ts';
import { CAPA, CENTRO, DecoradoMundo, DETALLE, type Imagen } from './DecoradoMundo.ts';
import { GruaMundo } from './GruaMundo.ts';
import { HogarMundo } from './HogarMundo.ts';
import type { Remolque } from './remolque.ts';
import { SitiosMundo, type NovedadSitios } from './SitiosMundo.ts';
import imagenNodo from './imagenes/mundo/nodo.png';
import imagenNodoCompletado from './imagenes/mundo/nodoCompletado.png';
import imagenNodoElegido from './imagenes/mundo/nodoElegido.png';

export interface OpcionesMundo {
  readonly mundo: Overworld;
  readonly viaje: Viaje;
  readonly completados: Completados;
  /** Los que ya estaban completados la última vez que se vio el mapa: lo que se haya abierto desde entonces se ve abrirse. */
  readonly vistos: Completados;
  /** La grúa trae el carro hasta donde empieza el `viaje`. Mientras, no se puede conducir. */
  readonly remolque?: Remolque | null;
  /** El coche que se lleva: puede cambiar en un taller. */
  readonly coche: () => string;
  /** Nodos de las tiendas a las que ha llegado algo que aún no se ha visto. */
  readonly novedades: () => readonly string[];
  /** Nodos de las tiendas y los talleres que ya han abierto: a los demás no se ha llegado nunca. */
  readonly visitados: () => readonly string[];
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
  | { readonly tipo: 'caminoAbierto' }
  | NovedadSitios
  /** La grúa arranca con el carro detrás. */
  | { readonly tipo: 'remolca' };

export class EscenaMundo extends Phaser.Scene {
  readonly #opciones: OpcionesMundo;
  readonly #movimientoReducido = window.matchMedia('(prefers-reduced-motion: reduce)');
  #escala = 0;
  #fondo!: Imagen;
  #decorado!: DecoradoMundo;
  #caminos!: CaminosMundo;
  #sitios!: SitiosMundo;
  #hogar: HogarMundo | null = null;
  #grua: GruaMundo | null = null;
  #carro!: Imagen;
  #coche = '';
  #remolque: Remolque | null;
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
    this.#remolque = this.#movimientoReducido.matches ? null : (opciones.remolque ?? null);
    this.#giro = this.#remolque?.carro.angulo ?? GIRO[opciones.viaje.mira];
    if (tramosCerrados(opciones.mundo, opciones.vistos).length > tramosCerrados(opciones.mundo, opciones.completados).length) this.#abriendo = -MUNDO_VISTA.abreTrasMs;
  }

  preload(): void {
    for (const [clave, ruta] of Object.entries({
      nodo: imagenNodo, nodoElegido: imagenNodoElegido, nodoCompletado: imagenNodoCompletado,
    })) this.load.image(clave, ruta);
  }

  create(): void {
    const { ancho, alto, carreteras, plazas } = this.#opciones.mundo;
    if (!this.textures.exists('mundo')) {
      const textura = this.textures.createCanvas('mundo', ancho, alto)!;
      pintarCarreteras(textura.getContext(), carreteras, plazas);
      textura.refresh();
    }
    this.#fondo = this.add.image(0, 0, 'mundo').setOrigin(0).setDepth(CAPA.mapa);
    const decorado = (this.#decorado = new DecoradoMundo(this));
    const quieto = (): boolean => this.#movimientoReducido.matches;
    const opciones = { ...this.#opciones, quieto };
    this.#caminos = new CaminosMundo(decorado, opciones);
    this.#sitios = new SitiosMundo(decorado, opciones);
    // Una partida empieza a la puerta de casa.
    const inicio = nodoDe(opciones.mundo, opciones.mundo.inicio);
    if (!inicio.nivel) this.#hogar = new HogarMundo(decorado, inicio, quieto);
    this.#carro = this.#dibujoCoche(this.#opciones.coche()).setDepth(CAPA.carro);
    if (this.#remolque) this.#grua = new GruaMundo(decorado);
  }

  #dibujoCoche(id: string): Imagen {
    this.#coche = id;
    return this.#decorado.dibujo(`mundo-${id}`, CARRO_MUNDO, CARRO_MUNDO, (ctx) => pintarCoche(ctx, id));
  }

  get viaje(): Readonly<Viaje> {
    return this.#opciones.viaje;
  }

  /** De dónde sale lo que dice quien atiende en ese nodo, en px de la página respecto a la esquina del canvas. `null` si no atiende nadie. */
  bocaEnPagina(nodo: NodoMundo): { x: number; y: number } | null {
    const boca = this.#sitios.boca(nodo);
    if (!boca) return null;
    const { scrollX, scrollY } = this.cameras.main;
    const { zoom } = this.scale;
    return { x: (boca.x * this.#escala - scrollX) * zoom, y: (boca.y * this.#escala - scrollY) * zoom };
  }

  /** Mientras no se ha visto abrirse, el camino sigue pareciendo cerrado. */
  get completadosVisibles(): Completados {
    return this.#abriendo !== null && this.#abriendo < MUNDO_VISTA.barreraMs ? this.#opciones.vistos : this.#opciones.completados;
  }

  estadoDe(nodo: NodoMundo): EstadoNodo {
    return estadoNodo(this.#opciones.mundo, nodo, this.completadosVisibles);
  }

  /** Se puede jugar su nivel, o visitar su lugar, ahora. */
  entra(nodo: NodoMundo): boolean {
    return sePuedeEntrar(this.#opciones.mundo, nodo, this.completadosVisibles) && this.#sitios.abierto(nodo);
  }

  /** Nodo con nivel o con lugar en el que está parado el carro. */
  get parada(): NodoMundo | null {
    const { mundo, viaje } = this.#opciones;
    const nodo = nodoDe(mundo, viaje.nodo);
    return viaje.hacia || !(nodo.nivel || nodo.lugar) ? null : nodo;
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

  /** Está enseñando algo: cómo se abre un camino o una tienda, o la grúa. */
  get ocupado(): boolean {
    return this.#abriendo !== null || this.#remolque !== null || this.#sitios.ocupado;
  }

  /** La grúa todavía lo lleva. */
  get remolcado(): boolean {
    return this.#remolque !== null && !this.#remolque.entregado;
  }

  /** Centro del carro, en px del mapa. */
  get #posicion(): { readonly x: number; readonly y: number } {
    return this.remolcado ? this.#remolque!.carro : posicionViaje(this.#opciones.mundo, this.#opciones.viaje);
  }

  /** Va hasta un nodo por el camino más corto. `false` si no se puede. */
  irA(nodo: NodoMundo): boolean {
    const { mundo, viaje, completados } = this.#opciones;
    this.volver();
    if (viaje.hacia || this.remolcado) return true;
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

  /** Nodo con nivel o con lugar que hay en un punto de la página, respecto a la esquina del canvas. La casa de un lugar cuenta como su nodo. */
  nodoEn(x: number, y: number): NodoMundo | null {
    const e = this.#escala * this.scale.zoom;
    return this.#caminos.nodos.find(({ nodo }) => {
      const p = this.enPagina(nodo.x + CENTRO, nodo.y + CENTRO);
      const [dx, dy] = [(x - p.x) / e, (y - p.y) / e];
      if (Math.hypot(dx, dy) <= CENTRO) return true;
      const haciaCasa = nodo.casa === 'E' ? dx : -dx;
      return nodo.casa !== undefined && haciaCasa >= CASA_SITIO.desde && haciaCasa <= CASA_SITIO.hasta && dy >= CASA_SITIO.arriba && dy <= CASA_SITIO.abajo;
    })?.nodo ?? null;
  }

  get carroEnPagina(): { x: number; y: number } {
    const { x, y } = this.#posicion;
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
    if (this.#remolque) {
      const { enMarcha, entregado } = this.#remolque;
      this.#remolque.avanzar(delta);
      if (!enMarcha && this.#remolque.enMarcha) novedades.push({ tipo: 'remolca' });
      if (!entregado && this.#remolque.entregado) novedades.push({ tipo: 'llega', nodo: viaje.nodo, sigue: false });
      if (this.#remolque.terminado) this.#remolque = null;
      // Lo que se pulse mientras lo llevan no cuenta al llegar.
      if (this.remolcado) {
        this.#lado = leerLado();
        return novedades;
      }
    }
    if (this.#abriendo !== null) {
      const antes = this.#abriendo;
      this.#abriendo += delta;
      if (antes < 0 && this.#abriendo >= 0) novedades.push({ tipo: 'caminoAbierto' });
      if (this.#abriendo > MUNDO_VISTA.barreraMs + MUNDO_VISTA.estelaMs) this.#abriendo = null;
    }
    novedades.push(...this.#sitios.avanzar(delta, this.parada, { abreCamino: this.#abriendo !== null, hayGrua: this.#remolque !== null }));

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
    this.#decorado.colocar(e);
    this.#sitios.pintar(e, this.#t);
    this.#hogar?.pintar(e, this.#t, delta, viaje.nodo === mundo.inicio && !viaje.hacia && !this.remolcado);

    const carro = this.#posicion;
    // Con el carro parado, la vista va a ver la obra. En cuanto se mueve, vuelve con él.
    const mira = this.#abriendo === null && !viaje.hacia ? this.#sitios.mira : null;
    const dentro = this.#dentro(this.#libre ?? mira ?? carro);
    const sigue = this.#camara && !this.#movimientoReducido.matches ? 1 - Math.exp(-delta / (MUNDO_VISTA.camaraMs * (mira ? 1.6 : 1))) : 1;
    const camara = (this.#camara ??= { ...dentro });
    camara.x += (dentro.x - camara.x) * sigue;
    camara.y += (dentro.y - camara.y) * sigue;
    // Redondear podría asomar medio px por un borde.
    this.cameras.main.setScroll(
      Phaser.Math.Clamp(Math.round(camara.x * e - width / 2), 0, Math.floor(mundo.ancho * e - width)),
      Phaser.Math.Clamp(Math.round(camara.y * e - height / 2), 0, Math.floor(mundo.alto * e - height)),
    );

    this.#giro = this.remolcado ? this.#remolque!.carro.angulo : Phaser.Math.Angle.RotateTo(this.#giro, GIRO[viaje.mira], (MUNDO_VISTA.giro * delta) / 1000);
    const coche = this.#opciones.coche();
    if (coche !== this.#coche) {
      this.#dibujoCoche(coche).destroy(); // solo hace falta su textura
      this.#carro.setTexture(`mundo-${coche}`);
    }
    this.#carro.setPosition(carro.x * e, carro.y * e).setScale(e / DETALLE).setRotation(this.#giro);
    this.#grua?.pintar(e, this.#t, this.#remolque);
    this.#caminos.pintar(e, { t: this.#t, visibles: this.completadosVisibles, parada: this.parada, abriendo: this.#abriendo, remolcado: this.remolcado });
  }
}
