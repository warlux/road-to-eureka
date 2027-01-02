// Submenú de opciones y, dentro, el de controles (plan, 5.16): los mismos en la portada, en el mapa y en la pausa.
import type { Reproductor } from '../sonido/Reproductor.ts';
import { elemento } from './dom.ts';
import type { DatosMenu, Menu } from './Menu.ts';
import { ESTILOS, guardarPreferencias, leerPreferencias, type EstiloVisual, type Preferencias } from './preferencias.ts';
import { dibujarSigno, type Signo } from './signos.ts';

const almacen = (): Storage => localStorage;

const TECLAS: readonly (readonly [readonly string[], string])[] = [
  [['↑', '↓', '←', '→'], 'Conducir'],
  [['W', 'A', 'S', 'D'], 'Conducir'],
  [['Espacio'], 'Usar el objeto elegido'],
  [['1', 'a', '5'], 'Elegir un objeto'],
  [['Q', 'o', 'Ctrl'], 'Pasar al siguiente objeto'],
  [['M'], 'Mapa'],
  [['Esc'], 'Pausa y volver'],
  [['Enter'], 'Aceptar'],
  [['N'], 'Silencio'],
];

const CON_EL_DEDO: readonly (readonly [Signo, string])[] = [
  ['palanca', 'Apoya el pulgar a la izquierda y empuja hacia donde quieras ir'],
  ['usar', 'Usar el objeto elegido'],
  ['salto', 'Toca un objeto para elegirlo'],
];

/** Las dos listas: se ve la de lo que se esté usando. */
function listaDeControles(): HTMLElement {
  const dedo = elemento('dl', 'lista-teclas solo-dedo');
  for (const [signo, que] of CON_EL_DEDO) {
    const cual = elemento('dt');
    cual.append(dibujarSigno(signo));
    dedo.append(cual, elemento('dd', '', que));
  }
  const ambas = elemento('div');
  ambas.append(listaDeTeclas(), dedo);
  return ambas;
}

function listaDeTeclas(): HTMLElement {
  const lista = elemento('dl', 'lista-teclas solo-teclado');
  for (const [teclas, que] of TECLAS) {
    const cuales = elemento('dt');
    // Lo que va en minúscula une dos teclas: no es una.
    for (const t of teclas) cuales.append(t === t.toLowerCase() && /^[a-z]$/.test(t) ? ` ${t} ` : elemento('kbd', '', t));
    lista.append(cuales, elemento('dd', '', que));
  }
  return lista;
}

export class Opciones {
  readonly #sonido: Reproductor;
  readonly #movimientoReducido = window.matchMedia('(prefers-reduced-motion: reduce)');
  #preferencias: Preferencias = leerPreferencias(almacen);
  #practica = false;
  /** El volumen o el silencio han cambiado desde el menú. */
  alCambiarSonido: () => void = () => {};

  constructor(sonido: Reproductor) {
    this.#sonido = sonido;
    this.#marcarAyudas();
  }

  /** La cámara se puede sacudir. */
  get sacude(): boolean {
    return this.#preferencias.sacudida && !this.#movimientoReducido.matches;
  }

  /** En un nivel de práctica las teclas se enseñan aunque estén apagadas: ahí se viene a aprenderlas. */
  enPractica(si: boolean): void {
    this.#practica = si;
    this.#marcarAyudas();
  }

  /** La hoja de estilo oculta todo lo que lleva `solo-ayuda` mientras la página no tenga esta clase. */
  #marcarAyudas(): void {
    document.documentElement.classList.toggle('con-ayudas', this.#preferencias.ayudas || this.#practica);
  }

  #cambiar(cambios: Partial<Preferencias>): void {
    this.#preferencias = { ...this.#preferencias, ...cambios };
    guardarPreferencias(almacen, this.#preferencias);
    this.#marcarAyudas();
  }

  /** Abre el submenú en `menu`. `fijar` recibe qué hace Escape mientras tanto; `volver`, lo que hay al salir de él. */
  abrir(menu: Menu, fijar: (atras: () => void) => void, volver: () => void, elegida?: string): void {
    fijar(volver);
    menu.abrir({ ...this.#datos(volver, () => this.#abrirControles(menu, fijar, volver)), ...(elegida && { elegida }) });
  }

  #abrirControles(menu: Menu, fijar: (atras: () => void) => void, volver: () => void): void {
    const atras = (): void => this.abrir(menu, fijar, volver, 'Controles');
    fijar(atras);
    menu.abrir({ titulo: 'Controles', clase: 'controles', contenido: listaDeControles(), opciones: [{ texto: 'Volver', icono: 'volver', tecla: 'Esc', vuelve: true, accion: atras }] });
  }

  #datos(volver: () => void, controles: () => void): DatosMenu {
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
            nota: this.#movimientoReducido.matches ? 'Tu sistema pide menos movimiento, así que no se sacude' : '',
          },
        },
        // Con el dedo no hay teclas que enseñar.
        { texto: 'Teclas en pantalla', clase: 'solo-teclado', interruptor: { encendido: () => this.#preferencias.ayudas, cambiar: () => this.#cambiar({ ayudas: !this.#preferencias.ayudas }) } },
        // Con uno solo no hay nada que elegir.
        ...(estilos.length > 1 ? [{
          texto: 'Estilo visual',
          eleccion: { opciones: estilos.map((e) => ESTILOS[e]), cual: () => estilos.indexOf(this.#preferencias.estilo), elegir: (i: number) => this.#cambiar({ estilo: estilos[i]! }) },
        }] : []),
        { texto: 'Controles', icono: 'controles', accion: controles },
        { texto: 'Volver', icono: 'volver', tecla: 'Esc', vuelve: true, accion: volver },
      ],
    };
  }
}
