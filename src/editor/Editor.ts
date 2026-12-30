// Ventana del editor: une el documento, la rejilla, la paleta y los mandos (plan, 9.1).
import { elemento } from '../juego/dom.ts';
import { describirPista, textoCasilla } from '../nucleo/descripcion.ts';
import { MUNDO_DEV } from '../juego/niveles.ts';
import { seGana } from '../nucleo/items.ts';
import { ErrorNivel, escribirNivel, ID_MAX, idValido, indexar, leerNivel, type Casilla, type Nivel, type PistaNivel } from '../nucleo/nivel.ts';
import type { Lado } from '../nucleo/pistas.ts';
import { bloqueVecino, coloresDe, siguienteLibre, trozo } from './bloques.ts';
import { nombreItem } from './catalogo.ts';
import { dentro } from './comandos.ts';
import { Borradores, convertirEn, cuandoFue, nombreLibre, type Borrador } from './borradores.ts';
import { boton, hayDialogo, pedirTexto, preguntar } from './Dialogo.ts';
import { Imagenes } from './dibujo.ts';
import { guardarEnDisco, leerNiveles, PUEDE_GUARDAR, type Textos } from './disco.ts';
import { Documento } from './documento.ts';
import { Lienzo, type Encima, type Gesto, type Modificadores } from './Lienzo.ts';
import { elegirNivel } from './ListaNiveles.ts';
import { Paleta } from './Paleta.ts';
import { PanelAvisos, type EstadoValidacion } from './PanelAvisos.ts';
import { Prueba } from './Prueba.ts';
import { prepararPrueba } from './salida.ts';
import { Validador, type Respuesta } from './Validador.ts';
import { borrar, copiar, estampar, medidas, mover, porQueNo, queBorrar, sinPartirTuneles, sitio, type Recorte, type Sello } from './sellos.ts';
import { ayudaBrazo, borrarCamino, ladoBajo, seguirCamino, tocarBrazo, trazar, type ComoToca, type Trazo } from './trazo.ts';
import { casillaDe, enZona, leerCasilla, zonaEntre, type Vista, type Zona } from './vista.ts';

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

type Herramienta = { readonly clase: 'seleccionar' | 'borrar' | 'trazar' | 'bloque' } | { readonly clase: 'poner'; readonly sello: Sello };

const SELECCIONAR: Herramienta = { clase: 'seleccionar' };
const BORRAR: Herramienta = { clase: 'borrar' };
const TRAZAR: Herramienta = { clase: 'trazar' };
const BLOQUE: Herramienta = { clase: 'bloque' };
const INICIO: Sello = { clase: 'inicio' };

/** El que tiene elegido un nivel recién abierto, como en v1. */
const BLOQUE_INICIAL = '0';
const TAMANO_NUEVO = 10;
/** Solo para que un número mal escrito no pida una rejilla enorme. */
const TAMANO_MAX = 200;
const MENSAJE_MS = 5000;
/** Lo que se espera tras un cambio para apuntarlo en el borrador. */
const ESPERA_BORRADOR_MS = 400;
/** Fallos de un archivo que se enseñan. */
const FALLOS_MAX = 8;
/** Con «validar al editar», lo que se espera tras el último cambio. */
const ESPERA_VALIDAR_MS = 350;
/** Con casillas más pequeñas, en px, es fácil tocar un brazo sin querer: hay que acercarse. */
const LADO_CON_BRAZOS = 24;

const AYUDA = {
  seleccionar: 'Arrastra para seleccionar. Arrastra lo seleccionado para moverlo. Clic derecho borra.',
  trazar: 'Arrastra para trazar. Para unir con una pista, pasa por encima. Clic en un brazo: su flecha. Clic derecho borra.',
  bloque: 'Clic o arrastrar pone el bloque.',
  borrar: 'Clic o arrastrar borra: primero el objeto y luego la pista. Esc para terminar.',
  pieza: 'Clic para poner. Clic derecho borra. Esc para terminar.',
  recorte: 'Clic para pegar. Esc para terminar.',
} as const;

const abrirDocumento = (nivel: Nivel, base: string | null): Abierto => ({ doc: new Documento(nivel), base, vista: null, bloque: BLOQUE_INICIAL, validacion: null });

/** Se perdería algo al cerrar. Un nivel que nunca se ha guardado cuenta en cuanto tiene una pista. */
const sinGuardar = ({ doc, base }: Abierto): boolean => doc.conCambios || (base === null && doc.nivel.pistas.length > 0);

const unaZona = (c: Casilla): Zona => ({ ...c, ancho: 1, alto: 1 });

export class Editor {
  readonly #abiertos = new Map<string, Abierto>();
  #actual: Abierto;
  #nombre = '';
  #herramienta: Herramienta = SELECCIONAR;
  #seleccion: Zona | null = null;
  #recorte: Recorte | null = null;
  #cursor: Casilla | null = null;
  #resaltada: Casilla | null = null;
  /** Casilla en la que se hizo clic para seleccionar. Con un túnel, la selección es mayor. */
  #tocada: Casilla | null = null;
  #conColores = true;
  /** Pieza que se trae desde la paleta sin soltar. */
  #enElAire: Sello | null = null;
  /** Dónde está el cursor dentro de su casilla, y con qué teclas. */
  #punto: Casilla | null = null;
  /** Lo que había bajo el cursor la última vez: si no cambia, no hay nada que redibujar. */
  #apuntado = '';
  #teclas: Modificadores = { control: false, mayusculas: false };
  #trazo: { readonly camino: readonly Casilla[]; readonly hecho: Trazo } | null = null;
  /** A dónde se está llevando la selección. */
  #destino: Zona | null = null;
  #borrandoConDerecho = false;
  #avisoHasta = 0;
  #peticion = 0;

  readonly #validador = new Validador(() => new Worker(new URL('./validador.worker.ts', import.meta.url), { type: 'module' }));
  #alEditar = false;
  #espera = 0;
  #falloAlValidar = false;
  readonly #avisos = new PanelAvisos({
    validar: () => this.#validar(),
    ocultar: () => {
      this.#validador.cancelar();
      this.#actual.validacion = null;
      this.#ponerAvisos();
    },
    automatico: (si) => {
      this.#alEditar = si;
      if (si) this.#validar();
    },
    desarrollo: (si) => void this.#doc.aplicar({ tipo: 'datos', desarrollo: si }),
    irA: (casilla) => this.#resaltar(casilla),
  });
  readonly #prueba = new Prueba(() => {
    this.#ventana.inert = false;
    this.#lienzo.refrescar();
  });
  /** Todo menos la prueba. */
  readonly #ventana = elemento('div', 'ventana');
  readonly #desdeAqui = this.#boton('▶ Desde aquí', () => this.#probar(true), 'Mayús+F5', 'Probar empezando en la pista elegida');
  readonly #imagenes: Imagenes;
  readonly #lienzo: Lienzo;
  readonly #paleta: Paleta;
  readonly #niveles = this.#boton('', () => void this.#verNiveles(), 'O', 'Niveles: abrir, crear, importar y exportar');
  /** Los que había en la carpeta la última vez que se miró. */
  #enDisco: Textos = {};
  readonly #borradores: Borradores;
  #esperaBorrador = 0;
  #borradorFalla = false;
  #guardando = false;
  /** Ofrece recuperar lo que quedó sin guardar. No impide trabajar. */
  readonly #oferta = elemento('div', 'oferta');
  /** Los que dejaron páginas que ya no están. */
  #pendientes: readonly Borrador[] = [];
  readonly #ancho = this.#campoTamano('Ancho', 'E');
  readonly #alto = this.#campoTamano('Alto', 'S');
  readonly #deshacer = this.#boton('↶', () => this.#historia('deshacer'), 'Ctrl+Z', 'Deshacer');
  readonly #rehacer = this.#boton('↷', () => this.#historia('rehacer'), 'Ctrl+Y', 'Rehacer');
  readonly #mandos: Readonly<Record<'seleccionar' | 'trazar' | 'bloque' | 'borrar' | 'inicio', HTMLButtonElement>> = {
    seleccionar: this.#boton('Seleccionar', () => this.#usar(SELECCIONAR), 'S'),
    trazar: this.#boton('Trazar', () => this.#usar(TRAZAR), 'T', 'Trazar caminos'),
    borrar: this.#boton('Borrar', () => this.#usar(BORRAR), 'E'),
    bloque: this.#boton('Bloque', () => this.#usar(BLOQUE), 'B', 'Pincel de bloques'),
    inicio: this.#boton('Inicio', () => this.#usar({ clase: 'poner', sello: INICIO }), 'I'),
  };
  /** Número del bloque elegido, y una muestra de su color. */
  readonly #numero = elemento('input');
  readonly #muestra = elemento('i', 'muestra');
  readonly #aSeleccion = this.#boton('A la selección', () => this.#bloqueASeleccion(), '', 'Poner este bloque a todo lo seleccionado');
  readonly #colores = this.#boton('Colores', () => this.#alternarColores(), 'C', 'Un color por bloque, o como en el juego');
  readonly #secreto = this.#boton('Secreto', () => this.#alternarSecreto(), 'Q', 'La pista elegida cuenta como secreto');
  readonly #casilla = elemento('output', 'casilla');
  readonly #mensaje = elemento('output', 'mensaje');
  readonly #irA = elemento('input');
  readonly #zoom = this.#boton('100 %', () => this.#lienzo.verEntero(), '0', 'Ver el nivel entero');

  /** `sesion`: distinta en cada página abierta. */
  constructor(donde: HTMLElement, sesion: string) {
    this.#borradores = new Borradores(() => localStorage, sesion);
    this.#actual = abrirDocumento(nivelNuevo('nuevo'), null);
    const imagenes = (this.#imagenes = new Imagenes(() => {
      this.#lienzo.repintar();
      this.#paleta.repintar();
    }));
    this.#paleta = new Paleta(imagenes, {
      elegir: (sello) => this.#usar({ clase: 'poner', sello }),
      arrastrar: (sello, x, y) => {
        this.#enElAire = sello;
        this.#apuntar(this.#lienzo.casillaBajo(x, y));
      },
      soltar: (sello, x, y) => {
        this.#enElAire = null;
        const casilla = this.#lienzo.casillaBajo(x, y);
        if (casilla) this.#poner(sello, casilla, Symbol('soltar'));
        this.#apuntar(casilla);
        this.#lienzo.refrescar();
      },
      cancelar: () => {
        this.#enElAire = null;
        this.#lienzo.refrescar();
      },
    });
    this.#lienzo = new Lienzo(this.#doc.nivel, imagenes, {
      empezar: (boton, punto) => this.#empezar(boton, casillaDe(punto)),
      apuntar: (punto, teclas) => {
        this.#punto = punto;
        this.#teclas = teclas;
        this.#apuntar(punto && casillaDe(punto));
      },
      redimensionar: (lado, cuanto) => this.#redimensionar(lado, cuanto),
      encima: () => this.#encima(),
      alMoverVista: (vista) => {
        this.#zoom.textContent = `${Math.round(vista.lado)} %`;
      },
    });
    this.#oferta.hidden = true;
    this.#ventana.append(this.#crearBarra(), this.#oferta, this.#crearMandos(), this.#lienzo.caja, this.#crearLateral(), this.#crearPie());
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
      if ([...this.#abiertos.values()].some(sinGuardar)) e.preventDefault();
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

  // ---------- Niveles ----------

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
    return nombreLibre(nombre, (n) => this.#abiertos.has(n) || Object.hasOwn(this.#enDisco, n));
  }

  async #verNiveles(): Promise<void> {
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

  // ---------- Guardar ----------

  /** Lo que iría a su archivo. El nombre manda sobre el id. */
  #textoDeArchivo(nombre: string, { doc }: Abierto): string {
    return escribirNivel({ ...doc.nivel, id: nombre });
  }

  async #guardar(): Promise<void> {
    if (!PUEDE_GUARDAR) return this.#avisar('Aquí no se puede guardar en el proyecto. Usa Exportar, en Niveles.');
    if (this.#actual.base === null) return this.#guardarComo();
    await this.#escribir(this.#nombre, this.#actual, this.#nombre, this.#actual.base);
  }

  async #guardarComo(): Promise<void> {
    if (!PUEDE_GUARDAR) return this.#avisar('Aquí no se puede guardar en el proyecto. Usa Exportar, en Niveles.');
    const [antes, abierto] = [this.#nombre, this.#actual];
    const nuevo = await pedirTexto('Guardar como', 'Con el nombre de un nodo del mapa, como n2, se podrá jugar desde él.', antes, 'Guardar', (n) =>
      idValido(n) ? '' : /^[a-z0-9_-]+$/.test(n) ? (n.length > ID_MAX ? `Como mucho, ${ID_MAX} letras.` : 'Windows no admite ese nombre.') : 'Solo letras minúsculas sin acento, números, _ y -.');
    if (nuevo === null) return;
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
        const r = await guardarEnDisco(nombre, texto, esperado);
        if (r.estado === 'guardado') return this.#guardado(antes, abierto, nombre, r.texto);
        if (r.estado === 'rechazado') return void (await preguntar('No se ha guardado', [`${r.motivo}.`, 'Tu trabajo sigue aquí. También puedes exportarlo, en Niveles.'], []));
        const que = await (r.estado === 'existe'
          ? preguntar(`Ya existe ${nombre}`, ['Si lo sustituyes, lo que tiene ahora se pierde.'], [{ texto: 'Sustituirlo', valor: 'pisar', peligro: true }])
          : preguntar(
              r.texto === null ? `Han borrado ${nombre}` : `${nombre} ha cambiado en el disco`,
              [r.texto === null ? 'Su archivo ya no está en la carpeta.' : 'Alguien, u otra pestaña, lo ha guardado después de que lo abrieras. Si sigues, eso se pierde.'],
              [{ texto: 'Guardar como…', valor: 'otro' }, { texto: r.texto === null ? 'Guardarlo de nuevo' : 'Sustituirlo', valor: 'pisar', peligro: r.texto !== null }],
            ));
        if (que === 'otro') {
          this.#guardando = false;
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
      this.#borradores.quitar(antes);
      this.#abiertos.set(nombre, abierto);
      if (this.#actual === abierto) this.#nombre = nombre;
    }
    abierto.doc.renombrar(nombre);
    abierto.doc.marcarGuardado(texto);
    this.#apuntarBorrador(nombre, abierto);
    if (this.#actual === abierto) this.#recordarEnDireccion();
    this.#avisar(`Guardado: ${nombre}.json.${nombre !== antes && Object.hasOwn(this.#enDisco, antes) ? ` ${antes} queda como estaba.` : ''}${MUNDO_DEV.nodos.some((n) => n.nivel === nombre) ? ' Para jugarlo desde el mapa, recarga el juego.' : ''}`);
  }

  #exportar(): void {
    const enlace = elemento('a');
    enlace.href = URL.createObjectURL(new Blob([this.#textoDeArchivo(this.#nombre, this.#actual)], { type: 'application/json' }));
    enlace.download = `${this.#nombre}.json`;
    enlace.click();
    setTimeout(() => URL.revokeObjectURL(enlace.href), 10_000);
    this.#avisar(`Exportado ${this.#nombre}.json a tus descargas.`);
  }

  #importar(): void {
    const campo = elemento('input');
    campo.type = 'file';
    campo.accept = '.json,application/json';
    campo.addEventListener('change', () => void this.#leerArchivo(campo.files?.[0]));
    campo.click();
  }

  /** Se abre como un nivel sin guardar: no toca ninguno de los que hay. */
  async #leerArchivo(archivo: File | undefined): Promise<void> {
    if (!archivo) return;
    try {
      const nivel = leerNivel((await archivo.text()).replace(/^\uFEFF/, ''));
      const nombre = this.#libre(idValido(nivel.id) ? nivel.id : 'importado');
      this.#peticion++;
      const abierto = abrirDocumento({ ...nivel, id: nombre }, null);
      this.#pasarA(nombre, abierto);
      this.#apuntarBorrador();
      this.#avisar(`Importado como ${nombre}${nombre === nivel.id ? '' : `, porque ya hay un ${nivel.id}`}. Falta guardarlo.`);
    } catch (error) {
      await informarFallo(`No se puede importar ${archivo.name}`, error);
    }
  }

  // ---------- Borradores ----------

  /** Deja apuntado en el navegador lo que falte por guardar, o quita lo apuntado si no falta nada. */
  #apuntarBorrador(nombre = this.#nombre, abierto = this.#actual): void {
    clearTimeout(this.#esperaBorrador);
    if (!this.#abiertos.has(nombre)) return;
    if (sinGuardar(abierto)) this.#borradorFalla = !this.#borradores.poner(nombre, { ...abierto.doc.nivel, id: nombre }, abierto.base, Date.now());
    else this.#borradores.quitar(nombre);
    this.#anotar();
  }

  #anotar(): void {
    const falta = sinGuardar(this.#actual);
    if (falta && this.#borradorFalla) this.#avisos.anotar('El navegador no deja apuntar el borrador: si cierras sin guardar, se pierde.', true);
    else this.#avisos.anotar(falta ? 'Sin guardar. Hay un borrador en este navegador.' : this.#actual.base === null ? 'Nivel nuevo, aún sin guardar.' : 'Guardado, sin cambios.', false);
  }

  /** Mira si quedó algo de otra vez. `vivas`: páginas que siguen abiertas; lo suyo no se ofrece. */
  ofrecer(vivas: ReadonlySet<string>): void {
    this.#pendientes = this.#borradores.ajenos().filter((b) => {
      if (vivas.has(b.sesion)) return false;
      const igual = this.#enDisco[b.nombre]?.replaceAll('\r\n', '\n') === escribirNivel(b.nivel);
      if (igual) this.#borradores.descartar(b.clave); // al final sí se guardó
      return !igual;
    });
    this.#ponerOferta(this.#pendientes[0]);
  }

  #ponerOferta(b: Borrador | undefined): void {
    this.#oferta.hidden = !b;
    if (!b) return this.#oferta.replaceChildren();
    const mas = this.#pendientes.length - 1;
    this.#oferta.replaceChildren(
      elemento('span', '', `Quedó sin guardar ${b.nombre}, ${cuandoFue(b.cuando, Date.now())}.${mas ? ` Y ${mas} más, en Niveles.` : ''}`),
      boton('Recuperar', () => this.#recuperar(b)),
      boton('Descartar', () => void this.#descartar(b)),
      boton('Ahora no', () => this.#ponerOferta(undefined)),
    );
  }

  /** Vuelve como un cambio más sobre lo que había guardado: se puede deshacer, y no toca el archivo hasta guardar. */
  #recuperar(b: Borrador): void {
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
    this.#apuntarBorrador();
    if (!this.#borradorFalla) this.#borradores.descartar(b.clave); // ya está en el de esta página
    this.#quitarPendiente(b);
    this.#avisar(`Recuperado ${nombre}, de ${cuandoFue(b.cuando, Date.now())}. Falta guardarlo.`);
  }

  async #descartar(b: Borrador): Promise<void> {
    const si = await preguntar(`¿Descartar el borrador de ${b.nombre}?`, [`Es de ${cuandoFue(b.cuando, Date.now())} y no se puede recuperar después. El archivo guardado no cambia.`], [{ texto: 'Descartarlo', valor: true, peligro: true }]);
    if (!si) return;
    this.#borradores.descartar(b.clave);
    this.#quitarPendiente(b);
  }

  #quitarPendiente(b: Borrador): void {
    this.#pendientes = this.#pendientes.filter((p) => p !== b);
    this.#ponerOferta(this.#pendientes[0]);
  }

  /** Así, al recargar la página se abre el mismo nivel. */
  #recordarEnDireccion(): void {
    if (this.#actual.base === null) return;
    const direccion = new URL(location.href);
    direccion.searchParams.set('nivel', this.#nombre);
    history.replaceState(null, '', direccion);
  }

  #pasarA(nombre: string, abierto: Abierto): void {
    this.#lienzo.cancelar();
    if (this.#nombre) {
      this.#actual.vista = this.#lienzo.vista;
      this.#apuntarBorrador();
    }
    if (!this.#abiertos.has(nombre)) abierto.doc.alCambiar((corrido) => this.#alCambiar(corrido));
    this.#abiertos.set(nombre, abierto);
    this.#actual = abierto;
    this.#nombre = nombre;
    this.#seleccion = null;
    this.#tocada = null;
    this.#resaltada = null;
    this.#validador.cancelar();
    this.#falloAlValidar = false;
    this.#lienzo.abrir(this.#doc.nivel, abierto.vista);
    this.#recordarEnDireccion();
    this.#ponerEstado();
    if (this.#alEditar) this.#validar();
  }

  // ---------- Cambios ----------

  #alCambiar(corrido: Casilla): void {
    const { nivel } = this.#doc;
    if (this.#seleccion) {
      const { ancho, alto } = this.#seleccion;
      const esquina = { x: this.#seleccion.x + corrido.x, y: this.#seleccion.y + corrido.y };
      this.#seleccion = zonaEntre(esquina, { x: esquina.x + ancho - 1, y: esquina.y + alto - 1 }, nivel);
    }
    const correr = (c: Casilla | null): Casilla | null => {
      const movida = c && { x: c.x + corrido.x, y: c.y + corrido.y };
      return movida && dentro(nivel, movida) ? movida : null;
    };
    this.#resaltada = correr(this.#resaltada);
    this.#tocada = correr(this.#tocada);
    // Al correrse todo, las casillas de los avisos ya no serían las suyas.
    if (corrido.x || corrido.y) this.#actual.validacion = null;
    if (this.#alEditar) {
      clearTimeout(this.#espera);
      this.#espera = setTimeout(() => this.#validar(), ESPERA_VALIDAR_MS);
    }
    clearTimeout(this.#esperaBorrador);
    this.#esperaBorrador = setTimeout(() => this.#apuntarBorrador(), ESPERA_BORRADOR_MS);
    this.#lienzo.mostrar(nivel, corrido);
    this.#ponerEstado();
  }

  #ponerEstado(): void {
    const { nivel, puedeDeshacer, puedeRehacer } = this.#doc;
    const rotulo = rotuloNivel(this.#nombre, sinGuardar(this.#actual));
    this.#deshacer.disabled = !puedeDeshacer;
    this.#rehacer.disabled = !puedeRehacer;
    this.#ancho.value = String(nivel.ancho);
    this.#alto.value = String(nivel.alto);
    this.#niveles.textContent = `${rotulo} ▾`;
    document.title = `${rotulo} · Editor de Road to Eureka`;
    this.#anotar();
    this.#ponerBloque();
    this.#ponerAvisos();
    this.#describir();
  }

  // ---------- Validar y probar ----------

  #validar(): void {
    clearTimeout(this.#espera);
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

  #ponerAvisos(): void {
    const { doc, validacion } = this.#actual;
    const { respuesta } = validacion ?? {};
    const vieja = validacion !== null && validacion.texto !== doc.texto;
    // Al repetirla se sigue viendo la anterior: si no, la lista parpadearía a cada cambio.
    const estado: EstadoValidacion = respuesta
      ? { tipo: 'hecha', avisos: respuesta.avisos, parcial: respuesta.parcial, vieja: vieja && !this.#validador.ocupado }
      : { tipo: this.#validador.ocupado ? 'validando' : this.#falloAlValidar ? 'fallo' : 'nada' };
    this.#avisos.mostrar(estado, doc.nivel.desarrollo ?? false);
    const marcas = new Map<string, Casilla & { importante: boolean }>();
    for (const { casillas, importancia } of respuesta?.avisos ?? []) {
      for (const c of casillas) {
        const antes = marcas.get(textoCasilla(c));
        marcas.set(textoCasilla(c), { ...c, importante: importancia === 'importante' || (antes?.importante ?? false) });
      }
    }
    this.#lienzo.aspecto = { colores: this.#conColores, marcas: respuesta ? { casillas: [...marcas.values()], viejas: vieja } : null };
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
    this.#prueba.abrir(lista.nivel, `Probando ${this.#nombre} desde ${textoCasilla(lista.nivel.inicio!)}. No cuenta para tu partida.`);
  }

  // ---------- Bloques y secretos ----------

  #ponerBloque(): void {
    const { doc, bloque } = this.#actual;
    if (document.activeElement !== this.#numero) this.#numero.value = bloque;
    // El color que tiene o, si aún no lo lleva ninguna pista, el que tendría.
    const { pistas } = doc.nivel;
    const color = coloresDe(pistas).get(bloque) ?? coloresDe([{ x: 0, y: 0, bloque, tipo: 'pista', brazos: [], flechas: [] }]).get(bloque)!;
    this.#muestra.style.background = color;
  }

  /** Cambia el bloque elegido y pasa al pincel, salvo que se esté poniendo otra cosa que también lo usa. */
  #elegirBloque(bloque: string): void {
    this.#actual.bloque = bloque;
    this.#ponerBloque();
    if (this.#herramienta.clase === 'seleccionar' || this.#herramienta.clase === 'borrar') {
      if (!this.#seleccion) this.#usar(BLOQUE);
    }
    this.#describir();
    this.#lienzo.refrescar();
  }

  #bloqueASeleccion(): void {
    const { doc, bloque } = this.#actual;
    const zona = this.#seleccion;
    if (!zona) return;
    const casillas = doc.nivel.pistas.filter((p) => enZona(zona, p));
    doc.aplicar({ tipo: 'cambiar', casillas, cambios: { bloque } });
    this.#avisar(`${cuantas(casillas.length)} en el bloque ${bloque}.`);
  }

  #gestoBloque(primera: Casilla): Gesto {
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

  /** La pista elegida con Seleccionar, si es una sola. */
  #elegida(): PistaNivel | undefined {
    const z = this.#seleccion;
    if (!z) return undefined;
    return this.#tocada && enZona(z, this.#tocada) ? this.#en(this.#tocada) : z.ancho * z.alto === 1 ? this.#en(z) : undefined;
  }

  #alternarSecreto(): void {
    const p = this.#elegida();
    if (!p) return this.#avisar('Elige una pista con Seleccionar y vuelve a pulsar Secreto.');
    this.#doc.aplicar({ tipo: 'cambiar', casillas: [p], cambios: { secreto: !p.secreto } });
    this.#avisar(`${textoCasilla(p)} ${p.secreto ? 'ya no es' : 'es'} un secreto${p.secreto ? '' : p.item && seGana(p.item) ? `: se encuentra al recoger ${nombreItem(p.item)}` : ': se encuentra al entrar en la pista'}.`);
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

  #poner(sello: Sello, cursor: Casilla, gesto: symbol): void {
    const { doc } = this.#actual;
    const donde = sitio(sello, doc.nivel, cursor);
    if (!donde) return;
    const motivo = porQueNo(sello, this.#en, donde);
    if (motivo) this.#avisar(motivo);
    else doc.aplicar(estampar(sello, donde, this.#actual.bloque, this.#en), gesto);
  }

  // ---------- Gestos del ratón ----------

  #empezar(boton: 'izquierdo' | 'derecho', casilla: Casilla): Gesto | null {
    this.#resaltada = null;
    if (boton === 'derecho' || this.#herramienta.clase === 'borrar') return this.#gestoBorrar(casilla, boton === 'derecho');
    if (this.#herramienta.clase === 'trazar') return this.#gestoTrazar(casilla);
    if (this.#herramienta.clase === 'bloque') return this.#gestoBloque(casilla);
    if (this.#herramienta.clase === 'poner') return this.#gestoPoner(this.#herramienta.sello, casilla);
    if (this.#seleccion && enZona(this.#seleccion, casilla)) return this.#gestoMover(this.#seleccion, casilla);
    return this.#gestoSeleccionar(casilla);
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
        doc.sustituir(hecho.comandos, gesto);
        this.#describir();
      },
      terminar: () => {
        if (!arrastrado && toque) doc.aplicar(toque.comando);
        else if (this.#trazo?.hecho.cortes.length) this.#avisar('Donde hay una barra roja no se ha unido: a túneles, rampas y puentes se entra por sus brazos.');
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
        if (ancho * alto === 1) for (const c of casillas) if (!porQueNo(sello, this.#en, c)) this.#poner(sello, c, gesto);
      },
      terminar: () => {},
      cancelar: () => doc.cancelar(gesto),
    };
  }

  #gestoSeleccionar(primera: Casilla): Gesto {
    const [antes, tocadaAntes] = [this.#seleccion, this.#tocada];
    const hasta = (c: Casilla): void => {
      const zona = zonaEntre(primera, c, this.#doc.nivel);
      this.#seleccion = zona && sinPartirTuneles(this.#en, zona);
      this.#describir();
    };
    this.#tocada = primera;
    hasta(primera);
    return {
      seguir: (casillas, punto) => {
        if (!casillas.length) return;
        this.#tocada = null;
        hasta(casillaDe(punto));
      },
      terminar: () => {},
      cancelar: () => {
        this.#seleccion = antes;
        this.#tocada = tocadaAntes;
        this.#describir();
      },
    };
  }

  #gestoMover(zona: Zona, primera: Casilla): Gesto {
    const { doc } = this.#actual;
    let movido = false;
    const fin = (): Zona | null => {
      const destino = this.#destino;
      this.#destino = null;
      return destino;
    };
    return {
      seguir: (_, punto) => {
        const { x, y } = casillaDe(punto);
        const { ancho, alto } = doc.nivel;
        movido ||= x !== primera.x || y !== primera.y;
        if (!movido) return;
        this.#destino = {
          ...zona,
          x: Math.max(0, Math.min(zona.x + x - primera.x, ancho - zona.ancho)),
          y: Math.max(0, Math.min(zona.y + y - primera.y, alto - zona.alto)),
        };
      },
      terminar: () => {
        const destino = fin();
        if (destino && (destino.x !== zona.x || destino.y !== zona.y)) {
          doc.aplicar(mover(doc.nivel, zona, destino, this.#en));
          this.#seleccion = destino;
          this.#tocada &&= { x: this.#tocada.x + destino.x - zona.x, y: this.#tocada.y + destino.y - zona.y };
        } else if (!movido) {
          this.#tocada = primera;
          this.#seleccion = sinPartirTuneles(this.#en, unaZona(primera)); // un clic dentro elige solo esa casilla
        }
        this.#describir();
      },
      cancelar: () => void fin(),
    };
  }

  #encima(): Encima {
    const { doc } = this.#actual;
    const moviendo = this.#destino && this.#seleccion ? copiar(doc.nivel, this.#seleccion) : null;
    const sello = moviendo ?? this.#enElAire ?? (this.#herramienta.clase === 'poner' && !this.#borrandoConDerecho ? this.#herramienta.sello : null);
    const donde = moviendo ? this.#destino : sello && this.#cursor && sitio(sello, doc.nivel, this.#cursor);
    const brazo = this.#trazo ? null : this.#brazo();
    const toque = brazo && this.#toque();
    return {
      trazo: this.#trazo && { camino: this.#trazo.camino, cortes: this.#trazo.hecho.cortes },
      senaladas: this.#senaladas(),
      brazo: toque && { casilla: brazo.p, lado: brazo.lado, quita: toque.quita },
      cursor: this.#cursor,
      sello: sello && donde ? { sello, donde: { x: donde.x, y: donde.y }, vale: !porQueNo(sello, this.#en, donde) } : null,
      seleccion: this.#seleccion,
      destino: this.#destino,
      resaltada: this.#resaltada,
      borrando: this.#borrandoConDerecho || this.#herramienta.clase === 'borrar',
    };
  }

  /** Con el pincel de bloques: el bloque bajo el cursor o, con Mayúsculas, el trozo que se rellenaría. */
  #senaladas(): readonly Casilla[] {
    const p = this.#herramienta.clase === 'bloque' && !this.#lienzo.ocupado && this.#cursor ? this.#en(this.#cursor) : undefined;
    if (!p) return [];
    return this.#teclas.mayusculas ? trozo(this.#en, p) : this.#doc.nivel.pistas.filter((q) => q.bloque === p.bloque);
  }

  #ayudaBloque(): string {
    const { bloque } = this.#actual;
    const p = this.#cursor && this.#en(this.#cursor);
    if (!p) return `Clic o arrastrar pone el bloque ${bloque}. Mayús+clic rellena un trozo.`;
    return `Clic, poner bloque ${bloque} · Mayús+clic, rellenar ${cuantas(trozo(this.#en, p).length)} · Ctrl+clic, coger el ${p.bloque}`;
  }

  // ---------- Selección y portapapeles ----------

  #copiar(cortar = false): void {
    const recorte = this.#seleccion && copiar(this.#doc.nivel, this.#seleccion);
    if (!recorte) return this.#avisar(this.#seleccion ? 'En la selección no hay ninguna pista.' : 'Primero selecciona algo.');
    this.#recorte = recorte;
    if (cortar) this.#vaciar();
    this.#avisar(`${cortar ? 'Cortado' : 'Copiado'}: ${cuantas(recorte.pistas.length)}. Ctrl+V para pegar, también en otro nivel.`);
  }

  #pegar(): void {
    if (this.#recorte) this.#usar({ clase: 'poner', sello: this.#recorte });
    else this.#avisar('No hay nada copiado. Selecciona una zona y pulsa Ctrl+C.');
  }

  #vaciar(): void {
    const zona = this.#seleccion;
    if (!zona) return this.#avisar('Primero selecciona algo.');
    this.#doc.aplicar({ tipo: 'borrar', casillas: this.#doc.nivel.pistas.filter((p) => enZona(zona, p)) });
  }

  #seleccionarTodo(): void {
    this.#usar(SELECCIONAR);
    const { ancho, alto } = this.#doc.nivel;
    this.#seleccion = { x: 0, y: 0, ancho, alto };
    this.#tocada = null;
    this.#describir();
    this.#lienzo.refrescar();
  }

  // ---------- Mandos ----------

  #usar(herramienta: Herramienta): void {
    this.#lienzo.cancelar();
    this.#herramienta = herramienta;
    const sello = herramienta.clase === 'poner' ? herramienta.sello : null;
    if (herramienta.clase !== 'seleccionar') this.#seleccion = null;
    this.#paleta.marcar(sello);
    const cual = sello?.clase === 'inicio' ? 'inicio' : herramienta.clase;
    for (const [nombre, boton] of Object.entries(this.#mandos)) boton.setAttribute('aria-pressed', String(nombre === cual));
    this.#avisoHasta = 0;
    this.#describir();
    this.#lienzo.refrescar();
  }

  #irACasilla(): void {
    const casilla = leerCasilla(this.#irA.value);
    const { ancho, alto } = this.#doc.nivel;
    if (!casilla) return this.#avisar('Escribe columna y fila, por ejemplo 6,19.');
    if (!dentro(this.#doc.nivel, casilla)) return this.#avisar(`${textoCasilla(casilla)} está fuera: las columnas van de 0 a ${ancho - 1} y las filas de 0 a ${alto - 1}.`);
    this.#resaltar(casilla);
    this.#irA.blur();
  }

  /** La centra y la marca. */
  #resaltar(casilla: Casilla): void {
    if (!dentro(this.#doc.nivel, casilla)) return;
    this.#resaltada = casilla;
    this.#lienzo.irA(casilla);
    this.#avisar(this.#textoDe(casilla));
  }

  #apuntar(casilla: Casilla | null): void {
    const { lado } = this.#brazo() ?? {};
    const firma = `${casilla?.x},${casilla?.y},${lado},${this.#teclas.control},${this.#teclas.mayusculas},${this.#enElAire !== null}`;
    this.#cursor = casilla;
    if (firma === this.#apuntado) return;
    this.#apuntado = firma;
    this.#describir();
    this.#lienzo.refrescar();
  }

  #textoDe(casilla: Casilla): string {
    const { nivel } = this.#doc;
    if (!dentro(nivel, casilla)) return 'Fuera del nivel';
    const p = this.#doc.en(casilla);
    const esInicio = nivel.inicio?.x === casilla.x && nivel.inicio.y === casilla.y;
    return [p ? describirPista(p, nombreItem) : `${textoCasilla(casilla)} · vacía`, ...(p?.secreto ? ['secreto'] : []), ...(esInicio ? ['inicio'] : [])].join(' · ');
  }

  /** Pone al día la barra inferior. */
  #describir(): void {
    this.#casilla.textContent = this.#cursor ? this.#textoDe(this.#cursor) : '';
    const elegida = this.#elegida();
    this.#secreto.disabled = this.#desdeAqui.disabled = !elegida;
    this.#secreto.setAttribute('aria-pressed', String(elegida?.secreto ?? false));
    this.#aSeleccion.disabled = !this.#seleccion;
    const { clase } = this.#herramienta;
    const brazo = this.#trazo ? null : this.#brazo();
    const ayuda =
      (this.#herramienta.clase === 'bloque' && this.#ayudaBloque()) ||
      (brazo && ayudaBrazo(brazo.p, brazo.lado)) ||
      (this.#trazo && textoTrazo(this.#trazo.hecho)) ||
      (this.#herramienta.clase === 'poner' ? AYUDA[this.#herramienta.sello.clase === 'recorte' ? 'recorte' : 'pieza'] : AYUDA[clase as Exclude<typeof clase, 'poner'>]);
    if (performance.now() < this.#avisoHasta) return;
    const z = this.#seleccion;
    const ultima = z && { x: z.x + z.ancho - 1, y: z.y + z.alto - 1 };
    this.#mensaje.className = 'mensaje';
    this.#mensaje.textContent = z && ultima ? `Selección: ${z.ancho * z.alto === 1 ? textoCasilla(z) : `${textoCasilla(z)} a ${textoCasilla(ultima)}`}. Arrástrala para moverla; Ctrl+C copia, Supr borra.` : ayuda;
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
    if (e.altKey || (e.target instanceof HTMLElement && e.target.matches('input, select'))) return;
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
      b: () => this.#usar(BLOQUE),
      c: () => this.#alternarColores(),
      n: () => this.#elegirBloque(siguienteLibre(this.#doc.nivel.pistas)),
      q: () => this.#alternarSecreto(),
      v: () => this.#validar(),
      o: () => void this.#verNiveles(),
      g: () => this.#irA.select(),
      delete: () => this.#vaciar(),
      backspace: () => this.#vaciar(),
      '+': () => this.#lienzo.zoom(1),
      '-': () => this.#lienzo.zoom(-1),
      '0': () => this.#lienzo.verEntero(),
      arrowleft: () => this.#lienzo.desplazar(-1, 0),
      arrowright: () => this.#lienzo.desplazar(1, 0),
      arrowup: () => this.#lienzo.desplazar(0, -1),
      arrowdown: () => this.#lienzo.desplazar(0, 1),
    };
    return Object.hasOwn(acciones, tecla) ? acciones[tecla] : undefined;
  }

  /** Deja lo último que se hubiera empezado, de una cosa en una. */
  #escapar(): void {
    if (this.#paleta.arrastrando) this.#paleta.cancelar();
    else if (this.#lienzo.ocupado) this.#lienzo.cancelar();
    else if (this.#herramienta.clase !== 'seleccionar') this.#usar(SELECCIONAR);
    else {
      this.#seleccion = null;
      this.#resaltada = null;
      this.#avisoHasta = 0;
      this.#describir();
      this.#lienzo.refrescar();
    }
  }

  // ---------- Piezas de la ventana ----------

  /** Sin `accion`, está desactivado: llega en otra tarea. */
  #boton(texto: string, accion?: () => void, tecla = '', que = texto): HTMLButtonElement {
    const boton = elemento('button', '', texto);
    boton.type = 'button';
    boton.title = accion ? `${que}${tecla ? ` (${tecla})` : ''}` : `${que}: todavía no está`;
    boton.disabled = !accion;
    boton.addEventListener('mousedown', (e) => e.preventDefault()); // el foco se queda donde estaba, y los atajos valen
    if (accion) boton.addEventListener('click', accion);
    return boton;
  }

  #campoTamano(nombre: string, lado: 'E' | 'S'): HTMLInputElement {
    const campo = elemento('input');
    Object.assign(campo, { type: 'number', min: '1', max: String(TAMANO_MAX), title: `${nombre} del nivel, en casillas` });
    campo.setAttribute('aria-label', nombre);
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
    const rotulo = (texto: string, campo: HTMLElement): HTMLElement => {
      const etiqueta = elemento('label', '', texto);
      etiqueta.append(campo);
      return etiqueta;
    };
    const probar = this.#boton('▶ Probar', () => this.#probar(), 'F5', 'Probar el nivel desde el inicio');
    probar.classList.add('probar');
    barra.append(
      this.#boton('← Juego', () => location.assign('index.html'), '', 'Volver al juego'),
      elemento('i'),
      this.#niveles,
      this.#boton('Guardar', () => void this.#guardar(), 'Ctrl+S', 'Guardar en el proyecto'),
      this.#boton('Guardar como', () => void this.#guardarComo(), 'Ctrl+Mayús+S', 'Guardar con otro nombre'),
      elemento('i'),
      this.#deshacer,
      this.#rehacer,
      elemento('i'),
      rotulo('Ancho', this.#ancho),
      rotulo('Alto', this.#alto),
      probar,
    );
    return barra;
  }

  #crearMandos(): HTMLElement {
    const mandos = elemento('nav', 'mandos');
    mandos.setAttribute('aria-label', 'Herramientas');
    const { seleccionar, trazar: camino, bloque, borrar: quitar, inicio } = this.#mandos;
    bloque.prepend(this.#muestra);
    this.#numero.setAttribute('aria-label', 'Bloque elegido');
    this.#numero.title = 'Bloque elegido: el de las pistas nuevas y el del pincel';
    this.#numero.addEventListener('input', () => {
      const escrito = this.#numero.value.trim();
      if (escrito) this.#elegirBloque(escrito);
    });
    this.#numero.addEventListener('blur', () => this.#ponerBloque());
    this.#numero.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === 'Escape') this.#numero.blur();
    });
    const paso = (n: 1 | -1): HTMLButtonElement => this.#boton(n > 0 ? '+' : '−', () => this.#elegirBloque(bloqueVecino(this.#actual.bloque, n)), '', n > 0 ? 'Bloque siguiente' : 'Bloque anterior');
    const numero = elemento('div', 'numero');
    numero.append(paso(-1), this.#numero, paso(1));
    const libre = this.#boton('Siguiente libre', () => this.#elegirBloque(siguienteLibre(this.#doc.nivel.pistas)), 'N', 'Siguiente bloque libre');
    this.#colores.setAttribute('aria-pressed', 'true');
    mandos.append(camino, seleccionar, quitar, inicio, elemento('hr'), bloque, numero, libre, this.#aSeleccion, this.#colores, elemento('hr'), this.#secreto, this.#desdeAqui);
    return mandos;
  }

  #crearLateral(): HTMLElement {
    const lateral = elemento('aside', 'lateral');
    lateral.append(this.#paleta.caja, this.#avisos.caja);
    return lateral;
  }

  #crearPie(): HTMLElement {
    const pie = elemento('footer', 'pie');
    const formulario = elemento('form');
    this.#irA.placeholder = '6,19';
    this.#irA.setAttribute('aria-label', 'Ir a la casilla: columna y fila');
    this.#irA.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') this.#irA.blur();
    });
    const etiqueta = elemento('label', '', 'Ir a');
    etiqueta.title = 'Columna y fila (G)';
    etiqueta.append(this.#irA);
    const ir = elemento('button', '', 'Ir');
    formulario.append(etiqueta, ir);
    formulario.addEventListener('submit', (e) => {
      e.preventDefault();
      this.#irACasilla();
    });
    this.#zoom.classList.add('zoom');
    pie.append(this.#casilla, this.#mensaje, formulario, this.#boton('−', () => this.#lienzo.zoom(-1), '-', 'Alejar'), this.#zoom, this.#boton('+', () => this.#lienzo.zoom(1), '+', 'Acercar'));
    return pie;
  }
}

const cuantas = (n: number): string => (n === 1 ? '1 pista' : `${n} pistas`);

const textoTrazo = ({ nuevas, cortes }: Trazo): string =>
  `${nuevas === 1 ? '1 pista nueva' : `${nuevas} pistas nuevas`}${cortes.length ? ' · no se une donde está la barra roja' : ''}. Vuelve atrás para corregir; Esc lo deja como estaba.`;

/** Con un punto si tiene cambios sin guardar. */
const rotuloNivel = (nombre: string, conCambios = false): string => `${conCambios ? '• ' : ''}${nombre}`;

/** Por qué no se puede abrir un archivo, con sus fallos. */
async function informarFallo(titulo: string, error: unknown): Promise<void> {
  const fallos = error instanceof ErrorNivel ? error.errores : [(error as Error).message];
  await preguntar(titulo, [...fallos.slice(0, FALLOS_MAX), ...(fallos.length > FALLOS_MAX ? [`Y ${fallos.length - FALLOS_MAX} fallos más.`] : [])], []);
}

const nivelNuevo = (id: string): Nivel => ({ id, ancho: TAMANO_NUEVO, alto: TAMANO_NUEVO, pistas: [] });
