// Caer al agua (plan, T5.7): el carro cae, salpica, flota un instante y se hunde entre ondas y burbujas. Todo sale de los ms que lleva
// muerto según la simulación, así que se detiene con la pausa y se corta igual que cualquier muerte.
import type * as Phaser from 'phaser';
import { AGUA } from './ajustes.ts';
import { hundirse, parte } from './agua.ts';
import { crearManchas, ruido, Sellos } from './Sellos.ts';

const ESPUMA = 0xeaf6ff;
const CLARO = 0x9fc4ff;
const HONDO = 0x0a1c8c;

export class CapaAgua {
  readonly #sellos: Sellos;
  readonly #trazos: Phaser.GameObjects.Graphics;
  readonly #encima: Phaser.GameObjects.Graphics;
  readonly #capa: number;

  /** `capa`: la del carro mientras muere. */
  constructor(escena: Phaser.Scene, capa: number) {
    crearManchas(escena);
    this.#sellos = new Sellos(escena);
    this.#trazos = escena.add.graphics().setDepth(capa - 0.1);
    this.#encima = escena.add.graphics().setDepth(capa + 0.2);
    this.#capa = capa;
  }

  limpiar(): void {
    this.#sellos.limpiar();
    this.#trazos.clear();
    this.#encima.clear();
  }

  /** `t`: ms desde que cayó. `x`, `y`: donde se ve el carro, en px. `lado`: tamaño de una casilla. */
  pintar(t: number, x: number, y: number, lado: number, quieto: boolean): void {
    this.limpiar();
    if (t < AGUA.caeMs) return;
    const { flotaMs, hundeMs } = AGUA;
    const desde = t - AGUA.caeMs;
    const { hundido } = hundirse(t, quieto);

    // Ondas: la del golpe, las del vaivén y la última, cuando el agua se cierra sobre él.
    const nacen = quieto ? [0, hundeMs - AGUA.caeMs - 250] : [0, 90, 330, 560, 830, hundeMs - AGUA.caeMs - 170, hundeMs - AGUA.caeMs - 40];
    nacen.forEach((nace, n) => {
      const v = (desde - nace) / 900;
      if (v <= 0 || v >= 1) return;
      const grande = n < 2 ? 0.52 : n > nacen.length - 3 ? 0.44 : 0.36;
      const r = (0.09 + grande * (1 - (1 - v) ** 2)) * lado;
      this.#trazos.lineStyle(Math.max(1, 0.03 * lado * (1 - v)), n % 2 ? CLARO : ESPUMA, 0.95 * (1 - v)).strokeEllipse(x, y, 2 * r, 1.7 * r);
    });

    // Agua que lo cubre: primero por los bordes y luego entero.
    if (hundido > 0) this.#sellos.poner(this.#capa + 0.1, 'suave', x, y, (0.13 + 0.12 * hundido) * lado, { color: HONDO, alfa: 0.85 * hundido });
    // Espuma pegada al carro mientras flota.
    if (!quieto && t < hundeMs) {
      const fuerza = (1 - parte(t, flotaMs, hundeMs)) * (0.5 + 0.5 * Math.exp(-desde / 260));
      for (let n = 0; n < 10; n++) {
        const a = (n / 10) * 2 * Math.PI + 0.25 * Math.sin(t / 160 + n);
        const r = (0.125 + 0.018 * Math.sin(t / 95 + n * 2.3)) * lado;
        this.#sellos.poner(this.#capa + 0.12, 'suave', x + Math.cos(a) * r, y + Math.sin(a) * r * 0.9, 0.045 * lado, { color: ESPUMA, alfa: 0.9 * fuerza });
      }
    }

    if (!quieto) {
      this.#salpicar(desde, x, y, lado);
      this.#burbujas(t, x, y, lado);
    }
    this.#sellos.terminar();
  }

  /** Corona de gotas: suben, caen y al tocar el agua dejan su propia onda. */
  #salpicar(desde: number, x: number, y: number, lado: number): void {
    const fogonazo = parte(desde, 0, 200);
    if (fogonazo < 1) this.#sellos.poner(this.#capa + 0.15, 'suave', x, y, (0.16 + 0.24 * fogonazo) * lado, { color: ESPUMA, alfa: 0.95 * (1 - fogonazo) });
    for (let n = 0; n < 26; n++) {
      const a = (n / 26) * 2 * Math.PI + 0.4 * (ruido(n, 1) - 0.5);
      const vuela = 340 + 300 * ruido(n, 2);
      const v = desde / vuela;
      const lejos = (0.16 + 0.34 * ruido(n, 3)) * lado;
      const [gx, gy] = [x + Math.cos(a) * lejos * Math.min(1, v), y + Math.sin(a) * lejos * 0.85 * Math.min(1, v)];
      if (v < 1) {
        const alto = Math.sin(Math.PI * v) * (0.14 + 0.2 * ruido(n, 4)) * lado;
        const r = (0.013 + 0.017 * ruido(n, 5)) * lado * (1 + (0.7 * alto) / lado);
        this.#encima.fillStyle(HONDO, 0.35).fillEllipse(gx, gy, 2 * r, 1.4 * r);
        this.#encima.fillStyle(n % 3 ? ESPUMA : CLARO, 1).fillCircle(gx, gy - alto, r);
      } else if (v < 1.7) {
        const w = (v - 1) / 0.7;
        this.#trazos.lineStyle(Math.max(1, 0.012 * lado), CLARO, 0.8 * (1 - w)).strokeEllipse(gx, gy, 0.13 * lado * w, 0.1 * lado * w);
      }
    }
  }

  /** Suben desde donde se hunde, cada vez menos, y revientan. */
  #burbujas(t: number, x: number, y: number, lado: number): void {
    for (let n = 0; n < 22; n++) {
      const nace = AGUA.flotaMs - 120 + n * 47 + 40 * ruido(n, 6);
      const v = (t - nace) / (300 + 180 * ruido(n, 7));
      if (v <= 0 || v >= 1.25) continue;
      const a = 2 * Math.PI * ruido(n, 8);
      const d = 0.12 * ruido(8, n) * lado;
      const r = (0.012 + 0.024 * ruido(n, 10)) * lado * (0.5 + 0.5 * Math.min(1, v));
      const [bx, by] = [x + Math.cos(a) * d + Math.sin(v * 7 + n) * 0.012 * lado, y + Math.sin(a) * d * 0.8 - 0.07 * lado * Math.min(1, v)];
      if (v < 1) {
        this.#encima.fillStyle(CLARO, 0.35 * v).fillCircle(bx, by, r);
        this.#encima.lineStyle(Math.max(1, 0.007 * lado), ESPUMA, 0.35 + 0.6 * v).strokeCircle(bx, by, r);
        this.#encima.fillStyle(0xffffff, 0.9 * v).fillCircle(bx - r * 0.35, by - r * 0.35, r * 0.24);
      } else this.#encima.lineStyle(Math.max(1, 0.006 * lado), ESPUMA, 1 - (v - 1) * 4).strokeCircle(bx, by, r * (1.2 + (v - 1) * 4));
    }
  }
}
