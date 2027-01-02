// Dibuja el mapa del mundo y mueve el carro por él (plan, 6.4 y T6.1). Las reglas están en `nucleo/overworld.ts`.
// Todo se coloca en px de pantalla, como en `EscenaNivel`: `#escala` son los px de pantalla de cada px del mapa.
import * as Phaser from 'phaser';
import {
  avanzarViaje, camino, estadoNodo, lugarDe, NODO, nodoDe, partir, posicionViaje, salidasAbiertas, sePuedeEntrar, tramosCerrados,
  type Completados, type EstadoNodo, type Llegada, type Lugar, type NodoMundo, type Overworld, type Viaje,
} from '../nucleo/overworld.ts';
import { VECINO, type Lado } from '../nucleo/pistas.ts';
import { pintarCarreteras } from '../pintor/carretera.ts';
import { CARRO_MUNDO } from '../pintor/carroMundo.ts';
import { CASA_RUSTICA, pintarCasaRustica } from '../pintor/casaRustica.ts';
import { pintarCoche } from '../pintor/coches.ts';
import { ESCUELA, pintarEscuela } from '../pintor/escuela.ts';
import { MUJER, NINO, pintarMujer, pintarNino } from '../pintor/familia.ts';
import { GRUA, pintarGrua } from '../pintor/grua.ts';
import { MECANICO, pintarMecanico } from '../pintor/mecanico.ts';
import { apagar } from '../pintor/paisaje.ts';
import { PERRO, pintarPerro, POSTURAS_PERRO, type PosturaPerro } from '../pintor/perro.ts';
import { ABIERTA, CERRADA, type EstadoCasa } from '../pintor/casa.ts';
import { CASA_SITIO, LETRERO_SITIO, pintarPoste, pintarSitio, POSTE, PUERTA_SITIO, SITIO } from '../pintor/sitios.ts';
import { pintarVendedor, pintarVendedora, VENDEDOR, VENDEDORA } from '../pintor/vendedores.ts';
import { azar } from '../pintor/tierra.ts';
import { GIRO } from '../pintor/pintor.ts';
import { MUNDO_VISTA } from './ajustes.ts';
import { Bienvenida, BIENVENIDA_CASA } from './bienvenida.ts';
import { DELTA_MAX_MS } from './bucle.ts';
import { INAUGURACION, inauguracion, OBRA, obra } from './inauguracion.ts';
import type { Remolque } from './remolque.ts';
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
  /** Una tienda o un taller abre por primera vez. */
  | { readonly tipo: 'inaugura'; readonly nodo: string }
  /** La escuela de manejo ya es también un taller: el poste sale ahora, y un poco después lo cuenta el mecánico. */
  | { readonly tipo: 'taller' | 'hablaTaller' }
  /** La grúa arranca con el carro detrás. */
  | { readonly tipo: 'remolca' };

const CAPA = { mapa: 0, decorado: 0.5, brillo: 0.55, mecanico: 0.6, humo: 0.7, tramo: 1, nodo: 2, marca: 3, flechas: 4, barrera: 5, carro: 6, grua: 7, cable: 7.5 };
const COLOR = { oro: 0xffd21f, oscuro: 0x1a1208, rojo: 0xb30d17, blanco: 0xf4f4f4, verde: 0x1f9d3a, gris: 0x39434a, polvo: 0xe9d3a4 };
const CENTRO = NODO / 2;
/** Lo que no viene de una imagen se dibuja al doble, para que se vea nítido también en una pantalla grande. */
const DETALLE = 2;
/** Lo que mide el mecánico respecto a su dibujo. */
const TALLA_MECANICO = 0.55;
/** Quien espera a la puerta de cada tienda: su talla, y su sitio desde el nodo si la casa queda a su derecha. El mecánico está en su escuela. */
const A_LA_PUERTA = { talla: 0.43, x: 212, y: 52 } as const;
const QUIEN_ATIENDE = { items: { clave: 'vendedor', ...VENDEDOR, pintar: pintarVendedor }, coches: { clave: 'vendedora', ...VENDEDORA, pintar: pintarVendedora }, taller: null } as const;
/** Del centro de la carretera al final del sendero de la casa, que no llega a tocarla. */
const HASTA_LA_CASA = 54;
/** Lo que mide la casa respecto a su dibujo. Es paisaje: más pequeña que la escuela, que está a la misma distancia. */
const TALLA_CASA = 0.8;
/** La familia: su talla, y su sitio en el dibujo de la casa. Cuándo saluda lo dice `bienvenida.ts`. */
const FAMILIA = { talla: 0.4, mujer: { x: 200, y: 166 }, nino: { x: 225, y: 168 } } as const;
/**
 * El perro espera junto a la familia, en `descansa`, moviendo la cola. Con el carro al lado, corre de aquí para allá por delante de la casa. Nunca hace dos veces el mismo camino: el sitio donde gira cambia hasta en `suelto`, y cada carrera se curva hasta
 * `curva`. `brinco`: lo que salta en cada zancada. Todo, en px del dibujo de la casa.
 */
const PERRO_CORRE = {
  talla: 0.36, descansa: { x: 158, y: 176 }, izquierda: { x: -26, y: 182 }, derecha: { x: 146, y: 184 }, suelto: { x: 16, y: 7 }, curva: 13, brinco: 3,
  pasoMs: 105, colaMs: 170,
} as const;

/** Quien atiende sale de dentro: en la puerta se ve así de pequeño y de oscuro, y llega a su sitio dando `pasos`. */
const AL_SALIR = { talla: 0.42, sombra: 0x4a3d36, aclara: 0.35, pasos: 3, brinco: 5 } as const;

type Imagen = Phaser.GameObjects.Image;

/** Una tienda o un taller junto al camino. */
interface Sitio {
  readonly nodo: NodoMundo;
  readonly pintar: (estado: EstadoCasa) => void;
  /** Quien atiende, y dónde espera, en px del mapa. */
  readonly persona: { readonly imagen: Imagen; readonly x: number; readonly y: number } | null;
}

export class EscenaMundo extends Phaser.Scene {
  readonly #opciones: OpcionesMundo;
  readonly #movimientoReducido = window.matchMedia('(prefers-reduced-motion: reduce)');
  #escala = 0;
  #fondo!: Imagen;
  /** Lo que hay junto a la carretera: la escuela de manejo, su mecánico y la casa de la que se sale. */
  #decorados: { readonly imagen: Imagen; readonly x: number; readonly y: number; readonly escala: number }[] = [];
  /** De dónde sale lo que dice quien atiende en cada nodo, en px del mapa: de encima de su cabeza, o del tejado si está dentro. */
  readonly #bocas = new Map<string, { readonly x: number; readonly y: number }>();
  #sitios: Sitio[] = [];
  /** El que está abriendo por primera vez, y los ms que lleva. */
  #inaugura: { readonly sitio: Sitio; t: number } | null = null;
  #brillos!: Phaser.GameObjects.Graphics;
  /** El poste del taller de la escuela, y dónde se clava, en px del mapa. */
  #poste: { readonly imagen: Imagen; readonly x: number; readonly y: number } | null = null;
  /** Ms desde que empezó la obra, o `null` si no la hay. */
  #obra: number | null = null;
  /** Quienes esperan de pie: se les nota respirar. */
  #respiran: Imagen[] = [];
  /** Quienes despiden al que se va, con los dos dibujos de cada uno. */
  #familia: { readonly imagen: Imagen; readonly quieto: string; readonly saluda: string }[] = [];
  #perro: { readonly imagen: Imagen; readonly x: number; readonly y: number } | null = null;
  readonly #bienvenida = new Bienvenida();
  #humo!: Phaser.GameObjects.Graphics;
  /** La boca de la chimenea, en px del mapa. */
  #chimenea: { readonly x: number; readonly y: number } | null = null;
  #nodos: { readonly nodo: NodoMundo; readonly imagen: Imagen }[] = [];
  #marcas!: Phaser.GameObjects.Graphics;
  #tramos!: Phaser.GameObjects.Graphics;
  #flechas!: Phaser.GameObjects.Graphics;
  #barreras!: Phaser.GameObjects.Graphics;
  #carro!: Imagen;
  #coche = '';
  #grua: Imagen | null = null;
  /** El cable y el destello de la luz de la grúa. */
  #cable!: Phaser.GameObjects.Graphics;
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
    for (const clave of ['nodo', 'nodoElegido']) this.#enAzul(clave);
    this.#nodos = this.#opciones.mundo.nodos.filter((n) => n.nivel || n.lugar).map((nodo) => ({ nodo, imagen: this.add.image(0, 0, 'nodo').setDepth(CAPA.nodo) }));
    const practica = this.#opciones.mundo.nodos.find((n) => n.practica);
    if (practica) {
      const [x, y] = [practica.x + CENTRO - ESCUELA.x, practica.y + CENTRO - ESCUELA.y];
      this.#decorar(this.#dibujo('escuela', ESCUELA.ancho, ESCUELA.alto, pintarEscuela).setOrigin(0).setDepth(CAPA.decorado), x, y);
      const mecanico = this.#dibujo('mecanico', 2 * MECANICO.x, MECANICO.alto, (ctx) => {
        ctx.translate(MECANICO.x, MECANICO.alto);
        pintarMecanico(ctx);
      }).setOrigin(0.5, 1).setDepth(CAPA.mecanico);
      this.#respiran.push(mecanico);
      this.#decorar(mecanico, x + ESCUELA.mecanico.x, y + ESCUELA.mecanico.y, TALLA_MECANICO);
      const { completados, vistos } = this.#opciones;
      if (lugarDe(practica, completados)) {
        const poste = this.#dibujo('poste-taller', POSTE.ancho, POSTE.alto, pintarPoste).setOrigin(POSTE.x / POSTE.ancho, POSTE.y / POSTE.alto).setDepth(CAPA.mecanico);
        this.#poste = { imagen: poste, x: x + ESCUELA.poste.x, y: y + ESCUELA.poste.y };
        this.#decorar(poste, this.#poste.x, this.#poste.y);
        if (!lugarDe(practica, vistos) && !this.#movimientoReducido.matches) this.#obra = 0;
      }
      this.#bocas.set(practica.id, { x: x + ESCUELA.mecanico.x, y: y + ESCUELA.mecanico.y - MECANICO.alto * TALLA_MECANICO });
    }
    for (const nodo of this.#opciones.mundo.nodos) {
      const { id, lugar, casa, x, y } = nodo;
      if (!lugar || !casa) continue;
      const { dibujo, pintar } = this.#dibujoSitio(id, lugar, casa);
      this.#decorar(dibujo.setOrigin(0).setDepth(CAPA.decorado), x + CENTRO - (casa === 'E' ? SITIO.x : SITIO.ancho - SITIO.x), y + CENTRO - SITIO.y);
      const quien = QUIEN_ATIENDE[lugar];
      const s = casa === 'E' ? 1 : -1;
      if (!quien) {
        this.#bocas.set(id, { x: x + CENTRO + s * (CASA_SITIO.desde + CASA_SITIO.hasta) / 2, y: y + CENTRO + CASA_SITIO.arriba });
        this.#sitios.push({ nodo, pintar, persona: null });
        continue;
      }
      const persona = this.#dibujo(quien.clave, 2 * quien.x, quien.alto, (ctx) => {
        ctx.translate(quien.x, quien.alto);
        quien.pintar(ctx);
      }).setOrigin(0.5, 1).setDepth(CAPA.mecanico);
      const pies = { x: x + CENTRO + s * A_LA_PUERTA.x, y: y + CENTRO + A_LA_PUERTA.y };
      this.#decorar(persona, pies.x, pies.y, A_LA_PUERTA.talla);
      this.#bocas.set(id, { x: pies.x, y: pies.y - quien.alto * A_LA_PUERTA.talla });
      this.#respiran.push(persona);
      this.#sitios.push({ nodo, pintar, persona: { imagen: persona, ...pies } });
    }
    // Una partida empieza a la puerta de casa.
    const inicio = nodoDe(this.#opciones.mundo, this.#opciones.mundo.inicio);
    if (!inicio.nivel) {
      const [x, y] = [inicio.x + CENTRO - HASTA_LA_CASA - CASA_RUSTICA.ancho * TALLA_CASA, inicio.y + CENTRO - CASA_RUSTICA.y * TALLA_CASA];
      this.#decorar(this.#dibujo('casa-rustica', CASA_RUSTICA.ancho, CASA_RUSTICA.alto, (ctx) => {
        pintarCasaRustica(ctx);
        apagar(ctx);
      }).setOrigin(0).setDepth(CAPA.decorado), x, y, TALLA_CASA);
      this.#familia = [this.#persona('mujer', MUJER, pintarMujer), this.#persona('nino', NINO, pintarNino)];
      this.#familia.forEach(({ imagen }, i) => {
        const sitio = i ? FAMILIA.nino : FAMILIA.mujer;
        this.#decorar(imagen, x + sitio.x * TALLA_CASA, y + sitio.y * TALLA_CASA, FAMILIA.talla);
      });
      for (const p of POSTURAS_PERRO) this.#dibujoPerro(p).destroy(); // solo hacen falta sus texturas
      this.#perro = { imagen: this.#dibujoPerro('juega').setOrigin(0.5, 1).setDepth(CAPA.mecanico + 0.05), x, y };
      this.#chimenea = { x: x + CASA_RUSTICA.humo.x * TALLA_CASA, y: y + CASA_RUSTICA.humo.y * TALLA_CASA };
    }
    const capa = (depth: number) => this.add.graphics().setDepth(depth);
    this.#brillos = capa(CAPA.brillo);
    this.#humo = capa(CAPA.humo);
    this.#tramos = capa(CAPA.tramo);
    this.#marcas = capa(CAPA.marca);
    this.#flechas = capa(CAPA.flechas);
    this.#barreras = capa(CAPA.barrera);
    this.#carro = this.#dibujoCoche(this.#opciones.coche()).setDepth(CAPA.carro);
    this.#cable = capa(CAPA.cable);
    if (this.#remolque) this.#grua = this.#dibujo('grua', GRUA.ancho, GRUA.alto, pintarGrua).setDepth(CAPA.grua);
  }

  /** Los nodos de las tiendas y los talleres, para no confundirlos con los niveles: los mismos, con el oro vuelto azul. */
  #enAzul(clave: string): void {
    if (this.textures.exists(`${clave}-azul`)) return;
    const oro = this.textures.get(clave).getSourceImage() as HTMLImageElement;
    const textura = this.textures.createCanvas(`${clave}-azul`, oro.width, oro.height)!;
    const ctx = textura.getContext();
    ctx.drawImage(oro, 0, 0);
    const imagen = ctx.getImageData(0, 0, oro.width, oro.height);
    const { data } = imagen;
    for (let i = 0; i < data.length; i += 4) [data[i], data[i + 2]] = [data[i + 2]!, data[i]!];
    ctx.putImageData(imagen, 0, 0);
    textura.refresh();
  }

  /** Una imagen dibujada aquí, de esas medidas en px del mapa. */
  #dibujo(clave: string, ancho: number, alto: number, pintar: (ctx: CanvasRenderingContext2D) => void): Imagen {
    if (!this.textures.exists(clave)) {
      const textura = this.textures.createCanvas(clave, ancho * DETALLE, alto * DETALLE)!;
      const ctx = textura.getContext();
      ctx.scale(DETALLE, DETALLE);
      pintar(ctx);
      textura.refresh();
    }
    return this.add.image(0, 0, clave);
  }

  /** La casa de un sitio, que se vuelve a pintar cuando cambia: al abrir. */
  #dibujoSitio(id: string, lugar: Lugar, casa: 'E' | 'O'): { readonly dibujo: Imagen; readonly pintar: Sitio['pintar'] } {
    const clave = `sitio-${id}`;
    let pintado = '';
    const dibujo = this.#dibujo(clave, SITIO.ancho, SITIO.alto, () => {});
    const pintar = (estado: EstadoCasa): void => {
      const firma = `${estado.puerta.toFixed(3)} ${estado.luz.toFixed(3)}`;
      if (firma === pintado) return;
      pintado = firma;
      const textura = this.textures.get(clave) as Phaser.Textures.CanvasTexture;
      const ctx = textura.getContext();
      ctx.clearRect(0, 0, SITIO.ancho, SITIO.alto); // ya está a escala
      pintarSitio(ctx, lugar, casa, estado);
      textura.refresh();
    };
    return { dibujo, pintar };
  }

  #dibujoCoche(id: string): Imagen {
    this.#coche = id;
    return this.#dibujo(`mundo-${id}`, CARRO_MUNDO, CARRO_MUNDO, (ctx) => pintarCoche(ctx, id));
  }

  #dibujoPerro(postura: PosturaPerro): Imagen {
    return this.#dibujo(`perro-${postura}`, 2 * PERRO.x, PERRO.alto, (ctx) => {
      ctx.translate(PERRO.x, PERRO.alto);
      pintarPerro(ctx, postura);
      apagar(ctx);
    });
  }

  /** Alguien de pie, con sus dos dibujos: quieto y saludando. */
  #persona(clave: string, { x, alto }: { readonly x: number; readonly alto: number }, pintar: (ctx: CanvasRenderingContext2D, saluda: boolean) => void): { imagen: Imagen; quieto: string; saluda: string } {
    const de = (nombre: string, saluda: boolean): Imagen =>
      this.#dibujo(nombre, 2 * x, alto, (ctx) => {
        ctx.translate(x, alto);
        pintar(ctx, saluda);
        apagar(ctx);
      });
    const saluda = `${clave}-saluda`;
    de(saluda, true).destroy(); // solo hace falta su textura
    return { imagen: de(clave, false).setOrigin(0.5, 1).setDepth(CAPA.mecanico), quieto: clave, saluda };
  }

  #decorar(imagen: Imagen, x: number, y: number, escala = 1): void {
    this.#decorados.push({ imagen, x, y, escala: escala / DETALLE });
  }

  get viaje(): Readonly<Viaje> {
    return this.#opciones.viaje;
  }

  /** Ya ha abierto del todo. Lo que no es una tienda ni un taller junto al camino está siempre abierto. */
  #abierto({ id, casa }: NodoMundo): boolean {
    return !casa || (this.#inaugura?.sitio.nodo.id !== id && this.#opciones.visitados().includes(id));
  }

  /** De dónde sale lo que dice quien atiende en ese nodo, en px de la página respecto a la esquina del canvas. `null` si no atiende nadie. */
  bocaEnPagina(nodo: NodoMundo): { x: number; y: number } | null {
    const boca = this.#bocas.get(nodo.id);
    if (!boca || !this.#abierto(nodo)) return null;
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
    return sePuedeEntrar(this.#opciones.mundo, nodo, this.completadosVisibles) && this.#abierto(nodo);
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
    return this.#abriendo !== null || this.#remolque !== null || this.#inaugura !== null || this.#obra !== null;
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
    return this.#nodos.find(({ nodo }) => {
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
    if (this.#obra !== null && this.#abriendo === null) {
      const antes = this.#obra;
      this.#obra += delta;
      for (const [ms, tipo] of [[OBRA.vaMs, 'taller'], [OBRA.hablaMs, 'hablaTaller']] as const) if (antes < ms && this.#obra >= ms) novedades.push({ tipo });
      if (obra(this.#obra).acaba) this.#obra = null;
    }
    this.#inaugurar(delta, novedades);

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

  /** Parado por primera vez ante una tienda o un taller, abre. Si el carro se va antes, termina de abrir igual. */
  #inaugurar(delta: number, novedades: NovedadMundo[]): void {
    const { parada } = this;
    if (!this.#inaugura && parada && !this.ocupado && !this.#abierto(parada)) {
      const sitio = this.#sitios.find((s) => s.nodo === parada);
      if (sitio) this.#inaugura = { sitio, t: -INAUGURACION.esperaMs };
    }
    if (!this.#inaugura) return;
    const antes = this.#inaugura.t;
    this.#inaugura.t += delta;
    const { sitio, t } = this.#inaugura;
    if (antes < 0 && t >= 0) novedades.push({ tipo: 'inaugura', nodo: sitio.nodo.id });
    if (t >= 0 && (this.#movimientoReducido.matches || inauguracion(t, sitio.persona !== null).acaba)) this.#inaugura = null;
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
    for (const { imagen, x, y, escala } of this.#decorados) imagen.setPosition(x * e, y * e).setScale(escala * e);
    this.#dibujarSitios(e);
    this.#saludar(delta);
    this.#correrPerro(e);
    this.#animarDecorado(e);

    const carro = this.#posicion;
    // Con el carro parado, la vista va a ver la obra, que queda a la derecha: a la izquierda habla el mecánico. En cuanto se mueve, vuelve con él.
    const mira = this.#obra !== null && this.#abriendo === null && !viaje.hacia ? { x: this.#poste!.x - 260, y: this.#poste!.y } : null;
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
    this.#dibujarGrua(e);
    this.#dibujarNodos(e);
    this.#dibujarFlechas(e);
    this.#dibujarBarreras(e);
  }

  /** La grúa, su luz y el cable con el que tira del carro, que se tensa al enganchar y se suelta al dejarlo. */
  #dibujarGrua(e: number): void {
    const g = this.#cable.clear();
    this.#grua?.setVisible(this.#remolque !== null);
    if (!this.#remolque) return;
    const { x, y, angulo, alfa } = this.#remolque.grua;
    this.#grua!.setPosition(x * e, y * e).setScale(e / DETALLE).setRotation(angulo).setAlpha(alfa);
    /** Punto a `d` px por delante de una pieza, y a `lado` a su derecha. */
    const desde = (p: { readonly x: number; readonly y: number }, a: number, d: number, lado = 0): [number, number] => [(p.x + Math.sin(a) * d + Math.cos(a) * lado) * e, (p.y - Math.cos(a) * d + Math.sin(a) * lado) * e];
    if (this.remolcado) {
      const punta = desde({ x, y }, angulo, -GRUA.punta);
      for (const [ancho, color] of [[3.4, COLOR.oscuro], [1.5, 0xcfd6da]] as const) {
        g.lineStyle(ancho * e, color);
        for (const lado of [-9, 9]) g.lineBetween(...punta, ...desde(this.#remolque.carro, this.#remolque.carro.angulo, 31, lado));
      }
    }
    const brillo = 0.16 + 0.12 * Math.sin(this.#t / 130);
    for (const radio of [22, 13]) g.fillStyle(0xffb02e, brillo * alfa).fillCircle(...desde({ x, y }, angulo, GRUA.luz - 7), radio * e);
  }

  /** Las tiendas y los talleres: cerrados y sin nadie hasta la primera visita, y cómo abren en ella. */
  #dibujarSitios(e: number): void {
    const g = this.#brillos.clear();
    for (const { nodo, pintar, persona } of this.#sitios) {
      const abre = this.#inaugura?.sitio.nodo === nodo && this.#inaugura.t >= 0 ? inauguracion(this.#inaugura.t, persona !== null) : null;
      const abierto = this.#abierto(nodo);
      pintar(abre?.casa ?? (abierto ? ABIERTA : CERRADA));
      persona?.imagen.setVisible(abierto || abre?.sale != null).setTint(0xffffff);
      if (!abre) continue;
      const s = nodo.casa === 'E' ? 1 : -1;
      const [x, y] = [nodo.x + CENTRO + s * PUERTA_SITIO.x, nodo.y + CENTRO + PUERTA_SITIO.y];
      if (abre.polvo !== null) this.#polvareda(g, x, y, abre.polvo, e);
      if (abre.brillo !== null) this.#resplandor(g, x, nodo.y + CENTRO + LETRERO_SITIO.y, abre.brillo, e);
      if (persona && abre.sale !== null) this.#salir(persona, x, y, abre.sale, e);
    }
    if (this.#obra === null) return;
    const { imagen, x, y } = this.#poste!;
    const { poste, polvo, brillo } = obra(this.#obra);
    imagen.setVisible(poste > 0).setScale(imagen.scaleX, imagen.scaleY * poste);
    if (polvo !== null) this.#polvareda(g, x, y, polvo, e);
    if (brillo !== null) this.#resplandor(g, x, y - POSTE.letrero, brillo, e, POSTE.radio);
  }

  /** Nubes de polvo que se apartan del umbral al subir el portón. */
  #polvareda(g: Phaser.GameObjects.Graphics, x: number, y: number, p: number, e: number): void {
    for (let i = 0; i < 8; i++) {
      const lado = i % 2 ? 1 : -1;
      const lejos = (8 + 5 * i) * (0.5 + 0.9 * (1 - (1 - p) ** 2));
      g.fillStyle(COLOR.polvo, 0.75 * (1 - p) ** 1.3).fillCircle((x + lado * lejos) * e, (y + 2 - (5 + 2 * azar(i + 40)) * p) * e, (3 + 5 * azar(i + 20) + 4 * p) * e);
    }
  }

  /** Un aro y unos rayos que salen de un letrero. */
  #resplandor(g: Phaser.GameObjects.Graphics, x: number, y: number, p: number, e: number, desdeRadio: number = LETRERO_SITIO.radio): void {
    const sale = 1 - (1 - p) ** 2;
    const radio = desdeRadio + 26 * sale;
    g.lineStyle(7 * (1 - p) * e, COLOR.oro, 0.9 * (1 - p)).strokeCircle(x * e, y * e, radio * e);
    for (let i = 0; i < 10; i++) {
      const a = (2 * Math.PI * (i + 0.5)) / 10;
      const [desde, hasta] = [radio + 5, radio + 5 + 15 * Math.sin(Math.PI * p)];
      g.lineStyle(4 * e, COLOR.oro, 1 - p).lineBetween((x + Math.cos(a) * desde) * e, (y + Math.sin(a) * desde) * e, (x + Math.cos(a) * hasta) * e, (y + Math.sin(a) * hasta) * e);
    }
  }

  /** Viene desde el fondo de la casa, `x`, `y`, hasta donde espera. */
  #salir({ imagen, x: hastaX, y: hastaY }: NonNullable<Sitio['persona']>, x: number, y: number, p: number, e: number): void {
    const va = 1 - (1 - p) ** 1.6;
    const brinco = AL_SALIR.brinco * Math.abs(Math.sin(AL_SALIR.pasos * Math.PI * p));
    const claro = Phaser.Display.Color.Interpolate.ColorWithColor(Phaser.Display.Color.ValueToColor(AL_SALIR.sombra), Phaser.Display.Color.ValueToColor(0xffffff), 1, Math.min(1, p / AL_SALIR.aclara));
    imagen
      .setPosition((x + (hastaX - x) * va) * e, (y + (hastaY - y) * va - brinco) * e)
      .setScale(imagen.scale * (AL_SALIR.talla + (1 - AL_SALIR.talla) * va))
      .setTint(Phaser.Display.Color.GetColor(claro.r, claro.g, claro.b));
  }

  /** Con el carro parado en el inicio, su familia lo saluda de vez en cuando. */
  #saludar(delta: number): void {
    const { mundo, viaje } = this.#opciones;
    this.#bienvenida.avanzar(delta, viaje.nodo === mundo.inicio && !viaje.hacia && !this.remolcado);
    const n = this.#bienvenida.saludo;
    this.#familia.forEach(({ imagen, quieto, saluda }, i) => {
      const arriba = n !== null && (this.#movimientoReducido.matches || (n + i) % 2 === 0);
      imagen.setTexture(arriba ? saluda : quieto);
    });
  }

  #correrPerro(e: number): void {
    if (!this.#perro) return;
    const { imagen, x, y } = this.#perro;
    const { talla, descansa, izquierda, derecha, suelto, curva, brinco, pasoMs, colaMs } = PERRO_CORRE;
    const { carreras, carreraMs } = BIENVENIDA_CASA;
    const quieto = this.#movimientoReducido.matches;
    const { corre: t, ronda } = this.#bienvenida.perro;
    const corre = t !== null && !quieto;
    const n = corre ? Math.floor(t / carreraMs) : 0;
    /** Entre -1 y 1, distinto en cada carrera de cada ronda. */
    const suerte = (cual: number, que: number): number => 2 * azar(1000 + ronda * 37 + cual * 7 + que) - 1;
    /** Donde empieza la carrera `k`, que es donde acaba la anterior. Las pares van hacia la izquierda, y las impares, de vuelta. */
    const giro = (k: number): { x: number; y: number } => {
      if (k === 0 || k === carreras) return descansa;
      const lado = k % 2 ? izquierda : derecha;
      return { x: lado.x + suelto.x * suerte(k, 0), y: lado.y + suelto.y * suerte(k, 1) };
    };
    let [px, py, inclina] = [descansa.x, descansa.y, 0];
    if (corre) {
      const u = (t % carreraMs) / carreraMs;
      const avance = u * u * (3 - 2 * u); // frena para girar
      const [de, a] = [giro(n), giro(n + 1)];
      // A la ida se abre hacia abajo y a la vuelta, menos, hacia la casa, sin llegar a su escalón. Por el camino serpentea un poco.
      const abre = (n % 2 ? -0.7 : 1) * curva * (0.7 + 0.3 * suerte(n, 2));
      const alto = (v: number): number => de.y + (a.y - de.y) * v + abre * Math.sin(Math.PI * v) + 3.2 * Math.sin(3 * Math.PI * v + suerte(n, 3)) * Math.sin(Math.PI * v);
      px = de.x + (a.x - de.x) * avance;
      py = alto(avance) - brinco * Math.abs(Math.sin((Math.PI * this.#t) / (2 * pasoMs))) * Math.sin(Math.PI * u);
      inclina = Math.atan2(alto(avance + 0.02) - alto(avance), (a.x - de.x) * 0.02);
      if (n % 2 === 0) inclina -= Math.PI; // va hacia la izquierda, y su dibujo está vuelto
    }
    const alterna = (ms: number): boolean => !quieto && Math.floor(this.#t / ms) % 2 === 0;
    const postura: PosturaPerro = corre ? (alterna(pasoMs) ? 'estira' : 'recoge') : alterna(colaMs) ? 'juegaCola' : 'juega';
    imagen
      .setTexture(`perro-${postura}`)
      .setPosition((x + px * TALLA_CASA) * e, (y + py * TALLA_CASA) * e)
      .setScale((talla / DETALLE) * e)
      .setRotation(0.6 * Phaser.Math.Angle.Wrap(inclina))
      .setFlipX(corre && n % 2 === 0);
  }

  /** El mecánico y los vendedores respiran hondo, y de la chimenea sale humo. */
  #animarDecorado(e: number): void {
    const g = this.#humo.clear();
    if (this.#movimientoReducido.matches) return;
    this.#respiran.forEach((quien, i) => (quien.scaleY *= 1 + 0.018 * Math.sin(this.#t / 520 + 2 * i)));
    if (!this.#chimenea) return;
    const { x, y } = this.#chimenea;
    const NUBES = 4;
    for (let i = 0; i < NUBES; i++) {
      const p = (this.#t / 3600 + i / NUBES) % 1;
      const alfa = 0.35 * Math.min(1, p * 6) * (1 - p);
      g.fillStyle(COLOR.blanco, alfa).fillCircle((x + 9 * Math.sin(p * 5 + i) + 16 * p) * e, (y - 46 * p) * e, (3 + 7 * p) * e);
    }
  }

  /** Oro: se puede jugar. Azul: una tienda o un taller. Gris: ya no. Oscuro: todavía no. Una señal en la esquina lo dice también sin color. */
  #dibujarNodos(e: number): void {
    const { mundo } = this.#opciones;
    const parada = this.parada;
    const g = this.#marcas.clear();
    for (const { nodo, imagen } of this.#nodos) {
      const estado = this.estadoDe(nodo);
      const entra = sePuedeEntrar(mundo, nodo, this.completadosVisibles);
      const [x, y] = [(nodo.x + CENTRO) * e, (nodo.y + CENTRO) * e];
      const azul = nodo.lugar && !nodo.nivel ? '-azul' : '';
      const late = entra && !this.#movimientoReducido.matches ? 1 + 0.035 * Math.sin(this.#t / 320) : 1;
      imagen
        .setTexture(entra ? `${parada === nodo ? 'nodoElegido' : 'nodo'}${azul}` : 'nodoCompletado')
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
      if (nodo.casa && this.#opciones.novedades().includes(nodo.id)) this.#hayAlgoNuevo(g, nodo, e);
    }
  }

  /** Una señal junto al letrero de la tienda, que se mece despacio: ha llegado algo. */
  #hayAlgoNuevo(g: Phaser.GameObjects.Graphics, nodo: NodoMundo, e: number): void {
    const lado = nodo.casa === 'E' ? 1 : -1;
    const mece = this.#movimientoReducido.matches ? 0 : 2.5 * Math.sin(this.#t / 420);
    const [x, y] = [(nodo.x + CENTRO + lado * (CASA_SITIO.desde + CASA_SITIO.hasta) / 2 + 27) * e, (nodo.y + CENTRO + CASA_SITIO.arriba + 8 + mece) * e];
    g.fillStyle(COLOR.oscuro).fillCircle(x, y, 15 * e).fillStyle(COLOR.rojo).fillCircle(x, y, 12.5 * e);
    g.fillStyle(COLOR.blanco).fillRoundedRect(x - 2.2 * e, y - 8 * e, 4.4 * e, 9.5 * e, 2 * e).fillCircle(x, y + 5.6 * e, 2.5 * e);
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
    if (viaje.hacia || this.remolcado) return;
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

  /** Vallas de los caminos cerrados, a la salida del nivel que los abre: en el otro extremo de su rama no hace falta otra. Al abrirse, sus dos mitades se apartan y una estela recorre lo que se ha abierto. */
  #dibujarBarreras(e: number): void {
    const { mundo, vistos, completados } = this.#opciones;
    const g = this.#barreras.clear();
    const estela = this.#tramos.clear();
    const cerrados = tramosCerrados(mundo, completados);
    for (const t of tramosCerrados(mundo, this.#abriendo === null ? completados : vistos)) {
      if (t.nodo.nivel !== t.tras) continue;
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
