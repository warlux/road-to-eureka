// Lleva de una vista a otra (plan, fase 6): el mapa del mundo y los niveles, con su transición. También anota en la partida
// lo que pasa en ellos; las reglas de qué se conserva están en `nucleo/partida.ts`.
import type * as Phaser from 'phaser';
import type { Nivel } from '../nucleo/nivel.ts';
import { empezarViaje, sePuedeEntrar, type NodoMundo } from '../nucleo/overworld.ts';
import { anotarSecretos, completar, estaCompletado, jugadorDe, partidaNueva, secretosDe, trasGameOver, type Partida } from '../nucleo/partida.ts';
import type { Jugador } from '../nucleo/sim/estado.ts';
import { recuentoSecretos } from '../nucleo/sim/secretos.ts';
import type { Reproductor } from '../sonido/Reproductor.ts';
import type { Ayudas } from './desarrollo.ts';
import { EscenaMundo, type NovedadMundo } from './EscenaMundo.ts';
import { EscenaNivel, type Fotograma } from './EscenaNivel.ts';
import { FichaMundo } from './FichaMundo.ts';
import { Interfaz, type FinalNivel } from './Interfaz.ts';
import { MUNDO, NIVELES } from './niveles.ts';
import type { Teclas } from './teclas.ts';
import { Transicion, type Punto } from './Transicion.ts';

/** Nivel en curso. */
interface EnNivel {
  readonly nivel: Nivel;
  /** Lo que pase en él cuenta para la partida. Si no, es una prueba de desarrollo. */
  readonly cuenta: boolean;
  /** Al terminar: ya estaba completado de antes. */
  repetido: boolean;
}

export class Director {
  readonly #juego: Phaser.Game;
  readonly #teclas: Teclas;
  readonly #sonido: Reproductor;
  readonly #ayudas: Ayudas | null;
  readonly #interfaz: Interfaz;
  readonly #ficha: FichaMundo;
  readonly #transicion: Transicion;
  #area = { x: 0, y: 0, ancho: 0, alto: 0 };
  #partida: Partida;
  /** Niveles que ya estaban completados la última vez que se vio el mapa. */
  #vistos: readonly string[];
  #escena: EscenaMundo | EscenaNivel | null = null;
  #enNivel: EnNivel | null = null;

  constructor(juego: Phaser.Game, contenedor: HTMLElement, teclas: Teclas, sonido: Reproductor, ayudas: Ayudas | null) {
    this.#juego = juego;
    this.#teclas = teclas;
    this.#sonido = sonido;
    this.#ayudas = ayudas;
    this.#partida = partidaNueva(MUNDO.inicio);
    this.#vistos = this.#partida.completados;
    this.#interfaz = new Interfaz(contenedor, teclas, sonido, {
      salirAlMapa: () => void this.#salirAlMapa(),
      avisoSalida: () => this.#avisoSalida(),
      final: () => this.#final(),
    });
    this.#ficha = new FichaMundo(MUNDO, NIVELES, {
      pulsarNodo: (nodo) => this.#pulsarNodo(nodo),
      entrar: () => this.#intentarEntrar(),
      salir: () => {},
      silenciar: () => this.#silenciar(),
    });
    contenedor.append(this.#ficha.raiz);
    this.#transicion = new Transicion(contenedor);
  }

  /** Dónde está el área de juego dentro del contenedor, en px de la página. */
  encuadrar(area: { x: number; y: number; ancho: number; alto: number }): void {
    this.#area = area;
    this.#interfaz.encuadrar(area);
  }

  async empezar(): Promise<void> {
    if (this.#ayudas?.directo) await this.#abrirNivel(this.#ayudas.directo.nivel, this.#ayudas.directo.jugador, false);
    else await this.#abrirMundo();
  }

  // ---------- Mapa del mundo ----------

  async #abrirMundo(): Promise<Punto> {
    const vistos = this.#vistos;
    const { completados, nodo } = this.#partida;
    this.#vistos = completados;
    const viaje = empezarViaje(MUNDO, nodo, completados);
    const escena = await this.#poner('mundo', (lista) => new EscenaMundo({
      mundo: MUNDO, viaje, completados, vistos,
      leerLado: () => this.#teclas.leer().mira,
      enPausa: () => this.#transicion.enMarcha,
      alDibujar: (e, novedades) => {
        lista();
        this.#alDibujarMundo(e, novedades);
      },
    }));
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
      if (orden === 'aceptar') this.#intentarEntrar();
    }
  }

  #negar(motivo: string): void {
    this.#sonido.sonar('vacio', { deMenu: true });
    this.#ficha.negar(motivo);
  }

  #negarCamino(tras: string): void {
    this.#negar(`Camino cerrado: completa ${MUNDO.nodos.find((n) => n.nivel === tras)!.nombre}`);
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
    if (sePuedeEntrar(MUNDO, nodo, this.#partida.completados)) void this.#entrar(nodo, escena);
    else this.#negar(nodo.proximamente ? 'Este nivel aún no está listo' : 'Ya lo has completado');
  }

  async #entrar(nodo: NodoMundo, escena: EscenaMundo): Promise<void> {
    this.#sonido.sonar('entrarNivel', { deMenu: true });
    const nivel = NIVELES.get(nodo.nivel!)!;
    await this.#transicion.pasar(this.#enContenedor(escena.carroEnPagina), () => this.#abrirNivel(nivel, () => jugadorDe(this.#partida), true), nodo.nombre);
  }

  // ---------- Niveles ----------

  async #abrirNivel(nivel: Nivel, jugador: () => Jugador, cuenta: boolean): Promise<Punto> {
    this.#enNivel = { nivel, cuenta, repetido: false };
    const escena = await this.#poner('nivel', (lista) => new EscenaNivel({
      nivel,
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
        en.repetido = estaCompletado(this.#partida, en.nivel.id);
        this.#partida = completar(this.#partida, en.nivel.id, estado.jugador);
      }
    }
  }

  #avisoSalida(): string[] {
    const { cuenta, nivel } = this.#enNivel!;
    if (!cuenta) return ['Es una prueba: no cuenta para tu partida'];
    return estaCompletado(this.#partida, nivel.id) ? ['Ya lo habías completado:', 'tu partida no cambia'] : ['Se pierde lo de este intento:', 'tu bolsa queda como al entrar'];
  }

  #final(): FinalNivel {
    const { nivel, cuenta, repetido } = this.#enNivel!;
    const { estado } = (this.#escena as EscenaNivel).sim;
    if (!cuenta) return { secretos: recuentoSecretos(nivel.pistas, estado), lineas: [] };
    const { encontrados, total } = secretosDe(this.#partida, nivel);
    const repetible = MUNDO.nodos.find((n) => n.nivel === nivel.id)?.repetible;
    return {
      secretos: { encontrados, total: total ?? 0 },
      lineas: [
        ...(repetido ? ['Repetido: tu bolsa no cambia'] : []),
        ...(repetible ? [] : ['Si sales, ya no podrás repetirlo']),
      ],
    };
  }

  async #salirAlMapa(): Promise<void> {
    const escena = this.#escena;
    if (!(escena instanceof EscenaNivel) || this.#transicion.enMarcha) return;
    this.#sonido.callarJuego();
    this.#sonido.sonar('salirNivel', { deMenu: true });
    await this.#transicion.pasar(this.#centroCarro(escena), () => this.#abrirMundo());
  }

  // ---------- Común ----------

  #silenciar(): void {
    this.#sonido.alternarSilencio();
    this.#interfaz.mostrarSilencio(this.#ficha.sonido);
  }

  #enContenedor({ x, y }: Punto): Punto {
    return { x: x + this.#area.x, y: y + this.#area.y };
  }

  #centroCarro(escena: EscenaNivel): Punto {
    return this.#enContenedor(escena.enPagina(escena.centroCarro.x, escena.centroCarro.y));
  }

  /** Quita la escena que haya y pone otra. Termina cuando la nueva se ha dibujado por primera vez. */
  async #poner<E extends EscenaMundo | EscenaNivel>(clave: string, crear: (lista: () => void) => E): Promise<E> {
    const { scene } = this.#juego;
    if (this.#escena) {
      const { key } = this.#escena.scene;
      scene.stop(key);
      scene.remove(key);
    }
    if (this.#escena instanceof EscenaMundo) this.#ficha.cerrar();
    else if (this.#escena) {
      this.#interfaz.cerrar();
      this.#ayudas?.alCerrar();
    }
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
