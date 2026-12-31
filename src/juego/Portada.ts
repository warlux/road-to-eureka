// Portada y menú principal (plan, 5.16 y T6.2). HTML sobre un nivel que se juega solo.
import type { Reproductor } from '../sonido/Reproductor.ts';
import { botonSuelto, elemento } from './dom.ts';
import { Menu, type DatosMenu, type Opcion } from './Menu.ts';
import type { Opciones } from './Opciones.ts';
import { montarRotulo } from './Rotulo.ts';

export interface AccionesPortada {
  readonly jugar: () => void;
  readonly continuar: () => void;
  readonly silenciar: () => void;
  readonly misNiveles: () => void;
  /** Abre el editor de los niveles del juego, que es otra página. Solo en desarrollo. */
  readonly editor?: () => void;
}

/** Partida guardada, si la hay. */
export interface EstadoPartida {
  /** Lo que se perdería al empezar de cero. `null` si no hay partida. */
  readonly resumen: string | null;
  /** Por qué no se puede continuar, si no es solo porque no haya partida. */
  readonly nota?: string;
}

/** Parte del ancho del área que ocupa el logo. */
const ANCHO_LOGO = 0.86;

const TECLAS: readonly (readonly [readonly string[], string])[] = [
  [['↑', '↓', '←', '→'], 'Conducir, también en el mapa'],
  [['W', 'A', 'S', 'D'], 'Lo mismo'],
  [['Espacio'], 'Usar el item elegido'],
  [['1', 'a', '5'], 'Elegir un item'],
  [['Q', 'o', 'Ctrl'], 'Pasar al siguiente item'],
  [['M'], 'Ver el mapa entero, o explorarlo'],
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

/** Lo primero y lo último de un resumen, los niveles y las vidas, en pocas palabras. */
function extremos(resumen: string): string {
  const partes = resumen.split(' · ');
  return [...new Set([partes[0]!.replace(/ completados?$/, ''), partes.at(-1)])].join(' · ');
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
  #ancho = 0;

  constructor(reproductor: Reproductor, opciones: Opciones, partida: () => EstadoPartida, dev: boolean, acciones: AccionesPortada) {
    this.#reproductor = reproductor;
    this.#opciones = opciones;
    this.#partida = partida;
    this.#acciones = acciones;
    this.raiz.hidden = true;
    this.#logo.setAttribute('role', 'img');
    this.#logo.setAttribute('aria-label', 'Road to Eureka');
    this.sonido = botonSuelto('♪ N', acciones.silenciar, { clase: 'sonido', corto: '♪' });
    const accesos = elemento('div', 'accesos');
    accesos.append(this.sonido);
    const ayuda = elemento('p', 'ayuda-menu');
    ayuda.append(elemento('kbd', '', '↑'), ' ', elemento('kbd', '', '↓'), ' elegir   ', elemento('kbd', '', 'Enter'), ' aceptar');
    this.raiz.append(elemento('div', 'sombra'), this.#logo, accesos, ayuda);
    if (dev) this.raiz.append(elemento('p', 'marca-dev', 'Modo dev'));
    this.#menu = new Menu(this.raiz, (que) => reproductor.sonar(que, { deMenu: true }));
  }

  /** `elegida`: la opción de la que se vuelve. */
  abrir(elegida?: string): void {
    this.raiz.hidden = false;
    this.#principal(elegida);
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
    if (ancho === this.#ancho) return;
    this.#ancho = ancho;
    montarRotulo(this.#logo, ancho * ANCHO_LOGO, { preludio: true });
  }

  #principal(elegida?: string): void {
    this.#atras = null;
    const { resumen, nota } = this.#partida();
    const hay = resumen !== null;
    // Lo destacado es lo normal: seguir la partida o, sin ella, empezar una.
    const continuar: Opcion = {
      texto: 'Continuar',
      icono: 'continuar',
      ...(hay ? { accion: this.#acciones.continuar, tono: 'principal', detalle: extremos(resumen) } : { detalle: nota ?? 'sin partida' }),
    };
    this.#menu.abrir({
      titulo: 'Road to Eureka',
      clase: 'principal',
      carretera: true,
      opciones: [
        { texto: 'Jugar', icono: 'jugar', ...(!hay && { tono: 'principal' }), accion: () => (resumen === null ? this.#acciones.jugar() : this.#confirmar(resumen)) },
        continuar,
        { texto: 'Mis niveles', icono: 'niveles', accion: this.#acciones.misNiveles },
        ...(this.#acciones.editor ? [{ texto: 'Editor', icono: 'editor' as const, nota: 'dev', accion: this.#acciones.editor }] : []),
        { texto: 'Opciones', icono: 'opciones', accion: () => this.#ir(this.#opciones.datos(() => this.#atras!()), 'Opciones') },
        { texto: 'Controles', icono: 'controles', accion: () => this.#ir(this.#controles(), 'Controles') },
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
          { texto: 'No, volver', icono: 'volver', nota: 'Esc', vuelve: true, accion: () => this.#atras!() },
          { texto: 'Borrar y empezar', icono: 'borrar', tono: 'peligro', accion: this.#acciones.jugar },
        ],
      },
      'Jugar',
    );
  }

  #controles(): DatosMenu {
    return { titulo: 'Controles', clase: 'controles', contenido: listaDeTeclas(), opciones: [{ texto: 'Volver', icono: 'volver', nota: 'Esc', vuelve: true, accion: () => this.#atras!() }] };
  }
}
