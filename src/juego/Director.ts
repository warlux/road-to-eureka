// Lleva de una vista a otra (plan, fase 6): la portada, el mapa del mundo y los niveles, con su transición. También anota en la partida
// lo que pasa en ellos; las reglas de qué se conserva están en `nucleo/partida.ts`.
import type * as Phaser from 'phaser';
import portada from '../datos/portada.json';
import { leerNivel, sePuedeEmpezar, type Nivel } from '../nucleo/nivel.ts';
import { empezarViaje, lugarDe, sePuedeEntrar, sinBarreras, type NodoMundo, type Overworld } from '../nucleo/overworld.ts';
import { abandonar, anotarHuella, anotarPieza, anotarSecretos, comoSeDejo, completar, costoGrua, estaCompletado, gastarPermiso, haAvanzado, jugadorDe, llamarGrua, partidaNueva, practicar, quedaAlgo, secretosDe, sinSuPieza, trasGameOver, visitar, type Partida } from '../nucleo/partida.ts';
import { jugadorInicial, type Jugador } from '../nucleo/sim/estado.ts';
import { llegaMercancia } from '../nucleo/tiendas.ts';
import { recuentoSecretos } from '../nucleo/sim/secretos.ts';
import { propios } from '../propios/navegador.ts';
import { porQueNo, type Ficha } from '../propios/Propios.ts';
import type { Reproductor } from '../sonido/Reproductor.ts';
import type { Ayudas } from './desarrollo.ts';
import { AVISO_GUARDADO_MS, PORTADA } from './ajustes.ts';
import { ayudasDePrueba, caminosAbiertos, cocheDePrueba, cocheRegalado, permisosDePrueba } from './cochePrueba.ts';
import { elemento, marcarSilencio } from './dom.ts';
import { EscenaMundo, type NovedadMundo } from './EscenaMundo.ts';
import { EscenaNivel, type Fotograma } from './EscenaNivel.ts';
import { FichaMundo } from './FichaMundo.ts';
import { CLAVE_PARTIDA, CLAVE_PARTIDA_DEV, Guardado } from './guardado.ts';
import type { DatosFinal } from './final.ts';
import { deEstas, DESPEDIDA, TALLER, VENDEDOR } from './frases.ts';
import { Interfaz, type Riesgo } from './Interfaz.ts';
import { MisNiveles } from './MisNiveles.ts';
import { DIRECCION_EDITOR_DEV, direccionEditor, ETAPA_2, PARAMETRO_MIS_NIVELES, PARAMETRO_NOTA, segunEtapa } from './modo.ts';
import { MUNDO, MUNDO_DEV, NIVELES } from './niveles.ts';
import { Opciones } from './Opciones.ts';
import { menuEscuela, menuReciclar } from './pantallas.ts';
import { Piloto } from './piloto.ts';
import { Portada, type EstadoPartida } from './Portada.ts';
import { Remolque } from './remolque.ts';
import type { Teclas } from './teclas.ts';
import { Transicion, type Punto } from './Transicion.ts';

/** Nivel en curso. */
interface EnNivel {
  readonly nivel: Nivel;
  /** Lo que pase en él cuenta para la partida. Si no, es una prueba de desarrollo. */
  readonly cuenta: boolean;
  /** Se practica desde cero: de la partida solo cambia que se ha hecho, y los secretos que se encuentren. */
  readonly practica?: boolean;
  /** Ha vuelto a un nivel completado con un permiso: está como lo dejó (etapa 2, 3.8). */
  readonly reciclado?: boolean;
  /** Es uno de Mis niveles. `texto`: el que se está jugando, por si entretanto se cambia. */
  readonly propio?: { readonly id: string; readonly texto: string };
}

export class Director {
  readonly #juego: Phaser.Game;
  readonly #teclas: Teclas;
  readonly #sonido: Reproductor;
  readonly #ayudas: Ayudas | null;
  readonly #interfaz: Interfaz;
  readonly #ficha: FichaMundo;
  readonly #portada: Portada;
  readonly #misNiveles: MisNiveles;
  readonly #opciones: Opciones;
  readonly #transicion: Transicion;
  #area = { x: 0, y: 0, ancho: 0, alto: 0 };
  readonly #guardado: Guardado;
  /** Con los nodos de desarrollo solo si la dirección lleva `?dev`. */
  readonly #mundo: Overworld;
  /** La que se está jugando. `null` hasta que se elige en la portada. */
  #actual: Partida | null = null;
  readonly #avisoGuardado = elemento('div', 'panel aviso-guardado');
  /** Permisos pedidos en la dirección, solo para probar. Se dan una vez. */
  #permisosPrueba: number;
  /** Dinero y piezas, igual. */
  #ayudasPrueba: ReturnType<typeof ayudasDePrueba>;
  /** Nodo del nivel en el que se ha llamado a la grúa: al abrir el mapa se ve cómo trae el carro. */
  #remolcaDesde: string | null = null;
  /** Ha llegado mercancía a una tienda: el vendedor lo dice al abrir el mapa. */
  #hayRecado = false;
  /** Niveles que ya estaban completados la última vez que se vio el mapa. */
  #vistos: readonly string[] = [];
  #escena: EscenaMundo | EscenaNivel | null = null;
  /** Quita lo que la vista actual tiene en la página. */
  #cerrarVista: () => void = () => {};
  #enNivel: EnNivel | null = null;
  /** El menú del mapa estaba abierto en el fotograma anterior. */
  #trasMenu = false;

  /** Coche pedido en la dirección, solo para probar. */
  readonly #cochePrueba: ReturnType<typeof cocheDePrueba>;
  /** El mismo, cuando pasa a ser de la partida de desarrollo. */
  readonly #regalo: ReturnType<typeof cocheRegalado>;

  constructor(juego: Phaser.Game, contenedor: HTMLElement, teclas: Teclas, sonido: Reproductor, ayudas: Ayudas | null, dev: boolean) {
    this.#cochePrueba = dev || import.meta.env.DEV ? cocheDePrueba(location.search) : null;
    this.#regalo = dev ? cocheRegalado(location.search) : null;
    this.#permisosPrueba = dev ? permisosDePrueba(location.search) : 0;
    this.#ayudasPrueba = dev ? ayudasDePrueba(location.search) : null;
    this.#mundo = !dev ? MUNDO : caminosAbiertos(location.search) ? sinBarreras(MUNDO_DEV) : MUNDO_DEV;
    this.#guardado = new Guardado(() => localStorage, this.#mundo, dev ? CLAVE_PARTIDA_DEV : CLAVE_PARTIDA);
    this.#juego = juego;
    this.#teclas = teclas;
    this.#sonido = sonido;
    this.#ayudas = ayudas;
    this.#opciones = new Opciones(sonido);
    this.#opciones.alCambiarSonido = () => this.#mostrarSilencio();
    const propio = (): EnNivel['propio'] => this.#enNivel?.propio;
    this.#interfaz = new Interfaz(contenedor, teclas, sonido, this.#opciones, {
      get salida() {
        return propio() && 'Mis niveles';
      },
      get editar() {
        const en = propio();
        return en && (() => location.assign(direccionEditor(en.id)));
      },
      salirAlMapa: () => void (propio() ? this.#volverAMisNiveles() : this.#salirAlMapa()),
      volverAlMenu: () => void (propio() ? this.#volverAMisNiveles() : this.#irAPortada()),
      avisoSalida: () => this.#avisoSalida(),
      riesgo: () => this.#riesgo(),
      final: () => this.#final(),
    });
    this.#ficha = new FichaMundo(NIVELES, this.#teclas, this.#opciones, {
      pulsarNodo: (nodo) => this.#pulsarNodo(nodo),
      entrar: () => this.#intentarEntrar(),
      explorar: () => this.#explorar(),
      salir: () => void this.#irAPortada(),
      silenciar: () => this.#silenciar(),
      sonar: (que) => sonido.sonar(que, { deMenu: true }),
      partida: () => this.#partida,
      cambiar: (partida) => (this.#partida = partida),
    });
    this.#portada = new Portada(sonido, this.#opciones, () => this.#estadoPartida(), dev, {
      jugar: () => {
        if (this.#transicion.enMarcha) return; // no se borra una partida sin llegar a empezar la otra
        this.#partida = partidaNueva(this.#mundo.inicio);
        void this.#irAlMapa();
      },
      continuar: () => void this.#irAlMapa(),
      silenciar: () => this.#silenciar(),
      misNiveles: () => {
        if (this.#transicion.enMarcha) return;
        this.#portada.cerrar();
        void this.#misNiveles.abrir();
      },
      // En casa, donde los niveles del juego se pueden guardar, siempre está a mano. Publicado, solo con `?dev`.
      ...((dev || import.meta.env.DEV) && {
        editor: () => {
          if (!this.#transicion.enMarcha) location.assign(DIRECCION_EDITOR_DEV);
        },
      }),
    });
    this.#misNiveles = new MisNiveles(sonido, {
      jugar: (ficha) => void this.#jugarPropio(ficha),
      editar: (id) => {
        if (!this.#transicion.enMarcha) location.assign(direccionEditor(id));
      },
      salir: () => {
        if (this.#transicion.enMarcha) return;
        this.#misNiveles.cerrar();
        this.#portada.abrir('Mis niveles');
      },
      silenciar: () => this.#silenciar(),
    });
    this.#avisoGuardado.hidden = true;
    this.#avisoGuardado.setAttribute('role', 'status');
    contenedor.append(this.#ficha.raiz, this.#portada.raiz, this.#misNiveles.raiz, this.#avisoGuardado);
    this.#transicion = new Transicion(contenedor);
    // Conduciendo con WASD, cambiar de item con Control puede acabar en Control + W, que el juego no puede impedir.
    window.addEventListener('beforeunload', (e) => {
      if (this.#enNivel?.cuenta && !this.#enNivel.practica && this.#interfaz.aMedias) e.preventDefault();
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
    this.#avisoGuardado.textContent = 'No se puede guardar, así que el progreso se perderá al cerrar';
    const animacion = this.#avisoGuardado.animate([{ opacity: 0 }, { opacity: 1, offset: 0.05 }, { opacity: 1, offset: 0.93 }, { opacity: 0 }], AVISO_GUARDADO_MS);
    animacion.onfinish = () => (this.#avisoGuardado.hidden = true);
  }

  /** Se mira en el almacén cada vez: otra pestaña puede haber avanzado. */
  #estadoPartida(): EstadoPartida {
    const lectura = this.#guardado.leer();
    this.#actual = null;
    if (lectura.estado === 'valida') return { hay: true, avanzada: haAvanzado(lectura.partida) };
    return { hay: false, ...(lectura.estado === 'ilegible' && { nota: 'No se puede leer', avanzada: true }) };
  }

  /** Dónde está el área de juego dentro del contenedor, en px de la página. */
  encuadrar(area: { x: number; y: number; ancho: number; alto: number }): void {
    this.#area = area;
    this.#interfaz.encuadrar(area);
    this.#portada.encuadrar(area.ancho);
    this.#misNiveles.encuadrar();
  }

  async empezar(): Promise<void> {
    if (this.#ayudas?.directo) await this.#abrirNivel(this.#ayudas.directo.nivel, this.#ayudas.directo.jugador, false);
    else {
      const direccion = new URL(location.href);
      const elegido = direccion.searchParams.get(PARAMETRO_MIS_NIVELES);
      const nota = direccion.searchParams.get(PARAMETRO_NOTA);
      if (elegido !== null) {
        // Al recargar se empieza por la portada, como siempre.
        for (const p of [PARAMETRO_MIS_NIVELES, PARAMETRO_NOTA]) direccion.searchParams.delete(p);
        history.replaceState(null, '', direccion.href.replace(/dev=(?=&|$)/, 'dev'));
      }
      await this.#abrirPortada(elegido, nota === null ? '' : 'Ese nivel no es uno de los tuyos, o ya no está en este navegador. Aquí tienes los que hay.' + (import.meta.env.DEV ? ' Los del juego se editan entrando con ?dev.' : ''));
    }
  }

  // ---------- Portada ----------

  /** Detrás, un nivel que se juega solo hasta EUREKA, y vuelta a empezar. `propio`: abre Mis niveles, con ese elegido. */
  async #abrirPortada(propio: string | null = null, aviso = ''): Promise<Punto> {
    this.#enNivel = null;
    const nivel = leerNivel(portada);
    const piloto = new Piloto(nivel);
    /** Ms desde que llegó a la meta. */
    let fin: number | null = null;
    await this.#poner('nivel', () => {
      this.#portada.cerrar();
      this.#misNiveles.cerrar();
    }, (lista) => new EscenaNivel({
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
    if (propio === null) this.#portada.abrir();
    else await this.#misNiveles.abrir(propio, aviso);
    return this.#centro();
  }

  #atenderPortada(): void {
    this.#teclas.leer(); // lo que se pulsa en el menú no debe llegar al mapa
    for (const orden of this.#teclas.leerOrdenes()) {
      if (this.#transicion.enMarcha) continue;
      if (orden === 'silencio') this.#silenciar();
      if (orden === 'pausa') (this.#misNiveles.raiz.hidden ? this.#portada : this.#misNiveles).atras();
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
    if (this.#regalo) this.#partida = this.#regalo(this.#partida);
    if (this.#permisosPrueba) this.#partida = { ...this.#partida, permisos: Math.max(this.#partida.permisos, this.#permisosPrueba) };
    this.#permisosPrueba = 0;
    if (this.#ayudasPrueba) this.#partida = this.#ayudasPrueba(this.#partida);
    this.#ayudasPrueba = null;
    const { completados, nodo } = this.#partida;
    this.#vistos = completados;
    const viaje = empezarViaje(this.#mundo, nodo, completados);
    const remolque = this.#remolcaDesde === null ? null : Remolque.de(this.#mundo, this.#remolcaDesde, completados);
    this.#remolcaDesde = null;
    const escena = await this.#poner('mundo', () => this.#ficha.cerrar(), (lista) => new EscenaMundo({
      mundo: this.#mundo, viaje, completados, vistos, remolque,
      coche: () => this.#partida.coche,
      novedades: () => this.#partida.novedades,
      visitados: () => this.#partida.visitados,
      leerLado: () => this.#teclas.leer().mira,
      leerPaneo: () => this.#teclas.leer(),
      enPausa: () => this.#transicion.enMarcha || this.#ficha.enMenu,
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
      if (n.tipo === 'remolca') this.#sonido.sonar('grua', { deMenu: true });
      if (n.tipo === 'caminoAbierto') this.#sonido.sonar('caminoAbierto', { deMenu: true });
      if (n.tipo === 'taller') this.#sonido.sonar('ponTaller', { deMenu: true });
      if (n.tipo === 'hablaTaller') this.#ficha.recado('mecanico', TALLER.estrena);
      if (n.tipo === 'inaugura') {
        this.#sonido.sonar('abreTienda', { deMenu: true });
        this.#partida = visitar(this.#partida, n.nodo);
      }
      if (n.tipo === 'llega' && !n.sigue) {
        this.#sonido.sonar('nodo', { deMenu: true });
        this.#partida = { ...this.#partida, nodo: n.nodo };
      }
    }
    this.#ficha.mostrar(escena, this.#partida);
    if (this.#hayRecado && !this.#transicion.enMarcha && !escena.ocupado) {
      this.#hayRecado = false;
      this.#ficha.recado('vendedor', deEstas(VENDEDOR.llegoMercancia, Math.random()));
    }
    for (const n of novedades) if (n.tipo === 'cerrado') this.#negarCamino(n.tras);
    if (this.#transicion.enMarcha) return;
    if (this.#ficha.enMenu || this.#trasMenu) {
      // Lo que se pulsa en el menú, y lo que lo cierra, no llega al mapa.
      this.#teclas.leer();
      this.#trasMenu = this.#ficha.enMenu;
      for (const orden of ordenes) {
        if (orden === 'silencio') this.#silenciar();
        if (orden === 'pausa' && this.#ficha.enMenu) this.#ficha.atras();
      }
      return;
    }
    for (const orden of ordenes) {
      if (orden === 'silencio') this.#silenciar();
      if (orden === 'mapa' || (escena.explorando && orden !== 'silencio')) this.#explorar();
      else if (orden === 'aceptar') this.#intentarEntrar();
      else if (orden === 'pausa') this.#ficha.atras();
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
    this.#negar(`Primero hay que completar ${this.#mundo.nodos.find((n) => n.nivel === tras)!.nombre}`);
  }

  #pulsarNodo(nodo: NodoMundo): void {
    if (!(this.#escena instanceof EscenaMundo) || this.#transicion.enMarcha) return;
    if (this.#escena.parada === nodo) return this.#intentarEntrar();
    if (!this.#escena.irA(nodo)) this.#negar(nodo.nivel ? `Todavía no se puede llegar a ${nodo.nombre}` : 'Todavía no se puede llegar hasta ahí');
  }

  #intentarEntrar(): void {
    const escena = this.#escena;
    if (!(escena instanceof EscenaMundo) || this.#transicion.enMarcha || !escena.parada) return;
    const nodo = escena.parada;
    if (nodo.casa && !escena.entra(nodo)) return; // todavía está abriendo
    if (lugarDe(nodo, this.#partida.completados)) this.#visitar(nodo, escena);
    else if (sePuedeEntrar(this.#mundo, nodo, this.#partida.completados)) void this.#entrar(nodo, escena);
    else if (nodo.proximamente) this.#negar('Este nivel aún no está listo');
    else if (!this.#partida.permisos || !ETAPA_2) this.#negar('Ya lo has completado');
    else if (!quedaAlgo(this.#partida, NIVELES.get(nodo.nivel!)!)) this.#negar('No dejaste nada en este nivel');
    else this.#ficha.preguntar((cerrar) => menuReciclar(this.#partida.permisos, {
      volver: cerrar,
      usar: () => {
        cerrar();
        this.#partida = gastarPermiso(this.#partida);
        void this.#entrar(nodo, escena, true);
      },
    }));
  }

  /** Una tienda o un taller. En la escuela de manejo se elige entre practicar y el taller. */
  #visitar(nodo: NodoMundo, escena: EscenaMundo): void {
    const abrir = (): void => this.#ficha.entrarEnLocal(nodo.lugar!, nodo.id);
    if (!nodo.nivel || nodo.proximamente) return abrir();
    this.#ficha.preguntar((cerrar) => menuEscuela(nodo.nombre!, {
      practicar: () => {
        cerrar();
        void this.#entrar(nodo, escena);
      },
      taller: abrir,
      volver: cerrar,
    }));
  }

  async #entrar(nodo: NodoMundo, escena: EscenaMundo, reciclado = false): Promise<void> {
    this.#sonido.sonar('entrarNivel', { deMenu: true });
    const nivel = NIVELES.get(nodo.nivel!)!;
    await this.#transicion.pasar(this.#enContenedor(escena.carroEnPagina), () => this.#abrirNivel(nivel, nodo.practica ? jugadorInicial : () => jugadorDe(this.#partida), true, { practica: nodo.practica === true, reciclado }), nodo.nombre);
  }

  // ---------- Niveles ----------

  /** Desde cero y con la bolsa vacía, sin que la partida se entere. */
  async #jugarPropio({ id, nombre }: Ficha): Promise<void> {
    if (this.#transicion.enMarcha) return;
    let texto: string | null;
    let nivel: Nivel;
    try {
      texto = await propios.leer(id);
      if (texto === null) return this.#misNiveles.fallo(`«${nombre}» ya no está porque se borró en otra pestaña.`);
    } catch (error) {
      return this.#misNiveles.fallo(`No se puede jugar: ${porQueNo(error)}.`);
    }
    try {
      nivel = leerNivel(texto);
    } catch {
      return this.#misNiveles.fallo(`«${nombre}» está estropeado y no se puede leer.`);
    }
    if (!sePuedeEmpezar(nivel)) return this.#misNiveles.fallo(`A «${nombre}» le falta el inicio. Ponlo en el editor.`);
    if (this.#transicion.enMarcha) return;
    this.#sonido.sonar('entrarNivel', { deMenu: true });
    await this.#transicion.pasar(this.#centro(), () => this.#abrirNivel(nivel, jugadorInicial, false, { propio: { id, texto: texto! } }), nombre);
  }

  async #volverAMisNiveles(): Promise<void> {
    if (this.#transicion.enMarcha) return;
    const { id } = this.#enNivel!.propio!;
    this.#sonido.callarJuego();
    this.#sonido.sonar('salirNivel', { deMenu: true });
    await this.#transicion.pasar(this.#centroCarro(this.#escena as EscenaNivel), () => this.#abrirPortada(id));
  }

  async #abrirNivel(nivel: Nivel, jugador: () => Jugador, cuenta: boolean, mas: Pick<EnNivel, 'propio' | 'practica' | 'reciclado'> = {}): Promise<Punto> {
    this.#enNivel = { nivel, cuenta, ...mas };
    const cerrar = (): void => {
      this.#opciones.enPractica(false);
      this.#interfaz.cerrar();
      this.#ayudas?.alCerrar();
    };
    const escena = await this.#poner('nivel', cerrar, (lista) => new EscenaNivel({
      nivel,
      sacude: () => this.#opciones.sacude,
      jugador: () => {
        const deLaPartida = this.#regalo !== null && cuenta && !mas.practica;
        const suyo = segunEtapa((deLaPartida ? null : this.#cochePrueba?.(jugador())) ?? jugador(), cuenta && !mas.practica ? this.#partida : undefined);
        return this.#ayudas?.ajustar(suyo) ?? suyo;
      },
      ...(mas.reciclado ? { antes: () => comoSeDejo(this.#partida, nivel) } : cuenta && !mas.practica ? { antes: () => sinSuPieza(this.#partida, nivel) } : {}),
      leerEntrada: () => this.#teclas.leer(),
      enPausa: () => this.#transicion.cerrando || this.#interfaz.enPausa,
      alDibujar: (e, fotograma) => {
        lista();
        this.#alDibujarNivel(e, fotograma);
      },
    }));
    this.#opciones.enPractica(mas.practica ?? false);
    this.#teclas.leer(); // lo pulsado durante la transición no llega al juego
    this.#teclas.leerOrdenes();
    return this.#centroCarro(escena);
  }

  #alDibujarNivel(escena: EscenaNivel, fotograma: Fotograma): void {
    if (this.#enNivel?.cuenta) this.#anotar(this.#enNivel, escena, fotograma);
    const propio = this.#enNivel?.propio;
    // Si no se puede apuntar, el nivel se ha jugado igual.
    if (propio && fotograma.eventos.some((e) => e.tipo === 'nivelCompleto')) void propios.completar(propio.id, propio.texto).catch(() => {});
    this.#interfaz.mostrar(escena, fotograma);
    this.#ayudas?.alDibujar(escena);
  }

  /** Lo que pasa en el nivel y se conserva. */
  #anotar(en: EnNivel, { sim: { estado } }: EscenaNivel, { eventos }: Fotograma): void {
    for (const e of eventos) {
      const { tipo } = e;
      if (tipo === 'itemRecogido' && e.item === 'pieza' && !en.practica) this.#partida = anotarPieza(this.#partida, en.nivel.id);
      else if (tipo === 'secretoEncontrado') this.#partida = anotarSecretos(this.#partida, en.nivel, estado);
      else if (tipo === 'gameOver' && !en.practica && !this.#riesgo()) this.#partida = trasGameOver(this.#partida);
      else if (tipo === 'nivelCompleto') this.#partida = en.practica ? practicar(this.#partida, en.nivel.id) : this.#completar(en, estado);
    }
  }

  #completar({ nivel, reciclado = false }: EnNivel, estado: EscenaNivel['sim']['estado']): Partida {
    const antes = this.#partida.completados;
    const cuenta = reciclado || !antes.includes(nivel.id);
    const completada = completar(cuenta ? anotarHuella(this.#partida, nivel, estado) : this.#partida, nivel.id, estado.jugador, { reciclado, permisos: estado.hallados.permiso ?? 0 });
    const { partida, tienda } = llegaMercancia(completada, this.#mundo, nivel.id, antes);
    this.#hayRecado ||= tienda !== null;
    return partida;
  }

  /** Practicando, probando o repitiendo no se pierde nada. */
  #avisoSalida(): string {
    const { cuenta, nivel, practica, reciclado } = this.#enNivel!;
    if (reciclado) return 'Perderás lo de este intento y el permiso.';
    return !cuenta || practica || estaCompletado(this.#partida, nivel.id) ? '' : 'Perderás lo de este intento.';
  }

  /** Lo que cuesta dejarlo a medias o perder (etapa 2, 3.7). `null` si no se pierde nada: igual que `#avisoSalida`. */
  #riesgo(): Riesgo | null {
    if (!ETAPA_2 || !this.#avisoSalida()) return null;
    const { sim } = this.#escena as EscenaNivel;
    return {
      ...(!this.#enNivel!.reciclado && { perderVida: () => (this.#partida = abandonar(this.#partida, sim.estado.jugador.vidas)) }),
      cobra: costoGrua(this.#partida),
      llamarGrua: () => {
        this.#remolcaDesde = this.#partida.nodo;
        this.#partida = llamarGrua(this.#partida, this.#mundo.inicio);
      },
      terminar: () => {
        this.#guardado.borrar();
        this.#actual = null;
        void this.#irAPortada();
      },
    };
  }

  #final(): DatosFinal {
    const { nivel, cuenta, practica } = this.#enNivel!;
    const { estado } = (this.#escena as EscenaNivel).sim;
    const { encontrados, total } = secretosDe(this.#partida, nivel);
    return {
      hallados: estado.hallados,
      dinero: estado.jugador.dinero,
      secretos: cuenta ? { encontrados, total: total ?? 0 } : recuentoSecretos(nivel.pistas, estado),
      porPoco: estado.jugador.energia === 1,
      ...(practica && { nota: DESPEDIDA }),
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
    for (const { sonido } of [this.#ficha, this.#portada, this.#misNiveles]) marcarSilencio(sonido, this.#sonido.opciones.silencio);
    this.#interfaz.mostrarSilencio();
    this.#portada.refrescar();
    this.#ficha.refrescar();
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
