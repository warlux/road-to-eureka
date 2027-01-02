// El escudo encendido (plan, 5.9): una bola acorazada de energía alrededor del carro. Sus placas ruedan en la dirección en la
// que conduce, como un armadillo hecho bola, y el carro se ve siempre por dentro.
import * as Phaser from 'phaser';
import { PISTA } from '../nucleo/constantes.ts';
import { EN_PRUEBA, ESCUDO } from './ajustes.ts';
import { finDelEscudo } from './finEscudo.ts';
import { claveMancha, crearManchas } from './Sellos.ts';

const CRISTAL = 'escudo-cristal';
/** Medio lado de su textura, en px, y el radio de la bola en ella. */
const R = 128;
const BOLA = R - 6;

/** Franjas de placas en toda la bola; se ve la mitad. */
const FRANJAS = 10;
/** Límites de las tres placas de cada franja, de lado a lado, en radianes desde el centro. */
const LATERALES = [-1.32, -0.5, 0.5, 1.32] as const;
/** Hueco entre placas, en radianes. */
const JUNTA = 0.05;
/** Cuánto se abomba hacia quien mira. */
const BOMBEO = 0.2;
const TRAMOS = 6;

type Punto = readonly [number, number];

/** Lo que no gira: el canto, que da el volumen, y los brillos del cristal. */
function pintarCristal(ctx: CanvasRenderingContext2D): void {
  const cuerpo = ctx.createRadialGradient(R, R, 0, R, R, BOLA);
  for (const [donde, color] of [[0, '#38b6ff00'], [0.72, '#1f8bff0c'], [0.88, '#18a4ff38'], [0.95, '#35e0ff74'], [0.98, '#d6f9ff96'], [1, '#46e6ff70']] as const) cuerpo.addColorStop(donde, color);
  ctx.fillStyle = cuerpo;
  ctx.beginPath();
  ctx.arc(R, R, BOLA, 0, 2 * Math.PI);
  ctx.fill();
  // Canto oscuro: sin él, se perdería en el verde y en el amarillo.
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#06265e70';
  ctx.beginPath();
  ctx.arc(R, R, BOLA + 1, 0, 2 * Math.PI);
  ctx.stroke();

  ctx.save();
  ctx.lineCap = 'round';
  ctx.filter = 'blur(3px)';
  for (const [radio, desde, hasta, ancho, color] of [[0.8, -2.6, -1.95, 9, '#ffffffc0'], [0.8, -1.75, -1.64, 8, '#ffffffa0'], [0.86, 0.45, 1.15, 5, '#7df1ff60']] as const) {
    ctx.lineWidth = ancho;
    ctx.strokeStyle = color;
    ctx.beginPath();
    ctx.arc(R, R, BOLA * radio, desde, hasta);
    ctx.stroke();
  }
  ctx.restore();
}

export interface DondeEscudo {
  /** Centro del carro, en px. */
  readonly x: number;
  readonly y: number;
  /** Px por px de mundo, con lo que crece al volar. */
  readonly escala: number;
  /** Hacia dónde apunta el carro, en radianes; 0 es arriba. */
  readonly giro: number;
  /** Profundidad del carro: la bola va por delante y por detrás. */
  readonly capa: number;
}

export class CapaEscudo {
  readonly #halo: Phaser.GameObjects.Image;
  readonly #detras: Phaser.GameObjects.Graphics;
  readonly #delante: Phaser.GameObjects.Graphics;
  readonly #cristal: Phaser.GameObjects.Image;
  /** De 0, apagado, a 1. */
  #luz = 0;
  /** Lo que ha rodado, en radianes. */
  #rodado = 0;
  #ms = 0;
  #antes: { readonly x: number; readonly y: number } | null = null;
  /** Cambia en los últimos segundos. */
  #aspecto = finDelEscudo(Infinity, 1);

  constructor(escena: Phaser.Scene) {
    crearManchas(escena);
    if (!escena.textures.exists(CRISTAL)) {
      const textura = escena.textures.createCanvas(CRISTAL, 2 * R, 2 * R)!;
      pintarCristal(textura.getContext());
      textura.refresh();
    }
    this.#halo = escena.add.image(0, 0, claveMancha('suave')).setTint(ESCUDO.color);
    this.#detras = escena.add.graphics();
    this.#delante = escena.add.graphics();
    this.#cristal = escena.add.image(0, 0, CRISTAL);
    this.limpiar();
  }

  limpiar(): void {
    this.#luz = 0;
    this.#antes = null;
    this.#ver(false);
  }

  /** `queda`: ms hasta que se venza, o 0 si no hay ninguno encendido. `carro`: su centro en casillas; de lo que se mueve sale lo que rueda. */
  pintar(queda: number, { x, y, escala, giro, capa }: DondeEscudo, carro: { readonly x: number; readonly y: number }, delta: number): void {
    const encendido = queda > 0;
    this.#luz = Math.min(1, Math.max(0, this.#luz + (encendido ? delta / ESCUDO.abreMs : -delta / ESCUDO.cierraMs)));
    const avance = this.#antes ? Math.hypot(carro.x - this.#antes.x, carro.y - this.#antes.y) * PISTA : 0;
    this.#antes = { x: carro.x, y: carro.y };
    this.#ver(this.#luz > 0);
    if (!this.#luz) return;
    this.#ms += delta;
    // Al reaparecer da un salto, que no es rodar. Parado, gira despacio.
    this.#rodado += (avance < 20 ? (avance / ESCUDO.radio) * ESCUDO.rueda : 0) + (delta / 1000) * ESCUDO.reposo;

    const t = this.#luz;
    // Al vencerse sigue desde donde estaba.
    if (encendido) this.#aspecto = finDelEscudo(queda, EN_PRUEBA.finEscudo);
    // Se abre pasándose un poco; al vencerse se hincha y se deshace.
    const tamano = this.#aspecto.tamano * (encendido ? 0.3 + 0.7 * (1 + 2.4 * (t - 1) ** 3 + 1.4 * (t - 1) ** 2) : 1 + 0.35 * (1 - t * t));
    const fuerza = (encendido ? Math.min(1, t * 1.6) : t) * this.#aspecto.fuerza;
    const pulso = 1 + 0.018 * Math.sin(this.#ms * 0.006);
    const radio = ESCUDO.radio * tamano * pulso * escala;
    // Recién encendido, un fogonazo.
    const fogonazo = encendido ? (1 - t) ** 0.7 : 0;

    this.#halo.setPosition(x, y).setScale((radio * (1.95 + 0.5 * fogonazo)) / 64).setAlpha((0.55 + 0.1 * Math.sin(this.#ms * 0.006)) * fuerza).setDepth(capa - 0.03);
    this.#cristal.setPosition(x, y).setScale(radio / BOLA).setAlpha(fuerza).setDepth(capa + 0.03);
    this.#detras.clear().setPosition(x, y).setRotation(giro).setDepth(capa - 0.02).setAlpha(fuerza);
    this.#delante.clear().setPosition(x, y).setRotation(giro).setDepth(capa + 0.02).setAlpha(fuerza);
    // El fondo de la bola, algo oscuro: sobre él destaca el carro, que es lo que hay que ver, sea cual sea el color del suelo.
    this.#detras.fillStyle(0x04206e, 0.3).fillCircle(0, 0, radio * 0.98);
    this.#placas(radio, escala);
    this.#cometas(radio, escala);
    const blanco = Math.max(0.75 * fogonazo, this.#aspecto.blanco);
    if (blanco) this.#delante.fillStyle(0xffffff, blanco).fillCircle(0, 0, radio * 0.97);
  }

  /** `u`: vuelta desde el morro, 0, por encima, hasta la cola, π. `v`: a los lados. Con el morro hacia arriba. */
  #placas(radio: number, escala: number): void {
    const punto = (u: number, v: number): Punto => {
      const z = Math.cos(v) * Math.sin(u);
      const k = radio * (1 + BOMBEO * z) / (1 + BOMBEO * z * z);
      return [Math.sin(v) * k, -Math.cos(v) * Math.cos(u) * k];
    };
    const paso = (2 * Math.PI) / FRANJAS;
    const fase = this.#rodado % paso;
    const vueltas = Math.floor(this.#rodado / paso);
    // Un reflejo que cruza la bola de lado a lado cada cierto tiempo.
    const reflejo = ((this.#ms % ESCUDO.reflejoMs) / ESCUDO.reflejoMs) * 5 - 2.5;
    for (let i = 0; i < FRANJAS; i++) {
      const [u0, u1] = [i * paso - fase + JUNTA, (i + 1) * paso - fase - JUNTA];
      const encima = Math.sin((u0 + u1) / 2) > 0;
      const g = encima ? this.#delante : this.#detras;
      for (let j = 0; j < 3; j++) {
        // La misma placa conserva su número aunque ruede.
        const suya = this.#aspecto.placa((((i + vueltas) % FRANJAS) * 3) + j);
        if (suya < 0.01) continue;
        const [v0, v1] = [LATERALES[j]! + JUNTA / 2, LATERALES[j + 1]! - JUNTA / 2];
        const lado = (desde: Punto, hasta: Punto): Punto[] => Array.from({ length: TRAMOS + 1 }, (_, n) => punto(desde[0] + ((hasta[0] - desde[0]) * n) / TRAMOS, desde[1] + ((hasta[1] - desde[1]) * n) / TRAMOS));
        // Solo lo que queda en su mitad de la bola: así no se dobla sobre el canto.
        const [a, b] = encima ? [Math.max(0, u0), Math.min(Math.PI, u1)] : [Math.max(Math.PI, u0), Math.min(2 * Math.PI, u1)];
        if (b - a < 0.02) continue;
        const [morro, cola] = [lado([a, v0], [a, v1]), lado([b, v1], [b, v0])];
        const contorno = [...morro, ...lado([a, v1], [b, v1]), ...cola, ...lado([b, v0], [a, v0])].map(([px, py]) => new Phaser.Math.Vector2(px, py));
        if (!encima) {
          g.lineStyle(0.5 * escala, 0x2b86ff, 0.2 * suya).strokePoints(contorno, true);
          continue;
        }
        // Más densa hacia el canto; en el centro casi no tapa el carro.
        const z = Math.cos((v0 + v1) / 2) * Math.sin((a + b) / 2);
        const brillo = Math.max(0, 1 - Math.abs((v0 + v1) / 2 + 0.5 * Math.cos((a + b) / 2) - reflejo) / 0.55);
        g.fillStyle((i + j) % 2 ? 0x1f7dff : 0x1450e0, (0.03 + 0.5 * (1 - z)) * suya).fillPoints(contorno, true);
        // Al titilar, antes de apagarse, suelta un destello.
        if (suya < 1) g.fillStyle(0xe6fbff, 3 * suya * (1 - suya) * (1.1 - z)).fillPoints(contorno, true);
        if (brillo) g.fillStyle(0xc8f8ff, 0.3 * brillo * suya).fillPoints(contorno, true);
        g.lineStyle(1.5 * escala, 0x18b4ff, 0.12 * suya).strokePoints(contorno, true);
        g.lineStyle(0.5 * escala, 0x5cecff, (0.22 + 0.4 * (1 - z)) * suya).strokePoints(contorno, true);
        // El borde de delante, que es el que corta el aire, más vivo.
        g.lineStyle(0.7 * escala, 0xeaffff, (0.2 + 0.4 * (1 - z)) * suya).strokePoints(morro.map(([px, py]) => new Phaser.Math.Vector2(px, py)), false);
      }
    }
  }

  /** Dos destellos que corren por el canto, con su cola. */
  #cometas(radio: number, escala: number): void {
    const COLA = 9;
    for (let n = 0; n < 2; n++) {
      const cabeza = this.#ms * 0.0042 + n * Math.PI;
      for (let i = 0; i < COLA; i++) {
        const [a, b] = [cabeza - (i + 1) * 0.13, cabeza - i * 0.13];
        this.#delante.lineStyle((1.7 - 0.14 * i) * escala, 0xffffff, 0.7 * (1 - i / COLA)).beginPath().arc(0, 0, radio * 0.965, a, b).strokePath();
      }
    }
  }

  #ver(visible: boolean): void {
    for (const pieza of [this.#halo, this.#detras, this.#delante, this.#cristal]) pieza.setVisible(visible);
  }
}
