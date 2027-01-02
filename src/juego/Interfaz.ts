// Une el HUD, los menús, el mapa y sus teclas con la escena del nivel (plan, T4.3 a T4.5).
import { pasosMuerto } from '../nucleo/sim/danio.ts';
import type { Fin } from '../nucleo/sim/estado.ts';
import { MUERTE_SALTABLE_MS, PASO_MS, pasos, PISTA } from '../nucleo/constantes.ts';
import { hayMecha } from '../nucleo/sim/proyectiles.ts';
import { sierraActiva } from '../nucleo/sim/recoger.ts';
import { Cambios, enApuros, sonidosDe, volumenApuros } from '../sonido/eventos.ts';
import { esArreglo, type ItemId } from '../nucleo/items.ts';
import type { Reproductor } from '../sonido/Reproductor.ts';
import { escalaInterfaz, MUERTE } from './ajustes.ts';
import { ayudaTecla, botonSuelto, elemento, marcarSilencio } from './dom.ts';
import { iconoMenu } from './iconosMenu.ts';
import { CapaAvisos } from './CapaAvisos.ts';
import { CapaBotin } from './CapaBotin.ts';
import { CapaCartel } from './CapaCartel.ts';
import { CapaHallazgo } from './CapaHallazgo.ts';
import { CapaMensajes } from './CapaMensajes.ts';
import { conDedo } from './dedo.ts';
import type { EscenaNivel, Fotograma } from './EscenaNivel.ts';
import type { DatosFinal } from './final.ts';
import { animo, ofreceGrua } from './frases.ts';
import { FinalNivel } from './FinalNivel.ts';
import { ViajeMeta } from './ViajeMeta.ts';
import { Hud } from './Hud.ts';
import { Mandos } from './Mandos.ts';
import { Mapa } from './Mapa.ts';
import { PanelJefe } from './PanelJefe.ts';
import type { Rect } from './guia.ts';
import { Menu, type DatosMenu, type Opcion } from './Menu.ts';
import type { Opciones } from './Opciones.ts';
import { botinDe, textoDelRobo } from './robo.ts';
import { GAME_OVER, menuAbandonar, menuGameOver, menuGrua, menuTerminar, pantallaSegun, siguientePantalla, type Aviso, type Pantalla } from './pantallas.ts';
import { mecanicoDice } from './retrato.ts';
import { resumenHud } from './resumenHud.ts';
import type { Teclas } from './teclas.ts';

/** Lo que ocupa el rótulo del final a lo ancho del área de juego. Su camino sobresale de la ventana. */
const PARTE_ROTULO = 0.62;
/** El minimapa, con el dedo, respecto al tamaño de los demás marcadores: de pie taparía un cuarto del juego, y tumbado no cabría. */
const MINIMAPA_CON_DEDO = 0.72;

/** Lo que se juega quien deja un nivel a medias o pierde (etapa 2, 3.7). */
export interface Riesgo {
  /** Una vida menos en la partida, por reiniciar o salir a medias. Sin ella no cuesta ninguna: ha vuelto con un permiso (3.8). */
  readonly perderVida?: () => void;
  /** Lo que cobraría la grúa. */
  readonly cobra: number;
  /** Paga la grúa. */
  readonly llamarGrua: () => void;
  /** Borra la partida y vuelve a la portada. */
  readonly terminar: () => void;
}

/** Lo que no depende del nivel, sino de la partida: lo resuelve `Director`. */
export interface AccionesNivel {
  /** Cómo se llama salir cuando no se va al mapa: en una prueba desde el editor o en un nivel propio. Se sale sin confirmar, porque no se pierde nada. */
  readonly salida?: string | undefined;
  /** Al completarlo se puede jugar otra vez y, en un nivel propio, editarlo. */
  readonly editar?: (() => void) | undefined;
  readonly salirAlMapa: () => void;
  readonly volverAlMenu: () => void;
  /** Qué se pierde si se sale sin terminar. Vacío si nada: entonces se sale sin preguntar. */
  readonly avisoSalida: () => string;
  /** `null`, o sin ella, no cuesta nada: practicando, en un nivel propio o en una prueba. */
  readonly riesgo?: () => Riesgo | null;
  /** Lo que se enseña al completar el nivel. */
  readonly final: () => DatosFinal;
}

export class Interfaz {
  readonly #teclas: Teclas;
  readonly #hud: Hud;
  readonly #menu: Menu;
  readonly #mandos: Mandos;
  readonly #avisos: CapaAvisos;
  readonly #botin: CapaBotin;
  readonly #mensajes = new CapaMensajes();
  readonly #viaje: ViajeMeta;
  /** El nivel se ha completado, y la fanfarria espera a que se vea el final. */
  #celebra = false;
  readonly #final: FinalNivel;
  /** Con lo que animó el mecánico la última vez. */
  #dicho = '';
  readonly #hallazgo = new CapaHallazgo();
  readonly #cartel = new CapaCartel();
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
  /** Tamaño de los marcadores respecto al normal. */
  #escala = 1;
  /** El minimapa, respecto a los demás marcadores. */
  #minimapa = 1;
  /** Donde se ve el mapa abierto. */
  readonly #velo = elemento('div', 'velo');
  #mapa: Mapa | null = null;
  #pantalla: Pantalla = 'juego';
  /** Cómo volver al menú de pausa desde lo que se ve en su lugar. `null` si se ve él. */
  #atras: (() => void) | null = null;
  readonly #acciones: AccionesNivel;
  readonly #opciones: Opciones;
  #escena: EscenaNivel | null = null;
  /** Ms que lleva a un golpe de perder la vida. */
  #apuros = 0;
  /** Ha pagado una vida por dejar el nivel a medias, y se está viendo cómo la pierde. Cuando iba a reaparecer, el nivel empieza de cero o se sale. */
  #rendido: 'reiniciar' | 'salir' | null = null;

  constructor(contenedor: HTMLElement, teclas: Teclas, sonido: Reproductor, opciones: Opciones, acciones: AccionesNivel) {
    this.#opciones = opciones;
    this.#acciones = acciones;
    this.#capa.hidden = true;
    this.#teclas = teclas;
    this.#sonido = sonido;
    contenedor.append(this.#capa);
    this.#mandos = new Mandos(teclas);
    this.#capa.append(this.#mandos.raiz); // debajo de todo lo que se pulsa
    this.#hud = new Hud(this.#capa, (i) => teclas.toque(`Digit${i + 1}`));
    const accesos = elemento('div', 'accesos');
    const pausa = this.#boton('', 'pausa', 'cuadrado');
    pausa.append(iconoMenu('pausa'), ayudaTecla('Esc'));
    pausa.title = 'Pausa';
    this.#botonSonido = this.#boton('♪', 'silencio', 'sonido solo-ayuda', 'N');
    // Con el ratón, el mapa se abre pulsando el pequeño.
    accesos.append(this.#boton('Mapa', 'mapa', 'solo-ayuda', 'M'), this.#botonSonido, pausa);
    this.mostrarSilencio();
    this.#velo.hidden = true;
    this.#avisos = new CapaAvisos((item) => this.#hud.destino(item), (item) => this.#hud.iluminar(item));
    this.#botin = new CapaBotin((item) => this.#hud.destino(item as ItemId), (item) => this.#hud.perder(item as ItemId));
    this.#saltar.classList.add('solo-ayuda');
    this.#saltar.append(ayudaTecla('Espacio'), ' seguir');
    this.#final = new FinalNivel((que) => this.#sonido.sonar(que, { deMenu: true }));
    this.#capa.append(accesos, this.#avisos.raiz, this.#mensajes.raiz, this.#botin.raiz, this.#saltar, this.#velo);
    this.#viaje = new ViajeMeta(sonido, () => opciones.sacude);
    this.#capa.prepend(this.#viaje.raiz, this.#jefe.raiz, this.#cartel.raiz, this.#hallazgo.raiz); // su resplandor no tiñe los marcadores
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
    this.#escala = escalaInterfaz(ancho);
    this.#minimapa = conDedo() ? MINIMAPA_CON_DEDO : 1;
    this.#final.encuadrar(ancho * PARTE_ROTULO);
  }

  /** Punto del nivel, en casillas, a px de la página respecto al contenedor. */
  #enPagina(escena: EscenaNivel, { x, y }: { readonly x: number; readonly y: number }): { x: number; y: number } {
    const p = escena.enPagina(x, y);
    return { x: p.x + this.#esquina.x, y: p.y + this.#esquina.y };
  }

  /** Hay un nivel empezado y sin terminar. */
  get aMedias(): boolean {
    return this.#escena !== null && this.#escena.sim.estado.fin === null;
  }

  /** La simulación no avanza. */
  get enPausa(): boolean {
    return this.#pantalla !== 'juego';
  }

  /** Tras cada fotograma, también en pausa. */
  mostrar(escena: EscenaNivel, { eventos: ocurrido, delta }: Fotograma): void {
    this.#escena = escena;
    this.#capa.hidden = false;
    const alReaparecer = ocurrido.some((e) => e.tipo === 'reaparicion') ? this.#rendido : null;
    const deCero = alReaparecer === 'reiniciar';
    if (deCero) escena.empezar(true);
    // Todo está negro, y la transición lo detiene antes de que vuelva a verse.
    if (alReaparecer === 'salir') this.#salir(this.#acciones.salirAlMapa);
    const eventos = alReaparecer ? [] : ocurrido;
    const { estado } = escena.sim;
    if (eventos.some((e) => e.tipo === 'nivelCompleto')) {
      this.#celebra = true;
      this.#viaje.empezar(escena);
    }
    this.#viaje.avanzar(delta);
    this.#capa.classList.toggle('en-viaje', this.#viaje.enMarcha);
    if (this.#celebra && !this.#viaje.enMarcha) {
      this.#celebra = false;
      this.#sonido.sonar('nivelCompleto');
    }
    this.#ir(pantallaSegun(this.#pantalla, this.#viaje.enMarcha ? null : estado.fin));
    for (const orden of this.#teclas.leerOrdenes()) this.#avisar(orden);
    this.#apuros = enApuros(estado) ? this.#apuros + delta : 0;
    this.#sonar(escena, eventos, this.#sim !== escena.sim);
    if (deCero) this.#sonido.sonar('reaparecer');
    if (alReaparecer || this.#sim !== escena.sim) this.#rendido = null;
    if (this.#sim !== escena.sim || estado.fin) {
      this.#avisos.limpiar();
      this.#mensajes.limpiar();
      this.#botin.limpiar();
      this.#cartel.limpiar();
      this.#hallazgo.limpiar();
    }
    if (this.#sim !== escena.sim) this.#jefe.limpiar();
    if (this.#sim !== escena.sim) this.#hud.olvidar();
    this.#sim = escena.sim;
    this.#hud.mostrar(estado);
    this.#saltar.hidden = estado.fin !== null || (pasosMuerto(estado) ?? 0) < pasos(MUERTE_SALTABLE_MS);
    const recarga = Math.max(0, estado.escudoListoEn - estado.paso) * PASO_MS;
    this.#hud.recargar(recarga);
    this.#mandos.mostrar(resumenHud(estado), !this.#saltar.hidden, recarga);
    for (const e of estado.fin ? [] : eventos) {
      const botin = e.tipo === 'robado' ? botinDe(e) : null;
      if (botin?.length) this.#botin.robado(botin);
      this.#mensajes.ocurre(e, botin ? textoDelRobo(botin.length) : 0);
      if (e.tipo === 'escudoBloqueado') this.#hud.bloqueado();
      if (e.tipo === 'noCabe' && !esArreglo(e.item)) this.#hud.advertir(e.item);
      if (e.tipo === 'secretoEncontrado') this.#hallazgo.encontrado();
      if (e.tipo === 'itemRecogido') this.#avisos.recogido(e.item, this.#enPagina(escena, { x: e.x / PISTA, y: e.y / PISTA }), e.cantidad);
    }
    const carro = this.#enPagina(escena, escena.centroCarro);
    this.#avisos.pintar(delta, carro, escena.ladoEnPagina, this.#escala);
    this.#mensajes.pintar(delta, carro, escena.ladoEnPagina, this.#avisos.ocupa);
    this.#botin.pintar(delta, escena.bocaLadron && this.#enPagina(escena, escena.bocaLadron), escena.ladoEnPagina, this.#escala);
    this.#final.avanzar(performance.now());
    if (this.#cartel.pintar(delta, escena, { area: this.#area, estorbos: () => this.#marcadores(), anuncio: this.#hallazgo.ocupado })) {
      escena.saludar(estado.actual);
      this.#sonido.sonar('cartel');
    }
    this.#hallazgo.pintar(delta);
    this.#jefe.mostrar(
      estado,
      eventos,
      delta === 0,
      {
        area: this.#area,
        jefes: new Map(estado.jefes.map((j) => [j.casa, this.#enPagina(escena, { x: (j.x + j.w / 2) / PISTA, y: (j.y + j.h / 2) / PISTA })])),
        medio: escena.ladoEnPagina * 0.2,
        escala: this.#escala,
      },
      () => this.#marcadores(),
    );
    this.#mapa ??= this.#crearMapa(escena);
    this.#mapa.mostrar(estado, escena.centroCarro, escena.ultimaMuerte, this.#escala * this.#minimapa);
    if (this.#pantalla === 'mapa') {
      this.#mapa.mostrarAbierto(estado, escena.centroCarro, escena.ultimaMuerte, this.#capa.clientWidth, this.#capa.clientHeight);
    }
  }

  /** Se sale del nivel: no queda nada de él. */
  cerrar(): void {
    this.#sonido.callarJuego();
    this.#mandos.soltar();
    this.#escena = null;
    this.#sim = null;
    this.#rendido = null;
    this.#atras = null;
    this.#pantalla = 'juego';
    this.#menu.cerrar();
    this.#final.cerrar();
    this.#viaje.cerrar();
    this.#celebra = false;
    this.#capa.classList.remove('en-viaje');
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
  #sonar({ sim, hueco, enRampa, centroCarro, sonidos }: EscenaNivel, eventos: Fotograma['eventos'], otraPartida: boolean): void {
    if (otraPartida) {
      this.#cambios.olvidar();
      this.#sonido.callarJuego();
    }
    const parado = this.#pantalla === 'pausa' || this.#pantalla === 'mapa';
    for (const { sonido, ...como } of parado ? [] : sonidosDe(eventos, { cae: hueco, carro: centroCarro }, MUERTE.estallaMs)) this.#sonido.sonar(sonido, como);
    if (!parado) for (const sonido of sonidos) this.#sonido.sonar(sonido);
    for (const sonido of this.#cambios.leer(sim.estado)) this.#sonido.sonar(sonido);
    this.#sonido.mantener('sierra', !this.enPausa && sierraActiva(sim.estado));
    this.#sonido.mantener('galones', !this.enPausa && enRampa);
    this.#sonido.mantener('mecha', !this.enPausa && hayMecha(sim.estado));
    this.#sonido.mantener('pocaEnergia', !this.enPausa && enApuros(sim.estado), volumenApuros(this.#apuros));
  }

  mostrarSilencio(): void {
    marcarSilencio(this.#botonSonido, this.#sonido.opciones.silencio);
  }

  #crearMapa(escena: EscenaNivel): Mapa {
    const mapa = new Mapa(escena.nivel);
    mapa.minimapa.addEventListener('click', () => this.#avisar('mapa'));
    this.#avisos.raiz.before(mapa.minimapa);
    const cerrar = this.#boton('Cerrar', 'mapa', 'cerrar', 'M');
    mapa.abierto.append(cerrar);
    this.#velo.replaceChildren(mapa.abierto);
    return mapa;
  }

  #boton(texto: string, aviso: Aviso, clase = '', tecla = ''): HTMLButtonElement {
    return botonSuelto(texto, () => this.#avisar(aviso), { clase, tecla });
  }

  #avisar(aviso: Aviso): void {
    if (aviso === 'silencio') {
      this.#sonido.alternarSilencio();
      this.mostrarSilencio();
      this.#menu.refrescar();
      return;
    }
    if (this.#viaje.enMarcha) return;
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

  /** Cambia el menú que se ve, que es el de pausa si no se dice otro, por otro del que se vuelve a la opción `elegida`. */
  #enSuLugar(datos: DatosMenu, elegida: string, antes: () => DatosMenu = () => this.#datosMenu('pausa')): void {
    this.#menu.abrir(datos);
    this.#atras = () => {
      this.#atras = null;
      this.#menu.abrir({ ...antes(), elegida });
    };
  }

  #abrirOpciones(): void {
    this.#opciones.abrir(this.#menu, (atras) => (this.#atras = atras), () => {
      this.#atras = null;
      this.#menu.abrir({ ...this.#datosMenu('pausa'), elegida: 'Opciones' });
    });
  }

  #confirmarSalida(): void {
    const perderVida = this.#acciones.riesgo?.()?.perderVida;
    if (perderVida) return this.#confirmarAbandono('salir', perderVida);
    const aviso = this.#acciones.avisoSalida();
    if (!aviso) return this.#salir(this.#acciones.salirAlMapa);
    this.#enSuLugar(
      {
        titulo: '¿Salir al mapa?',
        clase: 'confirmar',
        lineas: [aviso],
        opciones: [{ texto: 'Seguir jugando', icono: 'jugar', tecla: 'Esc', vuelve: true, accion: () => this.#atras!() }, { texto: 'Salir al mapa', icono: 'mapa', tono: 'peligro', accion: () => this.#salir(this.#acciones.salirAlMapa) }],
      },
      'Salir al mapa',
    );
  }

  /** El menú se quita ya; la escena sigue quieta hasta que la transición la tape. */
  #salir(adonde: () => void): void {
    this.#menu.cerrar();
    adonde();
  }

  #reiniciar = (): void => {
    this.#escena?.empezar();
    this.#ir('juego');
  };

  #confirmarReinicio(): void {
    const perderVida = this.#acciones.riesgo?.()?.perderVida;
    if (perderVida) this.#confirmarAbandono('reiniciar', perderVida);
    else this.#reiniciar();
  }

  /** Dejarlo a medias cuesta una vida. Con la última, es un GAME OVER. */
  #confirmarAbandono(que: 'reiniciar' | 'salir', perderVida: () => void): void {
    const { sim } = this.#escena!;
    const { vidas } = sim.estado.jugador;
    const dejar = (): void => {
      if (vidas) perderVida();
      // Se ve cómo la pierde. Después, `mostrar` hace lo que se ha pedido, o llega el GAME OVER.
      this.#rendido = que;
      this.#ir('juego');
      sim.rendirse();
    };
    this.#enSuLugar(menuAbandonar(que, vidas, { seguir: () => this.#atras!(), dejar }), que === 'reiniciar' ? 'Reiniciar nivel' : 'Salir al mapa');
  }

  /** El GAME OVER de la partida, con el mecánico y su grúa. */
  #menuGrua({ cobra, llamarGrua, terminar }: Riesgo): DatosMenu {
    this.#dicho = ofreceGrua(cobra, Math.random(), this.#dicho);
    const llamar = (): void => {
      llamarGrua();
      this.#salir(this.#acciones.salirAlMapa);
    };
    const confirmar = (): void => this.#enSuLugar(menuTerminar({ volver: () => this.#atras!(), terminar: () => this.#salir(terminar) }), 'Terminar la partida', () => menu);
    const menu = menuGrua(cobra, { llamar, terminar: confirmar }, mecanicoDice(this.#dicho));
    return menu;
  }

  #datosMenu(pantalla: 'pausa' | Fin): DatosMenu {
    switch (pantalla) {
      case 'pausa': {
        const ultima = this.#escena!.sim.estado.jugador.vidas === 0 && this.#acciones.riesgo?.()?.perderVida && { nota: GAME_OVER };
        return {
          titulo: 'Pausa',
          clase: 'pausa',
          opciones: [
            { texto: 'Seguir', icono: 'jugar', tono: 'principal', tecla: 'Esc', accion: () => this.#ir('juego') },
            { texto: 'Reiniciar nivel', icono: 'reiniciar', ...ultima, accion: () => this.#confirmarReinicio() },
            { texto: 'Opciones', icono: 'opciones', accion: () => this.#abrirOpciones() },
            this.#acciones.salida ? { texto: this.#acciones.salida, icono: 'volver', accion: () => this.#salir(this.#acciones.salirAlMapa) } : { texto: 'Salir al mapa', icono: 'mapa', ...ultima, accion: () => this.#confirmarSalida() },
          ],
        };
      }
      case 'gameOver': {
        const riesgo = this.#acciones.riesgo?.();
        if (riesgo) return this.#menuGrua(riesgo);
        // Con un jefe despierto, es él quien le ha ganado.
        this.#dicho = animo(this.#escena!.sim.estado.jefes.some((j) => j.vivo && j.modo !== 'dormido'), Math.random(), this.#dicho);
        return menuGameOver({ reintentar: this.#reiniciar, volverAlMenu: () => this.#salir(this.#acciones.volverAlMenu) }, this.#acciones.salida, mecanicoDice(this.#dicho));
      }
      case 'nivelCompleto':
        return {
          titulo: '¡Nivel completo!',
          clase: 'final',
          contenido: this.#final.abrir(this.#acciones.final(), this.#area.ancho * PARTE_ROTULO, performance.now()),
          opciones: this.#opcionesFinal(),
        };
    }
  }

  #opcionesFinal(): Opcion[] {
    const { salida, editar, salirAlMapa } = this.#acciones;
    const salir: Opcion = { texto: salida ?? 'Continuar', accion: () => this.#trasElFinal(() => this.#salir(salirAlMapa)) };
    if (!editar) return [salir];
    return [
      { texto: 'Otra vez', accion: () => this.#trasElFinal(() => this.#repetir()) },
      { texto: 'Editar', accion: () => this.#trasElFinal(editar) },
      salir,
    ];
  }

  /** Con el final a medias, lo enseña entero; si no, hace lo que se ha pedido. */
  #trasElFinal(hacer: () => void): void {
    const ahora = performance.now();
    if (this.#final.terminado(ahora)) hacer();
    else this.#final.completar(ahora);
  }

  #repetir(): void {
    this.#final.cerrar();
    this.#viaje.cerrar();
    this.#reiniciar();
  }
}
