// Efectos de choques y destrucción (plan, T4.7 y 5.9). No sabe de reglas: la escena le dice qué ha pasado y dónde.
// Las posiciones van en casillas y los tamaños de `explosion`, también. Todo se detiene con la pausa.
import * as Phaser from 'phaser';
import { PISTA } from '../nucleo/constantes.ts';
import { OPUESTO, VECINO, type Lado } from '../nucleo/pistas.ts';
import { medidasMuro } from '../pintor/muro.ts';
import { CONTORNO_ITEM, DERROTA, DESTELLO, ESCUDO, ESTALLIDO, MANCHA_MS, OBSTACULO, PUAS, SACUDIDA } from './ajustes.ts';
import { muroDe, type DibujoPista } from './imagenesItems.ts';
import { claveMancha, type Mancha } from './Sellos.ts';

/** Lo que necesita de la escena. */
export interface Lienzo {
  /** La cámara se puede sacudir. */
  readonly sacude: () => boolean;
  /** Tamaño actual de una casilla, en px. */
  readonly lado: () => number;
  /** Imagen de un item del tamaño de una casilla. */
  readonly imagen: (dibujo: DibujoPista) => Phaser.GameObjects.Image;
  /** Para lo que va por encima del carro. */
  readonly capa: () => number;
  /** Para los estallidos del combate: por debajo del velo de la muerte. */
  readonly capaCombate: number;
  /** Para lo que queda en el suelo, por debajo de los items. */
  readonly capaMancha: number;
  /** Para un obstáculo aún entero: por debajo del carro. */
  readonly capaObstaculo: number;
}

/** Parte de la casilla que ocupa el dibujo de cualquier obstáculo. */
const DIBUJO = { x: 0.1, y: 0.2, w: 0.8, h: 0.6 } as const;
/** Lo que ocupa un dibujo en su casilla, de 0 a 1, con su contorno. */
function zonaDe(dibujo: DibujoPista): { readonly x: number; readonly y: number; readonly w: number; readonly h: number } {
  const muro = muroDe(dibujo);
  if (!muro) return DIBUJO;
  const { w, h } = medidasMuro(muro.item, muro.camino);
  const borde = 2 * CONTORNO_ITEM.grosor;
  return { x: (PISTA - w - borde) / 2 / PISTA, y: (PISTA - h - borde) / 2 / PISTA, w: (w + borde) / PISTA, h: (h + borde) / PISTA };
}

const entre = (a: number, b: number): number => a + Math.random() * (b - a);

type Animacion = Omit<Phaser.Types.Tweens.TweenBuilderConfig, 'targets'>;
type Pieza = Phaser.GameObjects.Image | Phaser.GameObjects.Arc | Phaser.GameObjects.Rectangle | Phaser.GameObjects.Graphics;

export class Efectos {
  readonly #escena: Phaser.Scene;
  readonly #lienzo: Lienzo;
  /** Quien pide menos movimiento al sistema no tiene sacudidas. */
  readonly #movimientoReducido = window.matchMedia('(prefers-reduced-motion: reduce)');
  readonly #vivos = new Set<Pieza>();
  #sacudida = { queda: 0, fuerza: 0 };
  #destello = 0;

  constructor(escena: Phaser.Scene, lienzo: Lienzo) {
    this.#escena = escena;
    this.#lienzo = lienzo;
  }

  /** Quita todo lo que esté a medias. */
  limpiar(): void {
    for (const pieza of this.#vivos) {
      this.#escena.tweens.killTweensOf(pieza);
      pieza.destroy();
    }
    this.#vivos.clear();
    this.#sacudida = { queda: 0, fuerza: 0 };
    this.#destello = 0;
  }

  avanzar(delta: number): void {
    this.#sacudida.queda = Math.max(0, this.#sacudida.queda - delta);
    this.#destello = Math.max(0, this.#destello - delta);
  }

  /** Cuánto mover la cámara, en px enteros. */
  get camara(): { readonly x: number; readonly y: number } {
    const { queda, fuerza } = this.#sacudida;
    if (!queda) return { x: 0, y: 0 };
    const t = SACUDIDA.ms - queda;
    const amplitud = (fuerza * this.#lienzo.lado() * queda) / SACUDIDA.ms;
    return { x: Math.round(Math.sin(t * 0.11) * amplitud), y: Math.round(Math.cos(t * 0.083) * amplitud) };
  }

  /** El carro se dibuja en blanco. */
  get carroBlanco(): boolean {
    return this.#destello > 0 && Math.floor(this.#destello / DESTELLO.parpadeoMs) % 2 === 0;
  }

  /** Giro añadido al carro, en radianes. */
  get tambaleo(): number {
    if (this.#movimientoReducido.matches) return 0;
    return DESTELLO.tambaleo * (this.#destello / DESTELLO.ms) * Math.sin((DESTELLO.ms - this.#destello) * 0.045);
  }

  /** El carro recibe un golpe. `unidades`: cuánto daño, para que se note más el fuerte. Si la coraza se lo lleva entero, no destella. */
  golpe(unidades = 1, enCoraza = false): void {
    if (!enCoraza) this.#destello = DESTELLO.ms;
    this.sacudir(SACUDIDA.golpe * (unidades > 1 ? SACUDIDA.fuerte : 1));
  }

  /** `fuerza`: desplazamiento máximo, en casillas. */
  sacudir(fuerza: number): void {
    if (this.#lienzo.sacude()) this.#sacudida = { queda: SACUDIDA.ms, fuerza };
  }

  /**
   * Reacción de un obstáculo a que el carro choque con él. `empuje`: hacia dónde ha rebotado el carro. Con `null` no lo
   * ha frenado, y el muro cae ya para dejarlo a la vista.
   */
  obstaculo(dibujo: DibujoPista, x: number, y: number, empuje: Lado | null): void {
    if (dibujo === 'bomba') this.#estallar(x, y);
    else if (dibujo === 'clavos') this.#pinchar(x, y);
    else this.#derrumbar(dibujo, x, y, empuje);
  }

  /** Algo le ha dado al carro o al jefe: chispas en ese punto. */
  impacto(x: number, y: number): void {
    this.#chispas(x, y, 9, 0.42, [0xffffff, 0xffe27a, 0xff8a2b], this.#lienzo.capaCombate);
  }

  /** Salta una pieza de coraza. */
  chapa(x: number, y: number): void {
    this.#chispas(x, y, 11, 0.5, [0xffffff, 0x9cc3ff, 0x3f74ff], this.#lienzo.capaCombate);
  }

  /** Un aro que se abre: el jefe despierta o se enfurece. */
  onda(x: number, y: number, color: number, radio = 1.1): void {
    const lado = this.#lienzo.lado();
    for (const [parte, retraso] of [[1, 0], [0.7, 120]] as const) {
      const aro = this.#escena.add.circle(x * lado, y * lado, radio * parte * lado).setStrokeStyle(0.05 * lado, color).setScale(0.15);
      this.#animar(aro, { scale: 1, alpha: { value: 0, ease: 'Cubic.easeIn' }, ease: 'Quad.easeOut', delay: retraso, duration: 520 }, { capa: this.#lienzo.capaCombate });
    }
    this.sacudir(SACUDIDA.golpe);
  }

  /** Se va en una nube: el jefe vuelve a su casilla. */
  esfumar(x: number, y: number): void {
    const lado = this.#lienzo.lado();
    for (let i = 0; i < 9; i++) {
      const a = (2 * Math.PI * i) / 9;
      const nube = this.#escena.add.circle((x + 0.1 * Math.cos(a)) * lado, (y + 0.1 * Math.sin(a)) * lado, entre(0.09, 0.15) * lado, 0xd9dfda, 0.8);
      this.#animar(nube, { x: nube.x + Math.cos(a) * 0.22 * lado, y: nube.y + (Math.sin(a) * 0.22 - 0.1) * lado, scale: 1.5, alpha: { value: 0, ease: 'Quad.easeIn' }, ease: 'Quad.easeOut', duration: 480 }, { capa: this.#lienzo.capaCombate });
    }
  }

  /** Aparece un arma: una columna de luz y chispas que suben. */
  aparecer(x: number, y: number): void {
    const lado = this.#lienzo.lado();
    const capa = this.#lienzo.capaCombate;
    const luz = this.#escena.add.graphics({ x: x * lado, y: (y + 0.16) * lado });
    luz.fillGradientStyle(0xfff3b0, 0xfff3b0, 0xffe27a, 0xffe27a, 0, 0, 0.85, 0.85).fillRect(-0.17 * lado, -1.1 * lado, 0.34 * lado, 1.1 * lado);
    this.#animar(luz, { scaleX: { from: 0.2, to: 1, duration: 160, ease: 'Quad.easeOut' }, alpha: { value: 0, delay: 350, duration: 550 } }, { capa });
    const aro = this.#escena.add.circle(x * lado, y * lado, 0.42 * lado).setStrokeStyle(0.035 * lado, 0xffe27a).setScale(0.2);
    this.#animar(aro, { scale: 1, alpha: { value: 0, ease: 'Quad.easeIn' }, ease: 'Quad.easeOut', duration: 600 }, { capa });
    for (let i = 0; i < 12; i++) {
      const t = entre(0.025, 0.045) * lado;
      const chispa = this.#escena.add.rectangle((x + entre(-0.2, 0.2)) * lado, (y + entre(-0.05, 0.2)) * lado, t, t, i % 2 ? 0xffffff : 0xffe27a);
      this.#animar(chispa, { y: chispa.y - entre(0.4, 0.95) * lado, alpha: { value: 0, ease: 'Cubic.easeIn' }, ease: 'Quad.easeOut', delay: entre(0, 250), duration: entre(500, 850) }, { capa });
    }
  }

  /** La sierra corta: un tajo de través, blanco, y un chorro de chispas hacia atrás. `rumbo`: hacia dónde cortaba, en radianes. */
  corte(x: number, y: number, rumbo: number): void {
    const lado = this.#lienzo.lado();
    const capa = this.#lienzo.capaCombate;
    for (const [largo, ancho, color, ms] of [[0.62, 0.075, 0xff7a2b, 420], [0.56, 0.035, 0xffffff, 340]] as const) {
      const tajo = this.#escena.add.graphics({ x: x * lado, y: y * lado }).setRotation(rumbo + Math.PI / 2 + 0.45).setScale(0.1, 1);
      // Afilado por los dos lados.
      tajo.fillStyle(color).fillTriangle((-largo / 2) * lado, 0, 0, (-ancho / 2) * lado, (largo / 2) * lado, 0).fillTriangle((-largo / 2) * lado, 0, 0, (ancho / 2) * lado, (largo / 2) * lado, 0);
      this.#animar(tajo, { scaleX: { value: 1, duration: 90, ease: 'Quad.easeOut' }, scaleY: { value: 0.1, delay: 120, duration: ms - 120 }, alpha: { value: 0, delay: 160, duration: ms - 160 } }, { capa });
    }
    for (let i = 0; i < 16; i++) {
      const a = rumbo + Math.PI + entre(-0.75, 0.75);
      const d = entre(0.25, 0.8) * lado;
      const chispa = this.#escena.add.rectangle(x * lado, y * lado, 0.07 * lado, 0.016 * lado, i % 3 ? 0xffe27a : 0xffffff).setRotation(a);
      this.#animar(chispa, { x: chispa.x + Math.cos(a) * d, y: chispa.y + Math.sin(a) * d, scaleX: 0.2, alpha: { value: 0, ease: 'Cubic.easeIn' }, ease: 'Quad.easeOut', duration: entre(220, 420) }, { capa });
    }
    this.sacudir(SACUDIDA.golpe);
  }

  /** Estalla una TNT o un mortero. La sacudida, solo con la TNT: las ráfagas son muchas. */
  estallido(que: 'tnt' | 'mortero', x: number, y: number): void {
    this.#fogonazo(x, y, ESTALLIDO[que]);
    this.#quemar(x, y, 0.27);
    if (que === 'tnt') this.sacudir(SACUDIDA.golpe);
  }

  /** Explosión del combate, sin bordes: un destello, llamaradas que ruedan hacia fuera, humo y pavesas. */
  #fogonazo(x: number, y: number, radio: number, capa = this.#lienzo.capaCombate): void {
    const lado = this.#lienzo.lado();
    const nube = (mancha: Mancha, r: number, color: number, alfa: number, dx = 0, dy = 0): Phaser.GameObjects.Image =>
      this.#escena.add.image((x + dx) * lado, (y + dy) * lado, claveMancha(mancha)).setTint(color).setAlpha(alfa).setRotation(entre(0, 6.28)).setScale((r * lado) / 64);
    const escala = (r: number): number => (r * lado) / 64;
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * 2 * Math.PI + entre(-0.4, 0.4);
      const d = radio * entre(0.55, 0.95);
      const humo = nube(i % 2 ? 'humo0' : 'humo1', radio * 0.3, 0x2e2722, 0.85);
      this.#animar(humo, {
        x: humo.x + Math.cos(a) * d * lado, y: humo.y + (Math.sin(a) * d - radio * 0.7) * lado, scale: escala(radio * entre(0.6, 0.85)), rotation: `+=${entre(-1, 1)}`,
        alpha: { value: 0, ease: 'Quad.easeIn' }, ease: 'Cubic.easeOut', duration: entre(700, 1050),
      }, { capa });
    }
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * 2 * Math.PI + entre(-0.3, 0.3);
      const d = radio * entre(0.35, 0.7);
      const llama = nube((['llama0', 'llama1', 'llama2'] as const)[i % 3]!, radio * 0.25, [0xffc63a, 0xff8a1f, 0xe2480f][i % 3]!, 1);
      this.#animar(llama, {
        x: llama.x + Math.cos(a) * d * lado, y: llama.y + Math.sin(a) * d * lado, scale: { value: escala(radio * entre(0.4, 0.62)), ease: 'Cubic.easeOut' }, rotation: `+=${entre(-1.6, 1.6)}`,
        alpha: { value: 0, ease: 'Cubic.easeIn' }, ease: 'Cubic.easeOut', duration: entre(260, 430),
      }, { capa });
    }
    const destello = nube('suave', radio * 0.6, 0xfffbe6, 1);
    this.#animar(destello, { scale: escala(radio * 1.7), alpha: { value: 0, ease: 'Quad.easeIn' }, ease: 'Expo.easeOut', duration: 240 }, { capa });
    for (let i = 0; i < 12; i++) {
      const a = entre(0, 2 * Math.PI);
      const d = radio * entre(0.9, 1.9);
      const pavesa = nube('suave', entre(0.02, 0.045), i % 3 ? 0xffb02e : 0xfff0a0, 1);
      this.#animar(pavesa, {
        x: { value: pavesa.x + Math.cos(a) * d * lado, ease: 'Cubic.easeOut' }, y: { value: pavesa.y + (Math.sin(a) * d + 0.12) * lado, ease: 'Quad.easeOut' }, alpha: { value: 0, ease: 'Cubic.easeIn' }, duration: entre(380, 720),
      }, { capa });
    }
  }

  /** Mancha en el suelo que se borra poco a poco. */
  #quemar(x: number, y: number, radio: number): void {
    const lado = this.#lienzo.lado();
    const mancha = this.#escena.add.image(x * lado, y * lado, claveMancha('mancha')).setTint(0x2a1c10).setAlpha(0.42).setRotation(entre(0, 6.28)).setScale((radio * lado) / 64);
    this.#animar(mancha, { alpha: 0, ease: 'Quad.easeIn', duration: MANCHA_MS }, { capa: this.#lienzo.capaMancha });
  }

  /** El jefe tiembla entre estallidos pequeños y vuela en pedazos. `restos`: su imagen, que se destruye al final. */
  derrota(restos: Phaser.GameObjects.Image, x: number, y: number): void {
    const lado = this.#lienzo.lado();
    const capa = this.#lienzo.capaCombate;
    const cada = DERROTA.estallaMs / DERROTA.estallidos;
    this.#animar(restos, { x: `+=${0.03 * lado}`, angle: '+=5', yoyo: true, repeat: Math.floor(DERROTA.estallaMs / 90) - 1, duration: 45 }, {
      capa: capa - 0.01,
      alTerminar: () => {
        this.#fogonazo(x, y, ESTALLIDO.derrota);
        this.#quemar(x, y, 0.45);
        this.#chispas(x, y, 18, 1.3, [0x6fbf82, 0x2f5d3c, 0x111111, 0xffb52e], capa);
        this.#humareda(x, y, capa);
        this.sacudir(SACUDIDA.golpe * SACUDIDA.muerte);
      },
    });
    for (let i = 0; i < DERROTA.estallidos; i++) {
      this.#luego(i * cada, () => this.#fogonazo(x + entre(-0.17, 0.17), y + entre(-0.17, 0.17), 0.2));
    }
  }

  /** Espera con un tween, que se detiene con la pausa y se olvida al limpiar. */
  #luego(ms: number, hacer: () => void): void {
    if (ms <= 0) return hacer();
    this.#animar(this.#escena.add.rectangle(0, 0, 1, 1).setVisible(false), { alpha: 0, duration: ms }, { alTerminar: hacer });
  }

  /** Explosión de `radio` casillas. */
  explosion(x: number, y: number, radio: number, capa?: number): void {
    const lado = this.#lienzo.lado();
    const circulo = (r: number, color: number, alfa: number): Phaser.GameObjects.Arc =>
      this.#escena.add.circle(x * lado, y * lado, r * lado, color, alfa).setScale(0.25);
    const ms = OBSTACULO.explosionMs;
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * 2 * Math.PI + entre(-0.3, 0.3);
      const humo = circulo(radio * entre(0.3, 0.5), 0x3a332c, 0.75);
      this.#animar(humo, {
        x: humo.x + Math.cos(a) * radio * 0.8 * lado, y: humo.y + Math.sin(a) * radio * 0.8 * lado,
        scale: 1, alpha: { value: 0, ease: 'Quad.easeIn' }, ease: 'Quad.easeOut', duration: ms,
      }, { capa });
    }
    for (const [r, color, parte] of [[radio, 0xff5a1f, 0.8], [radio * 0.75, 0xffb52e, 0.65], [radio * 0.5, 0xfffbe0, 0.45]] as const) {
      this.#animar(circulo(r, color, 1), { scale: 1, alpha: { value: 0, ease: 'Cubic.easeIn' }, ease: 'Cubic.easeOut', duration: ms * parte }, { capa });
    }
    this.#chispas(x, y, 12, radio * 1.5, [0xffe27a, 0xff8a2b, 0x2a2320], capa);
  }

  /** El carro, sin energía, estalla: una bola de fuego, una onda y trozos de su color que salen volando. Lo que queda de él lo dibuja `CapaAveria`. */
  estallarCarro(x: number, y: number, { vivo, oscuro }: { readonly vivo: string; readonly oscuro: string }): void {
    const lado = this.#lienzo.lado();
    const capa = this.#lienzo.capa() + 0.4;
    this.#fogonazo(x, y, 0.8, capa);
    for (const [grosor, color, hasta] of [[0.035, 0xffa23a, 0.95], [0.012, 0xfff3c9, 1]] as const) {
      const onda = this.#escena.add.circle(x * lado, y * lado, hasta * lado).setStrokeStyle(grosor * lado, color, 0.7).setScale(0.15);
      this.#animar(onda, { scale: 1, alpha: 0, ease: 'Cubic.easeOut', duration: 380 }, { capa });
    }
    const colores = [vivo, oscuro, vivo, '#1b1613'].map((c) => Number.parseInt(c.slice(1), 16));
    for (let i = 0; i < 16; i++) {
      const a = ((i + entre(-0.35, 0.35)) / 16) * 2 * Math.PI;
      const d = entre(0.45, 1.25);
      const [w, h] = [entre(0.03, 0.075) * lado, entre(0.02, 0.045) * lado];
      const trozo = this.#escena.add.rectangle(x * lado, y * lado, w, h, colores[i % colores.length]!).setStrokeStyle(0.008 * lado, 0x120c0a);
      this.#animar(trozo, {
        x: { value: trozo.x + Math.cos(a) * d * lado, ease: 'Cubic.easeOut' }, y: { value: trozo.y + Math.sin(a) * d * lado, ease: 'Cubic.easeOut' }, rotation: entre(-9, 9),
        alpha: { value: 0, ease: 'Expo.easeIn' }, duration: entre(620, 980),
      }, { capa: capa + 0.1 });
    }
    this.#quemar(x, y, 0.5);
    this.sacudir(SACUDIDA.golpe * SACUDIDA.muerte);
  }

  /** Columna de humo que sube despacio. */
  #humareda(x: number, y: number, capa?: number): void {
    const lado = this.#lienzo.lado();
    for (let i = 0; i < 8; i++) {
      const humo = this.#escena.add.circle((x + entre(-0.1, 0.1)) * lado, (y + entre(-0.1, 0.1)) * lado, entre(0.09, 0.16) * lado, 0x4a433d, 0.7);
      this.#animar(humo, {
        x: humo.x + entre(-0.15, 0.15) * lado, y: humo.y - entre(0.35, 0.75) * lado, scale: 1.8, alpha: { value: 0, ease: 'Quad.easeIn' },
        ease: 'Quad.easeOut', delay: i * 130, duration: OBSTACULO.humoMs * entre(0.6, 0.85),
      }, { capa });
    }
  }

  /** El dibujo salta en pedazos. Es lo que hace la sierra. */
  romper(dibujo: DibujoPista, x: number, y: number): void {
    this.#pedazos(dibujo, x, y, 5, 4, (cx, cy) => ({
      x: cx * 1.2, y: cy * 1.2, rotation: entre(-1.5, 1.5), alpha: 0, ease: 'Quad.easeOut', duration: OBSTACULO.romperMs,
    }));
  }

  /** El escudo absorbe el golpe y revienta: un fogonazo, una onda y sus placas, que salen despedidas girando. */
  escudoRoto(x: number, y: number): void {
    const lado = this.#lienzo.lado();
    const radio = (ESCUDO.radio / 100) * lado;
    const luz = this.#escena.add.image(x * lado, y * lado, claveMancha('suave')).setTint(0xdffaff).setScale(radio / 64);
    this.#animar(luz, { scale: (radio * 3.2) / 64, alpha: { value: 0, ease: 'Quad.easeIn' }, ease: 'Expo.easeOut', duration: 300 });
    for (const [grosor, color, hasta] of [[0.035, 0x1f7dff, 2.3], [0.014, 0xeaffff, 2.4]] as const) {
      const onda = this.#escena.add.circle(x * lado, y * lado, radio * hasta).setStrokeStyle(grosor * lado, color).setScale(1 / hasta);
      this.#animar(onda, { scale: 1, alpha: { value: 0, ease: 'Quad.easeIn' }, ease: 'Cubic.easeOut', duration: 420 });
    }
    for (let i = 0; i < ESCUDO.placas; i++) {
      const a = (2 * Math.PI * (i + entre(-0.3, 0.3))) / ESCUDO.placas;
      const [w, h, d] = [radio * entre(0.24, 0.42), radio * entre(0.16, 0.28), radio * entre(1.1, 2.8)];
      const placa = this.#escena.add.graphics({ x: x * lado + Math.cos(a) * radio * 0.85, y: y * lado + Math.sin(a) * radio * 0.85 }).setRotation(a + Math.PI / 2);
      const borde = [[-w, h], [-w * 0.7, -h], [w * 0.7, -h], [w, h]].map(([px, py]) => new Phaser.Math.Vector2(px!, py!));
      placa.fillStyle([0x1f7dff, 0x1450e0, 0x5cecff][i % 3]!, 0.9).fillPoints(borde, true).lineStyle(0.012 * lado, 0xf2feff).strokePoints(borde, true);
      this.#animar(placa, {
        x: placa.x + Math.cos(a) * d, y: placa.y + Math.sin(a) * d, rotation: `+=${entre(-3, 3)}`, scaleX: 0.6, scaleY: 0.6,
        alpha: { value: 0, ease: 'Cubic.easeIn' }, ease: 'Cubic.easeOut', duration: entre(460, 760),
      });
    }
    this.#chispas(x, y, 12, 0.55, [ESCUDO.color, 0xffffff]);
    this.sacudir(SACUDIDA.golpe * 0.6);
  }

  /** La bomba se hincha y estalla. */
  #estallar(x: number, y: number): void {
    const bomba = this.#item('bomba', x, y);
    this.#animar(bomba, { scale: 1.35, ease: 'Quad.easeIn', duration: OBSTACULO.verMs }, {
      entero: true,
      alTerminar: () => {
        this.explosion(x, y, 0.42);
        this.sacudir(SACUDIDA.golpe * SACUDIDA.fuerte);
      },
    });
  }

  /** Las púas dan un salto y sueltan chispas. Después `CapaItems` las recoge. */
  #pinchar(x: number, y: number): void {
    const clavos = this.#item('clavos', x, y);
    this.#animar(clavos, { scale: 1.4, yoyo: true, ease: 'Quad.easeOut', duration: PUAS.pinchanMs / 2 }, { entero: true });
    this.#chispas(x, y, 10, 0.5, [0xffffff, 0xd5dbe3, 0x8b949e]);
  }

  /** El muro aguanta un momento, se agrieta y cae en ladrillos hacia el lado contrario al carro. */
  #derrumbar(dibujo: DibujoPista, x: number, y: number, empuje: Lado | null): void {
    const [ex, ey] = empuje ? VECINO[OPUESTO[empuje]] : [0, 0];
    const caer = (): void => {
      this.#pedazos(dibujo, x, y, 7, 5, (cx, cy) => ({
        x: { value: cx * 0.7 + ex * entre(0.05, 0.35) + entre(-0.05, 0.05), ease: 'Quad.easeOut' },
        y: { value: cy * 0.5 + ey * entre(0.05, 0.25) + entre(0.12, 0.4), ease: 'Back.easeIn' },
        rotation: entre(-2, 2),
        alpha: { value: 0, ease: 'Cubic.easeIn' },
        duration: OBSTACULO.caerMs * entre(0.8, 1),
      }));
      this.#polvo(x, y);
    };
    if (!empuje) return caer();
    const lado = this.#lienzo.lado();
    const muro = this.#item(dibujo, x, y);
    const zona = zonaDe(dibujo);
    const [mx, my] = [zona.w / 2, zona.h / 2];
    const grietas = this.#escena.add.graphics({ x: x * lado, y: y * lado });
    grietas.lineStyle(0.018 * lado, 0x1a0505);
    // Parten del lado del golpe y cruzan el muro.
    for (let i = 0; i < 5; i++) {
      const inicio = { x: -ex * mx * lado, y: -ey * my * lado };
      let { x: gx, y: gy } = inicio;
      const dentro = (v: number, max: number): number => Math.min(Math.max(v, -max), max);
      const [fx, fy] = [dentro(ex * mx + entre(-0.35, 0.35), mx), dentro(ey * my + entre(-0.35, 0.35), my)];
      for (let n = 1; n <= 4; n++) {
        const x1 = dentro((inicio.x + ((fx * lado - inicio.x) * n) / 4) / lado + entre(-0.04, 0.04), mx) * lado;
        const y1 = dentro((inicio.y + ((fy * lado - inicio.y) * n) / 4) / lado + entre(-0.04, 0.04), my) * lado;
        grietas.lineBetween(gx, gy, x1, y1);
        [gx, gy] = [x1, y1];
      }
    }
    const sacudon = { x: `+=${ex * 0.03 * lado}`, y: `+=${ey * 0.03 * lado}`, yoyo: true, repeat: 1, duration: OBSTACULO.verMs / 4 };
    // Las grietas, después: con la misma capa, van encima.
    this.#animar(muro, sacudon, { entero: true, alTerminar: caer });
    this.#animar(grietas, sacudon, { entero: true });
  }

  #polvo(x: number, y: number): void {
    const lado = this.#lienzo.lado();
    for (let i = 0; i < 6; i++) {
      const nube = this.#escena.add.circle((x + entre(-0.3, 0.3)) * lado, (y + entre(0, 0.25)) * lado, entre(0.06, 0.12) * lado, 0xe8c9b0, 0.55);
      this.#animar(nube, { scale: 2, alpha: 0, y: nube.y - 0.1 * lado, ease: 'Quad.easeOut', duration: OBSTACULO.caerMs });
    }
  }

  #chispas(x: number, y: number, cuantas: number, alcance: number, colores: readonly number[], capa?: number): void {
    const lado = this.#lienzo.lado();
    for (let i = 0; i < cuantas; i++) {
      const a = (i / cuantas) * 2 * Math.PI + entre(-0.2, 0.2);
      const d = alcance * entre(0.6, 1) * lado;
      const t = entre(0.03, 0.055) * lado;
      const chispa = this.#escena.add.rectangle(x * lado, y * lado, t, t, colores[i % colores.length]!);
      this.#animar(chispa, {
        x: chispa.x + Math.cos(a) * d, y: chispa.y + Math.sin(a) * d, rotation: entre(-3, 3), alpha: { value: 0, ease: 'Cubic.easeIn' },
        ease: 'Cubic.easeOut', duration: OBSTACULO.explosionMs * entre(0.6, 0.9),
      }, { capa });
    }
  }

  /** Trocea el dibujo. `mover` recibe el centro del pedazo respecto al del dibujo y da su desplazamiento, en casillas. */
  #pedazos(dibujo: DibujoPista, x: number, y: number, columnas: number, filas: number, mover: (cx: number, cy: number) => Animacion): void {
    const lado = this.#lienzo.lado();
    const zona = zonaDe(dibujo);
    // Un muro de norte a sur se parte al revés que uno de este a oeste.
    if (zona.h > zona.w) [columnas, filas] = [filas, columnas];
    const [w, h] = [zona.w / columnas, zona.h / filas];
    const aPx = (v: unknown): unknown => {
      if (typeof v === 'number') return `+=${v * lado}`;
      return { ...(v as { value: number }), value: `+=${(v as { value: number }).value * lado}` };
    };
    for (let f = 0; f < filas; f++) {
      for (let c = 0; c < columnas; c++) {
        const [px, py] = [zona.x + (c + 0.5) * w, zona.y + (f + 0.5) * h];
        // Con el origen en el centro del pedazo, gira sobre sí mismo.
        const pedazo = this.#item(dibujo, x + px - 0.5, y + py - 0.5).setOrigin(px, py);
        pedazo.setCrop((px - w / 2) * lado, (py - h / 2) * lado, w * lado, h * lado);
        const animacion = mover(px - 0.5, py - 0.5);
        this.#animar(pedazo, { ...animacion, x: aPx(animacion.x), y: aPx(animacion.y) });
      }
    }
  }

  #item(dibujo: DibujoPista, x: number, y: number): Phaser.GameObjects.Image {
    const lado = this.#lienzo.lado();
    return this.#lienzo.imagen(dibujo).setPosition(x * lado, y * lado);
  }

  /** Anima la pieza y la quita al terminar. */
  #animar(pieza: Pieza, animacion: Animacion, { entero = false, capa, alTerminar }: { entero?: boolean; capa?: number | undefined; alTerminar?: () => void } = {}): void {
    this.#vivos.add(pieza);
    pieza.setDepth(capa ?? (entero ? this.#lienzo.capaObstaculo : this.#lienzo.capa()));
    this.#escena.tweens.add({
      ...animacion,
      targets: pieza,
      onComplete: () => {
        this.#vivos.delete(pieza);
        pieza.destroy();
        alTerminar?.();
      },
    });
  }
}
