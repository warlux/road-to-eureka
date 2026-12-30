// El jefe, sus proyectiles, la TNT y la llave que suelta (plan, T5.3). Todo sale del estado y de su número de paso, así que
// se detiene con la pausa y con el mapa. Los estallidos y los restos, que no son estado, los hace `Efectos`.
//
// Una zona que daña se dibuja siempre con la medida exacta de su caja: el borde es el límite.
import * as Phaser from 'phaser';
import { JEFE_INVULNERABLE_MS, JEFE_VIDA, PASO_MS, PISTA, pasos } from '../nucleo/constantes.ts';
import type { Carga, Disparo, EstadoSim, Jefe, SoloLectura } from '../nucleo/sim/estado.ts';
import { muerto } from '../nucleo/sim/danio.ts';
import { bajoTablero, invulnerable } from '../nucleo/sim/jefe.ts';
import type { Laberinto } from '../nucleo/sim/laberinto.ts';
import { esCarga, estallando } from '../nucleo/sim/proyectiles.ts';
import { VECINO } from '../nucleo/pistas.ts';
import { GIRO } from '../pintor/pintor.ts';
import { AVISO_ATAQUE, BARRA_JEFE, DERROTA, DESTELLO, FUEGO, GIRO_JEFE, ZONA } from './ajustes.ts';
import { conContorno } from './CapaItems.ts';
import type { DibujoItem } from './imagenesItems.ts';
import imagenJefe from './imagenes/jefe.png';
import imagenLaser from './imagenes/laser.png';
import { claridad, jefeALaVista } from './vision.ts';

export interface CapasCombate {
  /** Avisos y fuego en el suelo. */
  readonly zona: number;
  readonly jefe: number;
  /** Un jefe que pasa por debajo de un puente. */
  readonly bajoPuente: number;
  /** Lo que vuela, por encima del carro. */
  readonly disparo: number;
}

type Imagen = Phaser.GameObjects.Image;
type Estado = SoloLectura<EstadoSim>;

interface Ficha {
  readonly imagen: Imagen;
  giro: number;
}

/** Margen alrededor del dibujo del jefe para su contorno, en px de mundo. */
const MARGEN = 4;
const LADO_JEFE = 40 + 2 * MARGEN;
/** Centro del rayo en su dibujo, de 70×40. */
const ORIGEN_LASER = 21 / 40;

/** Siempre el mismo número de 0 a 1 para los mismos datos: el fuego tiembla sin depender del azar. */
const ruido = (a: number, b: number): number => {
  const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return v - Math.floor(v);
};
const mezcla = (a: number, b: number, t: number): number => a + (b - a) * t;

export class CapaCombate {
  readonly #escena: Phaser.Scene;
  readonly #laberinto: Laberinto;
  readonly #item: (dibujo: DibujoItem) => Imagen;
  readonly #capas: CapasCombate;
  readonly #zonas: Phaser.GameObjects.Graphics;
  readonly #fuego: Phaser.GameObjects.Graphics;
  readonly #vuelo: Phaser.GameObjects.Graphics;
  readonly #barras: Phaser.GameObjects.Graphics;
  /** Por jefe, según su `casa`. */
  readonly #jefes = new Map<number, Ficha>();
  /** Láseres, TNT y llaves, por el objeto del estado al que dibujan. */
  readonly #sueltas = new Map<object, Imagen>();
  /** Ms desde que se derrotó al jefe que soltó cada llave: espera a que termine de estallar. */
  readonly #llaves = new Map<object, number>();

  static cargar(escena: Phaser.Scene): void {
    escena.load.image('jefeOriginal', imagenJefe);
    escena.load.image('laser', imagenLaser);
  }

  /** `item`: imagen de un item del tamaño de una casilla. */
  constructor(escena: Phaser.Scene, laberinto: Laberinto, item: (dibujo: DibujoItem) => Imagen, capas: CapasCombate) {
    this.#escena = escena;
    this.#laberinto = laberinto;
    this.#item = item;
    this.#capas = capas;
    // Con contorno, como los items: el jefe es verde y el bloque activo también.
    escena.textures.addCanvas('jefe', conContorno(escena.textures.get('jefeOriginal').getSourceImage() as HTMLImageElement, LADO_JEFE, MARGEN));
    escena.textures.get('laser').setFilter(Phaser.Textures.FilterMode.NEAREST);
    this.#zonas = escena.add.graphics().setDepth(capas.zona);
    this.#fuego = escena.add.graphics().setDepth(capas.zona + 0.2);
    this.#vuelo = escena.add.graphics().setDepth(capas.disparo);
    this.#barras = escena.add.graphics().setDepth(capas.disparo + 0.1);
  }

  /** Olvida lo dibujado: al empezar otra partida y al cambiar de tamaño. */
  limpiar(): void {
    for (const { imagen } of this.#jefes.values()) imagen.destroy();
    for (const imagen of this.#sueltas.values()) imagen.destroy();
    this.#jefes.clear();
    this.#sueltas.clear();
    this.#llaves.clear();
    for (const g of [this.#zonas, this.#fuego, this.#vuelo, this.#barras]) g.clear();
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
    for (const g of [this.#zonas, this.#fuego, this.#vuelo, this.#barras]) g.clear();
    const vivas = new Set<object>();

    for (const p of estado.proyectiles) {
      if (esCarga(p)) {
        if (estallando(p, estado.paso)) this.#arder(p, ahora, escala);
        else this.#avisar(p, ahora, escala);
        if (p.tipo === 'tnt' && !estallando(p, estado.paso)) {
          vivas.add(p);
          this.#pintarTnt(p, ahora, escala);
        }
        continue;
      }
      const x = mezcla(p.previa.x, p.x, alfa) + p.w / 2;
      const y = mezcla(p.previa.y, p.y, alfa) + p.h / 2;
      // El que ya ha dado no puede volver a dañar: se nota.
      const luz = claridad(this.#laberinto, estado, x / PISTA, y / PISTA, carro) * (p.haDaniado ? FUEGO.gastado : 1);
      if (p.tipo === 'bolaFuego') this.#pintarBola(p, x, y, luz, ahora, escala);
      else {
        vivas.add(p);
        this.#imagen(p, () => this.#escena.add.image(0, 0, 'laser').setOrigin(0.5, ORIGEN_LASER).setDepth(this.#capas.disparo))
          .setPosition(x * escala, y * escala).setRotation(Math.atan2(p.vy, p.vx)).setScale(escala, escala * FUEGO.grosorLaser).setAlpha(luz);
      }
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
  }

  #imagen(de: object, crear: () => Imagen): Imagen {
    let imagen = this.#sueltas.get(de);
    if (!imagen) this.#sueltas.set(de, (imagen = crear()));
    return imagen;
  }

  // ---------- Cargas ----------

  /** La caja, y dentro un cuadrado que crece: cuando la llena, estalla. */
  #avisar(p: SoloLectura<Carga>, ahora: number, e: number): void {
    const g = this.#zonas;
    const t = Math.min(1, Math.max(0, (ahora - p.puestoEn) / (p.explotaEn - p.puestoEn)));
    const estilo = ZONA[p.tipo];
    const [x, y, w, h] = [p.x * e, p.y * e, p.w * e, p.h * e];
    const queda = (p.explotaEn - ahora) * PASO_MS;
    const urgente = queda < ZONA.urgenteMs && Math.floor(queda / ZONA.parpadeoMs) % 2 === 0;
    const fuerza = mezcla(estilo.desde, 1, t);
    g.fillStyle(ZONA.fondo, 0.5 * fuerza).fillRect(x, y, w, h);
    g.fillStyle(urgente ? ZONA.urgente : ZONA.color, 0.88 * fuerza).fillRect(x + (w * (1 - t)) / 2, y + (h * (1 - t)) / 2, w * t, h * t);
    // El trazo, por dentro de la caja: su canto exterior es el límite.
    const grosor = Math.max(2, ZONA.borde * e);
    g.lineStyle(grosor, urgente ? ZONA.urgente : ZONA.color, fuerza).strokeRect(x + grosor / 2, y + grosor / 2, w - grosor, h - grosor);
    if (p.tipo !== 'mortero' || queda > ZONA.caidaMs) return;
    // El proyectil llega desde arriba justo al estallar.
    const s = Math.max(0, queda / ZONA.caidaMs);
    const [cx, cy] = [x + w / 2, y + h / 2 - s * ZONA.alturaPx * e];
    this.#vuelo.fillStyle(0x17110c, 0.95).fillEllipse(cx, cy, 9 * e, 15 * e).fillStyle(0xffb52e, 0.9).fillTriangle(cx - 3 * e, cy - 7 * e, cx + 3 * e, cy - 7 * e, cx, cy - (13 + 4 * ruido(p.x, Math.floor(ahora / 2))) * e);
  }

  /** Fuego que llena la caja mientras daña. */
  #arder(p: SoloLectura<Carga>, ahora: number, e: number): void {
    const g = this.#fuego;
    const t = Math.min(1, Math.max(0, (ahora - p.explotaEn) / (p.acabaEn - p.explotaEn)));
    const [x, y, w, h] = [p.x * e, p.y * e, p.w * e, p.h * e];
    // Se va apagando, pero sin dejar de verse: daña hasta el último paso.
    const viveza = mezcla(1, 0.8, t);
    g.fillStyle(0xb3240a, 0.92 * viveza).fillRect(x, y, w, h);
    const POR_LADO = 4;
    const celda = w / POR_LADO;
    const cuadro = Math.floor(ahora / 4);
    for (const [color, tam] of [[0xff6a1a, 0.62], [0xffc233, 0.42], [0xfff3b0, 0.22]] as const) {
      for (let i = 0; i < POR_LADO ** 2; i++) {
        const azar = ruido(i + p.x, cuadro + i * 3);
        const r = celda * tam * (0.55 + 0.6 * azar) * mezcla(1, 0.6, t);
        // Sin salirse de la caja, que es lo que daña.
        const dentro = (v: number, a: number, largo: number): number => Math.min(Math.max(v, a + r), a + largo - r);
        const cx = dentro(x + ((i % POR_LADO) + 0.2 + 0.6 * ruido(i, cuadro)) * celda, x, w);
        const cy = dentro(y + (Math.floor(i / POR_LADO) + 0.2 + 0.6 * ruido(cuadro, i)) * celda, y, h);
        g.fillStyle(color, 0.85 * viveza).fillCircle(cx, cy, r);
      }
    }
    const grosor = Math.max(2, ZONA.borde * e);
    g.lineStyle(grosor, 0xffd257, 0.9 * viveza).strokeRect(x + grosor / 2, y + grosor / 2, w - grosor, h - grosor);
  }

  /** La caja de TNT late cada vez más deprisa y su mecha chisporrotea. */
  #pintarTnt(p: SoloLectura<Carga>, ahora: number, e: number): void {
    const t = Math.min(1, Math.max(0, (ahora - p.puestoEn) / (p.explotaEn - p.puestoEn)));
    const [x, y] = [(p.x + p.w / 2) * e, (p.y + p.h / 2) * e];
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

  #pintarBola(p: SoloLectura<Disparo>, x: number, y: number, luz: number, ahora: number, e: number): void {
    if (luz <= 0) return;
    const g = this.#vuelo;
    const radio = p.w / 2;
    const v = Math.hypot(p.vx, p.vy);
    const cuadro = Math.floor(ahora / 3);
    for (let i = 3; i >= 1; i--) {
      const atras = i * radio * 0.75;
      g.fillStyle(i === 1 ? 0xff6a1a : 0xc92c0c, (0.5 - 0.12 * i) * luz).fillCircle((x - (p.vx / v) * atras) * e, (y - (p.vy / v) * atras) * e, radio * (1 - 0.2 * i) * e);
    }
    g.fillStyle(0x7a1404, 0.9 * luz).fillCircle(x * e, y * e, radio * e);
    for (const [color, parte] of [[0xf2480f, 0.88], [0xffa51f, 0.64], [0xfff0a0, 0.36]] as const) {
      const tiembla = (n: number): number => (ruido(cuadro, n + parte) - 0.5) * 2.4;
      g.fillStyle(color, luz).fillCircle((x + tiembla(1)) * e, (y + tiembla(2)) * e, radio * parte * e);
    }
  }

  // ---------- Jefe ----------

  #pintarJefe(jefe: SoloLectura<Jefe>, estado: Estado, alfa: number, e: number, delta: number): void {
    let ficha = this.#jefes.get(jefe.casa);
    if (!ficha) {
      ficha = { imagen: this.#escena.add.image(0, 0, 'jefe'), giro: GIRO[jefe.mira] };
      this.#jefes.set(jefe.casa, ficha);
    }
    const { imagen } = ficha;
    ficha.giro = Phaser.Math.Angle.RotateTo(ficha.giro, GIRO[jefe.mira], (GIRO_JEFE * delta) / 1000);
    const visto = jefeALaVista(this.#laberinto, estado, jefe);
    imagen.setVisible(visto);
    if (!visto) return;

    const x = (mezcla(jefe.previa.x, jefe.x, alfa) + jefe.w / 2) * e;
    const y = (mezcla(jefe.previa.y, jefe.y, alfa) + jefe.h / 2) * e;
    const abajo = bajoTablero(this.#laberinto, estado, jefe);
    imagen.setPosition(x, y).setRotation(ficha.giro).setScale((e * LADO_JEFE) / imagen.width).setDepth(abajo ? this.#capas.bajoPuente : this.#capas.jefe);

    // Recién herido, destella; después parpadea mientras no se le puede volver a herir.
    const herido = invulnerable(jefe, estado.paso);
    const desde = herido ? (pasos(JEFE_INVULNERABLE_MS) - (jefe.invulnerableHasta - estado.paso)) * PASO_MS : Infinity;
    const blanco = desde < DESTELLO.ms && Math.floor(desde / DESTELLO.parpadeoMs) % 2 === 0;
    if (blanco) imagen.setTint(0xffffff).setTintMode(Phaser.TintModes.FILL);
    else imagen.clearTint().setTintMode(Phaser.TintModes.MULTIPLY);
    imagen.setAlpha(herido && !blanco && Math.floor(desde / 130) % 2 ? 0.5 : 1);

    if (!muerto(estado) && !estado.fin && !abajo) this.#cargar(jefe, estado.paso - 1 + alfa, x, y, ficha.giro, e);
    this.#pintarBarra(jefe, x, y, desde, e);
  }

  /** Un brillo en el cañón antes del láser, azul, y de la bola de fuego, naranja. */
  #cargar(jefe: SoloLectura<Jefe>, ahora: number, x: number, y: number, giro: number, e: number): void {
    const [dx, dy] = VECINO[jefe.mira];
    const boca = { x: x + Math.sin(giro) * 21 * e, y: y - Math.cos(giro) * 21 * e };
    if (!dx && !dy) return;
    for (const [en, colores] of [[jefe.laserEn, [0x2f6bff, 0xdff4ff]], [jefe.bolaFuegoEn, [0xff5a1f, 0xfff0a0]]] as const) {
      const t = 1 - (en - ahora) / pasos(AVISO_ATAQUE.ms);
      if (t <= 0 || t > 1) continue;
      this.#vuelo.fillStyle(colores[0], 0.55 * t).fillCircle(boca.x, boca.y, AVISO_ATAQUE.radio * t * e);
      this.#vuelo.fillStyle(colores[1], 0.9 * t).fillCircle(boca.x, boca.y, AVISO_ATAQUE.radio * 0.5 * t * e);
    }
  }

  /** Un tramo por cada vida. El que acaba de perder destella. */
  #pintarBarra({ vida }: SoloLectura<Jefe>, x: number, y: number, desdeHerida: number, e: number): void {
    const g = this.#barras;
    const { ancho, alto, subida, separacion } = BARRA_JEFE;
    const [bx, by] = [Math.round(x - (ancho * e) / 2), Math.round(y - subida * e)];
    const borde = Math.max(1, Math.round(1.5 * e));
    g.fillStyle(0x140c08, 0.85).fillRect(bx - borde, by - borde, ancho * e + 2 * borde, alto * e + 2 * borde);
    const tramo = (ancho - separacion * (JEFE_VIDA - 1)) / JEFE_VIDA;
    for (let i = 0; i < JEFE_VIDA; i++) {
      const perdiendo = i === vida && desdeHerida < BARRA_JEFE.pierdeMs;
      if (i >= vida && !perdiendo) continue;
      const alfa = perdiendo ? 1 - desdeHerida / BARRA_JEFE.pierdeMs : 1;
      g.fillStyle(perdiendo ? 0xffffff : vida === 1 ? 0xff4a2e : 0xffb02e, alfa).fillRect(bx + i * (tramo + separacion) * e, by, tramo * e, alto * e);
    }
  }

  /** Sale de los restos del jefe con un bote, y se mece para que se vea. */
  #pintarLlave(llave: SoloLectura<EstadoSim>['sueltos'][number], estado: Estado, ahora: number, e: number, delta: number): void {
    const lleva = (this.#llaves.get(llave) ?? 0) + delta;
    this.#llaves.set(llave, lleva);
    const [x, y] = [llave.x + llave.w / 2, llave.y + llave.h / 2];
    const t = Math.min(1, Math.max(0, (lleva - DERROTA.estallaMs) / DERROTA.llaveMs));
    const bote = t <= 0 ? 0 : 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2;
    this.#imagen(llave, () => this.#item(llave.item as DibujoItem).setDepth(this.#capas.zona + 0.15))
      .setVisible(t > 0 && jefeALaVista(this.#laberinto, estado, llave))
      .setPosition(x * e, (y - 2.5 * Math.sin(ahora * 0.09)) * e)
      .setScale(bote * (1 + 0.05 * Math.sin(ahora * 0.09)));
  }
}
