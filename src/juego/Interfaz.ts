// Une el HUD, los menús, el mapa y sus teclas con la escena del nivel (plan, T4.3 a T4.5).
import { pasosMuerto } from '../nucleo/sim/danio.ts';
import type { Fin } from '../nucleo/sim/estado.ts';
import { MUERTE_SALTABLE_MS, pasos, PISTA } from '../nucleo/constantes.ts';
import { hayMecha } from '../nucleo/sim/proyectiles.ts';
import { sierraActiva } from '../nucleo/sim/recoger.ts';
import { Cambios, sonidosDe } from '../sonido/eventos.ts';
import type { Reproductor } from '../sonido/Reproductor.ts';
import { MUERTE } from './ajustes.ts';
import { botonSuelto, elemento } from './dom.ts';
import { CapaAvisos } from './CapaAvisos.ts';
import { CapaHallazgo } from './CapaHallazgo.ts';
import type { EscenaNivel, Fotograma } from './EscenaNivel.ts';
import { Hud } from './Hud.ts';
import { Mapa } from './Mapa.ts';
import { PanelJefe } from './PanelJefe.ts';
import type { Rect } from './guia.ts';
import { Menu, type DatosMenu } from './Menu.ts';
import { pantallaSegun, siguientePantalla, type Aviso, type Pantalla } from './pantallas.ts';
import { textoDinero } from './resumenHud.ts';
import type { Teclas } from './teclas.ts';

/** Lo que se dice al completar un nivel. */
export interface FinalNivel {
  readonly secretos: { readonly encontrados: number; readonly total: number };
  readonly lineas: readonly string[];
}

/** Lo que no depende del nivel, sino de la partida: lo resuelve `Director`. */
export interface AccionesNivel {
  readonly salirAlMapa: () => void;
  /** Qué se pierde si se sale sin terminar. */
  readonly avisoSalida: () => readonly string[];
  readonly final: () => FinalNivel;
}

export class Interfaz {
  readonly #teclas: Teclas;
  readonly #hud: Hud;
  readonly #menu: Menu;
  readonly #avisos: CapaAvisos;
  readonly #hallazgo = new CapaHallazgo();
  readonly #jefe = new PanelJefe();
  readonly #sonido: Reproductor;
  readonly #cambios = new Cambios();
  readonly #botonSonido: HTMLButtonElement;
  /** Partida a la que pertenecen los avisos. */
  #sim: EscenaNivel['sim'] | null = null;
  readonly #capa = elemento('div', 'interfaz');
  /** Recuerda que la muerte se puede saltar, cuando ya se puede. */
  readonly #saltar = elemento('div', 'saltar');
  /** Esquina del canvas del juego, en px de la página respecto al contenedor. */
  #esquina = { x: 0, y: 0 };
  #area: Rect = { x: 0, y: 0, ancho: 0, alto: 0 };
  /** Donde se ve el mapa abierto. */
  readonly #velo = elemento('div', 'velo');
  #mapa: Mapa | null = null;
  #pantalla: Pantalla = 'juego';
  /** Cómo volver al menú de pausa desde lo que se ve en su lugar. `null` si se ve él. */
  #atras: (() => void) | null = null;
  readonly #acciones: AccionesNivel;
  #escena: EscenaNivel | null = null;

  constructor(contenedor: HTMLElement, teclas: Teclas, sonido: Reproductor, acciones: AccionesNivel) {
    this.#acciones = acciones;
    this.#capa.hidden = true;
    this.#teclas = teclas;
    this.#sonido = sonido;
    contenedor.append(this.#capa);
    this.#hud = new Hud(this.#capa);
    const accesos = elemento('div', 'accesos');
    accesos.append(this.#boton('Mapa · M', 'mapa'), this.#boton('Pausa · Esc', 'pausa'));
    this.#botonSonido = this.#boton('♪ N', 'silencio');
    this.#botonSonido.classList.add('sonido');
    accesos.append(this.#botonSonido);
    this.mostrarSilencio();
    this.#velo.hidden = true;
    this.#avisos = new CapaAvisos((item) => this.#hud.destino(item), (item) => this.#hud.iluminar(item));
    this.#saltar.append(elemento('kbd', '', 'Espacio'), ' seguir');
    this.#capa.append(accesos, this.#avisos.raiz, this.#saltar, this.#velo);
    this.#capa.prepend(this.#jefe.raiz, this.#hallazgo.raiz); // su resplandor no tiñe los marcadores
    this.#menu = new Menu(this.#capa, (que) => this.#sonido.sonar(que, { deMenu: true }));
    const sinFoco = (): void => this.#avisar('sinFoco');
    window.addEventListener('blur', sinFoco);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) sinFoco();
    });
  }

  /** Dónde está el área de juego dentro del contenedor, en px de la página. */
  encuadrar({ x, y, ancho, alto }: { x: number; y: number; ancho: number; alto: number }): void {
    this.#esquina = { x, y };
    this.#area = { x, y, ancho, alto };
  }

  /** Punto del nivel, en casillas, a px de la página respecto al contenedor. */
  #enPagina(escena: EscenaNivel, { x, y }: { readonly x: number; readonly y: number }): { x: number; y: number } {
    const p = escena.enPagina(x, y);
    return { x: p.x + this.#esquina.x, y: p.y + this.#esquina.y };
  }

  /** La simulación no avanza. */
  get enPausa(): boolean {
    return this.#pantalla !== 'juego';
  }

  /** Tras cada fotograma, también en pausa. */
  mostrar(escena: EscenaNivel, { eventos, delta }: Fotograma): void {
    this.#escena = escena;
    this.#capa.hidden = false;
    const { estado } = escena.sim;
    this.#ir(pantallaSegun(this.#pantalla, estado.fin));
    for (const orden of this.#teclas.leerOrdenes()) this.#avisar(orden);
    this.#sonar(escena, eventos, this.#sim !== escena.sim);
    if (this.#sim !== escena.sim || estado.fin) {
      this.#avisos.limpiar();
      this.#hallazgo.limpiar();
    }
    if (this.#sim !== escena.sim) this.#jefe.limpiar();
    if (this.#sim !== escena.sim) this.#hud.olvidar();
    this.#sim = escena.sim;
    this.#hud.mostrar(estado);
    this.#saltar.hidden = estado.fin !== null || (pasosMuerto(estado) ?? 0) < pasos(MUERTE_SALTABLE_MS);
    for (const e of estado.fin ? [] : eventos) {
      if (e.tipo === 'secretoEncontrado') this.#hallazgo.encontrado();
      if (e.tipo === 'itemRecogido') this.#avisos.recogido(e.item, this.#enPagina(escena, { x: e.x / PISTA, y: e.y / PISTA }));
    }
    this.#avisos.pintar(delta, this.#enPagina(escena, escena.centroCarro), escena.ladoEnPagina);
    this.#hallazgo.pintar(delta);
    this.#jefe.mostrar(
      estado,
      eventos,
      delta === 0,
      {
        area: this.#area,
        jefes: new Map(estado.jefes.map((j) => [j.casa, this.#enPagina(escena, { x: (j.x + j.w / 2) / PISTA, y: (j.y + j.h / 2) / PISTA })])),
        medio: escena.ladoEnPagina * 0.2,
      },
      () => this.#marcadores(),
    );
    this.#mapa ??= this.#crearMapa(escena);
    this.#mapa.mostrar(estado, escena.centroCarro, escena.ultimaMuerte);
    if (this.#pantalla === 'mapa') {
      this.#mapa.mostrarAbierto(estado, escena.centroCarro, escena.ultimaMuerte, this.#capa.clientWidth, this.#capa.clientHeight);
    }
  }

  /** Se sale del nivel: no queda nada de él. */
  cerrar(): void {
    this.#sonido.callarJuego();
    this.#escena = null;
    this.#sim = null;
    this.#atras = null;
    this.#pantalla = 'juego';
    this.#menu.cerrar();
    this.#velo.hidden = true;
    this.#velo.replaceChildren();
    this.#capa.classList.remove('con-mapa');
    this.#mapa?.minimapa.remove();
    this.#mapa = null;
    this.#capa.hidden = true;
  }

  /** Lo que ocupan ahora los marcadores, en px de la página respecto al contenedor. */
  #marcadores(): Rect[] {
    const base = this.#capa.getBoundingClientRect();
    return [...this.#capa.querySelectorAll('.estado, .items, .minimapa, .accesos, .vidas-jefe, .cuenta:not([hidden])')].map((m) => {
      const r = m.getBoundingClientRect();
      return { x: r.x - base.x, y: r.y - base.y, ancho: r.width, alto: r.height };
    });
  }

  /** Tras decidir la pantalla: en pausa y con el mapa no suena nada del juego; con un final, sí, que acaba de ocurrir. */
  #sonar({ sim, sobreHueco, enRampa, centroCarro }: EscenaNivel, eventos: Fotograma['eventos'], otraPartida: boolean): void {
    if (otraPartida) {
      this.#cambios.olvidar();
      this.#sonido.callarJuego();
    }
    const parado = this.#pantalla === 'pausa' || this.#pantalla === 'mapa';
    for (const { sonido, ...como } of parado ? [] : sonidosDe(eventos, { cae: sobreHueco, carro: centroCarro }, MUERTE.estallaMs)) this.#sonido.sonar(sonido, como);
    for (const sonido of this.#cambios.leer(sim.estado)) this.#sonido.sonar(sonido);
    this.#sonido.mantener('sierra', !this.enPausa && sierraActiva(sim.estado));
    this.#sonido.mantener('galones', !this.enPausa && enRampa);
    this.#sonido.mantener('mecha', !this.enPausa && hayMecha(sim.estado));
  }

  /** Tras cambiar el silencio, aquí o en otra vista. `otro`: el botón de esa vista. */
  mostrarSilencio(otro?: HTMLElement): void {
    const { silencio } = this.#sonido.opciones;
    for (const boton of [this.#botonSonido, ...(otro ? [otro] : [])]) {
      boton.classList.toggle('callado', silencio);
      boton.title = silencio ? 'Activar el sonido (N)' : 'Silenciar (N)';
    }
  }

  #crearMapa(escena: EscenaNivel): Mapa {
    const mapa = new Mapa(escena.nivel);
    mapa.minimapa.addEventListener('click', () => this.#avisar('mapa'));
    this.#avisos.raiz.before(mapa.minimapa);
    const cerrar = this.#boton('Cerrar · M', 'mapa');
    cerrar.className = 'cerrar';
    mapa.abierto.append(cerrar);
    this.#velo.replaceChildren(mapa.abierto);
    return mapa;
  }

  #boton(texto: string, aviso: Aviso): HTMLButtonElement {
    return botonSuelto(texto, () => this.#avisar(aviso));
  }

  #avisar(aviso: Aviso): void {
    if (aviso === 'silencio') {
      this.#sonido.alternarSilencio();
      this.mostrarSilencio();
      this.#menu.refrescar();
      return;
    }
    if (aviso === 'pausa' && this.#atras) {
      this.#sonido.sonar('menuVolver', { deMenu: true });
      return this.#atras();
    }
    if (this.#escena) this.#ir(siguientePantalla(this.#pantalla, aviso));
  }

  #ir(pantalla: Pantalla): void {
    if (pantalla === this.#pantalla) return;
    const anterior = this.#pantalla;
    this.#pantalla = pantalla;
    if (pantalla === 'pausa' || pantalla === 'mapa') {
      this.#sonido.callarJuego();
      this.#sonido.sonar('abrir', { deMenu: true });
    } else if (pantalla === 'juego' && (anterior === 'pausa' || anterior === 'mapa')) this.#sonido.sonar('cerrar', { deMenu: true });
    this.#atras = null;
    this.#velo.hidden = pantalla !== 'mapa';
    this.#capa.classList.toggle('con-mapa', pantalla === 'mapa');
    if (pantalla === 'juego' || pantalla === 'mapa') this.#menu.cerrar();
    else this.#menu.abrir(this.#datosMenu(pantalla));
    if (pantalla === 'juego') this.#teclas.leer(); // lo pulsado en el menú no llega al juego; lo que siga pulsado, sí
  }

  /** Cambia el menú de pausa por otro, del que se vuelve a la opción `elegida`. */
  #enSuLugar(datos: DatosMenu, elegida: string): void {
    this.#menu.abrir(datos);
    this.#atras = () => {
      this.#atras = null;
      this.#menu.abrir({ ...this.#datosMenu('pausa'), elegida });
    };
  }

  #confirmarSalida(): void {
    this.#enSuLugar(
      {
        titulo: '¿Salir al mapa?',
        clase: 'confirmar',
        lineas: this.#acciones.avisoSalida(),
        opciones: [{ texto: 'Seguir jugando', nota: 'Esc', accion: () => this.#atras!() }, { texto: 'Salir al mapa', accion: () => this.#salir() }],
      },
      'Salir al mapa',
    );
  }

  /** El menú se quita ya; la escena sigue quieta hasta que la transición la tape. */
  #salir(): void {
    this.#menu.cerrar();
    this.#acciones.salirAlMapa();
  }

  /** Aquí irán también el estilo visual y la sacudida (T6.2). */
  #datosOpciones(): DatosMenu {
    const sonido = this.#sonido;
    const conAviso = (hacer: () => void): void => {
      hacer();
      this.mostrarSilencio();
    };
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
        { texto: 'Volver', nota: 'Esc', accion: () => this.#atras!() },
      ],
    };
  }

  #reiniciar = (): void => {
    this.#escena?.empezar();
    this.#ir('juego');
  };

  #datosMenu(pantalla: 'pausa' | Fin): DatosMenu {
    const { jugador, descubiertos } = this.#escena!.sim.estado;
    switch (pantalla) {
      case 'pausa':
        return {
          titulo: 'Pausa',
          clase: 'pausa',
          opciones: [
            { texto: 'Continuar', nota: 'Esc', accion: () => this.#ir('juego') },
            { texto: 'Reiniciar nivel', accion: this.#reiniciar },
            { texto: 'Opciones', accion: () => this.#enSuLugar(this.#datosOpciones(), 'Opciones') },
            { texto: 'Salir al mapa', accion: () => this.#confirmarSalida() },
          ],
        };
      case 'gameOver':
        return {
          titulo: 'GAME OVER',
          clase: 'game-over',
          lineas: ['No quedan vidas'],
          opciones: [{ texto: 'Reintentar', accion: this.#reiniciar }, { texto: 'Salir al mapa', accion: () => this.#salir() }],
        };
      case 'nivelCompleto': {
        const { secretos, lineas } = this.#acciones.final();
        return {
          titulo: '¡Nivel completo!',
          clase: 'completo',
          lineas: [
            `Dinero: ${textoDinero(jugador.dinero)}`,
            `Bloques descubiertos: ${descubiertos.length}`,
            ...(secretos.total ? [`Secretos encontrados: ${secretos.encontrados} de ${secretos.total}`] : []),
            ...lineas,
          ],
          opciones: [{ texto: 'Salir al mapa', accion: () => this.#salir() }, { texto: 'Jugar otra vez', accion: this.#reiniciar }],
        };
      }
    }
  }
}
