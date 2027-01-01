// El jefe, sus proyectiles, la TNT y la llave que suelta (plan, T5.3). Todo sale del estado y de su número de paso, así que
// se detiene con la pausa y con el mapa. Los estallidos y los restos, que no son estado, los hace `Efectos`.
//
// Una zona que daña se dibuja siempre con la medida exacta de su círculo.
import * as Phaser from 'phaser';
import { APAGAR_MS, JEFE_INVULNERABLE_MS, PASO_MS, PISTA, pasos } from '../nucleo/constantes.ts';
import type { Carga, Disparo, EstadoSim, Jefe, Proyectil, SoloLectura } from '../nucleo/sim/estado.ts';
import { muerto } from '../nucleo/sim/danio.ts';
import { aOtraAltura, bajoTablero, faseDe, invulnerable, tocado } from '../nucleo/sim/jefe.ts';
import type { Laberinto } from '../nucleo/sim/laberinto.ts';
import { esCarga, estallando } from '../nucleo/sim/proyectiles.ts';
import { VECINO } from '../nucleo/pistas.ts';
import { GIRO } from '../pintor/pintor.ts';
import { AVISO_ATAQUE, COLOR_JEFE, DERROTA, DESTELLO, DISPARO_GASTADO, GIRO_JEFE, PARPADEO, QUEMADO, SOMBRA } from './ajustes.ts';
import { crearManchas, ruido, Sellos } from './Sellos.ts';
import { conContorno } from './CapaItems.ts';
import type { DibujoItem } from './imagenesItems.ts';
import imagenJefe from './imagenes/jefe.png';
import { claridad, jefeALaVista } from './vision.ts';

export interface CapasCombate {
  /** Avisos y fuego en el suelo. */
  readonly zona: number;
  readonly jefe: number;
  /** Un jefe que pasa por debajo de un puente. */
  readonly bajoPuente: number;
  /** El que cruza por arriba el puente bajo el que está el carro. */
  readonly sobreTablero: number;
  /** Lo que vuela, por encima del carro. */
  readonly disparo: number;
}

type Imagen = Phaser.GameObjects.Image;
type Estado = SoloLectura<EstadoSim>;

interface Ficha {
  readonly imagen: Imagen;
  giro: number;
  /** Humo que ha ido dejando, en px de mundo, con el paso en que salió. */
  humo: { readonly x: number; readonly y: number; readonly paso: number }[];
}

/** Margen alrededor del dibujo del jefe para su contorno, en px de mundo. */
const MARGEN = 4;
const LADO_JEFE = 40 + 2 * MARGEN;

const LLAMAS = ['llama0', 'llama1', 'llama2'] as const;

/** Color a la altura `t`, de 0 a 1, de una escala. */
function tono(escala: readonly number[], t: number): number {
  const v = Math.min(1, Math.max(0, t)) * (escala.length - 1);
  const i = Math.min(escala.length - 2, Math.floor(v));
  const canal = (bits: number): number => Math.round(mezcla((escala[i]! >> bits) & 255, (escala[i + 1]! >> bits) & 255, v - i)) << bits;
  return canal(16) | canal(8) | canal(0);
}
const mezcla = (a: number, b: number, t: number): number => a + (b - a) * t;

/** De 0, activo, a 1, deshecho del todo. Cada uno empieza un poco antes o después: juntos parecerían un corte. */
function apagadoDe(p: SoloLectura<Proyectil>, ahora: number): number {
  if (p.apagadoEn === null) return 0;
  const tarda = 0.28 * ruido('vx' in p ? p.vx * 9 : p.x, 'vy' in p ? p.vy * 7 : p.y);
  return Math.min(1, Math.max(0, ((ahora - p.apagadoEn) / pasos(APAGAR_MS) - tarda) / (1 - tarda)));
}

export class CapaCombate {
  readonly #escena: Phaser.Scene;
  readonly #laberinto: Laberinto;
  readonly #item: (dibujo: DibujoItem) => Imagen;
  readonly #capas: CapasCombate;
  readonly #sellos: Sellos;
  readonly #fuego: Phaser.GameObjects.Graphics;
  readonly #vuelo: Phaser.GameObjects.Graphics;
  /** Por jefe, según su `casa`. */
  readonly #jefes = new Map<number, Ficha>();
  /** TNT y llaves, por el objeto del estado al que dibujan. */
  readonly #sueltas = new Map<object, Imagen>();
  /** Ms desde que se derrotó al jefe que soltó cada llave: espera a que termine de estallar. */
  readonly #llaves = new Map<object, number>();

  static cargar(escena: Phaser.Scene): void {
    escena.load.image('jefeOriginal', imagenJefe);
  }

  /** `item`: imagen de un item del tamaño de una casilla. */
  constructor(escena: Phaser.Scene, laberinto: Laberinto, item: (dibujo: DibujoItem) => Imagen, capas: CapasCombate) {
    this.#escena = escena;
    this.#laberinto = laberinto;
    this.#item = item;
    this.#capas = capas;
    // Con contorno, como los items: el jefe es verde y el bloque activo también.
    if (!escena.textures.exists('jefe')) escena.textures.addCanvas('jefe', conContorno(escena.textures.get('jefeOriginal').getSourceImage() as HTMLImageElement, LADO_JEFE, MARGEN));
    crearManchas(escena);
    this.#sellos = new Sellos(escena);
    this.#fuego = escena.add.graphics().setDepth(capas.zona + 0.2);
    this.#vuelo = escena.add.graphics().setDepth(capas.disparo);
  }

  /** Olvida lo dibujado: al empezar otra partida y al cambiar de tamaño. */
  limpiar(): void {
    for (const { imagen } of this.#jefes.values()) imagen.destroy();
    for (const imagen of this.#sueltas.values()) imagen.destroy();
    this.#jefes.clear();
    this.#sueltas.clear();
    this.#llaves.clear();
    this.#sellos.limpiar();
    for (const g of [this.#fuego, this.#vuelo]) g.clear();
  }

  /** Imagen suelta de un jefe, tal como se ve ahora, para deshacerla. `null` si no estaba a la vista. */
  restos(casa: number): Imagen | null {
    const ficha = this.#jefes.get(casa);
    if (!ficha?.imagen.visible) return null;
    const { x, y, scale, rotation } = ficha.imagen;
    return this.#escena.add.image(x, y, 'jefe').setScale(scale).setRotation(rotation);
  }

  /** `alfa`: de 0 a 1 entre el paso anterior y el actual. `lado`: px de una casilla. `carro`: su centro, en casillas. */
  pintar(estado: Estado, alfa: number, lado: number, carro: { readonly x: number; readonly y: number }, delta: number): void {
    const escala = lado / PISTA;
    const ahora = estado.paso - 1 + alfa;
    for (const g of [this.#fuego, this.#vuelo]) g.clear();
    this.#sellos.empezar();
    const vivas = new Set<object>();

    for (const p of estado.proyectiles) {
      if (esCarga(p)) {
        // Lo que se apaga se queda como estaba en ese momento, y se consume desde ahí.
        const cuando = p.apagadoEn ?? estado.paso;
        const s = apagadoDe(p, ahora);
        const arde = p.apagadoEn === null ? estallando(p, estado.paso) : cuando >= p.explotaEn;
        if (arde) this.#arder(p, ahora, escala, s);
        else this.#avisar(p, Math.min(ahora, p.apagadoEn ?? ahora), escala, s);
        if (p.apagadoEn !== null) this.#ahogar(p, ahora, escala, s);
        if (p.tipo === 'tnt' && !arde) {
          vivas.add(p);
          this.#pintarTnt(p, ahora, escala);
        }
        continue;
      }
      const x = mezcla(p.previa.x, p.x, alfa) + p.w / 2;
      const y = mezcla(p.previa.y, p.y, alfa) + p.h / 2;
      // El que ya ha dado no puede volver a dañar: se nota.
      const luz = claridad(this.#laberinto, estado, x / PISTA, y / PISTA, carro) * (p.haDaniado ? DISPARO_GASTADO : 1);
      const s = apagadoDe(p, ahora);
      if (p.tipo === 'bolaFuego') this.#pintarBola(p, x, y, luz, ahora, escala, s);
      else this.#pintarLaser(p, x, y, luz, ahora, escala, s);
    }
    for (const llave of estado.sueltos) {
      vivas.add(llave);
      this.#pintarLlave(llave, estado, ahora, escala, delta);
    }
    for (const [de, imagen] of this.#sueltas) {
      if (vivas.has(de)) continue;
      imagen.destroy();
      this.#sueltas.delete(de);
      this.#llaves.delete(de);
    }

    for (const [casa, { imagen }] of this.#jefes) {
      if (estado.jefes.some((j) => j.casa === casa)) continue;
      imagen.destroy();
      this.#jefes.delete(casa);
    }
    for (const jefe of estado.jefes) this.#pintarJefe(jefe, estado, alfa, escala, delta);
    this.#sellos.terminar();
  }

  #imagen(de: object, crear: () => Imagen): Imagen {
    let imagen = this.#sueltas.get(de);
    if (!imagen) this.#sueltas.set(de, (imagen = crear()));
    return imagen;
  }

  // ---------- Cargas ----------

  /**
   * La sombra de lo que cae. El disco que se ve desde el principio es el que dañará; otro mayor se cierra sobre él y, cuando
   * coinciden, estalla. Mientras tanto se oscurece y se calienta por dentro. `s`: cuánto se ha apagado ya; la brasa, lo primero.
   */
  #avisar(p: SoloLectura<Carga>, ahora: number, e: number, s: number): void {
    const t = Math.min(1, Math.max(0, (ahora - p.puestoEn) / (p.explotaEn - p.puestoEn)));
    const [x, y, radio] = [p.x * e, p.y * e, p.radio * (1 - 0.35 * s) * e];
    const { zona } = this.#capas;
    const queda = (p.explotaEn - ahora) * PASO_MS;
    const { desde, hasta, ancha } = SOMBRA[p.tipo];
    const oscuro = mezcla(desde, hasta, t ** 1.4) * (1 - s) ** 1.3;
    // Respira un poco, para que no sea un sello.
    const vaiven = 1 + 0.02 * Math.sin(ahora * 0.21 + p.x);
    this.#sellos.poner(zona, 'suave', x, y, radio * mezcla(ancha, 1.25, t) * 1.25, { color: SOMBRA.color, alfa: oscuro * 0.8 });
    this.#sellos.poner(zona, 'sombra', x, y, radio * vaiven, { color: SOMBRA.color, alfa: oscuro });
    // Desde el principio hay una brasa en el centro: es lo que la distingue de una mancha vieja del suelo.
    const calor = mezcla(SOMBRA[p.tipo].brasa, 1, Math.max(0, (t - 0.25) / 0.75) ** 1.6) * Math.max(0, 1 - 1.5 * s) ** 1.4;
    const tiembla = 1 + 0.12 * Math.sin(ahora * 0.9 + p.y);
    this.#sellos.poner(zona, 'llama0', x, y, radio * (0.12 + 0.78 * calor) * tiembla, { color: 0xd8300c, alfa: Math.min(1, 0.45 + calor) * Math.min(1, calor * 5), giro: ahora * 0.02 + s });
    this.#sellos.poner(zona, 'suave', x, y, radio * (0.14 + 0.8 * calor) * tiembla, { color: 0xffc04a, alfa: Math.min(1, calor * 1.6) });
    if (p.tipo !== 'mortero' || queda > SOMBRA.caidaMs) return;
    // El proyectil entra desde arriba, cada vez más deprisa, con su estela. Apagado, se deshace en humo sin llegar al suelo.
    const cae = Math.max(0, queda / SOMBRA.caidaMs);
    const altura = (1 - (1 - cae) ** 2) * SOMBRA.alturaPx * (1 - 0.25 * s) * e;
    const entero = Math.max(0, 1 - 1.8 * s);
    const { disparo } = this.#capas;
    for (let i = 7; i >= 1; i--) {
      const atras = i * 7 * e;
      this.#sellos.poner(disparo, i % 2 ? 'humo0' : 'humo1', x + (ruido(i, p.x) - 0.5) * 5 * e, y - altura - atras, (3 + 1.1 * i) * (1 + 1.2 * s) * e, { color: i < 4 && s < 0.2 ? 0xffa53a : 0x6b6259, alfa: 0.75 * (1 - i / 9) * (1 - s), giro: i + s });
    }
    this.#sellos.poner(disparo, 'sombra', x, y - altura, 5.5 * e, { color: 0x15100c, alfa: entero, achatado: 1.6 });
    this.#sellos.poner(disparo, 'suave', x - 1.6 * e, y - altura - 1 * e, 2.6 * e, { color: 0xb9b2a8, alfa: 0.9 * entero, achatado: 1.8 });
  }

  /** Lo último de una carga que se apaga: un hilo de humo gris que sube y se deshace. */
  #ahogar(p: SoloLectura<Carga>, ahora: number, e: number, s: number): void {
    for (let i = 0; i < 6; i++) {
      const edad = Math.min(1, Math.max(0, s * 1.35 - i * 0.07));
      if (edad <= 0 || edad >= 1) continue;
      const x = p.x + (ruido(i, p.x) - 0.5) * p.radio * 0.9 + Math.sin(edad * 5 + i) * 3;
      this.#sellos.poner(this.#capas.disparo, i % 2 ? 'humo0' : 'humo1', x * e, (p.y - 4 - 26 * edad * (0.7 + 0.6 * ruido(p.y, i))) * e, (5 + 9 * edad) * e, { color: i % 3 ? 0x4a4541 : 0x8b8580, alfa: 0.62 * Math.sin(Math.PI * edad), giro: i + ahora * 0.01 });
    }
  }

  /** Fuego que llena el círculo mientras daña: lenguas que nacen, suben, se enrojecen y mueren. */
  #arder(p: SoloLectura<Carga>, ahora: number, e: number, s: number): void {
    const { zona } = this.#capas;
    const capa = zona + 0.2;
    const lleva = ahora - p.explotaEn;
    const natural = Math.min(1, Math.max(0, ((p.apagadoEn ?? ahora) - p.explotaEn) / (p.acabaEn - p.explotaEn)));
    // Apagado, se encoge y se enrojece hasta quedar en nada; si no, llena su círculo hasta el último paso, que es donde quema.
    const t = mezcla(natural, 1, Math.min(1, 1.3 * s));
    const [x, y, radio] = [p.x * e, p.y * e, p.radio * (1 - s ** 1.5) * e];
    const alfa = Math.min(1, 2.5 * (1 - s));
    const viveza = 1 - 0.22 * t ** 2;
    const abre = Math.min(1, 0.75 + lleva / 12);
    // Dos cuerpos irregulares que giran al revés: el contorno nunca es el mismo.
    this.#sellos.poner(capa, 'llama2', x, y, radio * 1.1 * abre, { color: tono([0xff7a1c, 0xd8380c, 0x7d1606], t), alfa: 0.96 * alfa, giro: ahora * 0.012 + p.x });
    this.#sellos.poner(capa, 'llama1', x, y, radio * 1.04 * abre, { color: tono([0xffb02e, 0xf0560f, 0xa02208], t), alfa: 0.8 * alfa, giro: -ahora * 0.017 + p.y });
    const LENGUAS = 18;
    for (let i = 0; i < LENGUAS; i++) {
      const dura = 16 + 14 * ruido(i, p.x);
      const ciclo = ahora / dura + ruido(p.y, i);
      const [vuelta, edad] = [Math.floor(ciclo), ciclo % 1];
      const a = 2 * Math.PI * ruido(i + 3, vuelta);
      const d = Math.sqrt(ruido(vuelta, i + 8)) * 0.78;
      const crece = Math.sin(Math.PI * Math.min(1, edad * 1.25 + 0.12));
      const r = radio * (0.27 + 0.25 * ruido(i, vuelta + 2)) * crece * viveza;
      const mancha = LLAMAS[i % 3]!;
      const estampa = { giro: a + ahora * (i % 2 ? 0.05 : -0.04), achatado: 1.15 };
      const [cx, cy] = [x + Math.cos(a) * d * radio * abre + Math.sin(ahora * 0.13 + i) * 1.5 * e, y + Math.sin(a) * d * radio * abre - edad * 9 * e];
      this.#sellos.poner(capa, mancha, cx, cy, r, { ...estampa, color: tono([0xfff6c8, 0xffc63a, 0xff7a1c, 0xd8380c, 0x8a1a06], edad * 0.55 + 0.45 * t), alfa: Math.min(1, 3 * (1 - edad)) * (0.55 + 0.45 * viveza) * alfa });
    }
    this.#sellos.poner(capa, 'suave', x, y - 2 * e, radio * 0.95, { color: 0xfff3b8, alfa: 0.75 * (1 - t) ** 2 * (0.85 + 0.15 * Math.sin(ahora * 0.8)) });
    // Humo, sobre todo al final.
    for (let i = 0; i < 4; i++) {
      const edad = (ahora / 46 + i / 4) % 1;
      this.#sellos.poner(this.#capas.disparo, i % 2 ? 'humo0' : 'humo1', x + (ruido(i, 4) - 0.5) * 18 * e + Math.sin(edad * 5 + i) * 3 * e, y - (8 + 30 * edad) * e, (6 + 9 * edad) * e, { color: 0x2e2824, alfa: 0.5 * Math.sin(Math.PI * edad) * (0.25 + 0.75 * t) * (1 - s), giro: edad * 2 + i });
    }
  }

  /** La caja de TNT late cada vez más deprisa y su mecha chisporrotea. */
  #pintarTnt(p: SoloLectura<Carga>, ahora: number, e: number): void {
    const t = Math.min(1, Math.max(0, (ahora - p.puestoEn) / (p.explotaEn - p.puestoEn)));
    const [x, y] = [p.x * e, p.y * e];
    const latido = Math.max(0, Math.sin(2 * Math.PI * (2 * t + 7 * t ** 3)));
    const imagen = this.#imagen(p, () => this.#item('tnt').setDepth(this.#capas.zona + 0.1));
    imagen.setPosition(x, y).setScale(1 + 0.12 * latido);
    if (latido > 0.75 && t > 0.35) imagen.setTint(0xffffff).setTintMode(Phaser.TintModes.FILL);
    else imagen.clearTint().setTintMode(Phaser.TintModes.MULTIPLY);
    // La mecha, que se acorta, y su chispa.
    const [bx, by] = [x + 6 * e, y - 13 * e];
    const largo = mezcla(15, 2, t);
    const [cx, cy] = [bx + largo * 0.75 * e, by - largo * 0.65 * e];
    this.#fuego.lineStyle(2 * e, 0x241a10).lineBetween(bx, by, cx, cy);
    const cuadro = Math.floor(ahora / 2);
    for (let i = 0; i < 6; i++) {
      const a = 2 * Math.PI * ruido(i, cuadro);
      const d = (2 + 6 * ruido(cuadro, i)) * e;
      this.#fuego.lineStyle(1.3 * e, i % 2 ? 0xffe27a : 0xff8a2b).lineBetween(cx, cy, cx + Math.cos(a) * d, cy + Math.sin(a) * d);
    }
    this.#fuego.fillStyle(0xfffbe0).fillCircle(cx, cy, (1.8 + ruido(cuadro, 9)) * e);
  }

  // ---------- Lo que vuela ----------

  /** Un núcleo que hierve y una cola de fuego que se deshace en humo. */
  #pintarBola(p: SoloLectura<Disparo>, x: number, y: number, claro: number, ahora: number, e: number, apagada: number): void {
    const { disparo } = this.#capas;
    // Apagada, el núcleo se encoge y la cola lo alcanza, ya en humo.
    const radio = (p.w / 2) * (1 - 0.8 * apagada);
    const luz = claro * Math.min(1, 2 * (1 - apagada));
    for (let i = 0; apagada > 0 && i < 7; i++) {
      const a = 2 * Math.PI * ruido(i, 13);
      const d = 16 * apagada * (0.4 + ruido(13, i));
      this.#sellos.poner(disparo, i % 2 ? 'humo0' : 'humo1', (x + Math.cos(a) * d) * e, (y + Math.sin(a) * d - 12 * apagada) * e, (6 + 9 * apagada) * e, { color: i % 3 ? 0x4a4541 : 0x8b8580, alfa: 0.7 * claro * Math.sin(Math.PI * Math.min(1, apagada * 1.05)), giro: i + apagada });
    }
    const v = Math.hypot(p.vx, p.vy);
    const [ux, uy] = [p.vx / v, p.vy / v];
    const COLA = 11;
    for (let i = COLA; i >= 1; i--) {
      const s = i / COLA;
      const atras = 4 + i * 5.2 * (1 - 0.7 * apagada);
      const ondula = Math.sin(ahora * 0.55 - i * 0.9) * 3.2 * s;
      const [cx, cy] = [x - ux * atras - uy * ondula, y - uy * atras + ux * ondula];
      this.#sellos.poner(disparo, s > 0.7 ? 'humo0' : LLAMAS[i % 3]!, cx * e, cy * e, radio * (1.05 - 0.72 * s) * (0.88 + 0.24 * ruido(i, Math.floor(ahora / 3))) * e, {
        color: tono([0xffb52e, 0xf0560f, 0x9c1f08, 0x3a2f2a], s + apagada), alfa: 0.92 * (1 - s * 0.75) * luz, giro: ahora * 0.1 + i,
      });
    }
    this.#sellos.poner(disparo, 'llama2', x * e, y * e, radio * 1.12 * e, { color: 0xd6330b, alfa: luz, giro: ahora * 0.16 });
    this.#sellos.poner(disparo, 'llama0', x * e, y * e, radio * 0.86 * e, { color: 0xff8f1f, alfa: luz, giro: -ahora * 0.21 });
    this.#sellos.poner(disparo, 'llama1', (x + ux * 1.5) * e, (y + uy * 1.5) * e, radio * 0.6 * (1 + 0.08 * Math.sin(ahora * 0.9)) * e, { color: 0xffe27a, alfa: luz, giro: ahora * 0.27 });
    this.#sellos.poner(disparo, 'suave', (x + ux * 2) * e, (y + uy * 2) * e, radio * 0.6 * e, { color: 0xffffff, alfa: 0.95 * luz });
  }

  /** Un rayo que vibra, con su resplandor y una estela que se apaga. */
  #pintarLaser(p: SoloLectura<Disparo>, x: number, y: number, claro: number, ahora: number, e: number, apagado: number): void {
    const { disparo } = this.#capas;
    const v = Math.hypot(p.vx, p.vy);
    const [ux, uy] = [p.vx / v, p.vy / v];
    const giro = Math.atan2(uy, ux);
    // Apagado, parpadea, se afina y se deshace en chispas.
    const medio = (Math.max(p.w, p.h) / 2) * (1 - 0.35 * apagado);
    const pulso = (1 + 0.16 * Math.sin(ahora * 1.3)) * (1 - apagado) ** 1.4;
    const luz = claro * Math.min(1, 2.4 * (1 - apagado)) * (apagado > 0 && Math.floor(ahora / 3) % 3 === 0 ? 0.55 : 1);
    for (let i = 0; apagado > 0 && i < 16; i++) {
      const largo = (2 * ruido(i, 5) - 1) * medio;
      const lado = (ruido(5, i) - 0.5) * 46 * apagado;
      this.#sellos.poner(disparo, 'suave', (x + ux * (largo + 14 * apagado) - uy * lado) * e, (y + uy * (largo + 14 * apagado) + ux * lado + 6 * apagado ** 2) * e, (2 + 2 * ruido(i, i)) * (1 - apagado) * e, { color: i % 2 ? 0x7fc4ff : 0xf2fbff, alfa: claro });
    }
    for (let i = 4; i >= 1; i--) {
      const atras = medio * 0.55 * i;
      this.#sellos.poner(disparo, 'suave', (x - ux * atras) * e, (y - uy * atras) * e, medio * (1.05 - 0.1 * i) * e, { color: 0x2f7dff, alfa: 0.34 * (1 - i / 5) * luz, giro, achatado: 0.2 });
    }
    this.#sellos.poner(disparo, 'suave', x * e, y * e, medio * 1.3 * e, { color: 0x1746d8, alfa: 0.85 * luz, giro, achatado: 0.4 * pulso });
    this.#sellos.poner(disparo, 'sombra', x * e, y * e, medio * e, { color: 0x3b8bff, alfa: 0.95 * luz, giro, achatado: 0.15 * pulso });
    this.#sellos.poner(disparo, 'sombra', x * e, y * e, medio * 0.93 * e, { color: 0xeafaff, alfa: luz, giro, achatado: 0.07 * pulso });
    this.#sellos.poner(disparo, 'suave', (x + ux * medio * 0.8) * e, (y + uy * medio * 0.8) * e, 9 * pulso * e, { color: 0xffffff, alfa: luz });
    // Chispas que se quedan atrás.
    for (let i = 0; i < 5; i++) {
      const edad = (ahora / 14 + i / 5) % 1;
      const lado = (ruido(i, Math.floor(ahora / 14 + i / 5)) - 0.5) * 2;
      const atras = medio * (2 * edad - 0.6);
      this.#sellos.poner(disparo, 'suave', (x - ux * atras - uy * lado * (4 + 8 * edad)) * e, (y - uy * atras + ux * lado * (4 + 8 * edad)) * e, 2.6 * (1 - edad) * e, { color: 0xbfe4ff, alfa: luz });
    }
  }

  // ---------- Jefe ----------

  #pintarJefe(jefe: SoloLectura<Jefe>, estado: Estado, alfa: number, e: number, delta: number): void {
    let ficha = this.#jefes.get(jefe.casa);
    if (!ficha) {
      ficha = { imagen: this.#escena.add.image(0, 0, 'jefe'), giro: GIRO[jefe.mira], humo: [] };
      this.#jefes.set(jefe.casa, ficha);
    }
    const { imagen } = ficha;
    ficha.giro = Phaser.Math.Angle.RotateTo(ficha.giro, GIRO[jefe.mira], (GIRO_JEFE * delta) / 1000);
    const visto = jefeALaVista(this.#laberinto, estado, jefe);
    imagen.setVisible(visto);
    if (!visto) {
      ficha.humo = [];
      return;
    }

    const x = (mezcla(jefe.previa.x, jefe.x, alfa) + jefe.w / 2) * e;
    const y = (mezcla(jefe.previa.y, jefe.y, alfa) + jefe.h / 2) * e;
    const { bajoPuente, sobreTablero, jefe: suelo } = this.#capas;
    const capa = bajoTablero(this.#laberinto, estado, jefe) ? bajoPuente : aOtraAltura(this.#laberinto, estado, jefe) ? sobreTablero : suelo;
    imagen.setPosition(x, y).setRotation(ficha.giro).setScale((e * LADO_JEFE) / imagen.width).setDepth(capa);

    // Recién herido, destella; después parpadea mientras no se le puede volver a herir.
    const herido = invulnerable(jefe, estado.paso);
    const desde = herido ? (pasos(JEFE_INVULNERABLE_MS) - (jefe.invulnerableHasta - estado.paso)) * PASO_MS : Infinity;
    const blanco = desde < DESTELLO.ms && Math.floor(desde / DESTELLO.parpadeoMs) % 2 === 0;
    if (blanco) imagen.setTint(0xffffff).setTintMode(Phaser.TintModes.FILL);
    else imagen.setTint(jefe.modo === 'dormido' ? COLOR_JEFE.dormido : COLOR_JEFE.fases[faseDe(jefe)]!).setTintMode(Phaser.TintModes.MULTIPLY);
    const aturdido = tocado(jefe, estado.paso);
    imagen.setAlpha(herido && !aturdido && Math.floor(desde / PARPADEO.ms) % 2 ? PARPADEO.opacidad : 1);

    const ahora = estado.paso - 1 + alfa;
    if (faseDe(jefe) === 2) this.#quemar(ficha, jefe, estado.paso, ahora, x, y, capa + 0.05, e);
    if (aturdido) {
      // Se sacude y ve las estrellas.
      imagen.setPosition(x + Math.sin(ahora * 2.3) * 1.5 * e, y);
      for (let i = 0; i < 3; i++) {
        const a = ahora * 0.17 + (2 * Math.PI * i) / 3;
        this.#estrella(x + Math.cos(a) * 17 * e, y - 21 * e + Math.sin(a) * 5 * e, (3.4 + 0.8 * Math.sin(a)) * e);
      }
    }
    if (jefe.modo === 'dormido') this.#roncar(ahora, x, y, e);
    else if (jefe.modo === 'entrando') {
      // Arranca: da un par de tirones cada vez más fuertes.
      const t = Math.max(0, 1 - (jefe.despiertaEn - ahora) / 40);
      imagen.setPosition(x + Math.sin(ahora * 1.9) * 1.6 * t * e, y).setScale(imagen.scale * (1 + 0.16 * t * Math.abs(Math.sin(ahora * 0.3))));
    } else if (!aturdido && !muerto(estado) && !estado.fin && capa !== bajoPuente) this.#cargar(jefe, ahora, x, y, ficha.giro, e);
  }

  #estrella(x: number, y: number, r: number): void {
    const puntas = Array.from({ length: 10 }, (_, i) => {
      const [a, d] = [(Math.PI * i) / 5 - Math.PI / 2, i % 2 ? r * 0.45 : r];
      return new Phaser.Math.Vector2(x + Math.cos(a) * d, y + Math.sin(a) * d);
    });
    this.#vuelo.fillStyle(0xffe23a).fillPoints(puntas, true).lineStyle(Math.max(1, r * 0.22), 0x3a2600).strokePoints(puntas, true);
  }

  /** En las últimas: deja humo por donde pasa y le arde algo por detrás. No daña, así que es pequeño y no toca el suelo. */
  #quemar(ficha: Ficha, jefe: SoloLectura<Jefe>, paso: number, ahora: number, x: number, y: number, capa: number, e: number): void {
    const [atrasX, atrasY] = [-Math.sin(ficha.giro), Math.cos(ficha.giro)];
    const [ladoX, ladoY] = [Math.cos(ficha.giro), Math.sin(ficha.giro)];
    const foco = (atras: number, lado: number): [number, number] => [x / e + atrasX * atras + ladoX * lado, y / e + atrasY * atras + ladoY * lado];
    const ultimo = ficha.humo.at(-1)?.paso ?? -Infinity;
    if (paso - ultimo >= QUEMADO.cada) {
      const [hx, hy] = foco(12, 5 * (ruido(paso, jefe.casa) - 0.5));
      ficha.humo.push({ x: hx, y: hy, paso });
    }
    ficha.humo = ficha.humo.filter((h) => paso - h.paso < QUEMADO.dura);
    for (const h of ficha.humo) {
      const t = Math.min(1, Math.max(0, (ahora - h.paso) / QUEMADO.dura));
      this.#sellos.poner(capa, h.paso % 2 ? 'humo0' : 'humo1', (h.x + Math.sin(t * 4 + h.paso) * 3) * e, (h.y - 20 * t) * e, (3.5 + 8 * t) * e, { color: 0x1d1917, alfa: 0.78 * (1 - t) ** 1.2 * Math.min(1, 8 * t), giro: h.paso + t });
    }
    for (const [i, atras, lado] of [[0, 13, -3.5], [1, 9, 4]] as const) {
      const [fx, fy] = foco(atras, lado);
      const viva = 0.55 + 0.45 * Math.sin(ahora * 0.33 + i * 2.4) * Math.sin(ahora * 0.21 + i);
      for (const [color, tam, sube] of [[0xe2480f, 1, 0], [0xffb02e, 0.62, 1.2], [0xfff3b8, 0.3, 1.8]] as const) {
        this.#sellos.poner(capa, LLAMAS[i]!, fx * e, (fy - (1.5 + sube) * viva) * e, 4.6 * tam * (0.7 + 0.5 * viva) * e, { color, alfa: 0.92, giro: ahora * 0.05 * (i ? 1 : -1), achatado: 1.35 });
      }
    }
    // De vez en cuando, una chispa.
    const [vuelta, edad] = [Math.floor(ahora / 26), (ahora / 26) % 1];
    const a = 2 * Math.PI * ruido(vuelta, 3);
    const [cx, cy] = foco(10, 0);
    this.#sellos.poner(capa, 'suave', (cx + Math.cos(a) * 16 * edad) * e, (cy + Math.sin(a) * 12 * edad - 12 * edad + 14 * edad ** 2) * e, 2 * (1 - edad) * e, { color: 0xffe27a, alfa: 1 });
  }

  /** Tres zetas que suben y se desvanecen. */
  #roncar(ahora: number, x: number, y: number, e: number): void {
    for (let i = 0; i < 3; i++) {
      const t = (ahora / 150 + i / 3) % 1;
      const [cx, cy, r] = [x + (12 + 10 * t + 2 * Math.sin(t * 9)) * e, y - (14 + 24 * t) * e, (2 + 2.6 * t) * e];
      const alfa = Math.min(1, 4 * t, 3 * (1 - t));
      for (const [grosor, color] of [[3 * e, 0x10160f], [1.4 * e, 0xe9f4ff]] as const) {
        this.#vuelo.lineStyle(grosor, color, alfa).beginPath().moveTo(cx - r, cy - r).lineTo(cx + r, cy - r).lineTo(cx - r, cy + r).lineTo(cx + r, cy + r).strokePath();
      }
    }
  }

  /** Un brillo en el cañón antes del láser, azul, y de la bola de fuego, naranja. */
  #cargar(jefe: SoloLectura<Jefe>, ahora: number, x: number, y: number, giro: number, e: number): void {
    const [dx, dy] = VECINO[jefe.mira];
    const boca = { x: x + Math.sin(giro) * 21 * e, y: y - Math.cos(giro) * 21 * e };
    if (!dx && !dy) return;
    for (const [en, colores] of [[jefe.laserEn, [0x2f6bff, 0xdff4ff]], [jefe.bolaFuegoEn, [0xff5a1f, 0xfff0a0]]] as const) {
      const t = 1 - (en - ahora) / pasos(AVISO_ATAQUE.ms);
      if (t <= 0 || t > 1) continue;
      const radio = AVISO_ATAQUE.radio * t * (1 + 0.15 * Math.sin(ahora * 1.1)) * e;
      this.#sellos.poner(this.#capas.disparo, 'suave', boca.x, boca.y, radio * 1.7, { color: colores[0], alfa: t });
      this.#sellos.poner(this.#capas.disparo, 'suave', boca.x, boca.y, radio * 0.8, { color: colores[1], alfa: t });
    }
  }

  /** Sale de los restos del jefe con un bote, y se mece para que se vea. */
  #pintarLlave(llave: SoloLectura<EstadoSim>['sueltos'][number], estado: Estado, ahora: number, e: number, delta: number): void {
    const lleva = (this.#llaves.get(llave) ?? 0) + delta;
    this.#llaves.set(llave, lleva);
    const [x, y] = [llave.x + llave.w / 2, llave.y + llave.h / 2];
    const t = Math.min(1, Math.max(0, (lleva - DERROTA.estallaMs) / DERROTA.llaveMs));
    const bote = t <= 0 ? 0 : 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2;
    const aLaVista = t > 0 && jefeALaVista(this.#laberinto, estado, llave);
    // Cae sobre la chatarra del jefe, que es oscura como ella: sin un brillo debajo no se vería.
    if (aLaVista) for (const [radio, color, alfa] of [[30, 0xffd21f, 0.85], [19, 0xfff6c8, 0.9]] as const) this.#sellos.poner(this.#capas.zona + 0.12, 'suave', x * e, y * e, radio * bote * (1 + 0.06 * Math.sin(ahora * 0.09)) * e, { color, alfa });
    this.#imagen(llave, () => this.#item(llave.item as DibujoItem).setDepth(this.#capas.zona + 0.15))
      .setVisible(aLaVista)
      .setPosition(x * e, (y - 2.5 * Math.sin(ahora * 0.09)) * e)
      .setScale(bote * (1 + 0.05 * Math.sin(ahora * 0.09)));
  }
}
