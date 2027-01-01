// Hace sonar el catálogo (plan, 5.12): volumen, silencio, límite de voces y pausas.
//
// El navegador no deja sonar nada hasta la primera tecla o clic: hasta entonces no se crea el audio y todo se calla.
import { CATALOGO, duracion, type Sonido } from './catalogo.ts';
import { conFraccion, conVolumen, guardarOpciones, leerOpciones, type OpcionesSonido } from './opciones.ts';
import { crearLimitador, tocar } from './sintetizador.ts';

/** Sonidos a la vez. Con más, se corta el más antiguo. */
export const VOCES_MAX = 10;
const CORTE_S = 0.02;

interface Voz {
  readonly sonido: Sonido;
  /** Los de los menús siguen con el juego en pausa. */
  readonly deMenu: boolean;
  readonly ganancia: GainNode;
  readonly volumen: number;
  readonly fuentes: readonly AudioScheduledSourceNode[];
  /** En segundos del contexto. */
  readonly fin: number;
}

const almacen = (): Storage => localStorage;

export class Reproductor {
  #opciones: OpcionesSonido = leerOpciones(almacen);
  #ctx: AudioContext | null = null;
  #entrada: AudioNode | null = null;
  #volumen: GainNode | null = null;
  #voces: Voz[] = [];
  readonly #ultimo = new Map<Sonido, { readonly t: number; readonly seguidos: number }>();

  constructor() {
    const despertar = (): void => this.#despertar();
    for (const tipo of ['keydown', 'pointerdown', 'keyup', 'click'] as const) window.addEventListener(tipo, despertar, { capture: true });
    window.addEventListener('blur', () => this.#dormir());
    window.addEventListener('focus', despertar);
    document.addEventListener('visibilitychange', () => (document.hidden ? this.#dormir() : this.#despertar()));
  }

  get opciones(): OpcionesSonido {
    return this.#opciones;
  }

  alternarSilencio(): void {
    this.#cambiar({ ...this.#opciones, silencio: !this.#opciones.silencio });
  }

  moverVolumen(pasos: number): void {
    this.#cambiar(conVolumen(this.#opciones, pasos));
  }

  /** `fraccion`: de 0 a 1. */
  ponerVolumen(fraccion: number): void {
    this.#cambiar(conFraccion(fraccion));
  }

  /** `volumen`: de 0 a 1, respecto al suyo. `semitonos`: cuánto más agudo. */
  sonar(sonido: Sonido, { retraso = 0, deMenu = false, volumen = 1, semitonos = 0 } = {}): void {
    const ctx = this.#ctx;
    if (!ctx || ctx.state !== 'running' || this.#opciones.silencio) return;
    const { varia = 0, cadena, cadaMs = 0 } = CATALOGO[sonido];
    const ahora = ctx.currentTime;
    const ultimo = this.#ultimo.get(sonido);
    if (ultimo && (ahora - ultimo.t) * 1000 < cadaMs) return;
    const seguidos = cadena && ultimo && (ahora - ultimo.t) * 1000 < cadena.ventanaMs ? Math.min(cadena.max, ultimo.seguidos + 1) : 0;
    this.#ultimo.set(sonido, { t: ahora, seguidos });

    this.#voces = this.#voces.filter((v) => v.fin > ahora);
    while (this.#voces.length >= VOCES_MAX) this.#cortar(this.#voces[0]!);
    const ganancia = ctx.createGain();
    ganancia.gain.value = volumen;
    ganancia.connect(this.#entrada!);
    const tono = 2 ** ((seguidos + semitonos) / 12) * (1 + varia * (Math.random() * 2 - 1));
    const cuando = ahora + retraso / 1000;
    const fuentes = tocar(ctx, ganancia, CATALOGO[sonido], cuando, tono);
    this.#voces.push({ sonido, deMenu, ganancia, volumen, fuentes, fin: cuando + duracion(CATALOGO[sonido]) / 1000 });
  }

  /** Para lo que suena mientras dura algo: lo empieza si no está sonando, y lo corta en cuanto `activo` deja de serlo. `volumen`: como en `sonar`. */
  mantener(sonido: Sonido, activo: boolean, volumen = 1): void {
    const ahora = this.#ctx?.currentTime ?? 0;
    const voz = this.#voces.find((v) => v.sonido === sonido && v.fin > ahora);
    if (activo && !voz) this.sonar(sonido, { volumen });
    else if (!activo && voz) this.#cortar(voz);
  }

  /** Corta lo que esté sonando del juego, con lo que tuviera pendiente. Los menús siguen. */
  callarJuego(): void {
    for (const voz of this.#voces.filter((v) => !v.deMenu)) this.#cortar(voz);
  }

  #cortar(voz: Voz): void {
    const t = this.#ctx!.currentTime;
    voz.ganancia.gain.setValueAtTime(voz.volumen, t);
    voz.ganancia.gain.linearRampToValueAtTime(0, t + CORTE_S);
    for (const f of voz.fuentes) f.stop(t + CORTE_S);
    this.#voces = this.#voces.filter((v) => v !== voz);
  }

  #cambiar(opciones: OpcionesSonido): void {
    this.#opciones = opciones;
    guardarOpciones(almacen, opciones);
    this.#ajustar();
  }

  /** El oído nota más los cambios con el volumen bajo: por eso el cuadrado. */
  #ajustar(): void {
    const { volumen, silencio } = this.#opciones;
    if (this.#ctx) this.#volumen!.gain.setTargetAtTime(silencio ? 0 : (volumen / 100) ** 2, this.#ctx.currentTime, 0.01);
  }

  #despertar(): void {
    // Intentarlo antes de que el jugador haya tocado nada dejaría un aviso en la consola.
    if (document.hidden || !(navigator.userActivation?.hasBeenActive ?? true)) return;
    if (!this.#ctx) {
      if (typeof AudioContext === 'undefined') return;
      const ctx = new AudioContext({ latencyHint: 'interactive' });
      this.#ctx = ctx;
      const { entrada, salida } = crearLimitador(ctx);
      this.#entrada = entrada;
      this.#volumen = ctx.createGain();
      this.#volumen.gain.value = 0;
      salida.connect(this.#volumen).connect(ctx.destination);
      this.#ajustar();
    }
    if (this.#ctx.state === 'suspended') this.#ctx.resume().catch(() => {}); // si no le dejan, lo intenta con la próxima tecla
  }

  #dormir(): void {
    if (this.#ctx?.state === 'running') this.#ctx.suspend().catch(() => {});
  }
}
