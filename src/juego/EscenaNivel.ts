// Dibuja un nivel y hace avanzar su simulación (plan, T3.2). Solo lee `sim.estado`.
//
// Todo se coloca en px de pantalla, con la casilla de tamaño entero y la cámara en px enteros:
// las texturas se ven 1:1 y no aparecen líneas entre pistas vecinas.
import * as Phaser from 'phaser';
import { CARRO, PASO_MS, PISTA } from '../nucleo/constantes.ts';
import { intersecta, tocaCirculo } from '../nucleo/geometria.ts';
import { alLargo, ejeTunel, esEntrada, interiorDe, type Buscar, type Casilla, type Nivel } from '../nucleo/nivel.ts';
import { ITEMS } from '../nucleo/items.ts';
import { LADOS, OPUESTO, PUERTA, VECINO } from '../nucleo/pistas.ts';
import { muerto } from '../nucleo/sim/danio.ts';
import type { Antes, Entrada, Evento, Jugador } from '../nucleo/sim/estado.ts';
import { aturdido } from '../nucleo/sim/choque.ts';
import { esCarga } from '../nucleo/sim/proyectiles.ts';
import { cajaSierra, sierraActiva } from '../nucleo/sim/recoger.ts';
import { crearLaberinto, type Laberinto } from '../nucleo/sim/laberinto.ts';
import { Simulacion } from '../nucleo/sim/Simulacion.ts';
import { VEHICULO_V1 } from '../nucleo/vehiculos.ts';
import type { Sonido } from '../sonido/catalogo.ts';
import { TONO_COCHE } from '../pintor/coches.ts';
import { ESTILO_V1 } from '../pintor/estilo.ts';
import { GIRO, LARGO_TUNEL, pintarPista, pintarTunel, type AspectoTunel, type Destino } from '../pintor/pintor.ts';
import { pintarPuente } from '../pintor/puente.ts';
import {
  DESCUBRIR_MS,
  EN_PRUEBA,
  GIRO_CARRO,
  MARGEN_CESPED,
  MOMENTO_MS,
  MUERTE,
  SACUDIDA,
  SIERRA,
  VISTA,
  VUELO_SOMBRA,
} from './ajustes.ts';
import { Bucle, DELTA_MAX_MS } from './bucle.ts';
import { esMomento } from './avisos.ts';
import { CapaAgua } from './CapaAgua.ts';
import { CapaAveria } from './CapaAveria.ts';
import { CapaCombate } from './CapaCombate.ts';
import { CapaCompuertas } from './CapaCompuertas.ts';
import { CapaEscudo } from './CapaEscudo.ts';
import { CapaItems } from './CapaItems.ts';
import { CapaLadrones } from './CapaLadrones.ts';
import { CapaMuerte, tramo } from './CapaMuerte.ts';
import { CapaNiebla } from './CapaNiebla.ts';
import { CapaRestos } from './CapaRestos.ts';
import { CapaSenales } from './CapaSenales.ts';
import { cuerpoCarro, subido, type CuerpoCarro } from './cuerpoCarro.ts';
import { Efectos } from './Efectos.ts';
import { dibujoEn } from './imagenesItems.ts';
import { LADO_COCHE, pintarCocheNivel } from './imagenCoche.ts';
import imagenCarro from './imagenes/carro.png';
import imagenCesped from './imagenes/cesped.png';
import imagenSierra from './imagenes/sierra.png';
import { bordesDelCamino } from './relieve.ts';
import type { Rect } from './guia.ts';
import { botinDe, momentoDelRobo, restoDelRobo } from './robo.ts';
import type { Escenario, Suelo } from './Viaje3D.ts';
import { girarCaja, GIRO_VIAJE, type Giro, type Salida } from './viaje.ts';
import { brazosSinSalida, casillaDeMuerte, estadoBloque, estadoPista, caminoEn, rampaPisada, fundidosDe, salidasConNiebla, huecoBajo } from './vision.ts';

export interface OpcionesNivel {
  readonly nivel: Nivel;
  /** Como está al entrar al nivel. Se pide otra vez al reiniciar, y no se modifica. */
  readonly jugador: () => Jugador;
  /** Cómo se dejó, si se vuelve a un nivel completado. También se pide al reiniciar. */
  readonly antes?: () => Antes | null;
  /** Se llama una vez por paso. */
  readonly leerEntrada: () => Entrada;
  /** Mientras devuelva `true`, la escena se queda quieta. */
  readonly enPausa: () => boolean;
  /** La cámara se puede sacudir (opciones). */
  readonly sacude: () => boolean;
  /** Dónde se ve el carro, en partes del área de juego, y casillas a lo alto. Sin él, como en el juego (5.10). */
  readonly encuadre?: { readonly x: number; readonly y: number; readonly casillas: number };
  /** Tras cada fotograma, también en pausa. */
  readonly alDibujar?: (escena: EscenaNivel, fotograma: Fotograma) => void;
}

/** Lo que ha pasado desde el fotograma anterior. */
export interface Fotograma {
  readonly eventos: readonly Evento[];
  /** Ms de juego: 0 en pausa. */
  readonly delta: number;
}

const CAPA = { cesped: 0, niebla: 0.5, pista: 1, senal: 1.5, nieblaEncima: 1.6, puerta: 2, compuerta: 2.2, jefeBajoPuente: 2.5, tablero: 3, mancha: 3.5, resto: 3.7, item: 4, zona: 4.3, jefe: 4.8, tope: 4.9, carro: 5, efecto: 6, tableroEncima: 7, jefeSobreTablero: 7.1, techo: 8, disparo: 8.4, combate: 8.6, sombraVuelo: 9, carroVuelo: 10, ladron: 10.6, velo: 11, carroMuerto: 12, efectoMuerte: 13, iris: 14 };

type Imagen = Phaser.GameObjects.Image;

/** Dónde está el carro, en px de pantalla. */
interface VistaCarro {
  /** Su centro en el nivel, sin redondear. */
  readonly centroX: number;
  readonly centroY: number;
  readonly camaraX: number;
  readonly camaraY: number;
  /** Donde se dibuja. */
  readonly x: number;
  readonly y: number;
}

/** La imagen, girada como pide el viaje. */
function girarImagen(imagen: HTMLCanvasElement, { cuartos }: Giro): HTMLCanvasElement {
  if (!cuartos) return imagen;
  const lienzo = document.createElement('canvas');
  Object.assign(lienzo, { width: imagen.height, height: imagen.width });
  const ctx = lienzo.getContext('2d')!;
  ctx.translate(lienzo.width / 2, lienzo.height / 2);
  ctx.rotate((cuartos * Math.PI) / 2);
  ctx.drawImage(imagen, -imagen.width / 2, -imagen.height / 2);
  return lienzo;
}

/** Aumento de la foto que da el paisaje de alrededor. */
const DE_LEJOS = 0.36;

export class EscenaNivel extends Phaser.Scene {
  sim!: Simulacion;
  readonly nivel: Nivel;
  readonly #opciones: OpcionesNivel;
  readonly #laberinto: Laberinto;
  readonly #en: Buscar;
  #bucle = new Bucle();

  /** Casillas que caben a lo alto. */
  #casillas: number = VISTA.alto;
  /** Tamaño de una casilla en px de pantalla. */
  #lado = 0;
  /** Lo último que se dibujó de los bloques, puentes y túneles. */
  #firma = '';
  #cesped!: Phaser.GameObjects.TileSprite;
  #pistas: Imagen[] = [];
  /** Por índice de pista. */
  #tableros = new Map<number, Imagen>();
  #techos = new Map<number, Imagen>();
  #items!: CapaItems;
  #restos!: CapaRestos;
  #ladrones!: CapaLadrones;
  #senales!: CapaSenales;
  #niebla!: CapaNiebla;
  #efectos!: Efectos;
  #combate!: CapaCombate;
  #compuertas!: CapaCompuertas;
  /** Aumento de la foto que se está haciendo (`retratar`), o `null`. */
  #posa: number | null = null;
  /** Ms que quedan de un momento especial: la simulación espera y lo demás sigue. */
  #momento = 0;
  #puerta!: Phaser.GameObjects.Rectangle;
  #sombra!: Imagen;
  #sierra!: Imagen;
  #carro!: Imagen;
  /** Px de mundo de cada px de la imagen del coche. */
  #talla = 1;
  #escudo!: CapaEscudo;
  /** Centro del carro tal como se dibuja, en casillas. */
  centroCarro = { x: 0, y: 0 };
  /** Lo que se oye en este fotograma sin ser un evento de la simulación. */
  sonidos: Sonido[] = [];
  /** Donde perdió la última vida de esta partida. */
  ultimaMuerte: Casilla | null = null;
  #muerte!: CapaMuerte;
  #agua!: CapaAgua;
  #averia!: CapaAveria;
  readonly #movimientoReducido = window.matchMedia('(prefers-reduced-motion: reduce)');
  /** El carro ya ha volado en pedazos. */
  #estallado = false;
  /** Va por encima de un puente. */
  #enPuente = false;
  /** Hacia dónde apunta el carro, en radianes. Sigue a la mira poco a poco. */
  #giro = 0;

  constructor(opciones: OpcionesNivel) {
    super('nivel');
    this.#opciones = opciones;
    this.nivel = opciones.nivel;
    this.#laberinto = crearLaberinto(opciones.nivel);
    this.#en = this.#laberinto.en;
    this.#casillas = opciones.encuadre?.casillas ?? VISTA.alto;
  }

  preload(): void {
    this.load.image('carro', imagenCarro);
    this.load.image('sierra', imagenSierra);
    this.load.image('cesped', imagenCesped);
    CapaItems.cargar(this);
    CapaSenales.cargar(this);
    CapaCombate.cargar(this);
  }

  create(): void {
    const { pistas } = this.#opciones.nivel;
    for (const clave of ['carro', 'sierra']) this.textures.get(clave).setFilter(Phaser.Textures.FilterMode.NEAREST);
    this.#cesped = this.add.tileSprite(0, 0, 1, 1, 'cesped').setOrigin(0).setDepth(CAPA.cesped);
    const imagen = (capa: number): Imagen => this.add.image(0, 0, '__DEFAULT').setOrigin(0).setDepth(capa).setVisible(false);
    this.#pistas = pistas.map(() => imagen(CAPA.pista));
    pistas.forEach((p, i) => {
      if (p.tablero) this.#tableros.set(i, imagen(CAPA.tablero));
      if (esEntrada(p.item)) this.#techos.set(i, imagen(CAPA.techo));
    });
    this.#items = new CapaItems(this, pistas, this.#textura.bind(this), CAPA.item);
    this.#restos = new CapaRestos(this, pistas, this.#textura.bind(this), CAPA.resto);
    this.#efectos = new Efectos(this, { sacude: this.#opciones.sacude, lado: () => this.#lado, imagen: (dibujo) => this.#items.imagen(dibujo), capa: () => (muerto(this.sim.estado) ? CAPA.efectoMuerte : CAPA.efecto), capaCombate: CAPA.combate, capaMancha: CAPA.mancha, capaObstaculo: CAPA.item + 0.1 });
    this.#combate = new CapaCombate(this, this.#laberinto, (dibujo) => this.#items.imagen(dibujo), { zona: CAPA.zona, jefe: CAPA.jefe, bajoPuente: CAPA.jefeBajoPuente, sobreTablero: CAPA.jefeSobreTablero, disparo: CAPA.disparo });
    this.#ladrones = new CapaLadrones(this, pistas, { quieto: CAPA.item, robando: CAPA.ladron });
    this.#compuertas = new CapaCompuertas(this, this.#laberinto, CAPA.compuerta);
    this.#senales = new CapaSenales(this, this.nivel, this.#laberinto, { suelo: CAPA.senal, topes: CAPA.tope });
    this.#niebla = new CapaNiebla(this, this.#laberinto, { bajo: CAPA.niebla, sobre: CAPA.nieblaEncima });
    this.#agua = new CapaAgua(this, CAPA.carroMuerto);
    this.#averia = new CapaAveria(this, CAPA.carroMuerto);
    this.#muerte = new CapaMuerte(this, { velo: CAPA.velo, iris: CAPA.iris });
    this.#puerta = this.add
      .rectangle(0, 0, 1, 1, Phaser.Display.Color.HexStringToColor(ESTILO_V1.puerta).color)
      .setOrigin(0)
      .setDepth(CAPA.puerta);
    this.#sombra = this.add.image(0, 0, 'carro').setTint(0).setTintMode(Phaser.TintModes.FILL).setAlpha(0.35);
    this.#sombra.setDepth(CAPA.sombraVuelo);
    this.#sierra = this.add.image(0, 0, 'sierra').setDepth(CAPA.carro);
    this.#carro = this.add.image(0, 0, 'carro');
    this.#escudo = new CapaEscudo(this);

    this.scale.on(Phaser.Scale.Events.RESIZE, this.#encuadrar, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off(Phaser.Scale.Events.RESIZE, this.#encuadrar, this);
      this.#borrarTexturas(this.#lado);
    });
    this.empezar();
    this.#encuadrar();
  }

  /** Empieza el nivel desde cero. `abre`: como al reaparecer, desde la oscuridad. */
  empezar(abre = false): void {
    const { nivel, jugador, antes } = this.#opciones;
    this.sim = new Simulacion(nivel, jugador(), Date.now(), antes?.());
    this.#ponerCoche(this.sim.estado.jugador.vehiculo.id);
    this.#bucle = new Bucle();
    this.#estallado = false;
    this.ultimaMuerte = null;
    this.#muerte.limpiar();
    if (abre) this.#muerte.reaparecer();
    this.#agua.limpiar();
    this.#averia.limpiar();
    this.#momento = 0;
    this.#senales.limpiar();
    this.#niebla.limpiar();
    this.#efectos.limpiar();
    this.#items.limpiar();
    this.#restos.limpiar();
    this.#ladrones.limpiar();
    this.#combate.limpiar();
    this.#compuertas.limpiar();
    this.#escudo.limpiar();
    this.#giro = GIRO[this.sim.estado.carro.mira];
    this.#firma = '';
    this.#pintarLaberinto(false);
  }

  /** El dibujo del coche con el que se entra. El inicial es el de v1, a 20 px; los demás se pintan aquí, con más detalle y el mismo tamaño. */
  #ponerCoche(id: string): void {
    const suyo = id !== VEHICULO_V1.id;
    const clave = suyo ? `carro-${id}` : 'carro';
    if (suyo && !this.textures.exists(clave)) {
      const textura = this.textures.createCanvas(clave, LADO_COCHE, LADO_COCHE)!;
      pintarCocheNivel(textura.getContext(), id);
      textura.refresh();
    }
    this.#talla = suyo ? CARRO / LADO_COCHE : 1;
    // Todos ocupan las filas 2 a 16 de 20: así giran sobre su centro.
    for (const imagen of [this.#carro, this.#sombra]) imagen.setTexture(clave).setOrigin(0.5, 0.475);
  }

  /** Rueda por una rampa. */
  get enRampa(): boolean {
    const { estado } = this.sim;
    return !estado.fin && !muerto(estado) && rampaPisada(this.#laberinto, estado) !== null;
  }

  /** Enseña más o menos casillas en la misma área. Solo para pruebas: en el juego todos ven lo mismo (5.10). */
  ajustarZoom(casillas: number): void {
    this.#casillas = casillas;
    this.#encuadrar();
  }

  override update(): void {
    // El delta de `update` viene suavizado; la simulación debe seguir el tiempo real.
    const enPausa = this.#opciones.enPausa();
    const delta = enPausa ? 0 : Math.min(this.game.loop.rawDelta, DELTA_MAX_MS);
    this.tweens.timeScale = enPausa ? 0 : 1;
    this.sonidos = [];
    const eventos = this.#darPasos(delta);
    this.#pintarLaberinto(eventos.some((e) => e.tipo === 'bloqueDescubierto'));
    for (const e of eventos) this.#animar(e);
    this.#efectos.avanzar(delta);
    this.#items.avanzar(delta);
    this.#restos.avanzar(delta);
    this.#colocarCarro(delta);
    if (this.#ladrones.pintar(this.sim.estado, this.centroCarro, this.#lado, delta)) this.sonidos.push('ladronAcecha');
    this.#combate.pintar(this.sim.estado, this.sim.estado.fin ? 1 : this.#bucle.alfa, this.#lado, this.centroCarro, delta);
    this.#opciones.alDibujar?.(this, { eventos, delta });
    this.#posar();
  }

  /**
   * Lo que hace falta para seguir en 3D desde aquí (5.20). Fotografía el nivel sin el carro ni el techo de la meta, que allí tienen
   * volumen: primero tal como se ve y luego desde más lejos. Se llama desde `alDibujar`, y `listo` llega un par de fotogramas después.
   */
  retratar(listo: (escenario: Escenario, salida: Salida) => void): void {
    const { estado } = this.sim;
    const { pistas } = this.nivel;
    const escala = this.#lado / PISTA;
    const { width, height } = this.scale;
    const boca = pistas[estado.actual]!;
    const lado = interiorDe(boca);
    const [dx, dy] = VECINO[lado];
    const giro = GIRO_VIAJE[lado];
    const origen = { x: (boca.x + 0.5 + 0.2 * dx) * PISTA, y: (boca.y + 0.5 + 0.2 * dy) * PISTA };
    const { scrollX, scrollY } = this.cameras.main;
    const centro = { x: (scrollX + width / 2) / escala - origen.x, y: (scrollY + height / 2) / escala - origen.y };
    const suelos: Suelo[] = [];
    this.#posa = 1;
    this.#posar();
    const foto = (): void => {
      const imagen = document.createElement('canvas');
      Object.assign(imagen, { width, height });
      imagen.getContext('2d')!.drawImage(this.game.canvas, 0, 0);
      const [ancho, alto] = [width / escala / this.#posa!, height / escala / this.#posa!];
      const suelo = girarCaja(giro, { x: centro.x - ancho / 2, y: centro.y - alto / 2, w: ancho, h: alto });
      suelos.push({ imagen: girarImagen(imagen, giro), x: suelo.x, y: suelo.y, ancho: suelo.w, alto: suelo.h });
      this.#posa = suelos.length === 1 ? DE_LEJOS : null;
      if (this.#posa) return;
      this.#firma = ''; // que vuelva el techo quitado para la foto: detrás del final se ve el nivel
      this.game.events.off(Phaser.Core.Events.POST_RENDER, foto);
      this.cameras.main.setZoom(1);
      const bordillos = bordesDelCamino(this.#laberinto, estado, { x: origen.x + centro.x, y: origen.y + centro.y }, 900).map((b) => girarCaja(giro, { ...b, x: b.x - origen.x, y: b.y - origen.y }));
      const salida: Salida = { rumbo: giro.rumbo, guinada: giro.guinada, carro: giro.punto(centro), alto: height / escala };
      listo({ rumbo: salida.rumbo, cerca: suelos[0]!, lejos: suelos[1]!, bordillos, techo: girarImagen(this.#techoSuelto(this.#laberinto.tuneles[estado.actual]!), giro), carro: this.#carro.texture.getSourceImage() as HTMLImageElement, tono: TONO_COCHE[estado.jugador.vehiculo.id] ?? TONO_COCHE.inicial! }, salida);
    };
    this.game.events.on(Phaser.Core.Events.POST_RENDER, foto);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.game.events.off(Phaser.Core.Events.POST_RENDER, foto));
  }

  /** Quita de la foto lo que el viaje dibuja con volumen. */
  #posar(): void {
    if (this.#posa === null) return;
    for (const pieza of [this.#carro, this.#sombra, this.#sierra, ...this.#techos.values()]) pieza.setVisible(false);
    this.#escudo.limpiar();
    this.cameras.main.setZoom(this.#posa);
  }

  /** Índice de la otra boca del túnel que empieza en la pista `i`, o `undefined` si no hay nada ahí. */
  #salidaDe(i: number): number | undefined {
    const { x, y } = alLargo(this.nivel.pistas[i]!, LARGO_TUNEL - 1);
    return this.#en(x, y);
  }

  /** Cómo se ve el techo del túnel que empieza en la pista `i`. */
  #aspectoTunel(i: number): Required<AspectoTunel> {
    const { trasMeta } = this.#laberinto;
    const p = this.nivel.pistas[i]!;
    const eje = ejeTunel(p);
    const [primero, ultimo] = eje === 'V' ? (['N', 'S'] as const) : (['O', 'E'] as const);
    const ciego = trasMeta.has(i) ? primero : trasMeta.has(this.#salidaDe(i) ?? -1) ? ultimo : null;
    return { meta: p.item === 'tunelMeta', abierto: this.sim.estado.tunelesAbiertos.includes(i), ciego, eje };
  }

  /** El techo de ese túnel, recortado a su rectángulo. */
  #techoSuelto(i: number): HTMLCanvasElement {
    const aspecto = this.#aspectoTunel(i);
    const lado = 400;
    const lienzo = document.createElement('canvas');
    const [largo, ancho] = [1.6 * lado, 0.64 * lado];
    const vertical = aspecto.eje === 'V';
    Object.assign(lienzo, vertical ? { width: ancho, height: largo } : { width: largo, height: ancho });
    pintarTunel(lienzo.getContext('2d')!, aspecto, { x: (vertical ? -0.18 : -0.7) * lado, y: (vertical ? -0.7 : -0.18) * lado, lado });
    return lienzo;
  }

  /** Avanza la simulación lo que toca, salvo durante un momento especial. Lo que se pulse mientras tanto espera. */
  #darPasos(delta: number): Evento[] {
    if (this.#momento > 0) {
      this.#momento -= delta;
      return [];
    }
    const eventos: Evento[] = [];
    for (let n = this.#bucle.avanzar(delta); n > 0; n--) {
      const { conoceFantasma } = this.sim.estado;
      const nuevos = this.sim.paso(this.#opciones.leerEntrada());
      eventos.push(...nuevos);
      const robo = nuevos.find((e) => e.tipo === 'robado');
      if (robo) this.#momento = momentoDelRobo(botinDe(robo).length);
      else if (nuevos.some((e) => e.tipo === 'itemRecogido' && esMomento(e.item, conoceFantasma))) this.#momento = MOMENTO_MS;
      if (this.#momento > 0) break;
    }
    return eventos;
  }

  /** El cartel en el que está el carro, si dice algo. */
  get cartel(): { readonly pista: number; readonly texto: string } | null {
    const { actual, vuelo, fin } = this.sim.estado;
    const { item, texto } = this.nivel.pistas[actual]!;
    return item === 'cartel' && texto && !vuelo && !fin && !muerto(this.sim.estado) ? { pista: actual, texto } : null;
  }

  /** El cartel de esa pista se está leyendo: se mueve. */
  saludar(pista: number): void {
    this.#items.saludar(pista);
  }

  /** Cuánto camino a la vista taparía una caja, ahora y en lo que el carro avance un poco. Los dos, en px de la página. */
  caminoBajo(caja: Rect, area: Rect): number {
    const { scrollX, scrollY } = this.cameras.main;
    const { zoom } = this.scale;
    const e = this.#lado / PISTA;
    const [x, y] = [((caja.x - area.x) / zoom + scrollX) / e, ((caja.y - area.y) / zoom + scrollY) / e];
    const [dx, dy] = VECINO[this.sim.estado.carro.mira].map((v) => v * 2.5 * PISTA) as [number, number];
    return caminoEn(this.#laberinto, this.sim.estado, { x: x + Math.min(0, dx), y: y + Math.min(0, dy), w: caja.ancho / zoom / e + Math.abs(dx), h: caja.alto / zoom / e + Math.abs(dy) });
  }

  /** Boca del ladrón que está robando, en casillas, o `null`. */
  get bocaLadron(): { readonly x: number; readonly y: number } | null {
    return this.#ladrones.boca;
  }

  /** Si muere ahí, es que ha caído, y en qué. */
  get hueco(): 'abismo' | 'agua' | null {
    return huecoBajo(this.#laberinto, this.sim.estado);
  }

  /** Punto del nivel, en casillas, a px de la página respecto a la esquina del canvas. */
  enPagina(x: number, y: number): { x: number; y: number } {
    const { scrollX, scrollY } = this.cameras.main;
    const { zoom } = this.scale;
    return { x: (x * this.#lado - scrollX) * zoom, y: (y * this.#lado - scrollY) * zoom };
  }

  /** Tamaño de una casilla en px de la página. */
  get ladoEnPagina(): number {
    return this.#lado * this.scale.zoom;
  }

  #animar(e: Evento): void {
    if (e.tipo === 'muerte') this.ultimaMuerte = casillaDeMuerte(this.#laberinto, this.sim.estado);
    if (e.tipo === 'reaparicion') this.#muerte.reaparecer();
    if (e.tipo === 'robado') this.#robar(botinDe(e).length);
    if (e.tipo === 'compuertaCerrada') this.#efectos.sacudir(SACUDIDA.golpe * 0.7);
    if (e.tipo === 'golpe') {
      this.#efectos.golpe(e.origen === 'jefe' ? 2 : e.unidades, e.coraza === e.unidades); // la embestida se siente como un muro grande
      if (e.coraza) this.#efectos.chapa(this.centroCarro.x, this.centroCarro.y);
      else if (!(e.origen in ITEMS) || e.origen === 'tnt') this.#efectos.impacto(this.centroCarro.x, this.centroCarro.y);
    } else if (e.tipo === 'resistido') this.#efectos.impacto(this.centroCarro.x, this.centroCarro.y);
    else if (e.tipo === 'escudoGastado') {
      this.#escudo.limpiar();
      this.#efectos.escudoRoto(this.centroCarro.x, this.centroCarro.y);
    }
    else if (e.tipo === 'explosion') this.#efectos.estallido(e.arma, e.x / PISTA, e.y / PISTA);
    else if (e.tipo === 'jefeDespierta') this.#efectos.onda(e.x / PISTA, e.y / PISTA, 0xff5a34, e.primera ? 1.3 : 0.7);
    else if (e.tipo === 'jefeFase') this.#efectos.onda(e.x / PISTA, e.y / PISTA, e.fase > 1 ? 0xff2a18 : 0xff9a2e);
    else if (e.tipo === 'jefeDuerme') this.#esfumar(e.x / PISTA, e.y / PISTA);
    else if (e.tipo === 'armaAparece') {
      this.#efectos.aparecer(e.x / PISTA, e.y / PISTA);
      this.#items.surgir(e.pista);
    } else if (e.tipo === 'sierraChispas') this.#efectos.impacto(e.x / PISTA, e.y / PISTA);
    else if (e.tipo === 'jefeHerido' && e.con === 'tnt') this.#efectos.impacto(e.x / PISTA, e.y / PISTA);
    else if (e.tipo === 'jefeDerrotado') {
      const restos = this.#combate.restos(e.casa);
      if (restos) this.#efectos.derrota(restos, e.x / PISTA, e.y / PISTA);
      this.#restos.caer(e.casa);
    }
    if ((e.tipo === 'jefeHerido' || e.tipo === 'jefeDerrotado') && e.con === 'sierra') {
      // Donde se tocan: a medio camino entre los dos.
      const { x, y } = this.centroCarro;
      this.#efectos.corte((x + e.x / PISTA) / 2, (y + e.y / PISTA) / 2, Math.atan2(e.y / PISTA - y, e.x / PISTA - x));
    }
    if (e.tipo !== 'itemRecogido' && e.tipo !== 'itemDestruido') return;
    const suya = this.#en(Math.floor(e.x / PISTA), Math.floor(e.y / PISTA));
    const dibujo = dibujoEn(this.nivel.pistas[suya ?? -1] ?? { brazos: [] }, e.item);
    if (!dibujo) return;
    if (suya !== undefined && e.item !== 'robaObjetos') this.#restos.nacer(suya, this.sim.estado);
    const [x, y] = [e.x / PISTA, e.y / PISTA];
    if (e.tipo === 'itemDestruido') return this.#efectos.romper(dibujo, x, y);
    const { estado } = this.sim;
    /** Hacia dónde ha salido despedido el carro. `null` si el escudo lo ha dejado pasar. */
    const empuje = aturdido(estado) ? estado.rebote : muerto(estado) ? OPUESTO[estado.carro.mira] : null;
    switch (ITEMS[e.item].efecto.tipo) {
      case 'perderLlanta':
        if (aturdido(estado)) this.#efectos.golpe(); // no quita energía: no hay evento `golpe`
        this.#efectos.obstaculo(dibujo, x, y, empuje);
        break;
      case 'danio':
        this.#efectos.obstaculo(dibujo, x, y, empuje);
        break;
    }
    // Lo que se gana lo enseña `CapaAvisos`; el peaje se queda en su sitio.
  }

  /** El ladrón de la pista actual se lleva esas piezas. */
  #robar(piezas: number): void {
    const { estado } = this.sim;
    this.#ladrones.robar(estado.actual, piezas, estado);
    this.#restos.nacer(estado.actual, estado, restoDelRobo(piezas));
    this.#efectos.sacudir(SACUDIDA.golpe * (piezas ? 1.4 : 0.8));
  }

  /** Solo si el sitio se conoce: si no, diría que ahí hay algo. */
  #esfumar(x: number, y: number): void {
    const p = this.nivel.pistas[this.#en(Math.floor(x), Math.floor(y)) ?? -1];
    if (p && estadoBloque(this.sim.estado, p.bloque) !== 'oculto') this.#efectos.esfumar(x, y);
  }

  /** Ajusta el tamaño de las casillas al del canvas, que ya tiene la proporción de `VISTA` (`areaDeJuego`). */
  #encuadrar(): void {
    const lado = Math.max(1, Math.floor(this.scale.height / this.#casillas));
    if (lado === this.#lado) return;
    this.#efectos.limpiar(); // sus texturas y posiciones son del tamaño anterior
    this.#combate.limpiar();
    const anterior = this.#lado;
    this.#lado = lado;
    const { ancho, alto } = this.#opciones.nivel;
    this.#cesped
      .setPosition(-MARGEN_CESPED * lado, -MARGEN_CESPED * lado)
      .setSize((ancho + 2 * MARGEN_CESPED) * lado, (alto + 2 * MARGEN_CESPED) * lado)
      .setTileScale(lado / this.textures.get('cesped').getSourceImage().width);
    this.#pintarLaberinto(false);
    this.#borrarTexturas(anterior);
  }

  /** Las que se dibujaron para ese tamaño de casilla. */
  #borrarTexturas(lado: number): void {
    for (const clave of this.textures.getTextureKeys()) if (clave.startsWith(`${lado}:`)) this.textures.remove(clave);
  }

  /** Textura de una combinación, dibujada una sola vez para cada tamaño. */
  #textura(clave: string, casillas: number, pintar: (ctx: CanvasRenderingContext2D, d: Destino) => void, alto = 1): string {
    const lado = this.#lado;
    const completa = `${lado}:${clave}`;
    if (!this.textures.exists(completa)) {
      const textura = this.textures.createCanvas(completa, casillas * lado, alto * lado)!;
      pintar(textura.getContext(), { x: 0, y: 0, lado });
      textura.refresh();
      textura.setFilter(Phaser.Textures.FilterMode.NEAREST);
    }
    return completa;
  }

  /** Rehace las pistas, tableros, techos y puerta si algo ha cambiado. */
  #pintarLaberinto(aparecer: boolean): void {
    const { estado } = this.sim;
    const { bloqueActivo, fase, descubiertos, actual, ejePuente, puentesRotos, tunelesAbiertos, puerta, itemsGastados, repuestos, huecosVistos, vencidos } = estado;
    const firma = JSON.stringify([
      this.#lado, bloqueActivo, fase, descubiertos.length, ejePuente && [actual, ejePuente], puentesRotos, tunelesAbiertos, puerta,
      itemsGastados, repuestos, huecosVistos, vencidos.length, EN_PRUEBA.degradado,
    ]);
    if (firma === this.#firma || !this.#lado) return;
    this.#firma = firma;

    const lado = this.#lado;
    const { pistas } = this.#opciones.nivel;
    const salidas = salidasConNiebla(this.#laberinto, estado);
    this.#pistas.forEach((imagen, i) => {
      const p = pistas[i]!;
      const e = estadoPista(pistas, this.#en, estado, i);
      const visible = !this.#laberinto.trasMeta.has(i) && [e.centro, ...p.brazos.map((l) => e.brazos[l])].some((b) => b !== 'oculto');
      if (visible) {
        const fundidos = fundidosDe(this.#laberinto, estado, i, EN_PRUEBA.degradado, salidas);
        const cerrados = brazosSinSalida(pistas, this.#en, p);
        const clave = [p.tipo, cerrados.join(''), p.brazos.join(''), p.flechas.join(''), p.rampa ?? '', e.centro, ...LADOS.map((l) => e.brazos[l]), JSON.stringify(fundidos)];
        imagen.setTexture(this.#textura(clave.join(':'), 1, (ctx, d) => pintarPista(ctx, p, e, d, ESTILO_V1, { fundidos, cerrados })));
        imagen.setPosition(p.x * lado, p.y * lado);
        if (aparecer && !imagen.visible) this.tweens.add({ targets: imagen.setAlpha(0), alpha: 1, duration: DESCUBRIR_MS });
        else if (!imagen.visible) imagen.setAlpha(1);
      }
      imagen.setVisible(visible);

      const { tablero } = p;
      if (tablero) {
        const roto = puentesRotos.includes(i);
        const debajo = i === actual && ejePuente !== null && ejePuente !== tablero;
        this.#tableros
          .get(i)!
          .setTexture(this.#textura(`tablero:${tablero}:${roto}:${e.centro}`, 1, (ctx, d) => pintarPuente(ctx, tablero, roto, e.centro, d)))
          .setPosition(p.x * lado, p.y * lado)
          .setDepth(debajo ? CAPA.tableroEncima : CAPA.tablero)
          .setVisible(e.centro !== 'oculto');
      }
    });
    if (this.#items.pintar(estado, lado, aparecer)) this.sonidos.push('puas');
    this.#restos.colocar(estado, lado);
    this.#niebla.actualizar(estado);
    for (const [i, techo] of this.#techos) {
      const p = pistas[i]!;
      const j = this.#salidaDe(i) ?? -1;
      const aspecto = this.#aspectoTunel(i);
      const [ancho, alto] = aspecto.eje === 'V' ? [1, LARGO_TUNEL] : [LARGO_TUNEL, 1];
      const clave = `tunel:${aspecto.eje}:${aspecto.meta}:${aspecto.abierto}:${aspecto.ciego}`;
      techo
        .setTexture(this.#textura(clave, ancho, (ctx, d) => pintarTunel(ctx, aspecto, d), alto))
        .setPosition(p.x * lado, p.y * lado)
        .setVisible([p, pistas[j]].some((boca) => boca && estadoBloque(estado, boca.bloque) !== 'oculto'));
    }

    this.#puerta.setVisible(puerta !== null);
    if (puerta) {
      const p = pistas[puerta.pista]!;
      const c = PUERTA[puerta.lado];
      const px = (v: number): number => Math.round((v * lado) / PISTA);
      const [x, y] = [px(c.x), px(c.y)];
      this.#puerta.setPosition(p.x * lado + x, p.y * lado + y).setSize(px(c.x + c.w) - x, px(c.y + c.h) - y);
    }
  }

  /** El carro y todo lo que va con él, entre la posición previa y la actual. */
  #colocarCarro(delta: number): void {
    const { estado } = this.sim;
    const { carro, vuelo, fin } = estado;
    const escala = this.#lado / PISTA;
    const alfa = fin ? 1 : this.#bucle.alfa;
    const quieto = this.#movimientoReducido.matches;
    const vista = this.#seguirCarro(alfa, escala);

    // Cae si está sobre un hueco o fuera de las pistas; si lo destruye un golpe, tiembla y estalla.
    const bajo = this.#opciones.nivel.pistas[this.#en(Math.floor((carro.x + CARRO / 2) / PISTA), Math.floor((carro.y + CARRO / 2) / PISTA)) ?? -1];
    const cae = muerto(estado) && this.hueco !== null;
    const cuerpo = cuerpoCarro(estado, alfa, { hueco: !cae ? null : bajo?.tipo === 'agua' ? 'agua' : 'otro', sobre: this.#subirAlPuente(), quieto });
    let { x, y } = vista;
    if (cae && bajo) {
      // Murió al tocar el borde: se lo traga el centro.
      x += ((bajo.x + 0.5) * this.#lado - vista.centroX) * cuerpo.alCentro;
      y += ((bajo.y + 0.5) * this.#lado - vista.centroY) * cuerpo.alCentro;
    }
    const giro = this.#pintarCarro(x, y, escala, cuerpo, delta);
    this.#pintarMuerte(x, y, giro, escala, cuerpo, vista, delta);

    if (muerto(estado)) this.#escudo.limpiar();
    else this.#escudo.pintar(estado.escudoActivo ? Math.max(1, (estado.escudoHasta - estado.paso + 1 - alfa) * PASO_MS) : 0, { x, y, escala: this.#carro.scale / this.#talla, giro: this.#giro, capa: this.#carro.depth }, this.centroCarro, delta);
    this.#sombra
      .setVisible(cuerpo.alza > 0)
      .setPosition(x + VUELO_SOMBRA * cuerpo.alza * escala, y + VUELO_SOMBRA * cuerpo.alza * escala)
      .setRotation(giro)
      .setScale(escala * this.#talla);

    this.#compuertas.pintar(estado, this.#lado, delta);
    this.#senales.pintar(estado, this.#lado, x, y, delta);
    this.#niebla.pintar(vuelo ? null : this.centroCarro, this.#lado, delta);
    this.#pintarSierra(x, y, escala, alfa);
    this.#verBajoTecho();
  }

  /** Lo que se ha subido al puente en el que está, si va por encima. Al pisarlo suenan sus tablas. */
  #subirAlPuente(): number {
    const { estado } = this.sim;
    const { actual, ejePuente, puentesRotos, vuelo } = estado;
    const p = this.#opciones.nivel.pistas[actual]!;
    const sobre = p.tablero && ejePuente === p.tablero && !vuelo && !puentesRotos.includes(actual) && !muerto(estado)
      ? subido(p.tablero, { x: (this.centroCarro.x - p.x) * PISTA, y: (this.centroCarro.y - p.y) * PISTA }) : 0;
    if (sobre > 0 && !this.#enPuente) this.sonidos.push('tablas');
    this.#enPuente = sobre > 0;
    return sobre;
  }

  /** Mueve la cámara con él. Devuelve el centro del carro en el nivel y, redondeado a px enteros, dónde está la cámara y dónde se dibuja él. */
  #seguirCarro(alfa: number, escala: number): VistaCarro {
    const { carro } = this.sim.estado;
    const { width, height } = this.scale;
    const centro = (previa: number, ahora: number): number => (previa + (ahora - previa) * alfa + CARRO / 2) * escala;
    const [centroX, centroY] = [centro(carro.previa.x, carro.x), centro(carro.previa.y, carro.y)];
    this.centroCarro = { x: centroX / this.#lado, y: centroY / this.#lado };
    const { x: parteX, y: parteY } = this.#opciones.encuadre ?? { x: 0.5, y: 0.5 };
    const camaraX = Math.round(centroX - width * parteX);
    const camaraY = Math.round(centroY - height * parteY);
    const { camara } = this.#efectos;
    this.cameras.main.setScroll(camaraX + camara.x, camaraY + camara.y);
    return { centroX, centroY, camaraX, camaraY, x: camaraX + width * parteX, y: camaraY + height * parteY };
  }

  /** Devuelve el giro con el que queda. */
  #pintarCarro(x: number, y: number, escala: number, { mecha, visible, blanco, opacidad, giro: gira, talla }: CuerpoCarro, delta: number): number {
    const { estado } = this.sim;
    const { carro, vuelo, fin, jugador } = estado;
    const { id } = jugador.vehiculo;
    if (mecha === 1 && !this.#estallado && !fin) this.#efectos.estallarCarro(this.centroCarro.x, this.centroCarro.y, TONO_COCHE[id] ?? TONO_COCHE.inicial!);
    this.#estallado = mecha === 1;
    this.#carro.clearTint().setVisible(visible);
    if (this.#efectos.carroBlanco || blanco) this.#carro.setTint(0xffffff).setTintMode(Phaser.TintModes.FILL);
    this.#giro = Phaser.Math.Angle.RotateTo(this.#giro, GIRO[vuelo?.lado ?? carro.mira], (GIRO_CARRO * delta) / 1000);
    const giro = this.#giro + this.#efectos.tambaleo + gira;
    this.#carro
      .setAlpha(opacidad)
      .setPosition(x, y)
      .setRotation(giro)
      .setScale(escala * this.#talla * talla)
      .setDepth(muerto(estado) ? CAPA.carroMuerto : vuelo ? CAPA.carroVuelo : CAPA.carro);
    return giro;
  }

  /** Lo que queda de él al estallar, el agua en la que se hunde y el círculo que se cierra. */
  #pintarMuerte(x: number, y: number, giro: number, escala: number, { t, mecha, agua }: CuerpoCarro, { camaraX, camaraY }: VistaCarro, delta: number): void {
    const { width, height } = this.scale;
    const quieto = this.#movimientoReducido.matches;
    if (mecha === 1) this.#averia.pintar(t! - MUERTE.estallaMs, this.#carro.texture.key, x, y, giro, escala, this.#lado, quieto);
    else this.#averia.limpiar();
    // De cerca se ve cómo ha quedado. El carro está en el centro de la vista, así que no se mueve de su sitio.
    const cerca = mecha === 1 && !quieto ? 1 + (MUERTE.acerca - 1) * tramo(t!, MUERTE.acercaDesde, MUERTE.acercaHasta) : 1;
    if (this.#posa === null) this.cameras.main.setZoom(cerca);
    if (agua) this.#agua.pintar(t!, x, y, this.#lado, quieto);
    else this.#agua.limpiar();
    this.#muerte.pintar(t, x - camaraX, y - camaraY, width, height, this.#lado, delta, cerca);
  }

  #pintarSierra(x: number, y: number, escala: number, alfa: number): void {
    const { estado } = this.sim;
    const { carro, vuelo, fin } = estado;
    const cortando = sierraActiva(estado) && !fin;
    this.#sierra.setVisible(cortando);
    if (!cortando) return;
    const caja = cajaSierra(estado);
    // Vibra hacia delante y atrás, y parpadea cuando está a punto de apagarse.
    const vaiven = 1 + SIERRA.vaiven * Math.sin((estado.paso + alfa) * SIERRA.ritmo);
    const queda = estado.sierraHasta - estado.paso;
    this.#sierra
      .setPosition(x + (caja.x - carro.x) * vaiven * escala, y + (caja.y - carro.y) * vaiven * escala)
      .setAlpha(queda < SIERRA.avisoPasos && queda % 8 < 4 ? 0.35 : 1)
      .setRotation(GIRO[carro.mira])
      .setScale(escala)
      .setDepth(vuelo ? CAPA.carroVuelo : CAPA.carro);
  }

  /** El techo del túnel deja ver al carro que pasa por dentro, y también a un jefe o lo que vaya a estallar. */
  #verBajoTecho(): void {
    const { carro, vuelo, jefes, proyectiles } = this.sim.estado;
    const bajoTecho = [...(vuelo ? [] : [carro]), ...jefes];
    const cargas = proyectiles.filter(esCarga);
    for (const [i, techo] of this.#techos) {
      const p = this.#opciones.nivel.pistas[i]!;
      // Asomar menos de 1 px no cuenta: es lo que ocurre al apoyarse en una boca cerrada.
      const largo = (LARGO_TUNEL - 1.4) * PISTA - 2;
      const interior = ejeTunel(p) === 'V'
        ? { x: p.x * PISTA, y: (p.y + 0.7) * PISTA + 1, w: PISTA, h: largo }
        : { x: (p.x + 0.7) * PISTA + 1, y: p.y * PISTA, w: largo, h: PISTA };
      const dentro = bajoTecho.some((c) => intersecta(interior, c)) || cargas.some((c) => tocaCirculo(c, interior));
      techo.setAlpha(dentro ? 0.6 : 1);
    }
  }
}
