// Une el HUD, los menús, el mapa y sus teclas con la escena del nivel (plan, T4.3 a T4.5).
import { pasosMuerto } from '../nucleo/sim/danio.ts';
import type { Fin } from '../nucleo/sim/estado.ts';
import { recuentoSecretos } from '../nucleo/sim/secretos.ts';
import { MUERTE_SALTABLE_MS, pasos, PISTA } from '../nucleo/constantes.ts';
import { hayMecha } from '../nucleo/sim/proyectiles.ts';
import { sierraActiva } from '../nucleo/sim/recoger.ts';
import { Cambios, sonidosDe } from '../sonido/eventos.ts';
import type { Reproductor } from '../sonido/Reproductor.ts';
import { MARCO_PARA_MARCADORES, MUERTE } from './ajustes.ts';
import { elemento } from './dom.ts';
import { CapaAvisos } from './CapaAvisos.ts';
import { CapaHallazgo } from './CapaHallazgo.ts';
import type { EscenaNivel, Fotograma } from './EscenaNivel.ts';
import { Hud } from './Hud.ts';
import './interfaz.css';
import { Mapa } from './Mapa.ts';
import { PanelJefe } from './PanelJefe.ts';
import type { Rect } from './guia.ts';
import { Menu, type DatosMenu, type Opcion } from './Menu.ts';
import { pantallaSegun, siguientePantalla, type Aviso, type Pantalla } from './pantallas.ts';
import { textoDinero } from './resumenHud.ts';
import type { Teclas } from './teclas.ts';

// El overworld (T6.1) y el menú principal (T6.2) aún no existen.
const AUN_NO = 'más adelante';
const SALIR_AL_MAPA: Opcion = { texto: 'Salir al mapa', nota: AUN_NO };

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
  /** En la pausa, se ven las opciones en vez de su menú. */
  #enOpciones = false;
  #escena: EscenaNivel | null = null;

  constructor(contenedor: HTMLElement, teclas: Teclas, sonido: Reproductor) {
    this.#teclas = teclas;
    this.#sonido = sonido;
    contenedor.append(this.#capa);
    this.#hud = new Hud(this.#capa);
    const accesos = elemento('div', 'accesos');
    accesos.append(this.#boton('Mapa · M', 'mapa'), this.#boton('Pausa · Esc', 'pausa'));
    this.#botonSonido = this.#boton('♪ N', 'silencio');
    this.#botonSonido.classList.add('sonido');
    accesos.append(this.#botonSonido);
    this.#mostrarSilencio();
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

  /**
   * Dónde está el área de juego dentro del contenedor, en px de la página. Si el marco de los lados es ancho, los
   * marcadores van en él (5.10). La hoja de estilo coloca todo a partir de estos datos.
   */
  encuadrar({ x, y, ancho, alto }: { x: number; y: number; ancho: number; alto: number }): void {
    this.#esquina = { x, y };
    this.#area = { x, y, ancho, alto };
    for (const [nombre, v] of Object.entries({ x, y, ancho, alto })) this.#capa.parentElement!.style.setProperty(`--area-${nombre}`, `${v}px`);
    this.#capa.classList.toggle('con-marco', x >= MARCO_PARA_MARCADORES);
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

  #mostrarSilencio(): void {
    const { silencio } = this.#sonido.opciones;
    this.#botonSonido.classList.toggle('callado', silencio);
    this.#botonSonido.title = silencio ? 'Activar el sonido (N)' : 'Silenciar (N)';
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

  /** Botón que hace lo mismo que una tecla. No coge el foco: Espacio seguiría pulsándolo durante el juego. */
  #boton(texto: string, aviso: Aviso): HTMLButtonElement {
    const boton = elemento('button', '', texto);
    boton.type = 'button';
    boton.tabIndex = -1;
    boton.addEventListener('pointerdown', (e) => e.preventDefault());
    boton.addEventListener('mousedown', (e) => e.preventDefault());
    boton.addEventListener('click', () => this.#avisar(aviso));
    return boton;
  }

  #avisar(aviso: Aviso): void {
    if (aviso === 'silencio') {
      this.#sonido.alternarSilencio();
      this.#mostrarSilencio();
      this.#menu.refrescar();
      return;
    }
    if (aviso === 'pausa' && this.#enOpciones) return this.#verOpciones(false);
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
    this.#enOpciones = false;
    this.#velo.hidden = pantalla !== 'mapa';
    this.#capa.classList.toggle('con-mapa', pantalla === 'mapa');
    if (pantalla === 'juego' || pantalla === 'mapa') this.#menu.cerrar();
    else this.#menu.abrir(this.#datosMenu(pantalla));
    if (pantalla === 'juego') this.#teclas.leer(); // lo pulsado en el menú no llega al juego; lo que siga pulsado, sí
  }

  #verOpciones(ver: boolean): void {
    this.#enOpciones = ver;
    this.#menu.abrir(ver ? this.#datosOpciones() : { ...this.#datosMenu('pausa'), elegida: 'Opciones' });
  }

  /** Aquí irán también el estilo visual y la sacudida (T6.2). */
  #datosOpciones(): DatosMenu {
    const sonido = this.#sonido;
    const conAviso = (hacer: () => void): void => {
      hacer();
      this.#mostrarSilencio();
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
        { texto: 'Volver', nota: 'Esc', accion: () => this.#verOpciones(false) },
      ],
    };
  }

  #reiniciar = (): void => {
    this.#escena?.empezar();
    this.#ir('juego');
  };

  #datosMenu(pantalla: 'pausa' | Fin): DatosMenu {
    const { nivel, sim } = this.#escena!;
    const { jugador, descubiertos } = sim.estado;
    const secretos = recuentoSecretos(nivel.pistas, sim.estado);
    switch (pantalla) {
      case 'pausa':
        return {
          titulo: 'Pausa',
          clase: 'pausa',
          opciones: [
            { texto: 'Continuar', nota: 'Esc', accion: () => this.#ir('juego') },
            { texto: 'Reiniciar nivel', accion: this.#reiniciar },
            { texto: 'Opciones', accion: () => this.#verOpciones(true) },
            SALIR_AL_MAPA,
          ],
        };
      case 'gameOver':
        return {
          titulo: 'GAME OVER',
          clase: 'game-over',
          lineas: ['No quedan vidas'],
          opciones: [{ texto: 'Reintentar', accion: this.#reiniciar }, { texto: 'Volver al menú', nota: AUN_NO }],
        };
      case 'nivelCompleto':
        return {
          titulo: '¡Nivel completo!',
          clase: 'completo',
          lineas: [
            `Dinero: ${textoDinero(jugador.dinero)}`,
            `Bloques descubiertos: ${descubiertos.length}`,
            ...(secretos.total ? [`Secretos encontrados: ${secretos.encontrados} de ${secretos.total}`] : []),
          ],
          opciones: [{ texto: 'Jugar otra vez', accion: this.#reiniciar }, SALIR_AL_MAPA],
        };
    }
  }
}
