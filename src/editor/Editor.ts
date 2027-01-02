// Ventana del editor: une el documento, la rejilla, la paleta y los mandos (plan, 9.1).
import { elemento } from '../juego/dom.ts';
import type { Aviso } from '../nucleo/analisis.ts';
import { describirPista, leerCasilla, letraColumna, textoCasilla } from '../nucleo/descripcion.ts';
import { MUNDO_DEV } from '../juego/niveles.ts';
import { seGana } from '../nucleo/items.ts';
import { ErrorNivel, escribirNivel, idValido, indexar, leerNivel, type Casilla, type Nivel, type PistaNivel } from '../nucleo/nivel.ts';
import type { ItemNivel } from './comandos.ts';
import type { Lado } from '../nucleo/pistas.ts';
import { bloqueVecino, coloresDe, siguienteLibre, trozo } from './bloques.ts';
import { nombreItem } from './catalogo.ts';
import { clave, dentro, esDeTunel, type Comando } from './comandos.ts';
import { Borradores, convertirEn, cuandoFue, nombreLibre, type Borrador, type LugarBorradores } from './borradores.ts';
import { BorradoresPropios } from '../propios/BorradoresPropios.ts';
import { fallosDe, LADO_MAX, leerArchivo, nombreDeArchivo } from '../propios/importar.ts';
import { alCambiarFuera, propios } from '../propios/navegador.ts';
import { esIdPropio, nombreSiguiente, NOMBRE_NUEVO, nuevoId, porQueNo as porQueNoGuarda, SIN_NOMBRE, textoPropio } from '../propios/Propios.ts';
import { limpiarNombre, NOMBRE_MAX } from '../nucleo/nombre.ts';
import { DIRECCION_EDITOR_DEV, DIRECCION_TUTORIAL, direccionEditor, direccionJuego, direccionMisNiveles, PARAMETRO_TUTORIAL, vieneDeDev } from '../juego/modo.ts';
import { descargar, pedirArchivo } from './exportar.ts';
import { boton, hayDialogo, pedirTexto, preguntar } from './Dialogo.ts';
import { Imagenes, pintarSello } from './dibujo.ts';
import { icono, type Icono } from './iconos.ts';
import { pintarCaminoLogo, pintarPreludioLogo, pintarTechoLogo, pintarLucesLogo, LOGO } from '../pintor/logo.ts';
import { guardarEnDisco, leerNiveles, PUEDE_GUARDAR, type Textos } from './disco.ts';
import { Documento } from './documento.ts';
import { Lienzo, type Encima, type Gesto, type MarcaObjeto, type Modificadores, type MoverVista } from './Lienzo.ts';
import { elegirNivel } from './ListaNiveles.ts';
import { Paleta } from './Paleta.ts';
import { PanelPropiedades } from './PanelPropiedades.ts';
import { contarSecretos } from '../nucleo/sim/secretos.ts';
import { cajaObjeto, contiene, loQueHay, moverObjeto, pistasDe, revisar, seleccionarZona, tope, type Seleccion } from './seleccion.ts';
import { estadoNivel, type EstadoNivel } from './estadoNivel.ts';
import { ayudaCasilla, MANDOS, type Mando } from './ayuda.ts';
import { explicado, ModoAyuda, type EnTablero } from './ModoAyuda.ts';
import { conInicio } from './inicio.ts';
import { primeraVez, recordarVisto, Tutor } from './Tutor.ts';
import type { Momento, Senal } from './tutorial.ts';
import { archivoDe } from './nombres.ts';
import { PanelAvisos } from './PanelAvisos.ts';
import { ZONA as Z } from '../nucleo/palabras.ts';
import { Prueba } from './Prueba.ts';
import { prepararPrueba } from './salida.ts';
import { Validador, type Respuesta } from './Validador.ts';
import { borrar, conTuneles, copiar, estampar, medidas, mover, porQueNo, queBorrar, sitio, tunelEntero, unirPuntas, zonaDe, type Limite, type Recorte, type Sello } from './sellos.ts';
import { ayudaBrazo, borrarCamino, ladoBajo, seguirCamino, tocarBrazo, trazar, type ComoToca, type Trazo, limiteBajo } from './trazo.ts';
import { casillaDe, LADO_NORMAL, type Vista } from './vista.ts';

/** Un nivel abierto. Al pasar a otro se conserva entero, con su historia y donde se estaba mirando. */
interface Abierto {
  readonly doc: Documento;
  /** Lo que había en su archivo la última vez que se leyó o se guardó, o `null` si no se ha guardado nunca. */
  base: string | null;
  vista: Vista | null;
  /** El de las pistas nuevas y el que pone el pincel. */
  bloque: string;
  /** La última validación, y el texto del nivel que se validó: si no es el de ahora, está vieja. */
  validacion: { readonly respuesta: Respuesta; readonly texto: string } | null;
}

type Herramienta = { readonly clase: 'seleccionar' | 'zona' | 'bloque' | 'pintar' | 'borrar' | 'trazar' } | { readonly clase: 'poner'; readonly sello: Sello };

const SELECCIONAR: Herramienta = { clase: 'seleccionar' };
const BORRAR: Herramienta = { clase: 'borrar' };
const TRAZAR: Herramienta = { clase: 'trazar' };
/** Elegir un rectángulo. Se usa una vez y vuelve a Seleccionar. */
const ZONA: Herramienta = { clase: 'zona' };
/** Elegir bloques enteros. */
const BLOQUE: Herramienta = { clase: 'bloque' };
/** Pincel: pasar pistas al bloque elegido. */
const PINTAR: Herramienta = { clase: 'pintar' };
const INICIO: Sello = { clase: 'inicio' };

/** El que tiene elegido un nivel recién abierto, como en v1. */
const BLOQUE_INICIAL = '0';
const TAMANO_NUEVO = 10;
/** Solo para que un número mal escrito no pida una rejilla enorme. */
const TAMANO_MAX = LADO_MAX;
const MENSAJE_MS = 5000;
/** Lo que se espera tras un cambio para apuntarlo en el borrador. */
const ESPERA_BORRADOR_MS = 400;
/** Tras el último cambio, lo que se espera para volver a mirar cómo está el nivel. En uno enorme, más: solo mandarlo ya cuesta. */
const esperaValidar = (pistas: number): number => (pistas > 4000 ? 1500 : 350);
/** Con casillas más pequeñas, en px, es fácil tocar un brazo sin querer: hay que acercarse. */
const LADO_CON_BRAZOS = 24;

/** Lo que mide la pista en el panel, en px. */
const LADO_DIBUJO = 96;

const AYUDA = {
  seleccionar: `Clic: un objeto o su pista. Doble clic: ${Z.el} enter${Z.o}. Arrastrar mueve el mapa.`,
  zona: 'Arrastra para elegir un rectángulo.',
  bloque: `Clic en una pista para elegir su ${Z.uno} enter${Z.o}.`,
  trazar: 'Arrastra para trazar. Para unir con una pista, pasa por encima. Clic derecho borra.',
  pintar: '',
  borrar: 'Clic o arrastrar borra: primero el objeto y luego la pista. Esc para terminar.',
  pieza: 'Clic para poner. Clic derecho borra. Esc para terminar.',
  recorte: 'Clic para pegar. Esc para terminar.',
  limite: 'Acércate al brazo de una pista y haz clic. Esc para terminar.',
} as const;

const abrirDocumento = (nivel: Nivel, base: string | null): Abierto => ({ doc: new Documento(nivel), base, vista: null, bloque: BLOQUE_INICIAL, validacion: null });

/** Se perdería algo al cerrar. Un nivel que nunca se ha guardado cuenta en cuanto tiene una pista. */
const sinGuardar = ({ doc, base }: Abierto): boolean => doc.conCambios || (base === null && doc.nivel.pistas.length > 0);

export class Editor {
  /**
   * Edita los niveles del jugador, uno por página y guardados en el navegador (5.22). Si no, los del juego, en sus archivos.
   * En los propios, el nombre por el que se conoce a cada uno aquí dentro es su id, y se enseña el que le ha dado el jugador.
   */
  readonly #propio: boolean;
  /** Se va a otra página y ya se ha preguntado lo que hacía falta. */
  #saliendo = false;
  readonly #titulo = this.#campoNombre();
  readonly #abiertos = new Map<string, Abierto>();
  #actual: Abierto;
  #nombre = '';
  #herramienta: Herramienta = SELECCIONAR;
  #seleccion: Seleccion | null = null;
  #recorte: Recorte | Extract<Sello, { clase: 'objeto' }> | null = null;
  /** Objeto que se está llevando a otra pista. */
  #objetoEnMano: Sello | null = null;
  #cursor: Casilla | null = null;
  #resaltada: Casilla | null = null;
  #conColores = true;
  /** Pieza que se trae desde la paleta sin soltar. */
  #enElAire: Sello | null = null;
  /** Dónde está el cursor dentro de su casilla, y con qué teclas. */
  #punto: Casilla | null = null;
  /** Lo que había bajo el cursor la última vez: si no cambia, no hay nada que redibujar. */
  #apuntado = '';
  #teclas: Modificadores = { control: false, mayusculas: false };
  #trazo: { readonly camino: readonly Casilla[]; readonly hecho: Trazo } | null = null;
  /** Cuánto se está corriendo lo seleccionado, en casillas. */
  #corrida: Casilla | null = null;
  #borrandoConDerecho = false;
  #avisoHasta = 0;
  #peticion = 0;

  readonly #validador = new Validador(() => new Worker(new URL('./validador.worker.ts', import.meta.url), { type: 'module' }));
  #espera = 0;
  #falloAlValidar = false;
  readonly #avisos = new PanelAvisos({
    desarrollo: (si) => void this.#doc.aplicar({ tipo: 'datos', desarrollo: si }),
    irA: (casilla) => this.#resaltar(casilla),
  });
  readonly #prueba = new Prueba(() => {
    this.#ventana.inert = false;
    this.#probado = true;
    this.#lienzo.refrescar();
    this.#alVolver?.();
    this.#alVolver = null;
  }, () => (this.#completado = true));
  /** Mientras dura el tutorial, el nivel no se guarda ni deja rastro. */
  #tutor: Tutor | null = null;
  #probado = false;
  #completado = false;
  /** Quien espera a que se vuelva de una prueba. */
  #alVolver: (() => void) | null = null;
  /** Brazo en el que se acaba de poner un límite: se enseña como ha quedado hasta que el ratón va a otro sitio. */
  #recienPuesto = false;
  /** Lo del nivel entero. Se llena en el constructor, cuando se sabe el modo. */
  readonly #datosNivel = elemento('div', 'datos-nivel');
  /** Cuánto hay en el nivel: se ve sin nada seleccionado. */
  readonly #cuentas = explicado(elemento('p', 'cuentas'), 'cuentas');
  readonly #ancho = this.#campoTamano('ancho', 'E');
  readonly #alto = this.#campoTamano('alto', 'S');
  readonly #propiedades = new PanelPropiedades({
    cambiar: (cambios) => void this.#doc.aplicar({ tipo: 'cambiar', casillas: this.#pistas(), cambios }),
    aplicar: (comando, gesto) => void this.#doc.aplicar(comando, gesto),
    ponerBloque: (bloque) => this.#ponerBloqueASeleccion(bloque),
    seleccionar: (s) => this.#elegir(s),
    soltar: () => this.#elegir(null),
    pintar: (canvas, p) => {
      const escala = window.devicePixelRatio || 1;
      const lado = LADO_DIBUJO * escala;
      Object.assign(canvas, { width: lado, height: lado });
      pintarSello(canvas.getContext('2d')!, { clase: 'recorte', ancho: 1, alto: 1, pistas: [{ ...p, x: 0, y: 0 }] }, this.#imagenes, { x: 0, y: 0, lado, escala }, { x: 0, y: 0 });
    },
    probarDesde: () => this.#probar(true),
    borrar: () => this.#vaciar(),
  }, this.#datosNivel);
  /** Todo menos la prueba. */
  readonly #ventana = elemento('div', 'ventana');
  readonly #imagenes: Imagenes;
  readonly #lienzo: Lienzo;
  readonly #paleta: Paleta;
  readonly #niveles = this.#boton('', 'niveles', () => void this.#verNiveles());
  /** Los que había en la carpeta la última vez que se miró. */
  #enDisco: Textos = {};
  readonly #borradores: LugarBorradores;
  #esperaBorrador = 0;
  #borradorFalla = false;
  /** Ya se le ha pedido al navegador que conserve lo guardado. */
  #pidioQuedarse = false;
  #guardando = false;
  /** Ofrece recuperar lo que quedó sin guardar. No impide trabajar. */
  readonly #oferta = explicado(elemento('div', 'oferta'), 'oferta');
  /** Los que dejaron páginas que ya no están. */
  #pendientes: readonly Borrador[] = [];
  readonly #deshacer = this.#conIcono('deshacer', '', 'deshacer', () => this.#historia('deshacer'));
  readonly #rehacer = this.#conIcono('rehacer', '', 'rehacer', () => this.#historia('rehacer'));
  readonly #mandos: Readonly<Record<'seleccionar' | 'zona' | 'bloque' | 'pintar' | 'borrar', HTMLButtonElement>> = {
    seleccionar: this.#conIcono('flecha', 'Seleccionar', 'seleccionar', () => this.#usar(SELECCIONAR)),
    zona: this.#conIcono('zona', 'Selección múltiple', 'zona', () => this.#usar(ZONA)),
    bloque: this.#conIcono('bloque', 'Elegir', 'bloque', () => this.#usar(BLOQUE)),
    pintar: this.#conIcono('pincel', 'Pintar', 'pintar', () => this.#usar(PINTAR)),
    borrar: this.#conIcono('borrar', 'Borrar', 'borrar', () => this.#usar(BORRAR)),
  };
  /** Número del bloque elegido, y una muestra de su color. */
  readonly #numero = explicado(elemento('input'), 'zonaNumero');
  readonly #muestra = elemento('i', 'muestra');
  readonly #colores = this.#conIcono('colores', 'Colores', 'colores', () => this.#alternarColores());
  readonly #nueva = this.#boton('Nueva', 'nueva', () => this.#elegirBloque(siguienteLibre(this.#doc.nivel.pistas)));
  readonly #casilla = explicado(elemento('output', 'casilla'), 'casilla');
  readonly #mensaje = explicado(elemento('output', 'mensaje'), 'mensaje');
  readonly #irA = explicado(elemento('input'), 'irA');
  readonly #zoom = this.#boton('100 %', 'zoom', () => this.#abrirZoom());
  readonly #menuZoom = elemento('div', 'menu-zoom');
  readonly #pedirAyuda = this.#conIcono('ayuda', 'Ayuda', 'ayuda', () => this.#ayuda.alternar());
  readonly #ayuda: ModoAyuda;
  /** Lo que se veía al ponerla, si con ella se ha movido algo: al quitarla vuelve. */
  #antesDeAyuda: { readonly pestana: HTMLElement; vista: Vista | null } | null = null;
  /** La última casilla explicada: desde ella se pasea con las flechas. */
  #paseo: Casilla | null = null;

  /** `sesion`: distinta en cada página abierta. */
  constructor(donde: HTMLElement, sesion: string, propio: boolean) {
    this.#propio = propio;
    this.#borradores = propio ? new BorradoresPropios(propios, sesion) : new Borradores(() => localStorage, sesion);
    this.#llenarDatosNivel();
    if (propio) alCambiarFuera((id) => void this.#cambiadoFuera(id));
    this.#actual = abrirDocumento(nivelNuevo('nuevo'), null);
    const imagenes = (this.#imagenes = new Imagenes(() => {
      this.#lienzo.repintar();
      this.#paleta.repintar();
    }));
    this.#paleta = new Paleta(imagenes, {
      trazar: () => this.#usar(TRAZAR),
      elegir: (sello) => this.#usar({ clase: 'poner', sello }),
      arrastrar: (sello, x, y) => {
        this.#enElAire = sello;
        this.#punto = this.#lienzo.puntoBajo(x, y);
        this.#apuntar(this.#punto && casillaDe(this.#punto));
      },
      soltar: (sello, x, y) => {
        this.#enElAire = null;
        this.#punto = this.#lienzo.puntoBajo(x, y);
        const casilla = this.#punto && casillaDe(this.#punto);
        if (casilla) this.#poner(sello, casilla, Symbol('soltar'));
        if (casilla) this.#escribirCartel(sello, casilla);
        this.#apuntar(casilla);
        this.#lienzo.refrescar();
      },
      cancelar: () => {
        this.#enElAire = null;
        this.#lienzo.refrescar();
      },
    }, propio);
    this.#lienzo = new Lienzo(this.#doc.nivel, imagenes, {
      empezar: (boton, punto) => this.#empezar(boton, casillaDe(punto)),
      dobleClic: (punto) => {
        const { clase, casilla } = loQueHay(this.#en, punto);
        if (this.#herramienta.clase === 'seleccionar' && clase === 'pista') this.#elegir({ clase: 'bloque', bloque: this.#en(casilla)!.bloque });
      },
      apuntar: (punto, teclas) => {
        this.#punto = punto;
        this.#teclas = teclas;
        this.#apuntar(punto && casillaDe(punto));
      },
      redimensionar: (lado, cuanto) => this.#redimensionar(lado, cuanto),
      encima: () => this.#encima(),
      alMoverVista: (vista) => {
        this.#zoom.textContent = `${Math.round((100 * vista.lado) / LADO_NORMAL)} % ▾`;
        this.#menuZoom.hidden = true;
        this.#ayuda?.vistaMovida();
      },
    });
    this.#oferta.hidden = true;
    this.#ayuda = this.#crearAyuda();
    this.#ventana.append(this.#crearBarra(), this.#ayuda.franja, this.#oferta, this.#crearPiezas(), this.#crearCentro(), this.#crearLateral(), this.#crearPie());
    donde.append(this.#ventana, this.#prueba.raiz);
    window.addEventListener('keydown', (e) => this.#tecla(e));
    // Al pulsar Control o Mayúsculas cambia lo que hará el clic, aunque el ratón no se mueva.
    for (const tipo of ['keydown', 'keyup'] as const) {
      window.addEventListener(tipo, (e) => {
        if (e.key !== 'Control' && e.key !== 'Shift' && e.key !== 'Meta') return;
        this.#teclas = { control: e.ctrlKey || e.metaKey, mayusculas: e.shiftKey };
        this.#apuntar(this.#cursor);
      });
    }
    window.addEventListener('keyup', (e) => {
      if (e.code === 'Space') this.#lienzo.espacio = false;
    });
    window.addEventListener('blur', () => {
      this.#lienzo.espacio = false;
      this.#paleta.cancelar();
    });
    window.addEventListener('beforeunload', (e) => {
      if (!this.#saliendo && !this.#tutor && [...this.#abiertos.values()].some(sinGuardar)) e.preventDefault();
    });
    // Al cerrar o cambiar de pestaña no se espera: puede no haber otra ocasión.
    window.addEventListener('pagehide', () => this.#apuntarBorrador());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.#apuntarBorrador();
    });
    this.#usar(SELECCIONAR);
  }

  readonly #en = (c: Casilla): PistaNivel | undefined => this.#actual.doc.en(c);

  get #doc(): Documento {
    return this.#actual.doc;
  }

  /** El nivel tal como está. Para las pruebas desde la consola. */
  get nivel(): Nivel {
    return this.#doc.nivel;
  }

  // ---------- Ayuda ----------

  #crearAyuda(): ModoAyuda {
    /** Antes de mover la vista. */
    const recordar = (): void => void (this.#antesDeAyuda!.vista ??= this.#lienzo.vista);
    return new ModoAyuda(this.#ventana, this.#pedirAyuda, {
      tablero: this.#lienzo.caja,
      enTablero: (x, y) => {
        const regla = this.#lienzo.reglaBajo(x, y);
        if (regla) return { ayuda: MANDOS.reglas, caja: regla };
        const casilla = this.#lienzo.casillaBajo(x, y);
        return casilla && dentro(this.#doc.nivel, casilla) ? this.#explicarCasilla(casilla) : { ayuda: MANDOS.tablero, caja: null };
      },
      pasear: (dx, dy) => {
        const { ancho, alto, inicio } = this.#doc.nivel;
        const de = this.#paseo ?? inicio ?? { x: 0, y: 0 };
        const paso = this.#paseo ? { x: dx, y: dy } : { x: 0, y: 0 }; // la primera vez se dice dónde se está
        const casilla = { x: Math.max(0, Math.min(ancho - 1, de.x + paso.x)), y: Math.max(0, Math.min(alto - 1, de.y + paso.y)) };
        recordar();
        this.#lienzo.asegurar(casilla);
        return this.#explicarCasilla(casilla);
      },
      rueda: (e) => {
        recordar();
        this.#lienzo.rueda(e);
      },
      mirar: (que) => this.#paleta.abrir(que),
      tutorial: () => void this.#salirA(DIRECCION_TUTORIAL),
      alCambiar: (puesto) => {
        if (puesto) {
          this.#lienzo.cancelar();
          this.#paleta.cancelar();
          this.#lienzo.espacio = false;
          this.#menuZoom.hidden = true;
          this.#punto = null;
          this.#apuntar(null);
          this.#paseo = null;
          this.#antesDeAyuda = { pestana: this.#paleta.abierta, vista: null };
          return;
        }
        const antes = this.#antesDeAyuda!;
        this.#antesDeAyuda = null;
        this.#paleta.abrir(antes.pestana);
        if (antes.vista) this.#lienzo.volverA(antes.vista);
      },
    });
  }

  #explicarCasilla(casilla: Casilla): EnTablero {
    this.#paseo = casilla;
    const { inicio } = this.#doc.nivel;
    const tunel = (tunelEntero(this.#en, casilla) ?? []).flatMap((c) => this.#en(c) ?? []);
    return { ayuda: ayudaCasilla(casilla, this.#en(casilla), { tunel, esInicio: inicio?.x === casilla.x && inicio.y === casilla.y }), caja: this.#lienzo.cajaDe(casilla) };
  }

  // ---------- Tutorial ----------

  /** Con un nivel recién creado, y solo la primera vez. */
  async invitar(): Promise<void> {
    if (!primeraVez()) return;
    recordarVisto();
    const si = await preguntar('¿Primera vez por aquí?', ['En dos minutos construyes un nivel de verdad y lo juegas.'], [{ texto: '¡Enséñame!', valor: true }], 'Ahora no');
    if (si) this.empezarTutorial();
  }

  /** En un nivel aparte. Solo en los propios. */
  empezarTutorial(): void {
    recordarVisto();
    const id = nuevoId();
    this.#probado = this.#completado = false;
    this.#abiertos.clear();
    this.#tutor?.quitar();
    this.#tutor = new Tutor(this.#ventana.querySelector('.centro')!, {
      momento: () => this.#momento(),
      probando: () => this.#prueba.abierta || hayDialogo() || this.#ayuda.puesto,
      donde: (s) => this.#mandoDe(s),
      probar: () => this.#ventana.querySelector<HTMLElement>('.probar')!,
      guiar: (casillas) => this.#lienzo.guiar(casillas),
      saltar: () => {
        this.#saliendo = true;
        location.replace(direccionEditor());
      },
      terminar: () => void this.#terminarTutorial(),
    });
    this.#pasarA(id, abrirDocumento({ ...nivelNuevo(id), nombre: 'Mi primer nivel' }, null));
    this.#usar(TRAZAR);
  }

  #momento(): Momento {
    const { doc, bloque, validacion } = this.#actual;
    const { clase } = this.#herramienta;
    return {
      nivel: doc.nivel,
      bloque,
      avisos: validacion?.texto === doc.texto ? validacion.respuesta.avisos.map((a) => a.codigo) : null,
      usando: this.#herramienta.clase === 'poner' ? this.#herramienta.sello : clase === 'trazar' || clase === 'pintar' ? clase : null,
      probado: this.#probado,
    };
  }

  #mandoDe(s: Exclude<Senal, { casillas: unknown }>): HTMLElement | undefined {
    if ('pieza' in s) return this.#paleta.boton(s.pieza);
    switch (s.mando) {
      case 'trazo': return this.#paleta.boton('trazo');
      case 'nueva': return this.#nueva;
      case 'pintar': return this.#mandos.pintar;
      case 'estado': return this.#avisos.linea;
    }
  }

  async #terminarTutorial(): Promise<void> {
    this.#tutor?.quitar();
    for (;;) {
      const probar = { texto: this.#probado ? 'Probarlo otra vez' : 'Probarlo', valor: 'probar' as const };
      const conservar = { texto: 'Conservarlo', valor: 'si' as const };
      const que = await preguntar<'probar' | 'si' | 'no'>(
        this.#completado ? '¡Lo has completado!' : '¡Tu primer nivel ya se puede jugar!',
        [`Tiene su camino, dos ${Z.varios}, una llave y EUREKA. Lo demás es inventar.`, ...(this.#completado ? [] : ['Si lo pruebas: delante del túnel, la llave se usa con Espacio.'])],
        [...(this.#completado ? [conservar, probar] : [probar, conservar]), { texto: 'Tirarlo y empezar otro', valor: 'no', peligro: true }],
        'Seguir sin guardarlo',
      );
      if (que !== 'probar') return this.#acabarTutorial(que);
      this.#probar();
      if (this.#prueba.abierta) await new Promise<void>((volver) => (this.#alVolver = volver));
    }
  }

  async #acabarTutorial(que: 'si' | 'no' | null): Promise<void> {
    if (que === 'no') {
      this.#saliendo = true;
      location.replace(direccionEditor());
      return;
    }
    // Desde aquí es un nivel propio como cualquiera.
    this.#tutor = null;
    void this.#apuntarBorrador();
    if (que === 'si') await this.#guardar();
  }

  // ---------- Niveles ----------

  /** Lo que se enseña como nombre del nivel. */
  get #rotulo(): string {
    return this.#doc.nivel.nombre ?? (this.#propio ? SIN_NOMBRE : this.#nombre);
  }

  /**
   * Abre uno de los propios o, sin `pedido`, uno nuevo. Si no está, se va a Mis niveles, que lo explica: devuelve `false`.
   * `vivas`: páginas que siguen abiertas; lo que tienen a medias es suyo.
   */
  async empezarPropio(pedido: string | null, vivas: ReadonlySet<string>): Promise<boolean> {
    if (pedido === null) {
      const nombres = await propios.lista().then(({ niveles }) => niveles.map((f) => f.nombre), (error: unknown) => {
        this.#avisar(`Podrás crear y probar, pero no guardar: ${porQueNoGuarda(error)}. Expórtalo antes de salir.`);
        return [];
      });
      const id = nuevoId();
      this.#pasarA(id, abrirDocumento({ ...nivelNuevo(id), nombre: nombreSiguiente(NOMBRE_NUEVO, nombres) }, null));
      this.#usar(TRAZAR);
      return true;
    }
    try {
      const texto = await propios.leer(pedido);
      const dejado = (await this.#borradores.ajenos()).find((b) => b.nombre === pedido && !vivas.has(b.sesion));
      if (texto !== null) {
        this.#enDisco = { [pedido]: texto };
        this.#pasarA(pedido, abrirDocumento({ ...leerNivel(texto), id: pedido }, texto));
        return true;
      }
      if (dejado) {
        // Nunca se guardó, o se borró después: lo que hay es lo que quedó a medias.
        this.#pasarA(pedido, abrirDocumento(nivelNuevo(pedido), null));
        await this.#traer(dejado);
        return true;
      }
    } catch (error) {
      if (error instanceof ErrorNivel) await informarFallo('Este nivel está estropeado y no se puede leer', error);
    }
    this.#saliendo = true;
    location.replace(direccionMisNiveles('', 'no-esta'));
    return false;
  }

  /** Otra pestaña ha guardado o borrado el que está abierto. Al guardar se vuelve a preguntar; esto lo dice cuanto antes. */
  async #cambiadoFuera(id: string): Promise<void> {
    const abierto = this.#abiertos.get(id);
    if (!abierto || abierto.base === null) return;
    const texto = await propios.leer(id).catch(() => abierto.base);
    if (texto === abierto.base || this.#abiertos.get(id) !== abierto) return;
    this.#avisar(texto === null ? 'Han borrado este nivel en otra pestaña. Si lo guardas, vuelve.' : 'Este nivel ha cambiado en otra pestaña. Al guardar se te preguntará cuál se queda.');
  }

  /** Abre el pedido o, si no está o no se lee, el primero que se pueda. Nunca deja el editor sin nivel. */
  async empezar(pedido: string): Promise<void> {
    try {
      this.#enDisco = await leerNiveles();
    } catch (error) {
      this.nuevo();
      return this.#avisar(`No se ve la carpeta de niveles: ${(error as Error).message}.`);
    }
    for (const id of new Set([pedido, 'n1', ...Object.keys(this.#enDisco)])) {
      try {
        if (!Object.hasOwn(this.#enDisco, id)) continue;
        this.#pasarA(id, abrirDocumento({ ...leerNivel(this.#enDisco[id]), id }, this.#enDisco[id]!));
        if (id !== pedido) this.#avisar(`${pedido} no existe o no se puede leer. Se abre ${id}.`);
        return;
      } catch {
        // Estropeado: se prueba con el siguiente. En la lista de niveles se ve por qué.
      }
    }
    this.nuevo();
  }

  /** Abre un nivel de la lista, o vuelve a él si ya estaba abierto. */
  async abrir(nombre: string): Promise<void> {
    const peticion = ++this.#peticion;
    let abierto = this.#abiertos.get(nombre);
    if (!abierto) {
      try {
        this.#enDisco = await leerNiveles();
        const texto = Object.hasOwn(this.#enDisco, nombre) ? this.#enDisco[nombre]! : null;
        if (texto === null) throw new Error('ya no existe');
        abierto = abrirDocumento({ ...leerNivel(texto), id: nombre }, texto);
      } catch (error) {
        if (peticion === this.#peticion) await informarFallo(`No se puede abrir ${nombre}`, error);
        return;
      }
      if (peticion !== this.#peticion) return; // mientras se leía se ha pedido otro
    }
    this.#pasarA(nombre, abierto);
  }

  /** `nombre`: el que se quiere que tenga. Si ya hay uno así, otro parecido. */
  nuevo(nombre = 'nuevo'): void {
    this.#peticion++;
    const libre = this.#libre(nombre);
    this.#pasarA(libre, abrirDocumento(nivelNuevo(libre), null));
    this.#usar(TRAZAR);
  }

  #libre(nombre: string): string {
    if (this.#propio) return nuevoId();
    return nombreLibre(nombre, (n) => this.#abiertos.has(n) || Object.hasOwn(this.#enDisco, n));
  }

  async #verNiveles(): Promise<void> {
    if (this.#propio) return this.#salirA(direccionMisNiveles(this.#nombre));
    if (hayDialogo()) return;
    this.#lienzo.cancelar();
    try {
      this.#enDisco = await leerNiveles();
    } catch (error) {
      this.#avisar(`No se ve la carpeta de niveles: ${(error as Error).message}.`); // se sigue con los de antes
    }
    if (hayDialogo()) return;
    const eleccion = await elegirNivel({
      textos: this.#enDisco,
      abiertos: new Map([...this.#abiertos].map(([n, a]) => [n, { nivel: a.doc.nivel, sinGuardar: sinGuardar(a) }])),
      actual: this.#nombre,
      nodos: MUNDO_DEV.nodos,
      borradores: this.#pendientes,
      imagenes: this.#imagenes,
    });
    switch (eleccion?.tipo) {
      case 'abrir': return this.abrir(eleccion.nombre);
      case 'crear': return this.nuevo(eleccion.nombre);
      case 'nuevo': return this.nuevo();
      case 'importar': return this.#importar();
      case 'exportar': return this.#exportar();
      case 'recuperar': return this.#recuperar(eleccion.borrador);
      case 'descartar': return this.#descartar(eleccion.borrador);
    }
  }

  /** Con un nivel propio a medias ofrece guardarlo: dejarlo así sería perderlo de vista. */
  async #salirA(direccion: string): Promise<void> {
    if (hayDialogo() || this.#saliendo) return;
    this.#lienzo.cancelar();
    if (this.#propio && !this.#tutor) {
      if (sinGuardar(this.#actual)) {
        const que = await preguntar('¿Guardar antes de salir?', [`«${this.#rotulo}» tiene cambios sin guardar.`], [{ texto: 'Guardar y salir', valor: 'si' }, { texto: 'Salir sin guardar', valor: 'no', peligro: true }]);
        if (que === null) return;
        if (que === 'si') await this.#guardar();
        if (que === 'si' && sinGuardar(this.#actual)) return; // no se ha podido, y ya se ha dicho por qué
      }
      this.#saliendo = true;
      clearTimeout(this.#esperaBorrador);
      await this.#borradores.quitar(this.#nombre);
    }
    if (this.#tutor) this.#saliendo = true;
    location.assign(direccion);
  }

  // ---------- Guardar ----------

  /** Lo que iría a su sitio. `nombre`: el de su archivo, que es también su id. */
  #textoDeArchivo(nombre: string, { doc }: Abierto): string {
    return this.#propio ? textoPropio(doc.nivel, nombre) : escribirNivel({ ...doc.nivel, id: nombre });
  }

  async #guardar(): Promise<void> {
    if (this.#tutor) return this.#avisar('Este es de prácticas: al terminar el tutorial podrás conservarlo.');
    if (this.#propio) return this.#escribir(this.#nombre, this.#actual, this.#nombre, this.#actual.base);
    if (!PUEDE_GUARDAR) return this.#avisar('Aquí no se puede guardar en el proyecto. Usa Exportar, en Niveles.');
    if (this.#actual.base === null) return this.#guardarComo();
    await this.#escribir(this.#nombre, this.#actual, this.#nombre, this.#actual.base);
  }

  async #guardarComo(): Promise<void> {
    if (this.#propio) return this.#guardar();
    if (!PUEDE_GUARDAR) return this.#avisar('Aquí no se puede guardar en el proyecto. Usa Exportar, en Niveles.');
    const [antes, abierto] = [this.#nombre, this.#actual];
    const pedido = await pedirNombreDelJuego('Guardar como', this.#rotulo, 'Guardar');
    if (pedido === null) return;
    const { id: nuevo, nombre } = pedido;
    const llamado = abierto.doc.aplicar({ tipo: 'datos', nombre });
    await this.#guardarEn(nuevo, antes, abierto);
    if (llamado && abierto.doc.conCambios) abierto.doc.deshacer(); // al final no se ha guardado: tampoco cambia de nombre
  }

  async #guardarEn(nuevo: string, antes: string, abierto: Abierto): Promise<void> {
    if (nuevo === antes && abierto.base !== null) return this.#escribir(antes, abierto, antes, abierto.base);
    const otro = nuevo === antes ? undefined : this.#abiertos.get(nuevo);
    if (otro && sinGuardar(otro)) {
      const si = await preguntar(`${nuevo} está abierto y sin guardar`, ['Si sigues, se pierde lo que has cambiado en él.'], [{ texto: 'Sustituirlo', valor: true, peligro: true }]);
      if (!si) return;
    }
    await this.#escribir(antes, abierto, nuevo, null);
  }

  /** Guarda lo abierto como `antes` con el nombre `nombre`. Si en su archivo no hay lo que se esperaba, pregunta. */
  async #escribir(antes: string, abierto: Abierto, nombre: string, base: string | null): Promise<void> {
    if (this.#guardando) return;
    this.#guardando = true;
    try {
      for (let esperado = base; ; ) {
        const texto = this.#textoDeArchivo(nombre, abierto);
        const r = await (this.#propio ? propios.guardar(nombre, texto, esperado) : guardarEnDisco(nombre, texto, esperado));
        if (r.estado === 'guardado') return this.#guardado(antes, abierto, nombre, r.texto);
        if (r.estado === 'rechazado') return void (await preguntar('No se ha guardado', [`${r.motivo[0]!.toUpperCase()}${r.motivo.slice(1)}.`, this.#propio ? 'Tu trabajo sigue aquí. Usa Exportar para llevártelo en un archivo.' : 'Tu trabajo sigue aquí. También puedes exportarlo, en Niveles.'], []));
        const que = await (this.#propio
          ? preguntar(
              r.texto === null ? 'Han borrado este nivel' : 'Este nivel ha cambiado en otra pestaña',
              [r.texto === null ? 'Se borró en otra pestaña mientras lo editabas.' : 'Se guardó después de que lo abrieras aquí. Puedes quedarte con los dos.'],
              r.texto === null
                ? [{ texto: 'Guardarlo de nuevo', valor: 'pisar' as const }]
                : [{ texto: 'Guardar el mío aparte', valor: 'otro' as const }, { texto: 'Sustituirlo por el mío', valor: 'pisar' as const, peligro: true }],
            )
          : r.estado === 'existe'
          ? preguntar(`Ya existe ${nombre}`, ['Si lo sustituyes, lo que tiene ahora se pierde.'], [{ texto: 'Sustituirlo', valor: 'pisar', peligro: true }])
          : preguntar(
              r.texto === null ? `Han borrado ${nombre}` : `${nombre} ha cambiado en el disco`,
              [r.texto === null ? 'Su archivo ya no está en la carpeta.' : 'Alguien, u otra pestaña, lo ha guardado después de que lo abrieras. Si sigues, eso se pierde.'],
              [{ texto: 'Guardar como…', valor: 'otro' }, { texto: r.texto === null ? 'Guardarlo de nuevo' : 'Sustituirlo', valor: 'pisar', peligro: r.texto !== null }],
            ));
        if (que === 'otro') {
          this.#guardando = false;
          if (this.#propio) {
            const suyo = leerNivel(r.texto).nombre;
            abierto.doc.aplicar({ tipo: 'datos', nombre: nombreSiguiente(this.#rotulo, suyo === undefined ? [] : [suyo]) });
            return this.#escribir(antes, abierto, nuevoId(), null);
          }
          return void (await this.#guardarComo());
        }
        if (que !== 'pisar') return this.#avisar('No se ha guardado.');
        esperado = r.texto; // justo eso es lo que se ha aceptado perder: si cambia otra vez, vuelve a preguntar
      }
    } finally {
      this.#guardando = false;
    }
  }

  #guardado(antes: string, abierto: Abierto, nombre: string, texto: string): void {
    this.#enDisco = { ...this.#enDisco, [nombre]: texto };
    abierto.base = texto;
    if (nombre !== antes) {
      this.#abiertos.delete(antes); // el original sigue en su archivo como estaba (E4)
      void this.#borradores.quitar(antes);
      this.#abiertos.set(nombre, abierto);
      if (this.#actual === abierto) this.#nombre = nombre;
    }
    abierto.doc.renombrar(nombre);
    abierto.doc.marcarGuardado(texto);
    void this.#apuntarBorrador(nombre, abierto);
    if (this.#actual === abierto) this.#recordarEnDireccion();
    if (this.#propio) {
      if (antes === nombre && !this.#pidioQuedarse) {
        this.#pidioQuedarse = true;
        void navigator.storage?.persist?.().catch(() => {}); // que el navegador no lo tire si le falta sitio
      }
      return this.#avisar(`Guardado: «${this.#rotulo}». Está en Mis niveles.`);
    }
    this.#avisar(`Guardado: ${nombre}.json.${nombre !== antes && Object.hasOwn(this.#enDisco, antes) ? ` ${antes} queda como estaba.` : ''}${MUNDO_DEV.nodos.some((n) => n.nivel === nombre) ? ' Para jugarlo desde el mapa, recarga el juego.' : ''}`);
  }

  #exportar(): void {
    const archivo = nombreDeArchivo(this.#rotulo);
    descargar(archivo, this.#textoDeArchivo(this.#nombre, this.#actual));
    this.#avisar(`Exportado ${archivo} a tus descargas.`);
  }

  #importar(): void {
    pedirArchivo((archivo) => void this.#leerArchivo(archivo));
  }

  /** De Mis niveles al proyecto, con el nombre de archivo que se elija. El propio sigue como está. */
  async #copiarAlJuego(): Promise<void> {
    if (hayDialogo()) return;
    const pedido = await pedirNombreDelJuego('Copiar a los niveles del juego', this.#rotulo, 'Copiar');
    if (pedido === null) return;
    const { id } = pedido;
    const { nombre: _, ...nivel } = this.#doc.nivel;
    const texto = escribirNivel({ ...nivel, id, ...(pedido.nombre !== null && { nombre: pedido.nombre }) });
    let r = await guardarEnDisco(id, texto, null);
    while (r.estado === 'existe' || r.estado === 'cambiado') {
      if (!(await preguntar(`Ya existe ${id}`, ['Si lo sustituyes, lo que tiene ahora se pierde.'], [{ texto: 'Sustituirlo', valor: true, peligro: true }]))) return;
      r = await guardarEnDisco(id, texto, r.texto);
    }
    if (r.estado === 'rechazado') return void (await preguntar('No se ha copiado', [`${r.motivo}.`], []));
    this.#avisar(`Copiado a los del juego como ${id}.json.`);
  }

  /** Una copia de un nivel propio, tal como está ahora. Este sigue abierto. */
  async #duplicar(): Promise<void> {
    try {
      const { nombre } = await propios.agregar({ ...this.#doc.nivel, nombre: nombreSiguiente(this.#rotulo, [this.#rotulo]) });
      this.#avisar(`Copia guardada en Mis niveles: «${nombre}».`);
    } catch (error) {
      this.#avisar(`No se ha duplicado: ${porQueNoGuarda(error)}.`);
    }
  }

  /** Del juego a Mis niveles, tal como está ahora. */
  async #copiarAMisNiveles(): Promise<void> {
    const nodo = MUNDO_DEV.nodos.find((n) => n.nivel === this.#nombre);
    try {
      const { nombre } = await propios.agregar({ ...this.#doc.nivel, nombre: this.#doc.nivel.nombre ?? nodo?.nombre ?? this.#nombre });
      this.#avisar(`Copiado a Mis niveles como «${nombre}».`);
    } catch (error) {
      this.#avisar(`No se ha copiado: ${porQueNoGuarda(error)}.`);
    }
  }

  /** Se abre como un nivel sin guardar: no toca ninguno de los que hay. */
  async #leerArchivo(archivo: File): Promise<void> {
    try {
      const nivel = await leerArchivo(archivo);
      const suyo = nivel.nombre;
      const nombre = this.#libre(idValido(nivel.id) && !esIdPropio(nivel.id) ? nivel.id : archivoDe(suyo ?? 'importado'));
      this.#peticion++;
      const abierto = abrirDocumento({ ...nivel, id: nombre }, null);
      this.#pasarA(nombre, abierto);
      this.#apuntarBorrador();
      this.#avisar(`Importado${suyo && suyo !== nombre ? ` «${suyo}»` : ''} como ${nombre}${nombre === nivel.id || esIdPropio(nivel.id) ? '' : `, porque ya hay un ${nivel.id}`}. Falta guardarlo.`);
    } catch (error) {
      await informarFallo(`No se puede importar ${archivo.name}`, error);
    }
  }

  // ---------- Borradores ----------

  /** Deja apuntado en el navegador lo que falte por guardar, o quita lo apuntado si no falta nada. */
  #apuntarBorrador(nombre = this.#nombre, abierto = this.#actual): Promise<void> {
    clearTimeout(this.#esperaBorrador);
    if (!this.#abiertos.has(nombre) || this.#saliendo) return Promise.resolve();
    if (this.#tutor) {
      this.#anotar();
      return Promise.resolve();
    }
    if (!sinGuardar(abierto)) {
      void this.#borradores.quitar(nombre);
      this.#anotar();
      return Promise.resolve();
    }
    const anotar = (cabe: boolean): void => {
      this.#borradorFalla = !cabe;
      this.#anotar();
      if (cabe && this.#propio && abierto === this.#actual) this.#recordarEnDireccion(); // al recargar, sigue el mismo
    };
    const cabe = this.#borradores.poner(nombre, { ...abierto.doc.nivel, id: nombre }, abierto.base, Date.now());
    if (typeof cabe !== 'boolean') return cabe.then(anotar);
    anotar(cabe);
    return Promise.resolve();
  }

  #anotar(): void {
    const falta = sinGuardar(this.#actual);
    if (this.#tutor) this.#avisos.anotar('Nivel de prácticas. Al terminar podrás conservarlo.', false);
    else if (falta && this.#borradorFalla) this.#avisos.anotar('El navegador no deja apuntar el borrador: si cierras sin guardar, se pierde.', true);
    else this.#avisos.anotar(falta ? 'Sin guardar. Hay un borrador en este navegador.' : this.#actual.base === null ? 'Nivel nuevo, aún sin guardar.' : 'Guardado, sin cambios.', false);
  }

  /** Mira si quedó algo de otra vez. `vivas`: páginas que siguen abiertas; lo suyo no se ofrece. */
  async ofrecer(vivas: ReadonlySet<string>): Promise<void> {
    this.#pendientes = (await this.#borradores.ajenos()).filter((b) => {
      if (vivas.has(b.sesion)) return false;
      if (this.#propio && b.nombre !== this.#nombre) return false; // los de otros niveles se ven en Mis niveles
      const igual = this.#enDisco[b.nombre]?.replaceAll('\r\n', '\n') === escribirNivel(b.nivel);
      if (igual) void this.#borradores.descartar(b.clave); // al final sí se guardó
      return !igual;
    });
    this.#ponerOferta(this.#pendientes[0]);
  }

  #ponerOferta(b: Borrador | undefined): void {
    this.#oferta.hidden = !b;
    if (!b) return this.#oferta.replaceChildren();
    const mas = this.#pendientes.length - 1;
    this.#oferta.replaceChildren(
      elemento('span', '', this.#propio ? `Quedaron cambios sin guardar, ${cuandoFue(b.cuando, Date.now())}.` : `Quedó sin guardar ${b.nombre}, ${cuandoFue(b.cuando, Date.now())}.${mas ? ` Y ${mas} más, en Niveles.` : ''}`),
      explicado(boton('Recuperar', () => void (this.#propio ? this.#traer(b) : this.#recuperar(b))), 'recuperar'),
      explicado(boton('Descartar', () => void this.#descartar(b)), 'descartar'),
      explicado(boton('Ahora no', () => this.#ponerOferta(undefined)), 'ahoraNo'),
    );
  }

  /** En los propios se trae al nivel abierto, como un cambio que se puede deshacer. */
  async #traer(b: Borrador): Promise<void> {
    this.#doc.aplicar(convertirEn(this.#doc.nivel, b.nivel));
    this.#quitarPendiente(b);
    await this.#apuntarBorrador();
    if (!this.#borradorFalla) void this.#borradores.descartar(b.clave);
    const otro = this.#actual.base !== null && b.base !== this.#actual.base;
    this.#avisar(`Recuperado, de ${cuandoFue(b.cuando, Date.now())}. Falta guardarlo.${otro ? ' El nivel se guardó después de dejarlo: con Ctrl+Z vuelves a ese.' : ''}`);
  }

  /** Vuelve como un cambio más sobre lo que había guardado: se puede deshacer, y no toca el archivo hasta guardar. */
  async #recuperar(b: Borrador): Promise<void> {
    this.#peticion++;
    const abierto = this.#abiertos.get(b.nombre);
    const chocan = abierto !== undefined && sinGuardar(abierto);
    const nombre = chocan ? this.#libre(b.nombre) : b.nombre;
    const base = chocan ? null : b.base;
    let antes = nivelNuevo(nombre);
    try {
      if (base !== null) antes = { ...leerNivel(base), id: nombre };
    } catch {
      // Lo guardado estaba estropeado: se empieza de uno vacío.
    }
    const nuevo = abrirDocumento(antes, base);
    nuevo.doc.aplicar(convertirEn(antes, b.nivel));
    if (abierto && !chocan) this.#abiertos.delete(nombre);
    this.#pasarA(nombre, nuevo);
    await this.#apuntarBorrador();
    if (!this.#borradorFalla) void this.#borradores.descartar(b.clave); // ya está en el de esta página
    this.#quitarPendiente(b);
    this.#avisar(`Recuperado ${nombre}, de ${cuandoFue(b.cuando, Date.now())}. Falta guardarlo.`);
  }

  async #descartar(b: Borrador): Promise<void> {
    const si = await preguntar(this.#propio ? '¿Descartar esos cambios?' : `¿Descartar el borrador de ${b.nombre}?`, [`Es de ${cuandoFue(b.cuando, Date.now())} y no se puede recuperar después. ${this.#propio ? 'El nivel guardado' : 'El archivo guardado'} no cambia.`], [{ texto: 'Descartarlo', valor: true, peligro: true }]);
    if (!si) return;
    void this.#borradores.descartar(b.clave);
    this.#quitarPendiente(b);
  }

  #quitarPendiente(b: Borrador): void {
    this.#pendientes = this.#pendientes.filter((p) => p !== b);
    this.#ponerOferta(this.#pendientes[0]);
  }

  /** Así, al recargar la página se abre el mismo nivel. */
  #recordarEnDireccion(): void {
    if (this.#actual.base === null && !(this.#propio && sinGuardar(this.#actual))) return;
    const direccion = new URL(location.href);
    if (direccion.searchParams.get('nivel') === this.#nombre) return;
    direccion.searchParams.set('nivel', this.#nombre);
    direccion.searchParams.delete(PARAMETRO_TUTORIAL); // al recargar no se empieza de nuevo
    history.replaceState(null, '', direccion);
  }

  #pasarA(nombre: string, abierto: Abierto): void {
    this.#lienzo.cancelar();
    if (this.#nombre) {
      this.#actual.vista = this.#lienzo.vista;
      void this.#apuntarBorrador();
    }
    if (!this.#abiertos.has(nombre)) abierto.doc.alCambiar((corrido) => this.#alCambiar(corrido));
    this.#abiertos.set(nombre, abierto);
    this.#actual = abierto;
    this.#nombre = nombre;
    this.#seleccion = null;
    this.#resaltada = null;
    this.#noValidar();
    this.#falloAlValidar = false;
    this.#lienzo.abrir(this.#doc.nivel, abierto.vista);
    this.#recordarEnDireccion();
    this.#validar();
    this.#ponerEstado();
  }

  // ---------- Cambios ----------

  #alCambiar(corrido: Casilla): void {
    const { nivel } = this.#doc;
    this.#seleccion &&= revisar(this.#seleccion, nivel, this.#en, corrido);
    const correr = (c: Casilla | null): Casilla | null => {
      const movida = c && { x: c.x + corrido.x, y: c.y + corrido.y };
      return movida && dentro(nivel, movida) ? movida : null;
    };
    this.#resaltada = correr(this.#resaltada);
    const { validacion } = this.#actual;
    if (validacion && (corrido.x || corrido.y)) {
      // Al correrse todo, las casillas de los avisos van detrás hasta que se vuelva a mirar.
      const { respuesta } = validacion;
      this.#actual.validacion = { ...validacion, respuesta: { ...respuesta, avisos: respuesta.avisos.map((a) => ({ ...a, casillas: a.casillas.flatMap((c) => correr(c) ?? []) })) } };
    }
    this.#validarLuego();
    clearTimeout(this.#esperaBorrador);
    this.#esperaBorrador = setTimeout(() => this.#apuntarBorrador(), ESPERA_BORRADOR_MS);
    this.#lienzo.mostrar(nivel, corrido);
    this.#ponerEstado();
  }

  #ponerEstado(): void {
    const { nivel, puedeDeshacer, puedeRehacer } = this.#doc;
    const rotulo = rotuloNivel(this.#rotulo, sinGuardar(this.#actual));
    if (document.activeElement !== this.#titulo) this.#titulo.value = nivel.nombre ?? '';
    this.#titulo.classList.toggle('con-cambios', sinGuardar(this.#actual));
    this.#deshacer.disabled = !puedeDeshacer;
    this.#rehacer.disabled = !puedeRehacer;
    this.#ancho.value = String(nivel.ancho);
    this.#alto.value = String(nivel.alto);
    this.#niveles.textContent = `${rotulo} ▾`;
    this.#contar();
    document.title = `${rotulo} · Editor de Road to Eureka`;
    this.#anotar();
    this.#ponerBloque();
    this.#ponerAvisos();
    this.#describir();
  }

  #contar(): void {
    const { pistas } = this.#doc.nivel;
    const objetos = pistas.filter((p) => p.item && !esDeTunel(p.item)).length;
    const secretos = contarSecretos(pistas);
    const n = (cuantos: number, uno: string, varios: string): string => `${cuantos} ${cuantos === 1 ? uno : varios}`;
    this.#cuentas.textContent = [
      cuantas(pistas.length), n(new Set(pistas.map((p) => p.bloque)).size, Z.uno, Z.varios), n(objetos, 'objeto', 'objetos'), n(secretos, 'secreto', 'secretos')
    ].join(' · ');
  }

  // ---------- Validar y probar ----------

  /** Ni la que está en marcha ni la que está al caer. */
  #noValidar(): void {
    clearTimeout(this.#espera);
    this.#espera = 0;
    this.#validador.cancelar();
  }

  /** Siempre al día, sin que se note: cuando se para de editar, y en otro hilo. */
  #validarLuego(): void {
    clearTimeout(this.#espera);
    this.#espera = setTimeout(() => (this.#lienzo.ocupado ? this.#validarLuego() : this.#validar()), esperaValidar(this.#doc.nivel.pistas.length));
  }

  #validar(): void {
    clearTimeout(this.#espera);
    this.#espera = 0;
    const abierto = this.#actual;
    const { nivel, texto } = abierto.doc;
    this.#falloAlValidar = false;
    this.#validador.pedir(nivel, (respuesta) => {
      this.#falloAlValidar = !respuesta;
      if (respuesta) abierto.validacion = { respuesta, texto };
      this.#ponerAvisos();
    });
    this.#ponerAvisos();
  }

  /** Cómo está el nivel según el último análisis. Mientras llega el siguiente vale ese: si no, parpadearía a cada cambio. */
  get #estado(): EstadoNivel {
    const { doc, validacion } = this.#actual;
    if (!validacion && this.#falloAlValidar) return { tono: 'avisos', texto: 'No se ha podido comprobar', avisos: [], marcas: [] };
    return estadoNivel(doc.nivel, validacion?.respuesta ?? null);
  }

  #ponerAvisos(): void {
    const { doc, validacion } = this.#actual;
    const estado = this.#estado;
    this.#avisos.mostrar(estado, doc.nivel.desarrollo ?? false);
    const casillas = [...new Map(estado.marcas.map((c) => [clave(c), { ...c, importante: false }])).values()];
    this.#lienzo.aspecto = { colores: this.#conColores, marcas: { casillas, viejas: validacion?.texto !== doc.texto } };
    this.#ponerPropiedades();
  }

  /** Avisos que tocan a alguna de esas casillas. */
  #avisosDe(casillas: readonly Casilla[]): readonly Aviso[] {
    const suyas = new Set(casillas.map(clave));
    return this.#estado.avisos.filter((a) => a.casillas.some((c) => suyas.has(clave(c))));
  }

  /** El panel de lo seleccionado y, si es una sola cosa con avisos, el comentario junto a ella. */
  #ponerPropiedades(): void {
    const s = this.#seleccion;
    const pistas = this.#pistas();
    const avisos = s && s.clase !== 'zona' && s.clase !== 'bloque' ? this.#avisosDe(pistas) : [];
    this.#propiedades.mostrar(s && { seleccion: s, pistas, nivel: this.#doc.nivel, avisos });
    this.#avisos.destacar(avisos);
    this.#ayuda.revisar();
    this.#lienzo.comentar(
      avisos.length && s && 'casilla' in s ? s.casilla : null,
      avisos.map(({ mensaje, importancia }) => elemento('p', importancia, mensaje)),
    );
  }

  /** `desdeAqui`: en la pista elegida en vez de en el inicio. */
  #probar(desdeAqui = false): void {
    if (this.#prueba.abierta) return;
    this.#lienzo.cancelar();
    this.#paleta.cancelar();
    const elegida = desdeAqui ? this.#elegida() : undefined;
    if (desdeAqui && !elegida) return this.#avisar('Elige una pista con Seleccionar para probar desde ella.');
    const lista = prepararPrueba(this.#doc.nivel, elegida ?? null);
    if ('motivo' in lista) return this.#avisar(lista.motivo);
    this.#ventana.inert = true; // ni el ratón ni el tabulador llegan al editor
    this.#prueba.abrir(lista.nivel, `Probando ${this.#rotulo} desde ${textoCasilla(lista.nivel.inicio!)}. No cuenta para tu partida.`);
  }

  // ---------- Zonas y secretos ----------

  #ponerBloque(): void {
    const { doc, bloque } = this.#actual;
    if (document.activeElement !== this.#numero) this.#numero.value = bloque;
    // El color que tiene o, si aún no lo lleva ninguna pista, el que tendría.
    const { pistas } = doc.nivel;
    const color = coloresDe(pistas).get(bloque) ?? coloresDe([{ x: 0, y: 0, bloque, tipo: 'pista', brazos: [], flechas: [] }]).get(bloque)!;
    this.#muestra.style.background = color;
  }

  /** El bloque de las pistas que se pongan desde ahora, y el del pincel. */
  #elegirBloque(bloque: string): void {
    this.#actual.bloque = bloque;
    this.#ponerBloque();
    this.#describir();
    this.#lienzo.refrescar();
  }

  /** Pasa lo seleccionado a un bloque. Un bloque entero que pasa a otro que ya existe se une a él, y queda elegido el conjunto. */
  #ponerBloqueASeleccion(bloque: string): void {
    const { doc } = this.#actual;
    const s = this.#seleccion;
    const casillas = this.#pistas();
    if (!s || !casillas.length) return;
    const habia = doc.nivel.pistas.filter((p) => p.bloque === bloque).length;
    doc.aplicar({ tipo: 'cambiar', casillas, cambios: { bloque } });
    if (s.clase === 'bloque') this.#elegir({ clase: 'bloque', bloque });
    else this.#elegirBloque(bloque);
    if (s.clase !== 'bloque') this.#avisar(`${cuantas(casillas.length)} en ${Z.el} ${bloque}.`);
    else this.#avisar(habia ? `${Z.El} ${s.bloque} se ha unido ${Z.alDe(bloque)}: ${cuantas(habia + casillas.length)}. Ctrl+Z para separarlas.` : `${Z.El} ${s.bloque} ahora es ${Z.elDe(bloque)}.`);
  }

  #gestoPintar(primera: Casilla): Gesto {
    const { doc, bloque } = this.#actual;
    const gesto = Symbol('bloque');
    const poner = (casillas: readonly Casilla[]): void => void doc.aplicar({ tipo: 'cambiar', casillas, cambios: { bloque } }, gesto);
    if (this.#teclas.control) {
      const p = doc.en(primera);
      if (p) this.#elegirBloque(p.bloque);
    } else poner(this.#teclas.mayusculas ? trozo(this.#en, primera) : [primera]);
    const soloClic = this.#teclas.control || this.#teclas.mayusculas;
    return {
      seguir: (casillas) => {
        if (!soloClic) poner(casillas);
      },
      terminar: () => {},
      cancelar: () => doc.cancelar(gesto),
    };
  }

  #alternarColores(): void {
    this.#conColores = !this.#conColores;
    this.#colores.setAttribute('aria-pressed', String(this.#conColores));
    this.#ponerAvisos();
  }

  /** Pistas de lo seleccionado. */
  #pistas(): PistaNivel[] {
    return this.#seleccion ? pistasDe(this.#seleccion, this.#doc.nivel, this.#en) : [];
  }

  /** La pista seleccionada, si es una sola, o la del objeto seleccionado. */
  #elegida(): PistaNivel | undefined {
    const s = this.#seleccion;
    return s && 'casilla' in s ? this.#en(s.casilla) : undefined;
  }

  /** Selecciona. Las pistas nuevas irán al bloque de lo elegido. */
  #elegir(s: Seleccion | null): void {
    if (s && this.#herramienta.clase !== 'seleccionar' && this.#herramienta.clase !== 'bloque') this.#usar(SELECCIONAR);
    this.#seleccion = s;
    const bloque = s?.clase === 'bloque' ? s.bloque : s && 'casilla' in s ? this.#en(s.casilla)?.bloque : undefined;
    if (bloque !== undefined && bloque !== this.#actual.bloque) this.#elegirBloque(bloque);
    this.#avisoHasta = 0;
    this.#ponerPropiedades();
    this.#describir();
    this.#lienzo.refrescar();
  }

  #alternarSecreto(): void {
    const p = this.#elegida();
    if (!p) return this.#avisar('Elige una pista o un objeto y vuelve a pulsar Q.');
    const delObjeto = this.#seleccion?.clase === 'objeto';
    if (delObjeto && !(p.item && seGana(p.item))) return this.#avisar('Solo puede ser secreto un objeto que se gana. Para la pista, elígela fuera del objeto.');
    this.#doc.aplicar({ tipo: 'cambiar', casillas: [p], cambios: delObjeto ? { itemSecreto: !p.itemSecreto } : { secreto: !p.secreto } });
  }

  #historia(que: 'deshacer' | 'rehacer'): void {
    this.#lienzo.cancelar();
    this.#doc[que]();
  }

  #redimensionar(lado: Lado, cuanto: number): void {
    const { nivel } = this.#doc;
    const horizontal = lado === 'E' || lado === 'O';
    const medida = (horizontal ? nivel.ancho : nivel.alto) + cuanto;
    if (medida < 1 || medida > TAMANO_MAX) {
      this.#avisar(`Un nivel mide de 1 a ${TAMANO_MAX} casillas por lado.`);
      this.#ponerEstado();
      return;
    }
    const { length: antes } = nivel.pistas;
    if (!this.#doc.aplicar({ tipo: 'tamano', bordes: { [lado]: cuanto } })) return;
    const perdidas = antes - this.#doc.nivel.pistas.length;
    const sinInicio = nivel.inicio && !this.#doc.nivel.inicio;
    if (perdidas || sinInicio) {
      const que = [...(perdidas ? [cuantas(perdidas)] : []), ...(sinInicio ? ['el inicio'] : [])].join(' y ');
      this.#avisar(`Al recortar se ha quitado ${que}. Ctrl+Z lo devuelve.`);
    }
  }

  /** Pone o quita un límite en el brazo que hay junto al cursor. */
  #ponerLimite(cual: Limite): void {
    const limite = this.#punto && limiteBajo(this.#en, this.#punto, cual);
    if (!limite) return this.#avisar('Ponlo sobre el brazo de una pista.');
    this.#doc.aplicar(limite.toque.comando);
    this.#recienPuesto = true;
    this.#describir();
  }

  #poner(sello: Sello, cursor: Casilla, gesto: symbol): void {
    if (sello.clase === 'limite') return this.#ponerLimite(sello.cual);
    const { doc } = this.#actual;
    const donde = sitio(sello, doc.nivel, cursor);
    if (!donde) return;
    const motivo = porQueNo(sello, this.#en, donde);
    if (motivo) return this.#avisar(motivo);
    const comandos = [...unirPuntas(sello, donde, this.#en), ...estampar(sello, donde, this.#actual.bloque, this.#en)];
    if (!doc.aplicar(conInicio(doc.nivel, comandos), gesto)) return;
    const { ancho, alto } = medidas(sello);
    this.#lienzo.destellar(Array.from({ length: ancho * alto }, (_, i) => ({ x: donde.x + (i % ancho), y: donde.y + Math.floor(i / ancho) })));
  }

  /** Un cartel recién puesto se elige, listo para escribir lo que dice. */
  #escribirCartel(sello: Sello, casilla: Casilla): void {
    if (sello.clase !== 'objeto' || sello.item !== 'cartel' || this.#en(casilla)?.item !== 'cartel') return;
    this.#usar(SELECCIONAR);
    this.#elegir({ clase: 'objeto', casilla });
    this.#propiedades.escribir();
  }

  // ---------- Gestos del ratón ----------

  #empezar(boton: 'izquierdo' | 'derecho', casilla: Casilla): Gesto | MoverVista | null {
    this.#resaltada = null;
    if (boton === 'derecho' || this.#herramienta.clase === 'borrar') return this.#gestoBorrar(casilla, boton === 'derecho');
    if (this.#herramienta.clase === 'trazar') return this.#gestoTrazar(casilla);
    if (this.#herramienta.clase === 'pintar') return this.#gestoPintar(casilla);
    if (this.#herramienta.clase === 'poner') return this.#gestoPoner(this.#herramienta.sello, casilla);
    if (this.#herramienta.clase === 'zona' || this.#teclas.mayusculas) return this.#gestoZona(casilla);
    // Lo seleccionado se mueve, y un objeto se puede coger directamente. Todo lo demás arrastra el mapa.
    const s = this.#seleccion;
    const hay = this.#bajo();
    if (hay.clase === 'objeto') {
      if (!(s && s.clase !== 'objeto' && contiene(s, this.#doc.nivel, this.#en, casilla))) {
        this.#elegir({ clase: 'objeto', casilla });
        return this.#gestoMoverObjeto(casilla);
      }
    }
    if (s && s.clase !== 'objeto' && contiene(s, this.#doc.nivel, this.#en, casilla)) return this.#gestoMover(s, casilla, hay.clase === 'hueco' ? null : this.#clicEn(hay));
    return { clic: () => this.#elegir(this.#clicEn(hay)) };
  }

  /** Lo que hay justo bajo el cursor. Con el modo Bloque no se distinguen los objetos. */
  #bajo(): ReturnType<typeof loQueHay> {
    const hay = loQueHay(this.#en, this.#punto ?? { x: -1, y: -1 });
    return this.#herramienta.clase === 'bloque' && hay.clase === 'objeto' ? { ...hay, clase: 'pista' } : hay;
  }

  /** Lo que elegiría un clic ahí. */
  #clicEn({ clase, casilla }: ReturnType<typeof loQueHay>): Seleccion | null {
    if (clase === 'hueco') return null;
    return this.#herramienta.clase === 'bloque' ? { clase: 'bloque', bloque: this.#en(casilla)!.bloque } : { clase, casilla };
  }

  #gestoBorrar(primera: Casilla, derecho: boolean): Gesto {
    const { doc } = this.#actual;
    const gesto = Symbol('borrar');
    // Un arrastre sigue quitando lo mismo que quitó al empezar: objetos o pistas.
    const que = queBorrar(doc.en(primera));
    const como = this.#herramienta.clase === 'trazar' ? borrarCamino : borrar;
    const quitar = (casillas: readonly Casilla[]): void => {
      for (const c of casillas) doc.aplicar(como(this.#en, c, que), gesto);
    };
    this.#borrandoConDerecho = derecho;
    quitar([primera]);
    const fin = (): void => {
      this.#borrandoConDerecho = false;
    };
    return {
      seguir: quitar,
      terminar: fin,
      cancelar: () => {
        fin();
        doc.cancelar(gesto);
      },
    };
  }

  /** Arrastrando, un camino, que se ve en el propio nivel según se hace. Sin salir de la casilla, el clic toca un brazo. */
  #gestoTrazar(primera: Casilla): Gesto {
    const { doc, bloque } = this.#actual;
    const { nivel } = doc;
    const i = indexar(nivel.pistas);
    const antes = (c: Casilla): PistaNivel | undefined => nivel.pistas[i(c.x, c.y) ?? -1];
    const gesto = Symbol('trazar');
    const toque = this.#toque();
    let camino: readonly Casilla[] = [primera];
    let arrastrado = false;
    const fin = (): void => {
      this.#trazo = null;
      this.#describir();
    };
    return {
      seguir: (casillas) => {
        if (!casillas.length) return;
        arrastrado = true;
        camino = seguirCamino(camino, casillas);
        const hecho = trazar(antes, nivel, camino, bloque);
        this.#trazo = { camino, hecho };
        const habia = new Set(casillas.filter((c) => doc.en(c)).map(clave));
        doc.sustituir(conInicio(nivel, hecho.comandos), gesto);
        this.#lienzo.destellar(casillas.filter((c) => doc.en(c) && !habia.has(clave(c))));
        this.#describir();
      },
      terminar: () => {
        if (!arrastrado && toque) doc.aplicar(toque.comando);
        else if (this.#trazo?.hecho.cortes.length) this.#avisar('Donde hay una barra roja no se ha unido: a túneles, rampas y puentes se entra por sus brazos.');
        else if (!nivel.inicio && doc.nivel.inicio) this.#avisar(`El carro empieza en ${textoCasilla(doc.nivel.inicio)}. F5 para probarlo.`);
        fin();
      },
      cancelar: () => {
        fin();
        doc.cancelar(gesto);
      },
    };
  }

  /** Brazo bajo el cursor que se puede tocar con la herramienta de trazar. */
  #brazo(): { readonly p: PistaNivel; readonly lado: Lado } | null {
    if (this.#herramienta.clase !== 'trazar' || !this.#punto || this.#enElAire || this.#borrandoConDerecho || this.#lienzo.lado < LADO_CON_BRAZOS) return null;
    const p = this.#en(casillaDe(this.#punto));
    const lado = ladoBajo(this.#punto);
    return p && lado ? { p, lado } : null;
  }

  #toque() {
    const brazo = this.#brazo();
    const como: ComoToca = this.#teclas.control ? 'control' : this.#teclas.mayusculas ? 'mayusculas' : 'clic';
    return brazo && tocarBrazo(brazo.p, brazo.lado, como);
  }

  #gestoPoner(sello: Sello, primera: Casilla): Gesto {
    const { doc } = this.#actual;
    const gesto = Symbol('poner');
    const { ancho, alto } = medidas(sello);
    this.#poner(sello, primera, gesto);
    return {
      // Lo que ocupa varias casillas se pisaría a sí mismo.
      seguir: (casillas) => {
        if (ancho * alto === 1 && sello.clase !== 'limite') for (const c of casillas) if (!porQueNo(sello, this.#en, c)) this.#poner(sello, c, gesto);
      },
      terminar: () => this.#escribirCartel(sello, primera),
      cancelar: () => doc.cancelar(gesto),
    };
  }

  #gestoZona(primera: Casilla): Gesto {
    const antes = this.#seleccion;
    const hasta = (c: Casilla): void => {
      this.#seleccion = seleccionarZona(primera, c, this.#doc.nivel, this.#en);
      this.#ponerPropiedades();
      this.#describir();
    };
    hasta(primera);
    return {
      seguir: (casillas, punto) => {
        if (casillas.length) hasta(casillaDe(punto));
      },
      // Ya elegida, lo siguiente es moverla o cambiarla.
      terminar: () => this.#elegir(this.#seleccion),
      cancelar: () => {
        this.#seleccion = antes;
        this.#ponerPropiedades();
        this.#describir();
      },
    };
  }

  /** `clic`: lo que se elige si se suelta sin haberlo movido. */
  #gestoMover(s: Seleccion, primera: Casilla, clic: Seleccion | null): Gesto {
    const { doc } = this.#actual;
    // De una zona se mueve también el inicio, aunque su casilla esté vacía.
    const { inicio } = doc.nivel;
    const pistas = conTuneles(this.#en, pistasDe(s, doc.nivel, this.#en));
    const casillas: Casilla[] = [...pistas, ...(inicio && !this.#en(inicio) && contiene(s, doc.nivel, this.#en, inicio) ? [inicio] : [])];
    let movido = false;
    return {
      seguir: (_, punto) => {
        const { x, y } = casillaDe(punto);
        movido ||= x !== primera.x || y !== primera.y;
        if (movido && casillas.length) this.#corrida = tope(casillas, doc.nivel, x - primera.x, y - primera.y);
      },
      terminar: () => {
        const corrida = this.#corrida;
        this.#corrida = null;
        if (corrida && (corrida.x || corrida.y)) {
          this.#seleccion = null; // el cambio la revisaría en su sitio de antes
          doc.aplicar(mover(doc.nivel, casillas, corrida, this.#en));
          this.#elegir(revisar(s, doc.nivel, this.#en, s.clase === 'bloque' ? { x: 0, y: 0 } : corrida));
        } else if (!movido) this.#elegir(clic);
      },
      cancelar: () => {
        this.#corrida = null;
      },
    };
  }

  /** Un objeto a otra pista. Donde ya hay otro, se cambian el sitio. */
  #gestoMoverObjeto(de: Casilla): Gesto {
    const { doc } = this.#actual;
    const sello: Sello = { clase: 'objeto', item: this.#en(de)!.item as ItemNivel };
    return {
      seguir: (casillas) => {
        if (casillas.length) this.#objetoEnMano = sello;
      },
      terminar: () => {
        this.#objetoEnMano = null;
        const a = this.#cursor;
        if (!a || clave(a) === clave(de) || !dentro(doc.nivel, a)) return;
        const motivo = porQueNo(sello, this.#en, a);
        if (motivo) return this.#avisar(motivo);
        doc.aplicar(moverObjeto(this.#en, de, a));
        this.#lienzo.destellar([a]);
        this.#elegir({ clase: 'objeto', casilla: a });
      },
      cancelar: () => {
        this.#objetoEnMano = null;
      },
    };
  }

  #encima(): Encima {
    const { doc } = this.#actual;
    const s = this.#seleccion;
    const pistas = this.#pistas();
    const moviendo = this.#corrida && pistas.length ? { recorte: copiar({ pistas }, zonaDe(pistas))!, donde: zonaDe(pistas) } : null;
    const sello = moviendo?.recorte ?? this.#objetoEnMano ?? this.#enElAire ?? (this.#herramienta.clase === 'poner' && !this.#borrandoConDerecho ? this.#herramienta.sello : null);
    // Un límite se enseña ya puesto, en el brazo en el que caería.
    const limite = sello?.clase === 'limite' && this.#punto && !this.#borrandoConDerecho && !this.#recienPuesto ? limiteBajo(this.#en, this.#punto, sello.cual) : null;
    const conLimite = limite && { clase: 'recorte' as const, ancho: 1, alto: 1, pistas: [{ ...limite.p, ...(limite.toque.comando.tipo === 'cambiar' ? limite.toque.comando.cambios : {}), item: undefined, x: 0, y: 0 } as PistaNivel] };
    const donde = moviendo ? { x: moviendo.donde.x + this.#corrida!.x, y: moviendo.donde.y + this.#corrida!.y } : sello && this.#cursor && sitio(sello, doc.nivel, this.#cursor);
    const eligiendo = (this.#herramienta.clase === 'seleccionar' || this.#herramienta.clase === 'bloque') && !sello && !this.#borrandoConDerecho;
    const hay = eligiendo && !this.#teclas.mayusculas ? this.#bajo() : null;
    const marca = (casilla: Casilla): MarcaObjeto => ({ casilla, caja: cajaObjeto(this.#en(casilla)!.item!, this.#en(casilla)!) });
    const elegida = this.#elegida();
    const brazo = this.#trazo ? null : this.#brazo();
    const toque = brazo && this.#toque();
    return {
      trazo: this.#trazo && { camino: this.#trazo.camino, cortes: this.#trazo.hecho.cortes },
      senaladas: this.#senaladas(),
      brazo: limite ? { casilla: limite.p, lado: limite.lado, quita: limite.toque.quita } : toque && { casilla: brazo.p, lado: brazo.lado, quita: toque.quita },
      cursor: this.#cursor,
      sello: sello?.clase === 'limite' ? conLimite && { sello: conLimite, donde: { x: limite.p.x, y: limite.p.y }, vale: true } : sello && donde ? { sello, donde: { x: donde.x, y: donde.y }, vale: !porQueNo(sello, this.#en, donde) } : null,
      seleccion: s && { casillas: pistas, zona: s.clase === 'zona' ? s.zona : null, objeto: s.clase === 'objeto' && elegida?.item ? marca(s.casilla) : null },
      suBloque: s?.clase === 'pista' && elegida ? doc.nivel.pistas.filter((p) => p.bloque === elegida.bloque) : [],
      corrida: this.#corrida,
      objetoBajo: hay?.clase === 'objeto' ? marca(hay.casilla) : null,
      puntero: this.#puntero(hay),
      resaltada: this.#resaltada,
      borrando: this.#borrandoConDerecho || this.#herramienta.clase === 'borrar',
    };
  }

  /** El puntero anuncia lo que hará el botón: coger, mover, elegir o arrastrar el mapa. */
  #puntero(hay: ReturnType<typeof loQueHay> | null): string {
    if (this.#corrida || this.#objetoEnMano) return 'grabbing';
    if (!hay) return this.#herramienta.clase === 'poner' || this.#enElAire ? 'copy' : 'crosshair';
    const s = this.#seleccion;
    if (hay.clase === 'objeto' || (s && s.clase !== 'objeto' && contiene(s, this.#doc.nivel, this.#en, hay.casilla))) return 'move';
    return hay.clase === 'pista' ? 'pointer' : 'grab';
  }

  /** Con el pincel o el modo Bloque: el bloque bajo el cursor o, pintando con Mayúsculas, el trozo que se rellenaría. */
  #senaladas(): readonly Casilla[] {
    const { clase } = this.#herramienta;
    const p = (clase === 'pintar' || clase === 'bloque') && !this.#lienzo.ocupado && this.#cursor ? this.#en(this.#cursor) : undefined;
    if (!p || (this.#seleccion?.clase === 'bloque' && this.#seleccion.bloque === p.bloque)) return [];
    return clase === 'pintar' && this.#teclas.mayusculas ? trozo(this.#en, p) : this.#doc.nivel.pistas.filter((q) => q.bloque === p.bloque);
  }

  #ayudaBloque(): string {
    const { bloque } = this.#actual;
    const p = this.#cursor && this.#en(this.#cursor);
    if (!p) return `Clic o arrastrar pasa pistas ${Z.al} ${bloque}. Mayús+clic rellena un trozo.`;
    return `Clic, pasarla ${Z.alDe(bloque)} · Mayús+clic, rellenar ${cuantas(trozo(this.#en, p).length)} · Ctrl+clic, tomar ${Z.elDe(p.bloque)}`;
  }

  // ---------- Selección y portapapeles ----------

  #copiar(cortar = false): void {
    const s = this.#seleccion;
    const pistas = this.#pistas();
    if (!pistas.length) return this.#avisar(s ? 'En la selección no hay ninguna pista.' : 'Primero selecciona algo.');
    if (s?.clase === 'objeto') {
      const item = pistas[0]!.item as ItemNivel;
      this.#recorte = { clase: 'objeto', item };
      if (cortar) this.#vaciar();
      return this.#avisar(`${cortar ? 'Cortado' : 'Copiado'}: ${nombreItem(item)}. Ctrl+V para pegar.`);
    }
    const enteras = conTuneles(this.#en, pistas);
    const recorte = copiar({ pistas: enteras }, zonaDe(enteras))!;
    this.#recorte = recorte;
    if (cortar) this.#vaciar();
    this.#avisar(`${cortar ? 'Cortado' : 'Copiado'}: ${cuantas(recorte.pistas.length)}. Ctrl+V para pegar, también en otro nivel.`);
  }

  #pegar(): void {
    if (this.#recorte) this.#usar({ clase: 'poner', sello: this.#recorte });
    else this.#avisar('No hay nada copiado. Elige algo y pulsa Ctrl+C.');
  }

  #vaciar(): void {
    const s = this.#seleccion;
    const pistas = this.#pistas();
    if (!pistas.length) return this.#avisar('Primero selecciona algo.');
    const comando: Comando = s?.clase === 'objeto' ? { tipo: 'cambiar', casillas: pistas, cambios: { item: null } } : { tipo: 'borrar', casillas: conTuneles(this.#en, pistas) };
    this.#doc.aplicar(comando);
  }

  #seleccionarTodo(): void {
    this.#usar(SELECCIONAR);
    const { ancho, alto } = this.#doc.nivel;
    this.#elegir({ clase: 'zona', zona: { x: 0, y: 0, ancho, alto } });
  }

  // ---------- Mandos ----------

  #usar(herramienta: Herramienta): void {
    this.#lienzo.cancelar();
    this.#herramienta = herramienta;
    const sello = herramienta.clase === 'poner' ? herramienta.sello : null;
    this.#lienzo.caja.dataset.usando = herramienta.clase;
    if (herramienta.clase !== 'seleccionar' && herramienta.clase !== 'bloque') {
      this.#seleccion = null;
      this.#ponerPropiedades();
    }
    this.#paleta.marcar(herramienta.clase === 'trazar' ? 'trazo' : sello);
    for (const [nombre, boton] of Object.entries(this.#mandos)) boton.setAttribute('aria-pressed', String(nombre === herramienta.clase));
    this.#avisoHasta = 0;
    this.#describir();
    this.#lienzo.refrescar();
  }

  #irACasilla(): void {
    const casilla = leerCasilla(this.#irA.value);
    const { ancho, alto } = this.#doc.nivel;
    if (!casilla) return this.#avisar('Escribe una casilla, por ejemplo G20.');
    if (!dentro(this.#doc.nivel, casilla)) return this.#avisar(`${textoCasilla(casilla)} está fuera: las columnas van de A a ${letraColumna(ancho - 1)} y las filas, de 1 a ${alto}.`);
    this.#resaltar(casilla);
    this.#irA.blur();
  }

  /** La centra, la marca y, si tiene pista, la selecciona: así se ve lo que lleva y sus avisos. */
  #resaltar(casilla: Casilla): void {
    if (!dentro(this.#doc.nivel, casilla)) return;
    this.#usar(SELECCIONAR);
    this.#elegir(this.#en(casilla) ? { clase: 'pista', casilla } : null);
    this.#resaltada = casilla;
    this.#lienzo.irA(casilla);
    this.#avisar(this.#textoDe(casilla));
  }

  #apuntar(casilla: Casilla | null): void {
    const { lado } = this.#brazo() ?? {};
    const cual = this.#enElAire ?? (this.#herramienta.clase === 'poner' ? this.#herramienta.sello : null);
    const limite = cual?.clase === 'limite' && this.#punto ? limiteBajo(this.#en, this.#punto, cual.cual)?.lado : '';
    const firma = `${this.#bajo().clase},${casilla?.x},${casilla?.y},${lado},${limite},${this.#teclas.control},${this.#teclas.mayusculas},${this.#enElAire !== null}`;
    this.#cursor = casilla;
    if (firma === this.#apuntado) return;
    this.#apuntado = firma;
    this.#recienPuesto = false;
    this.#describir();
    this.#lienzo.refrescar();
  }

  #textoDe(casilla: Casilla): string {
    const { nivel } = this.#doc;
    if (!dentro(nivel, casilla)) return 'Fuera del nivel';
    const p = this.#doc.en(casilla);
    const esInicio = nivel.inicio?.x === casilla.x && nivel.inicio.y === casilla.y;
    return [p ? describirPista(p, nombreItem) : `${textoCasilla(casilla)} · vacía`, ...(p?.texto ? [`«${p.texto}»`] : []), ...(p?.secreto ? ['pista secreta'] : []), ...(p?.itemSecreto ? ['objeto secreto'] : []), ...(esInicio ? ['inicio'] : [])].join(' · ');
  }

  /** Pone al día la barra inferior. */
  #describir(): void {
    this.#casilla.textContent = this.#cursor ? this.#textoDe(this.#cursor) : '';
    const { clase } = this.#herramienta;
    const brazo = this.#trazo ? null : this.#brazo();
    const ayuda =
      (this.#herramienta.clase === 'pintar' && this.#ayudaBloque()) ||
      this.#ayudaSeleccion() ||
      (brazo && ayudaBrazo(brazo.p, brazo.lado)) ||
      (this.#trazo && textoTrazo(this.#trazo.hecho)) ||
      (this.#herramienta.clase === 'poner' ? AYUDA[this.#herramienta.sello.clase === 'recorte' || this.#herramienta.sello.clase === 'limite' ? this.#herramienta.sello.clase : 'pieza'] : AYUDA[clase as Exclude<typeof clase, 'poner'>]);
    if (performance.now() < this.#avisoHasta) return;
    this.#mensaje.className = 'mensaje';
    this.#mensaje.textContent = ayuda;
  }

  /** Qué hará el ratón donde está, con Seleccionar o en modo Bloque. */
  #ayudaSeleccion(): string {
    const { clase } = this.#herramienta;
    if ((clase !== 'seleccionar' && clase !== 'bloque') || !this.#cursor) return '';
    if (this.#objetoEnMano) return 'Suéltalo sobre otra pista. Si ya tiene un objeto, se cambian el sitio.';
    const s = this.#seleccion;
    const hay = this.#bajo();
    if (hay.clase === 'objeto') return `${nombreItem(this.#en(hay.casilla)!.item!)}: clic para elegirlo, arrástralo para moverlo. Fuera del dibujo, la pista.`;
    if (s && s.clase !== 'objeto' && contiene(s, this.#doc.nivel, this.#en, hay.casilla)) return `Arrastra para mover ${s.clase === 'bloque' ? Z.el : s.clase === 'zona' ? 'lo elegido' : 'la pista'} · Ctrl+C copia · Supr borra${s.clase === 'pista' ? ` · Doble clic, ${Z.el}` : ''}`;
    if (hay.clase === 'pista') return clase === 'bloque' ? `Clic: ${Z.el} ${this.#en(hay.casilla)!.bloque} enter${Z.o}` : `Clic: elegir la pista · Doble clic: su ${Z.uno} · Arrastrar: mover el mapa`;
    return 'Arrastra para mover el mapa · Mayús y arrastrar: elegir varias casillas';
  }

  #avisar(texto: string): void {
    this.#avisoHasta = performance.now() + MENSAJE_MS;
    this.#mensaje.className = 'mensaje aviso';
    this.#mensaje.textContent = texto;
    setTimeout(() => this.#describir(), MENSAJE_MS + 50);
  }

  #tecla(e: KeyboardEvent): void {
    const control = e.ctrlKey || e.metaKey;
    const tecla = e.key.toLowerCase();
    if (this.#prueba.abierta) {
      // El foco se ha quedado fuera del juego.
      if (tecla === 'f5' && !control) {
        e.preventDefault();
        if (!e.repeat) this.#prueba.cerrar();
      } else this.#prueba.enfocar();
      return;
    }
    if (hayDialogo()) {
      if (tecla === 'f5' || (control && tecla === 's')) e.preventDefault();
      return;
    }
    // Estas dos, desde cualquier sitio: el navegador guardaría la página o la recargaría, y se perdería el trabajo.
    if (tecla === 'f5' && !control) {
      e.preventDefault();
      if (!e.repeat) this.#probar(e.shiftKey);
      return;
    }
    if (control && tecla === 's') {
      e.preventDefault();
      if (!e.repeat) void (e.shiftKey ? this.#guardarComo() : this.#guardar());
      return;
    }
    if (e.altKey || (e.target instanceof HTMLElement && e.target.matches('input, select, textarea'))) return;
    if (tecla === 'escape') return this.#escapar();
    if (this.#lienzo.ocupado || this.#paleta.arrastrando) {
      if (control || e.code === 'Space') e.preventDefault();
      return;
    }
    if (e.code === 'Space') {
      if (e.target instanceof HTMLButtonElement) return; // lo pulsa
      e.preventDefault();
      this.#lienzo.espacio = true;
      return;
    }
    const accion = control ? this.#conControl(tecla, e.shiftKey) : this.#sinControl(tecla);
    if (!accion) return;
    e.preventDefault();
    accion();
  }

  #conControl(tecla: string, mayusculas: boolean): (() => void) | undefined {
    const acciones: Record<string, () => void> = {
      z: () => this.#historia(mayusculas ? 'rehacer' : 'deshacer'),
      y: () => this.#historia('rehacer'),
      c: () => this.#copiar(),
      x: () => this.#copiar(true),
      v: () => this.#pegar(),
      a: () => this.#seleccionarTodo(),
    };
    return Object.hasOwn(acciones, tecla) ? acciones[tecla] : undefined;
  }

  #sinControl(tecla: string): (() => void) | undefined {
    const acciones: Record<string, () => void> = {
      s: () => this.#usar(SELECCIONAR),
      t: () => this.#usar(TRAZAR),
      e: () => this.#usar(BORRAR),
      i: () => this.#usar({ clase: 'poner', sello: INICIO }),
      z: () => this.#usar(ZONA),
      b: () => this.#usar(BLOQUE),
      p: () => this.#usar(PINTAR),
      c: () => this.#alternarColores(),
      n: () => this.#elegirBloque(siguienteLibre(this.#doc.nivel.pistas)),
      q: () => this.#alternarSecreto(),
      v: () => this.#avisos.alternar(),
      '?': () => this.#ayuda.poner(),
      o: () => void this.#verNiveles(),
      g: () => this.#irA.select(),
      delete: () => this.#vaciar(),
      backspace: () => this.#vaciar(),
      '+': () => this.#lienzo.zoom(1),
      '-': () => this.#lienzo.zoom(-1),
      '0': () => this.#lienzo.verEntero(),
      '1': () => this.#lienzo.ponerZoom(1),
      arrowleft: () => this.#lienzo.desplazar(-1, 0),
      arrowright: () => this.#lienzo.desplazar(1, 0),
      arrowup: () => this.#lienzo.desplazar(0, -1),
      arrowdown: () => this.#lienzo.desplazar(0, 1),
    };
    return Object.hasOwn(acciones, tecla) ? acciones[tecla] : undefined;
  }

  /** Deja lo último que se hubiera empezado, de una cosa en una. */
  #escapar(): void {
    if (!this.#menuZoom.hidden) this.#menuZoom.hidden = true;
    else if (this.#paleta.arrastrando) this.#paleta.cancelar();
    else if (this.#lienzo.ocupado) this.#lienzo.cancelar();
    else if (this.#herramienta.clase !== 'seleccionar') this.#usar(SELECCIONAR);
    else {
      this.#resaltada = null;
      this.#elegir(null);
    }
  }

  // ---------- Piezas de la ventana ----------

  #boton(texto: string, cual: Mando, accion: () => void): HTMLButtonElement {
    const boton = explicado(elemento('button', '', texto), cual);
    boton.type = 'button';
    if (!/\p{L}/u.test(texto)) boton.setAttribute('aria-label', MANDOS[cual].nombre); // es un signo
    boton.addEventListener('mousedown', (e) => e.preventDefault()); // el foco se queda donde estaba, y los atajos valen
    boton.addEventListener('click', accion);
    return boton;
  }

  /** Un botón con dibujo. Sin `texto`, solo el dibujo. */
  #conIcono(dibujo: Icono, texto: string, cual: Mando, accion: () => void): HTMLButtonElement {
    const boton = this.#boton(texto, cual, accion);
    boton.classList.add('con-icono');
    boton.prepend(icono(dibujo));
    return boton;
  }

  /** El nombre de un nivel propio, siempre a mano. Escribirlo de una vez es un solo paso de deshacer. */
  #campoNombre(): HTMLInputElement {
    const campo = explicado(elemento('input', 'nombre-nivel'), 'nombre');
    Object.assign(campo, { placeholder: SIN_NOMBRE, maxLength: 2 * NOMBRE_MAX, spellcheck: false });
    campo.setAttribute('aria-label', 'Nombre del nivel');
    let gesto = Symbol('nombre');
    elegirAlEntrar(campo);
    campo.addEventListener('focus', () => (gesto = Symbol('nombre')));
    campo.addEventListener('input', () => void this.#doc.aplicar({ tipo: 'datos', nombre: limpiarNombre(campo.value) ?? null }, gesto));
    campo.addEventListener('blur', () => this.#ponerEstado());
    campo.addEventListener('keydown', (e) => {
      if ((e.key === 'Enter' || e.key === 'Escape') && !e.isComposing) campo.blur();
    });
    return campo;
  }

  #campoTamano(cual: 'ancho' | 'alto', lado: 'E' | 'S'): HTMLInputElement {
    const campo = explicado(elemento('input'), cual);
    Object.assign(campo, { type: 'number', min: '1', max: String(TAMANO_MAX) });
    campo.setAttribute('aria-label', MANDOS[cual].nombre);
    campo.addEventListener('change', () => {
      const { ancho, alto } = this.#doc.nivel;
      const pedido = Math.round(Number(campo.value));
      const cuanto = pedido - (lado === 'E' ? ancho : alto);
      if (campo.value && Number.isFinite(pedido) && cuanto) this.#redimensionar(lado, cuanto);
      this.#ponerEstado();
    });
    campo.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === 'Escape') campo.blur();
    });
    return campo;
  }

  #crearBarra(): HTMLElement {
    const barra = elemento('header', 'barra');
    this.#niveles.classList.add('cual');
    const probar = this.#conIcono('probar', 'Probar', 'probar', () => this.#probar());
    probar.classList.add('probar');
    const titulo = explicado(elemento('h1', 'titulo'), 'logo');
    titulo.append(pintarTitulo(), elemento('span', '', 'Editor'));
    barra.append(
      titulo,
      ...(this.#propio
        ? [
            this.#conIcono('volver', 'Mis niveles', 'misNiveles', () => void this.#verNiveles()),
            elemento('i'),
            this.#titulo,
            this.#boton('Guardar', 'guardar', () => void this.#guardar()),
          ]
        : [
            this.#conIcono('volver', 'Juego', 'juego', () => location.assign(direccionJuego())),
            elemento('i'),
            this.#niveles,
            this.#boton('Guardar', 'guardar', () => void this.#guardar()),
          ]),
      elemento('i'),
      this.#deshacer,
      this.#rehacer,
      this.#crearHerramientas(),
      this.#pedirAyuda,
      probar,
    );
    return barra;
  }

  /** Datos del nivel entero, para el panel de propiedades cuando no hay nada elegido. */
  #llenarDatosNivel(): void {
    const cabecera = elemento('header');
    cabecera.append(elemento('h2', '', 'Nivel'));
    const medidas = elemento('div', 'fila');
    for (const [cual, campo] of [['ancho', this.#ancho], ['alto', this.#alto]] as const) {
      const etiqueta = explicado(elemento('label', '', MANDOS[cual].nombre), cual);
      etiqueta.append(campo);
      medidas.append(etiqueta);
    }
    const pasos = elemento('div', 'botones');
    const pasar = (texto: string, cual: Mando, accion: () => void): void => pasos.append(this.#boton(texto, cual, accion));
    if (this.#propio) {
      pasar('Duplicar', 'duplicar', () => void this.#duplicar());
      pasar('Exportar', 'exportar', () => this.#exportar());
      if (vieneDeDev()) {
        if (PUEDE_GUARDAR) pasar('Copiar al juego…', 'copiarAlJuego', () => void this.#copiarAlJuego());
        pasar('Niveles del juego', 'nivelesDelJuego', () => void this.#salirA(DIRECCION_EDITOR_DEV));
      }
    } else {
      pasar('Guardar como…', 'guardarComo', () => void this.#guardarComo());
      pasar('Copiar a Mis niveles', 'copiarAMisNiveles', () => void this.#copiarAMisNiveles());
      pasar('Ir a Mis niveles', 'irAMisNiveles', () => location.assign(direccionMisNiveles()));
    }
    this.#datosNivel.append(cabecera, this.#cuentas, medidas, ...(this.#propio ? [] : [this.#avisos.desarrollo]), elemento('p', 'nota', 'Pulsa un objeto o una pista para ver y cambiar lo que tiene. '), pasos);
  }

  /** A la izquierda, con qué se construye: las piezas y a qué bloque van. */
  #crearPiezas(): HTMLElement {
    const piezas = elemento('aside', 'construir');
    this.#numero.setAttribute('aria-label', `${Z.Uno} de las pistas nuevas`);
    this.#numero.addEventListener('input', () => {
      const escrito = this.#numero.value.trim();
      if (escrito) this.#elegirBloque(escrito);
    });
    this.#numero.addEventListener('blur', () => this.#ponerBloque());
    this.#numero.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === 'Escape') this.#numero.blur();
    });
    const paso = (n: 1 | -1): HTMLButtonElement => this.#boton(n > 0 ? '+' : '−', n > 0 ? 'zonaSiguiente' : 'zonaAnterior', () => this.#elegirBloque(bloqueVecino(this.#actual.bloque, n)));
    const bloque = explicado(elemento('section', 'zonas'), 'zonas');
    bloque.setAttribute('aria-label', Z.Varios);
    const cual = explicado(elemento('div', 'fila'), 'zonaNumero');
    cual.append(this.#muestra, elemento('strong', '', Z.Uno), paso(-1), this.#numero, paso(1), this.#nueva);
    const mandos = elemento('div', 'fila');
    this.#colores.setAttribute('aria-pressed', 'true');
    mandos.append(this.#mandos.bloque, this.#mandos.pintar, this.#colores);
    bloque.append(elemento('p', 'nota', Z.que), cual, mandos);
    piezas.append(this.#paleta.caja, bloque);
    return piezas;
  }

  #crearHerramientas(): HTMLElement {
    const herramientas = elemento('nav', 'herramientas');
    herramientas.setAttribute('aria-label', 'Herramientas');
    const { seleccionar, zona, borrar: quitar } = this.#mandos;
    herramientas.append(seleccionar, zona, quitar);
    return herramientas;
  }

  /** La rejilla, con el zoom encima. */
  #crearCentro(): HTMLElement {
    const centro = elemento('main', 'centro');
    const zoom = elemento('div', 'zoom');
    zoom.setAttribute('role', 'group');
    zoom.setAttribute('aria-label', 'Zoom');
    this.#menuZoom.hidden = true;
    const opcion = (texto: string, tecla: string, accion: () => void): HTMLButtonElement => {
      const b = this.#boton(texto, tecla === '0' ? 'verEntero' : 'tamanoFijo', accion);
      if (tecla) b.append(elemento('kbd', '', tecla));
      return b;
    };
    this.#menuZoom.append(opcion('Ver entero', '0', () => this.#lienzo.verEntero()), ...[0.5, 1, 1.5, 2, 3].map((z) => opcion(`${z * 100} %`, z === 1 ? '1' : '', () => this.#lienzo.ponerZoom(z))));
    zoom.append(this.#menuZoom, this.#boton('−', 'alejar', () => this.#lienzo.zoom(-1)), this.#zoom, this.#boton('+', 'acercar', () => this.#lienzo.zoom(1)), this.#conIcono('entero', 'Ver entero', 'verEntero', () => this.#lienzo.verEntero()));
    // Un clic en cualquier otro sitio cierra el menú.
    window.addEventListener('pointerdown', (e) => {
      if (!(e.target instanceof Node && zoom.contains(e.target))) this.#menuZoom.hidden = true;
    }, { capture: true });
    centro.append(this.#lienzo.caja, zoom);
    return centro;
  }

  #abrirZoom(): void {
    this.#menuZoom.hidden = !this.#menuZoom.hidden;
  }

  #crearLateral(): HTMLElement {
    const lateral = elemento('aside', 'lateral');
    lateral.append(this.#propiedades.caja, this.#avisos.caja);
    return lateral;
  }

  #crearPie(): HTMLElement {
    const pie = elemento('footer', 'pie');
    const formulario = elemento('form');
    this.#irA.placeholder = 'G20';
    this.#irA.setAttribute('aria-label', 'Ir a la casilla: letra de columna y número de fila');
    this.#irA.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') this.#irA.blur();
    });
    elegirAlEntrar(this.#irA);
    const etiqueta = explicado(elemento('label', '', 'Ir a'), 'irA');
    etiqueta.append(this.#irA);
    const ir = explicado(elemento('button', '', 'Ir'), 'irA');
    formulario.append(etiqueta, ir);
    formulario.addEventListener('submit', (e) => {
      e.preventDefault();
      this.#irACasilla();
    });
    pie.append(this.#casilla, this.#mensaje, this.#avisos.nota, formulario);
    return pie;
  }
}

/** El logo del juego, en pequeño. */
function pintarTitulo(): HTMLCanvasElement {
  const lienzo = elemento('canvas');
  const u = 2 * Math.max(1, Math.ceil(window.devicePixelRatio || 1));
  Object.assign(lienzo, { width: LOGO.ancho * u, height: LOGO.alto * u });
  Object.assign(lienzo.style, { width: `${LOGO.ancho * 2}px`, height: `${LOGO.alto * 2}px` });
  lienzo.setAttribute('role', 'img');
  lienzo.setAttribute('aria-label', 'Road to Eureka');
  const ctx = lienzo.getContext('2d')!;
  for (const pintar of [pintarCaminoLogo, pintarTechoLogo, pintarLucesLogo, pintarPreludioLogo]) pintar(ctx, u);
  return lienzo;
}

const cuantas = (n: number): string => (n === 1 ? '1 pista' : `${n} pistas`);

const textoTrazo = ({ nuevas, cortes }: Trazo): string =>
  `${nuevas === 1 ? '1 pista nueva' : `${nuevas} pistas nuevas`}${cortes.length ? ' · no se une donde está la barra roja' : ''}. Vuelve atrás para corregir; Esc lo deja como estaba.`;

/** Con un punto si tiene cambios sin guardar. */
const rotuloNivel = (nombre: string, conCambios = false): string => `${conCambios ? '• ' : ''}${nombre}`;

/** Por qué no se puede abrir un archivo, con sus fallos. */
async function informarFallo(titulo: string, error: unknown): Promise<void> {
  await preguntar(titulo, fallosDe(error), []);
}

/** El de un nivel del juego: el que se quiera, y de él sale el de su archivo. Si son el mismo, `nombre` es `null`. */
async function pedirNombreDelJuego(titulo: string, inicial: string, aceptar: string): Promise<{ readonly id: string; readonly nombre: string | null } | null> {
  const pedido = await pedirTexto(titulo, 'Si su archivo se llama como un nodo del mapa, por ejemplo n2, se podrá jugar desde él.', inicial, aceptar, (t) => (limpiarNombre(t) ? '' : 'Escribe un nombre.'), (t) => {
    const limpio = limpiarNombre(t);
    return limpio ? `Archivo: ${archivoDe(limpio)}.json` : '';
  });
  if (pedido === null) return null;
  const nombre = limpiarNombre(pedido)!;
  const id = archivoDe(nombre);
  return { id, nombre: nombre === id ? null : nombre };
}

/** Al entrar queda elegido lo que hubiera: se escribe encima. Con un segundo clic se corrige una letra. */
function elegirAlEntrar(campo: HTMLInputElement): void {
  let entra = false;
  campo.addEventListener('focus', () => {
    entra = true;
    campo.select();
  });
  campo.addEventListener('click', () => {
    if (entra && campo.selectionStart === campo.selectionEnd) campo.select();
    entra = false;
  });
}

const nivelNuevo = (id: string): Nivel => ({ id, ancho: TAMANO_NUEVO, alto: TAMANO_NUEVO, pistas: [] });
