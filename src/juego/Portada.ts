// Portada y menú principal (plan, 5.16 y T6.2). HTML sobre un nivel que se juega solo.
import type { Reproductor } from '../sonido/Reproductor.ts';
import { AUTOR, CAMBIOS, VERSION } from './cambios.ts';
import { ayudaTecla, botonSuelto, elemento } from './dom.ts';
import { Menu } from './Menu.ts';
import type { Opciones } from './Opciones.ts';
import { montarRotulo } from './Rotulo.ts';

export interface AccionesPortada {
  readonly jugar: () => void;
  readonly continuar: () => void;
  readonly silenciar: () => void;
  readonly misNiveles: () => void;
  /** Abre el editor de los niveles del juego, que es otra página. Solo donde se pueden guardar, o si se pide con `?dev`. */
  readonly editor?: () => void;
}

/** Partida guardada, si la hay. */
export interface EstadoPartida {
  readonly hay: boolean;
  /** Se perdería algo al empezar otra. */
  readonly avanzada?: boolean;
  /** Por qué no se puede continuar, si no es solo porque no haya partida. */
  readonly nota?: string;
}

/** Parte del ancho del área que ocupa el logo. */
const ANCHO_LOGO = 0.86;
/** Lo que avanzan las novedades con cada pulsación de las flechas, en px. */
const PASO_LISTA = 48;

export class Portada {
  readonly raiz = elemento('div', 'portada');
  readonly sonido: HTMLButtonElement;
  readonly #logo = elemento('div', 'logo');
  readonly #novedades = listaDeCambios();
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
    this.sonido = botonSuelto('♪', acciones.silenciar, { clase: 'sonido', tecla: 'N' });
    const accesos = elemento('div', 'accesos');
    accesos.append(this.sonido);
    const ayuda = elemento('p', 'ayuda-menu solo-ayuda');
    ayuda.append(ayudaTecla('↑'), ' ', ayudaTecla('↓'), ' elegir   ', ayudaTecla('Enter'), ' aceptar');
    this.raiz.append(elemento('div', 'sombra'), this.#logo, accesos, ayuda, this.#crearFirma());
    if (dev) this.raiz.append(elemento('p', 'marca-dev', 'Modo dev'));
    this.#menu = new Menu(this.raiz, (que) => reproductor.sonar(que, { deMenu: true }));
    window.addEventListener('keydown', (e) => {
      if (!this.#novedades.isConnected) return;
      if (e.code === 'ArrowDown') this.#novedades.scrollBy({ top: PASO_LISTA });
      if (e.code === 'ArrowUp') this.#novedades.scrollBy({ top: -PASO_LISTA });
    });
  }

  /** Quién hace el juego y qué versión es, en una esquina. Al pulsarla se leen las novedades. */
  #crearFirma(): HTMLElement {
    const firma = elemento('p', 'firma');
    const version = elemento('button', '', `v${VERSION} · Novedades`);
    version.type = 'button';
    version.addEventListener('click', () => {
      this.#reproductor.sonar('menuAceptar', { deMenu: true });
      this.#abrirNovedades();
    });
    // Se llega a ella con el tabulador. Enter la pulsa a ella, y no a la opción elegida del menú.
    version.addEventListener('keydown', (e) => {
      if (e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Space') e.stopPropagation();
    });
    firma.append(`Hecho por ${AUTOR}`, version);
    return firma;
  }

  #abrirNovedades(): void {
    this.#atras = () => this.#principal();
    this.#menu.abrir({
      titulo: 'Novedades',
      clase: 'novedades',
      contenido: this.#novedades,
      opciones: [{ texto: 'Volver', icono: 'volver', tecla: 'Esc', vuelve: true, accion: () => this.#atras!() }],
    });
    this.#novedades.scrollTop = 0;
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
    const { hay, avanzada = false, nota } = this.#partida();
    const { jugar, continuar, misNiveles, editor } = this.#acciones;
    this.#menu.abrir({
      titulo: 'Road to Eureka',
      clase: 'principal',
      opciones: [
        // Lo destacado es lo normal: seguir la partida o, sin ella, empezar una.
        ...(hay ? [{ texto: 'Continuar', icono: 'continuar' as const, tono: 'principal' as const, accion: continuar }] : []),
        ...(nota ? [{ texto: 'Continuar', icono: 'continuar' as const, detalle: nota }] : []),
        { texto: 'Nueva partida', icono: 'jugar', ...(!hay && { tono: 'principal' as const }), accion: () => (avanzada ? this.#confirmar() : jugar()) },
        { texto: 'Mis niveles', icono: 'niveles', accion: misNiveles },
        ...(editor ? [{ texto: 'Editor', icono: 'editor' as const, accion: editor }] : []),
        { texto: 'Opciones', icono: 'opciones', accion: () => this.#opciones.abrir(this.#menu, (atras) => (this.#atras = atras), () => this.#principal('Opciones')) },
      ],
      ...(elegida && { elegida }),
    });
  }

  /** Solo si hay algo que perder. */
  #confirmar(): void {
    this.#atras = () => this.#principal('Nueva partida');
    this.#menu.abrir({
      titulo: '¿Nueva partida?',
      clase: 'confirmar',
      lineas: ['Perderás la que tienes.'],
      opciones: [
        { texto: 'Cancelar', icono: 'volver', tecla: 'Esc', vuelve: true, accion: () => this.#atras!() },
        { texto: 'Empezar', icono: 'jugar', tono: 'peligro', accion: this.#acciones.jugar },
      ],
    });
  }
}

/** Las novedades de cada versión, de la última a la primera. */
function listaDeCambios(): HTMLElement {
  const lista = elemento('div', 'cambios');
  for (const { version, fecha, resumen, partes } of CAMBIOS) {
    const titulo = elemento('h2', '', `Versión ${version}`);
    titulo.append(elemento('small', '', fecha));
    lista.append(titulo, elemento('p', '', resumen));
    for (const { titulo: nombre, puntos } of partes) {
      const ul = elemento('ul');
      ul.append(...puntos.map((p) => elemento('li', '', p)));
      lista.append(elemento('h3', '', nombre), ul);
    }
  }
  return lista;
}
