// Portada y menú principal (plan, 5.16 y T6.2). HTML sobre un nivel que se juega solo.
import { LOGO, LOGO_CAMINO, pintarCaminoLogo, pintarLucesLogo, pintarPreludioLogo, pintarTechoLogo } from '../pintor/logo.ts';
import type { Reproductor } from '../sonido/Reproductor.ts';
import { botonSuelto, elemento } from './dom.ts';
import imagenCarro from './imagenes/carro.png';
import { Menu, type DatosMenu, type Opcion } from './Menu.ts';
import type { Opciones } from './Opciones.ts';

export interface AccionesPortada {
  readonly jugar: () => void;
  readonly continuar: () => void;
  readonly silenciar: () => void;
}

/** Partida guardada, si la hay. */
export interface EstadoPartida {
  /** Lo que se perdería al empezar de cero. `null` si no hay partida. */
  readonly resumen: string | null;
  /** Por qué no se puede continuar, si no es solo porque no haya partida. */
  readonly nota?: string;
}

const AUN_NO = 'más adelante';
/** Parte del ancho del área que ocupa el logo. */
const ANCHO_LOGO = 0.86;

const TECLAS: readonly (readonly [readonly string[], string])[] = [
  [['↑', '↓', '←', '→'], 'Conducir, también en el mapa'],
  [['W', 'A', 'S', 'D'], 'Lo mismo'],
  [['Espacio'], 'Usar el item elegido'],
  [['1', 'a', '5'], 'Elegir un item'],
  [['Q', 'o', 'Ctrl'], 'Pasar al siguiente item'],
  [['M'], 'Ver el mapa del nivel'],
  [['N'], 'Silenciar y volver a oír'],
  [['Esc'], 'Pausa, o volver un paso atrás'],
  [['Enter'], 'Aceptar, o entrar en un nivel'],
];

function listaDeTeclas(): HTMLElement {
  const lista = elemento('dl', 'teclas');
  for (const [teclas, que] of TECLAS) {
    const cuales = elemento('dt');
    // Lo que va en minúscula une dos teclas: no es una.
    for (const t of teclas) cuales.append(t === t.toLowerCase() && /^[a-z]$/.test(t) ? ` ${t} ` : elemento('kbd', '', t));
    lista.append(cuales, elemento('dd', '', que));
  }
  return lista;
}

export class Portada {
  readonly raiz = elemento('div', 'portada');
  readonly sonido: HTMLButtonElement;
  readonly #logo = elemento('div', 'logo');
  readonly #menu: Menu;
  readonly #reproductor: Reproductor;
  readonly #opciones: Opciones;
  readonly #acciones: AccionesPortada;
  readonly #partida: () => EstadoPartida;
  /** Vuelve al menú principal. `null` si ya se está en él. */
  #atras: (() => void) | null = null;
  #u = 0;

  constructor(reproductor: Reproductor, opciones: Opciones, partida: () => EstadoPartida, acciones: AccionesPortada) {
    this.#reproductor = reproductor;
    this.#opciones = opciones;
    this.#partida = partida;
    this.#acciones = acciones;
    this.raiz.hidden = true;
    this.#logo.setAttribute('role', 'img');
    this.#logo.setAttribute('aria-label', 'Road to Eureka');
    this.sonido = botonSuelto('♪ N', acciones.silenciar, 'sonido');
    const accesos = elemento('div', 'accesos');
    accesos.append(this.sonido);
    const ayuda = elemento('p', 'ayuda-menu');
    ayuda.append(elemento('kbd', '', '↑'), ' ', elemento('kbd', '', '↓'), ' elegir   ', elemento('kbd', '', 'Enter'), ' aceptar');
    this.raiz.append(elemento('div', 'sombra'), this.#logo, accesos, ayuda);
    this.#menu = new Menu(this.raiz, (que) => reproductor.sonar(que, { deMenu: true }));
  }

  abrir(): void {
    this.raiz.hidden = false;
    this.#principal();
  }

  cerrar(): void {
    this.#menu.cerrar();
    this.raiz.hidden = true;
  }

  /** Ya se ha elegido: el menú se va mientras se cierra el círculo. */
  despedir(): void {
    this.#atras = null;
    this.#menu.cerrar();
  }

  /** Escape. */
  atras(): void {
    if (!this.#atras) return;
    this.#reproductor.sonar('menuVolver', { deMenu: true });
    this.#atras();
  }

  /** Lo que enseñan las opciones ha cambiado con una tecla. */
  refrescar(): void {
    this.#menu.refrescar();
  }

  /** `ancho`: el del área de juego, en px de la página. */
  encuadrar(ancho: number): void {
    const escala = window.devicePixelRatio;
    const u = Math.max(1, Math.floor((ancho * ANCHO_LOGO * escala) / LOGO.ancho));
    if (u === this.#u) return;
    this.#u = u;
    const capa = (pintar: (ctx: CanvasRenderingContext2D, u: number) => void, clase = ''): HTMLCanvasElement => {
      const c = elemento('canvas', clase);
      c.width = LOGO.ancho * u;
      c.height = LOGO.alto * u;
      pintar(c.getContext('2d')!, u);
      return c;
    };
    this.#logo.style.width = `${(LOGO.ancho * u) / escala}px`;
    this.#logo.style.height = `${(LOGO.alto * u) / escala}px`;
    const carro = elemento('div', 'carro-logo');
    carro.style.backgroundImage = `url("${imagenCarro}")`;
    carro.style.top = `${(LOGO_CAMINO / LOGO.alto) * 100}%`;
    carro.style.width = carro.style.height = `${(5.5 * u) / escala}px`;
    this.#logo.replaceChildren(capa(pintarCaminoLogo), carro, capa(pintarTechoLogo), capa(pintarLucesLogo, 'luces'), capa(pintarPreludioLogo, 'preludio'));
  }

  #principal(elegida?: string): void {
    this.#atras = null;
    const { resumen, nota } = this.#partida();
    const continuar: Opcion = { texto: 'Continuar', ...(resumen !== null ? { accion: this.#acciones.continuar } : { nota: nota ?? 'sin partida' }) };
    this.#menu.abrir({
      titulo: 'Road to Eureka',
      clase: 'principal',
      opciones: [
        { texto: 'Jugar', accion: () => (resumen === null ? this.#acciones.jugar() : this.#confirmar(resumen)) },
        continuar,
        { texto: 'Opciones', accion: () => this.#ir(this.#opciones.datos(() => this.#atras!()), 'Opciones') },
        { texto: 'Editor', nota: AUN_NO },
        { texto: 'Controles', accion: () => this.#ir(this.#controles(), 'Controles') },
      ],
      // Con una partida empezada, lo normal es seguirla.
      elegida: elegida ?? (resumen === null ? 'Jugar' : 'Continuar'),
    });
  }

  /** Abre un submenú, del que se vuelve a la opción `desde`. */
  #ir(datos: DatosMenu, desde: string): void {
    this.#menu.abrir(datos);
    this.#atras = () => this.#principal(desde);
  }

  #confirmar(resumen: string): void {
    this.#ir(
      {
        titulo: '¿Empezar de cero?',
        clase: 'confirmar',
        lineas: ['Se borra tu partida:', resumen],
        opciones: [
          { texto: 'No, volver', nota: 'Esc', vuelve: true, accion: () => this.#atras!() },
          { texto: 'Borrar y empezar', accion: this.#acciones.jugar },
        ],
      },
      'Jugar',
    );
  }

  #controles(): DatosMenu {
    return { titulo: 'Controles', clase: 'controles', contenido: listaDeTeclas(), opciones: [{ texto: 'Volver', nota: 'Esc', vuelve: true, accion: () => this.#atras!() }] };
  }
}
