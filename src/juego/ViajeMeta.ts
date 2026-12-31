// El viaje por el túnel de meta (plan, 5.20): pide al nivel su retrato, pone el 3D encima del juego y lo lleva fotograma a
// fotograma hasta que todo queda en blanco. Entonces sale lo que venga después, y el blanco se va.
import type { Reproductor } from '../sonido/Reproductor.ts';
import { VIAJE } from './ajustes.ts';
import { ayudaTecla, elemento } from './dom.ts';
import type { EscenaNivel } from './EscenaNivel.ts';
import { Viaje3D } from './Viaje3D.ts';
import { encendidas, tomaEn, tramo, VIAJE_LUZ_MS, VIAJE_MS, type Salida } from './viaje.ts';

/** Semitonos de cada letra sobre la primera: un acorde que sube. */
const ACORDE = [0, 4, 7, 12, 16, 19] as const;
/** Saltarlo nada más empezar sería casi siempre sin querer: la tecla aún estaba pulsada de conducir o de abrir el túnel. */
const SALTABLE_MS = 350;

export class ViajeMeta {
  readonly raiz = elemento('div', 'viaje');
  readonly #lienzo = elemento('canvas');
  readonly #blanco = elemento('div', 'blanco');
  readonly #ayuda = elemento('div', 'saltar solo-ayuda');
  readonly #movimientoReducido = window.matchMedia('(prefers-reduced-motion: reduce)');
  readonly #sonido: Reproductor;
  readonly #sacude: () => boolean;
  #mundo: Viaje3D | null = null;
  #salida: Salida | null = null;
  #ms = 0;
  /** `espera`: aún no tiene el retrato. */
  #fase: 'nada' | 'espera' | 'viaja' = 'nada';
  /** El blanco, yéndose. */
  #salidaBlanco: Animation | null = null;

  constructor(sonido: Reproductor, sacude: () => boolean) {
    this.#sonido = sonido;
    this.#sacude = sacude;
    this.#ayuda.append(ayudaTecla('Espacio'), ' saltar');
    this.raiz.hidden = true;
    this.raiz.append(this.#lienzo, this.#blanco, this.#ayuda);
    this.raiz.addEventListener('click', () => this.saltar());
    window.addEventListener('keydown', (e) => {
      if (!e.repeat && ['Space', 'Enter', 'NumpadEnter', 'Escape'].includes(e.code)) this.saltar();
    });
  }

  /** Lo que venga después del nivel tiene que esperar. */
  get enMarcha(): boolean {
    return this.#fase === 'espera' || this.#fase === 'viaja';
  }

  /** El carro acaba de entrar en la meta. Quien ha pedido menos movimiento al sistema pasa sin viaje. */
  empezar(escena: EscenaNivel): void {
    this.cerrar();
    if (this.#movimientoReducido.matches) return;
    this.#fase = 'espera';
    escena.retratar((escenario, salida) => {
      if (this.#fase !== 'espera') return;
      try {
        const nuevo = this.#lienzo.cloneNode() as HTMLCanvasElement; // el anterior ya perdió su contexto
        this.raiz.firstChild!.replaceWith(nuevo);
        const { width, height } = escena.game.canvas;
        Object.assign(nuevo, { width, height });
        this.#mundo = new Viaje3D(nuevo, escenario);
      } catch {
        this.#fase = 'nada'; // sin WebGL 2 se pasa directamente al final
        return;
      }
      this.#salida = salida;
      this.#ms = 0;
      this.#fase = 'viaja';
      this.raiz.hidden = false;
      this.#pintar();
      this.#sonido.sonar('tunelViaje');
    });
  }

  /** Va a la luz. */
  saltar(): void {
    if (this.#fase !== 'viaja' || this.#ms < SALTABLE_MS || this.#ms >= VIAJE_LUZ_MS) return;
    this.#ms = VIAJE_LUZ_MS;
    this.#sonido.callarJuego();
    this.#sonido.sonar('tunelLuz');
  }

  avanzar(delta: number): void {
    if (this.#fase !== 'viaja') return;
    const antes = tomaEn(this.#ms, this.#salida!);
    const desde = this.#ms;
    this.#ms += delta;
    if (this.#ms >= VIAJE_MS) return this.#llegar();
    for (const i of encendidas(antes, tomaEn(this.#ms, this.#salida!))) this.#sonido.sonar('letra', { semitonos: ACORDE[i]! });
    if (desde < VIAJE_LUZ_MS && this.#ms >= VIAJE_LUZ_MS) this.#sonido.sonar('tunelLuz');
    this.#pintar();
  }

  /** Todo está en blanco: ya se puede enseñar lo siguiente, y el blanco se va solo. El juego está parado, así que no puede llevarlo él. */
  #llegar(): void {
    this.#soltar();
    this.#fase = 'nada';
    this.#salidaBlanco = this.#blanco.animate([{ opacity: 1 }, { opacity: 0 }], { duration: VIAJE.saleMs, easing: 'ease-out', fill: 'forwards' });
    this.#salidaBlanco.onfinish = () => this.cerrar();
  }

  #pintar(): void {
    const toma = tomaEn(this.#ms, this.#salida!);
    const tiembla = this.#sacude() ? toma.turbo * 0.9 : 0;
    const ojo = [toma.ojo[0], toma.ojo[1] + tiembla * Math.sin(this.#ms * 0.071), toma.ojo[2] + tiembla * 0.7 * Math.sin(this.#ms * 0.093 + 1)] as const;
    this.#mundo!.pintar({ ...toma, ojo }, this.#ms);
    // Entra fundiéndose con el juego, que en ese momento enseña lo mismo.
    this.raiz.style.setProperty('--funde', String(tramo(this.#ms, 0, VIAJE.fundeMs)));
    this.#blanco.style.opacity = String(toma.blanco);
    this.#ayuda.hidden = this.#ms < 900 || this.#ms >= VIAJE_LUZ_MS;
  }

  #soltar(): void {
    this.#mundo?.cerrar();
    this.#mundo = null;
    this.raiz.classList.add('en-blanco');
    this.#ayuda.hidden = true;
    this.#blanco.style.opacity = '1';
  }

  cerrar(): void {
    if (this.#mundo) this.#soltar();
    this.#salidaBlanco?.cancel();
    this.#salidaBlanco = null;
    this.#fase = 'nada';
    this.raiz.hidden = true;
    this.raiz.classList.remove('en-blanco');
    this.#blanco.style.opacity = '0';
  }
}

