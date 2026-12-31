// Mis niveles (plan, 5.22): la lista de los que ha hecho el jugador. Se abre desde la portada, encima de su fondo.
import type { Borrador } from '../editor/borradores.ts';
import { Imagenes } from '../editor/dibujo.ts';
import { descargar, pedirArchivo } from '../editor/exportar.ts';
import { pintarMiniatura } from '../editor/miniatura.ts';
import { sesionesVivas } from '../editor/sesiones.ts';
import { leerNivel, type Nivel } from '../nucleo/nivel.ts';
import { fallosDe, leerArchivo, nombreDeArchivo } from '../propios/importar.ts';
import { alCambiarFuera, propios } from '../propios/navegador.ts';
import { porQueNo, SIN_NOMBRE, sueltos, type Ficha, type Lista } from '../propios/Propios.ts';
import type { Reproductor } from '../sonido/Reproductor.ts';
import { conDedo } from './dedo.ts';
import { botonSuelto, elemento } from './dom.ts';
import { Menu, type DatosMenu, type Opcion } from './Menu.ts';
import { distanciaHacia } from './tarjetas.ts';

export interface AccionesMisNiveles {
  readonly jugar: (ficha: Ficha) => void;
  /** Sin id, uno nuevo. */
  readonly editar: (id?: string) => void;
  readonly salir: () => void;
  readonly silenciar: () => void;
}

/** Foco de la tarjeta de crear, que no es de ningún nivel. */
const CREAR = '';

const cuantas = (n: number): string => (n === 1 ? '1 pista' : `${n} pistas`);

const FLECHAS: Readonly<Record<string, readonly [number, number]>> = {
  ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0], KeyW: [0, -1], KeyS: [0, 1], KeyA: [-1, 0], KeyD: [1, 0],
};

export class MisNiveles {
  readonly raiz = elemento('div', 'portada mis-niveles');
  readonly sonido: HTMLButtonElement;
  readonly #reproductor: Reproductor;
  readonly #acciones: AccionesMisNiveles;
  readonly #menu: Menu;
  readonly #barra = elemento('header');
  readonly #lista = elemento('div', 'rejilla-niveles');
  readonly #aviso = elemento('p', 'aviso-niveles');
  readonly #imagenes = new Imagenes(() => this.#repintar());
  /** Miniaturas a la vista, y cómo dibujarlas cuando lleguen las imágenes que les falten. */
  readonly #dibujadas = new Map<HTMLCanvasElement, () => void>();
  #vigia: IntersectionObserver | null = null;
  /** Tarjeta en la que se está: el id de su nivel, o `CREAR`. */
  #elegida = CREAR;
  /** Vuelve de un menú a la lista. `null` si ya se está en ella. */
  #atras: (() => void) | null = null;
  #pedido = 0;
  #repintando = 0;
  #trabajando = false;

  constructor(reproductor: Reproductor, acciones: AccionesMisNiveles) {
    this.#reproductor = reproductor;
    this.#acciones = acciones;
    this.raiz.hidden = true;
    this.raiz.setAttribute('role', 'region');
    this.raiz.setAttribute('aria-label', 'Mis niveles');
    this.#aviso.setAttribute('role', 'status');
    this.sonido = botonSuelto('♪', acciones.silenciar, { clase: 'sonido' });
    this.raiz.append(this.#barra, this.#aviso, this.#lista);
    // Antes que las del menú: el Enter que lo cierra no debe abrir también la tarjeta de debajo.
    window.addEventListener('keydown', (e) => this.#tecla(e));
    this.#menu = new Menu(this.raiz, (que) => reproductor.sonar(que, { deMenu: true }));
    alCambiarFuera(() => this.#refrescar());
    window.addEventListener('pageshow', (e) => e.persisted && this.#refrescar());
  }

  get #abierta(): boolean {
    return !this.raiz.hidden;
  }

  /** `elegida`: el nivel del que se viene. */
  async abrir(elegida = this.#elegida, aviso = ''): Promise<void> {
    this.#elegida = elegida;
    this.raiz.hidden = false;
    this.#avisar(aviso);
    await propios.vaciarPapelera().catch(() => 0); // si no se puede, lo dirá la lista
    await this.#cargar();
  }

  cerrar(): void {
    this.#pedido++;
    this.raiz.hidden = true;
    this.#atras = null;
    this.#menu.cerrar();
    this.#soltar();
    this.#lista.replaceChildren();
  }

  /** Escape. */
  atras(): void {
    this.#reproductor.sonar('menuVolver', { deMenu: true });
    if (this.#atras) this.#atras();
    else this.#acciones.salir();
  }

  // ---------- La lista ----------

  /** Ha cambiado algo en otra pestaña. Con un menú abierto no se toca lo que hay debajo hasta cerrarlo. */
  #refrescar(): void {
    if (this.#abierta && !this.#atras) void this.#cargar();
  }

  async #cargar(): Promise<void> {
    const pedido = ++this.#pedido;
    let lista: Lista;
    let sueltosAhora: ReturnType<typeof sueltos>;
    try {
      const [l, borradores, vivas] = await Promise.all([propios.lista(), propios.borradores(), sesionesVivas()]);
      lista = l;
      sueltosAhora = sueltos(borradores.filter((b) => !vivas.has(b.sesion)), l);
    } catch (error) {
      if (pedido !== this.#pedido) return;
      lista = { niveles: [], borrados: [] };
      sueltosAhora = { nuevos: [], conCambios: new Set() };
      this.#avisar(`No se ven tus niveles: ${porQueNo(error)}. Puedes crear uno y exportarlo a un archivo.`, true);
    }
    if (pedido !== this.#pedido || !this.#abierta) return;
    const { nuevos, conCambios } = sueltosAhora;
    const vacia = !lista.niveles.length && !nuevos.length;
    const conFoco = !this.#menu.abierto;
    this.#soltar();
    this.#ponerBarra(lista);
    this.#lista.classList.toggle('vacia', vacia);
    this.#lista.replaceChildren(
      this.#tarjetaCrear(vacia),
      ...nuevos.map((b) => this.#tarjetaSuelta(b)),
      ...lista.niveles.map((f) => this.#tarjeta(f, conCambios.has(f.id))),
    );
    if (conFoco) this.#enfocar();
  }

  #ponerBarra({ borrados: [ultimo] }: Lista): void {
    const boton = (texto: string, accion: () => void, clase = ''): HTMLButtonElement => this.#boton(clase, accion, texto);
    const volver = boton('‹ Volver', () => this.atras(), 'volver');
    const importar = boton('Importar', () => this.#importar());
    importar.title = 'Traer un nivel desde un archivo';
    this.#barra.replaceChildren(volver, elemento('h1', '', 'Mis niveles'));
    if (ultimo) {
      const recuperar = boton('Deshacer borrado', () => void this.#recuperar(ultimo));
      recuperar.title = `Recuperar «${ultimo.nombre}»`;
      this.#barra.append(recuperar);
    }
    this.#barra.append(importar, this.sonido);
  }

  #tarjetaCrear(vacia: boolean): HTMLElement {
    const tarjeta = this.#boton('tarjeta crear', () => this.#editar());
    tarjeta.dataset.id = CREAR;
    tarjeta.append(elemento('span', 'mas', '+'), elemento('strong', '', vacia ? 'Crea tu primer nivel' : 'Crear nivel'));
    if (vacia) {
      tarjeta.append(
        elemento('span', 'invita solo-teclado', 'Traza un camino, pon una llave y el túnel EUREKA, y a jugar.'),
        elemento('span', 'invita solo-dedo', 'Los niveles se crean en una computadora. Para jugarlos aquí, tráelos con Importar.'),
      );
    }
    return tarjeta;
  }

  #tarjeta(ficha: Ficha, conCambios: boolean): HTMLElement {
    const notas = [...(ficha.completado ? [] : ficha.jugable ? [] : ['Falta el inicio']), ...(conCambios ? ['Cambios sin guardar'] : [])];
    const tarjeta = this.#boton('tarjeta', () => this.#verNivel(ficha));
    tarjeta.dataset.id = ficha.id;
    tarjeta.append(this.#miniatura(async () => {
      const texto = await propios.leer(ficha.id);
      return texto === null ? null : leerNivel(texto);
    }), elemento('strong', '', ficha.nombre), elemento('small', notas.length ? 'nota' : '', notas.join(' · ') || cuantas(ficha.pistas)));
    if (ficha.completado) tarjeta.append(elemento('span', 'completado', '★ Completado'));
    tarjeta.title = ficha.nombre;
    return tarjeta;
  }

  /** Uno que nunca se llegó a guardar. */
  #tarjetaSuelta(b: Borrador): HTMLElement {
    const nombre = b.nivel.nombre ?? SIN_NOMBRE;
    const tarjeta = this.#boton('tarjeta', () => this.#abrirMenu({
      titulo: nombre,
      clase: 'nivel-propio',
      lineas: ['Quedó sin guardar.'],
      opciones: [
        { texto: 'Seguir con él', icono: 'editar', tono: 'principal', accion: () => this.#editar(b.nombre) },
        { texto: 'Descartarlo', icono: 'borrar', tono: 'peligro', accion: () => void this.#hacer(() => propios.quitarBorrador(b.clave), () => `«${nombre}» descartado.`) },
        this.#volver(),
      ],
    }));
    tarjeta.dataset.id = b.nombre;
    tarjeta.title = nombre;
    tarjeta.append(this.#miniatura(async () => b.nivel), elemento('strong', '', nombre), elemento('small', 'nota', 'Sin guardar'));
    return tarjeta;
  }

  // ---------- Miniaturas ----------

  /** Se lee y se dibuja al llegar a la vista: con muchos niveles la lista se abre igual de rápido. */
  #miniatura(leer: () => Promise<Nivel | null>): HTMLElement {
    const canvas = elemento('canvas', 'miniatura');
    this.#vigia ??= new IntersectionObserver((vistas) => {
      for (const { isIntersecting, target } of vistas) if (isIntersecting) target.dispatchEvent(new Event('alaVista'));
    }, { root: this.#lista, rootMargin: '200px' });
    this.#vigia.observe(canvas);
    canvas.addEventListener('alaVista', () => {
      this.#vigia?.unobserve(canvas);
      leer().then((nivel) => {
        if (!nivel || !canvas.isConnected) return;
        const pintar = (): void => pintarMiniatura(canvas, nivel, this.#imagenes, { ancho: canvas.clientWidth, alto: canvas.clientHeight });
        this.#dibujadas.set(canvas, pintar);
        pintar();
      }).catch(() => canvas.replaceWith(elemento('div', 'miniatura rota', 'No se puede leer')));
    }, { once: true });
    return canvas;
  }

  #repintar(): void {
    cancelAnimationFrame(this.#repintando);
    this.#repintando = requestAnimationFrame(() => {
      for (const pintar of this.#dibujadas.values()) pintar();
    });
  }

  #soltar(): void {
    this.#vigia?.disconnect();
    this.#vigia = null;
    this.#dibujadas.clear();
  }

  /** La ventana ha cambiado de tamaño. */
  encuadrar(): void {
    this.#repintar();
  }

  /** El editor pide sitio y ratón. En un teléfono se avisa antes de abrirlo; en una tableta puede que baste. */
  #editar(id?: string): void {
    if (!conDedo()) return this.#acciones.editar(id);
    this.#abrirMenu({
      titulo: 'Mejor en la computadora',
      clase: 'confirmar',
      lineas: ['El editor necesita una pantalla grande. Crea tu nivel allí, expórtalo y tráelo aquí con Importar.'],
      opciones: [this.#volver(), { texto: 'Abrirlo así', icono: 'editar', accion: () => this.#acciones.editar(id) }],
    });
  }

  // ---------- Un nivel ----------

  #volver(): Opcion {
    return { texto: 'Volver', icono: 'volver', tecla: 'Esc', vuelve: true, accion: () => this.#atras!() };
  }

  #abrirMenu(datos: DatosMenu, atras = (): void => this.#aLaLista()): void {
    this.#atras = atras;
    this.#menu.abrir(datos);
  }

  #aLaLista(): void {
    this.#atras = null;
    this.#menu.cerrar();
    this.#enfocar();
    void this.#cargar();
  }

  #verNivel(ficha: Ficha, elegida?: string): void {
    this.#abrirMenu({
      titulo: ficha.nombre,
      clase: 'nivel-propio',
      lineas: [`${ficha.ancho} × ${ficha.alto} · ${cuantas(ficha.pistas)}${ficha.completado ? ' · ★ Completado' : ''}`],
      opciones: [
        { texto: 'Jugar', icono: 'jugar', ...(ficha.jugable ? { tono: 'principal' as const, accion: () => this.#acciones.jugar(ficha) } : { detalle: 'falta el inicio' }) },
        { texto: 'Editar', icono: 'editar', accion: () => this.#editar(ficha.id) },
        { texto: 'Exportar', icono: 'exportar', accion: () => void this.#exportar(ficha) },
        { texto: 'Borrar', icono: 'borrar', tono: 'peligro', accion: () => this.#confirmarBorrado(ficha) },
        this.#volver(),
      ],
      ...(elegida && { elegida }),
    });
  }

  #exportar(ficha: Ficha): Promise<void> {
    return this.#hacer(async () => {
      const texto = await propios.leer(ficha.id);
      if (texto === null) throw new Error('ese nivel ya no está');
      descargar(nombreDeArchivo(ficha.nombre), texto);
    }, () => `«${ficha.nombre}» está en tus descargas.`);
  }

  #confirmarBorrado(ficha: Ficha): void {
    this.#abrirMenu({
      titulo: '¿Borrar este nivel?',
      clase: 'confirmar',
      lineas: [`«${ficha.nombre}»`, 'Durante un día podrás deshacerlo.'],
      opciones: [
        { texto: 'No, volver', icono: 'volver', tecla: 'Esc', vuelve: true, accion: () => this.#atras!() },
        { texto: 'Borrar', icono: 'borrar', tono: 'peligro', accion: () => void this.#hacer(() => propios.borrar(ficha.id), () => `«${ficha.nombre}» borrado. Arriba lo puedes recuperar.`) },
      ],
    }, () => this.#verNivel(ficha, 'Borrar'));
  }

  #recuperar(ficha: Ficha): Promise<void> {
    this.#elegida = ficha.id;
    return this.#hacer(() => propios.recuperar(ficha.id), () => `«${ficha.nombre}» ha vuelto.`);
  }

  #importar(): void {
    pedirArchivo((archivo) => {
      void leerArchivo(archivo).then(
        (nivel) => this.#hacer(async () => {
          const ficha = await propios.agregar(nivel);
          this.#elegida = ficha.id;
          return ficha;
        }, (ficha) => `«${ficha.nombre}» ya está entre tus niveles.`),
        (error: unknown) => {
          if (this.#abierta) this.#abrirMenu({ titulo: 'No se puede importar', clase: 'confirmar fallos', lineas: [archivo.name.slice(0, 80), ...fallosDe(error)], opciones: [{ texto: 'Entendido', vuelve: true, accion: () => this.#atras!() }] });
        },
      );
    });
  }

  /** Hace algo con los niveles, vuelve a la lista y lo cuenta. */
  async #hacer<T>(que: () => Promise<T>, dicho: (hecho: T) => string): Promise<void> {
    if (this.#trabajando) return;
    this.#trabajando = true;
    try {
      this.#avisar(dicho(await que()));
    } catch (error) {
      this.#avisar(`No se ha podido: ${error instanceof Error && error.message === 'ese nivel ya no está' ? error.message : porQueNo(error)}.`, true);
    } finally {
      this.#trabajando = false;
    }
    if (this.#abierta) this.#aLaLista();
  }

  // ---------- Común ----------

  #avisar(texto: string, mal = false): void {
    this.#aviso.textContent = texto;
    this.#aviso.classList.toggle('mal', mal);
  }

  /** Cuenta lo que ha pasado con un nivel que no se ha podido jugar, y vuelve a la lista. */
  fallo(texto: string): void {
    this.#avisar(texto, true);
    this.#aLaLista();
  }

  #boton(clase: string, accion: () => void, texto = ''): HTMLButtonElement {
    const b = elemento('button', clase, texto);
    b.type = 'button';
    b.addEventListener('click', () => {
      this.#recordar(b);
      this.#reproductor.sonar('menuAceptar', { deMenu: true });
      accion();
    });
    // Como en los menús, el del ratón y el del teclado son el mismo.
    b.addEventListener('pointerenter', () => {
      if (document.activeElement === b || this.#menu.abierto) return;
      this.#reproductor.sonar('menuMover', { deMenu: true });
      b.focus({ preventScroll: true });
      this.#recordar(b);
    });
    return b;
  }

  #recordar(b: HTMLElement): void {
    if (b.dataset.id !== undefined) this.#elegida = b.dataset.id;
  }

  /** Sin su nivel, el primero que haya. */
  #enfocar(): void {
    const tarjetas = [...this.#lista.querySelectorAll<HTMLElement>('.tarjeta')];
    (tarjetas.find((t) => t.dataset.id === this.#elegida) ?? tarjetas[1] ?? tarjetas[0])?.focus();
  }

  #tecla(e: KeyboardEvent): void {
    if (!this.#abierta || this.#menu.abierto || e.altKey || e.ctrlKey || e.metaKey) return;
    const todos = [...this.raiz.querySelectorAll<HTMLElement>('header button:not(.sonido), .tarjeta')];
    const actual = todos.find((b) => b === document.activeElement);
    const hacia = FLECHAS[e.code];
    if (hacia) {
      if (!actual) return this.#enfocar();
      const desde = actual.getBoundingClientRect();
      const cerca = todos.flatMap((b) => {
        const d = b === actual ? null : distanciaHacia(desde, b.getBoundingClientRect(), hacia);
        return d === null ? [] : [{ b, d }];
      }).sort((a, b) => a.d - b.d)[0]?.b;
      if (!cerca) return;
      cerca.focus();
      cerca.scrollIntoView({ block: 'nearest' });
      this.#recordar(cerca);
      this.#reproductor.sonar('menuMover', { deMenu: true });
    } else if ((e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Space') && !e.repeat) (actual ?? todos.find((b) => b.classList.contains('tarjeta')))?.click();
  }
}
