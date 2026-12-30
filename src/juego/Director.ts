// Lleva de una vista a otra (plan, fase 6): la portada, el mapa del mundo y los niveles, con su transición. También anota en la partida
// lo que pasa en ellos; las reglas de qué se conserva están en `nucleo/partida.ts`.
import type * as Phaser from 'phaser';
import portada from '../datos/portada.json';
import { leerNivel, type Nivel } from '../nucleo/nivel.ts';
import { empezarViaje, sePuedeEntrar, type NodoMundo, type Overworld } from '../nucleo/overworld.ts';
import { anotarSecretos, completar, estaCompletado, jugadorDe, partidaNueva, secretosDe, trasGameOver, type Partida } from '../nucleo/partida.ts';
import { jugadorInicial, type Jugador } from '../nucleo/sim/estado.ts';
import { recuentoSecretos } from '../nucleo/sim/secretos.ts';
import type { Reproductor } from '../sonido/Reproductor.ts';
import type { Ayudas } from './desarrollo.ts';
import { AVISO_GUARDADO_MS, PORTADA } from './ajustes.ts';
import { elemento, marcarSilencio } from './dom.ts';
import { EscenaMundo, type NovedadMundo } from './EscenaMundo.ts';
import { EscenaNivel, type Fotograma } from './EscenaNivel.ts';
import { FichaMundo } from './FichaMundo.ts';
import { CLAVE_PARTIDA, CLAVE_PARTIDA_DEV, Guardado } from './guardado.ts';
import type { DatosFinal } from './final.ts';
import { Interfaz } from './Interfaz.ts';
import { MUNDO, MUNDO_DEV, NIVELES } from './niveles.ts';
import { Opciones } from './Opciones.ts';
import { Piloto } from './piloto.ts';
import { Portada, type EstadoPartida } from './Portada.ts';
import type { Teclas } from './teclas.ts';
import { resumenPartida } from './textos.ts';
import { Transicion, type Punto } from './Transicion.ts';

/** Nivel en curso. */
interface EnNivel {
  readonly nivel: Nivel;
  /** Lo que pase en él cuenta para la partida. Si no, es una prueba de desarrollo. */
  readonly cuenta: boolean;
}

export class Director {
  readonly #juego: Phaser.Game;
  readonly #teclas: Teclas;
  readonly #sonido: Reproductor;
  readonly #ayudas: Ayudas | null;
  readonly #interfaz: Interfaz;
  readonly #ficha: FichaMundo;
  readonly #portada: Portada;
  readonly #opciones: Opciones;
  readonly #transicion: Transicion;
  #area = { x: 0, y: 0, ancho: 0, alto: 0 };
  readonly #guardado: Guardado;
  /** Con los nodos de desarrollo solo si la dirección lleva `?dev`. */
  readonly #mundo: Overworld;
  /** La que se está jugando. `null` hasta que se elige en la portada. */
  #actual: Partida | null = null;
  readonly #avisoGuardado = elemento('div', 'panel aviso-guardado');
  /** Niveles que ya estaban completados la última vez que se vio el mapa. */
  #vistos: readonly string[] = [];
  #escena: EscenaMundo | EscenaNivel | null = null;
  /** Quita lo que la vista actual tiene en la página. */
  #cerrarVista: () => void = () => {};
  #enNivel: EnNivel | null = null;

  constructor(juego: Phaser.Game, contenedor: HTMLElement, teclas: Teclas, sonido: Reproductor, ayudas: Ayudas | null, dev: boolean) {
    this.#mundo = dev ? MUNDO_DEV : MUNDO;
    this.#guardado = new Guardado(() => localStorage, this.#mundo, dev ? CLAVE_PARTIDA_DEV : CLAVE_PARTIDA);
    this.#juego = juego;
    this.#teclas = teclas;
    this.#sonido = sonido;
    this.#ayudas = ayudas;
    this.#opciones = new Opciones(sonido);
    this.#opciones.alCambiarSonido = () => this.#mostrarSilencio();
    this.#interfaz = new Interfaz(contenedor, teclas, sonido, this.#opciones, {
      salirAlMapa: () => void this.#salirAlMapa(),
      volverAlMenu: () => void this.#irAPortada(),
      avisoSalida: () => this.#avisoSalida(),
      avisoGameOver: () => this.#avisoGameOver(),
      final: () => this.#final(),
    });
    this.#ficha = new FichaMundo(this.#mundo, NIVELES, {
      pulsarNodo: (nodo) => this.#pulsarNodo(nodo),
      entrar: () => this.#intentarEntrar(),
      explorar: () => this.#explorar(),
      salir: () => void this.#irAPortada(),
      silenciar: () => this.#silenciar(),
    });
    this.#portada = new Portada(sonido, this.#opciones, () => this.#estadoPartida(), dev, {
      jugar: () => {
        if (this.#transicion.enMarcha) return; // no se borra una partida sin llegar a empezar la otra
        this.#partida = partidaNueva(this.#mundo.inicio);
        void this.#irAlMapa();
      },
      continuar: () => void this.#irAlMapa(),
      silenciar: () => this.#silenciar(),
      editor: () => {
        if (!this.#transicion.enMarcha) location.assign('editor.html');
      },
    });
    this.#avisoGuardado.hidden = true;
    this.#avisoGuardado.setAttribute('role', 'status');
    contenedor.append(this.#ficha.raiz, this.#portada.raiz, this.#avisoGuardado);
    this.#transicion = new Transicion(contenedor);
    // Conduciendo con WASD, cambiar de item con Control puede acabar en Control + W, que el juego no puede impedir.
    window.addEventListener('beforeunload', (e) => {
      if (this.#enNivel?.cuenta && this.#interfaz.aMedias) e.preventDefault();
    });
  }

  /** Al salir de una prueba de desarrollo al mapa no se ha elegido ninguna: vale la guardada o, sin ella, una nueva. */
  get #partida(): Partida {
    if (!this.#actual) {
      const lectura = this.#guardado.leer();
      this.#actual = lectura.estado === 'valida' ? lectura.partida : partidaNueva(this.#mundo.inicio);
    }
    return this.#actual;
  }

  /** Cada cambio se guarda en el momento: no hay que acordarse de hacerlo ni se pierde al cerrar la pestaña. */
  set #partida(partida: Partida) {
    if (partida === this.#actual) return;
    const yaFallaba = this.#guardado.falla;
    const masNiveles = partida.completados.length > (this.#actual?.completados.length ?? 0);
    this.#actual = partida;
    // Si no se puede, se dice una vez, y de nuevo cuando lo que se perdería es un nivel.
    if (!this.#guardado.guardar(partida) && (!yaFallaba || masNiveles)) this.#avisarFallo();
  }

  /** Discreto y pasajero: el juego sigue igual. */
  #avisarFallo(): void {
    this.#avisoGuardado.hidden = false;
    this.#avisoGuardado.textContent = 'No se puede guardar: el progreso se perderá al cerrar';
    const animacion = this.#avisoGuardado.animate([{ opacity: 0 }, { opacity: 1, offset: 0.05 }, { opacity: 1, offset: 0.93 }, { opacity: 0 }], AVISO_GUARDADO_MS);
    animacion.onfinish = () => (this.#avisoGuardado.hidden = true);
  }

  /** Se mira en el almacén cada vez: otra pestaña puede haber avanzado. */
  #estadoPartida(): EstadoPartida {
    const lectura = this.#guardado.leer();
    this.#actual = null;
    if (lectura.estado === 'valida') return { resumen: resumenPartida(lectura.partida, this.#mundo) };
    return { resumen: null, ...(lectura.estado === 'ilegible' && { nota: 'no se puede leer' }) };
  }

  /** Dónde está el área de juego dentro del contenedor, en px de la página. */
  encuadrar(area: { x: number; y: number; ancho: number; alto: number }): void {
    this.#area = area;
    this.#interfaz.encuadrar(area);
    this.#portada.encuadrar(area.ancho);
  }

  async empezar(): Promise<void> {
    if (this.#ayudas?.directo) await this.#abrirNivel(this.#ayudas.directo.nivel, this.#ayudas.directo.jugador, false);
    else await this.#abrirPortada();
  }

  // ---------- Portada ----------

  /** Detrás, un nivel que se juega solo hasta EUREKA, y vuelta a empezar. */
  async #abrirPortada(): Promise<Punto> {
    const nivel = leerNivel(portada);
    const piloto = new Piloto(nivel);
    /** Ms desde que llegó a la meta. */
    let fin: number | null = null;
    await this.#poner('nivel', () => this.#portada.cerrar(), (lista) => new EscenaNivel({
      nivel,
      jugador: jugadorInicial,
      leerEntrada: () => piloto.leer((this.#escena as EscenaNivel).sim.estado),
      enPausa: () => this.#transicion.cerrando,
      sacude: () => false,
      encuadre: PORTADA.encuadre,
      alDibujar: (e, { eventos, delta }) => {
        lista();
        this.#atenderPortada();
        if (eventos.some((x) => x.tipo === 'nivelCompleto')) {
          fin = 0;
          e.cameras.main.fadeOut(PORTADA.fundidoMs, 6, 10, 9);
        } else if (fin !== null && (fin += delta) > PORTADA.fundidoMs + PORTADA.esperaMs) {
          fin = null;
          e.empezar();
          e.cameras.main.fadeIn(PORTADA.fundidoMs, 6, 10, 9);
        }
      },
    }));
    this.#mostrarSilencio();
    this.#portada.abrir();
    return this.#centro();
  }

  #atenderPortada(): void {
    this.#teclas.leer(); // lo que se pulsa en el menú no debe llegar al mapa
    for (const orden of this.#teclas.leerOrdenes()) {
      if (this.#transicion.enMarcha) continue;
      if (orden === 'silencio') this.#silenciar();
      if (orden === 'pausa') this.#portada.atras();
    }
  }

  async #irAPortada(): Promise<void> {
    if (this.#transicion.enMarcha) return;
    this.#sonido.callarJuego();
    this.#sonido.sonar('salirNivel', { deMenu: true });
    await this.#transicion.pasar(this.#centro(), () => this.#abrirPortada());
  }

  async #irAlMapa(): Promise<void> {
    if (this.#transicion.enMarcha) return;
    this.#portada.despedir();
    this.#vistos = this.#partida.completados;
    this.#sonido.sonar('entrarNivel', { deMenu: true });
    await this.#transicion.pasar(this.#centro(), () => this.#abrirMundo());
  }

  // ---------- Mapa del mundo ----------

  async #abrirMundo(): Promise<Punto> {
    const vistos = this.#vistos;
    const { completados, nodo } = this.#partida;
    this.#vistos = completados;
    const viaje = empezarViaje(this.#mundo, nodo, completados);
    const escena = await this.#poner('mundo', () => this.#ficha.cerrar(), (lista) => new EscenaMundo({
      mundo: this.#mundo, viaje, completados, vistos,
      leerLado: () => this.#teclas.leer().mira,
      leerPaneo: () => this.#teclas.leer(),
      enPausa: () => this.#transicion.enMarcha,
      alDibujar: (e, novedades) => {
        lista();
        this.#alDibujarMundo(e, novedades);
      },
    }));
    this.#mostrarSilencio();
    return this.#enContenedor(escena.carroEnPagina);
  }

  #alDibujarMundo(escena: EscenaMundo, novedades: readonly NovedadMundo[]): void {
    this.#ficha.raiz.hidden = false;
    const ordenes = this.#teclas.leerOrdenes();
    if (this.#transicion.enMarcha) this.#teclas.leer(); // lo pulsado mientras tanto no cuenta
    for (const n of novedades) {
      if (n.tipo === 'parte') this.#sonido.sonar('viajar', { deMenu: true });
      if (n.tipo === 'caminoAbierto') this.#sonido.sonar('caminoAbierto', { deMenu: true });
      if (n.tipo === 'llega' && !n.sigue) {
        this.#sonido.sonar('nodo', { deMenu: true });
        this.#partida = { ...this.#partida, nodo: n.nodo };
      }
    }
    this.#ficha.mostrar(escena, this.#partida);
    for (const n of novedades) if (n.tipo === 'cerrado') this.#negarCamino(n.tras);
    if (this.#transicion.enMarcha) return;
    for (const orden of ordenes) {
      if (orden === 'silencio') this.#silenciar();
      if (orden === 'mapa' || (escena.explorando && orden !== 'silencio')) this.#explorar();
      else if (orden === 'aceptar') this.#intentarEntrar();
      else if (orden === 'pausa') void this.#irAPortada();
    }
  }

  /** Separa la vista del carro o, si ya lo está, la devuelve. */
  #explorar(): void {
    const escena = this.#escena;
    if (!(escena instanceof EscenaMundo) || this.#transicion.enMarcha) return;
    this.#sonido.sonar(escena.explorando ? 'cerrar' : 'abrir', { deMenu: true });
    if (escena.explorando) escena.volver();
    else escena.explorar();
  }

  #negar(motivo: string): void {
    this.#sonido.sonar('vacio', { deMenu: true });
    this.#ficha.negar(motivo);
  }

  #negarCamino(tras: string): void {
    this.#negar(`Camino cerrado: completa ${this.#mundo.nodos.find((n) => n.nivel === tras)!.nombre}`);
  }

  #pulsarNodo(nodo: NodoMundo): void {
    if (!(this.#escena instanceof EscenaMundo) || this.#transicion.enMarcha) return;
    if (this.#escena.parada === nodo) return this.#intentarEntrar();
    if (!this.#escena.irA(nodo)) this.#negar(`${nodo.nombre}: camino cerrado`);
  }

  #intentarEntrar(): void {
    const escena = this.#escena;
    if (!(escena instanceof EscenaMundo) || this.#transicion.enMarcha || !escena.parada) return;
    const nodo = escena.parada;
    if (sePuedeEntrar(this.#mundo, nodo, this.#partida.completados)) void this.#entrar(nodo, escena);
    else this.#negar(nodo.proximamente ? 'Este nivel aún no está listo' : 'Ya lo has completado');
  }

  async #entrar(nodo: NodoMundo, escena: EscenaMundo): Promise<void> {
    this.#sonido.sonar('entrarNivel', { deMenu: true });
    const nivel = NIVELES.get(nodo.nivel!)!;
    await this.#transicion.pasar(this.#enContenedor(escena.carroEnPagina), () => this.#abrirNivel(nivel, () => jugadorDe(this.#partida), true), nodo.nombre);
  }

  // ---------- Niveles ----------

  async #abrirNivel(nivel: Nivel, jugador: () => Jugador, cuenta: boolean): Promise<Punto> {
    this.#enNivel = { nivel, cuenta };
    const cerrar = (): void => {
      this.#interfaz.cerrar();
      this.#ayudas?.alCerrar();
    };
    const escena = await this.#poner('nivel', cerrar, (lista) => new EscenaNivel({
      nivel,
      sacude: () => this.#opciones.sacude,
      jugador: () => this.#ayudas?.ajustar(jugador()) ?? jugador(),
      leerEntrada: () => this.#teclas.leer(),
      enPausa: () => this.#transicion.cerrando || this.#interfaz.enPausa,
      alDibujar: (e, fotograma) => {
        lista();
        this.#alDibujarNivel(e, fotograma);
      },
    }));
    this.#teclas.leer(); // lo pulsado durante la transición no llega al juego
    this.#teclas.leerOrdenes();
    return this.#centroCarro(escena);
  }

  #alDibujarNivel(escena: EscenaNivel, fotograma: Fotograma): void {
    if (this.#enNivel?.cuenta) this.#anotar(this.#enNivel, escena, fotograma);
    this.#interfaz.mostrar(escena, fotograma);
    this.#ayudas?.alDibujar(escena);
  }

  /** Lo que pasa en el nivel y se conserva. */
  #anotar(en: EnNivel, { sim: { estado } }: EscenaNivel, { eventos }: Fotograma): void {
    for (const { tipo } of eventos) {
      if (tipo === 'secretoEncontrado') this.#partida = anotarSecretos(this.#partida, en.nivel, estado);
      else if (tipo === 'gameOver') this.#partida = trasGameOver(this.#partida);
      else if (tipo === 'nivelCompleto') {
        this.#partida = completar(this.#partida, en.nivel.id, estado.jugador);
      }
    }
  }

  #avisoSalida(): string[] {
    const { cuenta, nivel } = this.#enNivel!;
    if (!cuenta) return ['Es una prueba: no cuenta para tu partida.'];
    return estaCompletado(this.#partida, nivel.id) ? ['Ya lo habías completado: tu partida no cambia.'] : ['Se pierde lo de este intento.', 'Tu bolsa queda como al entrar.'];
  }

  #avisoGameOver(): string[] {
    return this.#enNivel!.cuenta ? [`Al reintentar tienes ${this.#partida.vidas} vidas y la bolsa con la que entraste.`] : [];
  }

  #final(): DatosFinal {
    const { nivel, cuenta } = this.#enNivel!;
    const { estado } = (this.#escena as EscenaNivel).sim;
    const { encontrados, total } = secretosDe(this.#partida, nivel);
    return {
      hallados: estado.hallados,
      dinero: estado.jugador.dinero,
      secretos: cuenta ? { encontrados, total: total ?? 0 } : recuentoSecretos(nivel.pistas, estado),
    };
  }

  async #salirAlMapa(): Promise<void> {
    const escena = this.#escena;
    if (!(escena instanceof EscenaNivel) || this.#transicion.enMarcha) return;
    if (!this.#enNivel!.cuenta) this.#vistos = this.#partida.completados; // no acaba de abrirse nada
    this.#sonido.callarJuego();
    this.#sonido.sonar('salirNivel', { deMenu: true });
    await this.#transicion.pasar(this.#centroCarro(escena), () => this.#abrirMundo());
  }

  // ---------- Común ----------

  #silenciar(): void {
    this.#sonido.alternarSilencio();
    this.#mostrarSilencio();
  }

  #mostrarSilencio(): void {
    for (const { sonido } of [this.#ficha, this.#portada]) marcarSilencio(sonido, this.#sonido.opciones.silencio);
    this.#interfaz.mostrarSilencio();
    this.#portada.refrescar();
  }

  /** El del área de juego. */
  #centro(): Punto {
    return this.#enContenedor({ x: this.#area.ancho / 2, y: this.#area.alto / 2 });
  }

  #enContenedor({ x, y }: Punto): Punto {
    return { x: x + this.#area.x, y: y + this.#area.y };
  }

  #centroCarro(escena: EscenaNivel): Punto {
    return this.#enContenedor(escena.enPagina(escena.centroCarro.x, escena.centroCarro.y));
  }

  /** Quita la escena que haya y pone otra. Termina cuando la nueva se ha dibujado por primera vez. `cerrar`: lo que hará falta para quitarla. */
  async #poner<E extends EscenaMundo | EscenaNivel>(clave: string, cerrar: () => void, crear: (lista: () => void) => E): Promise<E> {
    const { scene } = this.#juego;
    if (this.#escena) {
      const { key } = this.#escena.scene;
      scene.stop(key);
      scene.remove(key);
    }
    this.#cerrarVista();
    this.#cerrarVista = cerrar;
    return new Promise((listo) => {
      const escena = crear(() => {
        if (!puesta) listo(escena);
        puesta = true;
      });
      let puesta = false;
      this.#escena = escena;
      scene.add(clave, escena, true);
    });
  }
}
