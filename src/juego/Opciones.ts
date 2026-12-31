// Submenú de opciones (plan, T6.2): el mismo en la portada y en la pausa.
import type { Reproductor } from '../sonido/Reproductor.ts';
import type { DatosMenu } from './Menu.ts';
import { ESTILOS, guardarPreferencias, leerPreferencias, type EstiloVisual, type Preferencias } from './preferencias.ts';

const almacen = (): Storage => localStorage;

export class Opciones {
  readonly #sonido: Reproductor;
  readonly #movimientoReducido = window.matchMedia('(prefers-reduced-motion: reduce)');
  #preferencias: Preferencias = leerPreferencias(almacen);
  /** El volumen o el silencio han cambiado desde el menú. */
  alCambiarSonido: () => void = () => {};

  constructor(sonido: Reproductor) {
    this.#sonido = sonido;
  }

  /** La cámara se puede sacudir. */
  get sacude(): boolean {
    return this.#preferencias.sacudida && !this.#movimientoReducido.matches;
  }

  #cambiar(cambios: Partial<Preferencias>): void {
    this.#preferencias = { ...this.#preferencias, ...cambios };
    guardarPreferencias(almacen, this.#preferencias);
  }

  datos(volver: () => void): DatosMenu {
    const sonido = this.#sonido;
    const conAviso = (hacer: () => void): void => {
      hacer();
      this.alCambiarSonido();
    };
    const estilos = Object.keys(ESTILOS) as EstiloVisual[];
    return {
      titulo: 'Opciones',
      clase: 'opciones',
      opciones: [
        {
          texto: 'Volumen',
          barra: {
            texto: () => (sonido.opciones.silencio ? 'silencio' : `${sonido.opciones.volumen} %`),
            fraccion: () => (sonido.opciones.silencio ? 0 : sonido.opciones.volumen / 100),
            mover: (pasos) => conAviso(() => sonido.moverVolumen(pasos)),
            poner: (fraccion) => conAviso(() => sonido.ponerVolumen(fraccion)),
          },
        },
        {
          texto: 'Sacudida de la cámara',
          interruptor: {
            encendido: () => this.#preferencias.sacudida,
            cambiar: () => this.#cambiar({ sacudida: !this.#preferencias.sacudida }),
            nota: this.#movimientoReducido.matches ? 'Tu sistema pide menos movimiento: no se sacude' : '',
          },
        },
        {
          texto: 'Estilo visual',
          eleccion: {
            opciones: estilos.map((e) => ESTILOS[e]),
            cual: () => estilos.indexOf(this.#preferencias.estilo),
            elegir: (i) => this.#cambiar({ estilo: estilos[i]! }),
            nota: estilos.length > 1 ? '' : 'Por ahora, el único',
          },
        },
        { texto: 'Volver', icono: 'volver', nota: 'Esc', vuelve: true, accion: volver },
      ],
    };
  }
}
