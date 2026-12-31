// La rejilla: enseña el nivel, sigue al ratón y convierte sus movimientos en casillas (plan, T7.2).
// Dos canvas: el nivel, que solo se rehace si cambia él o la vista, y encima lo que sigue al cursor.
import { elemento } from '../juego/dom.ts';
import type { Casilla, Nivel } from '../nucleo/nivel.ts';
import { PISTA } from '../nucleo/constantes.ts';
import { BRAZO, LADOS, VECINO, type Lado } from '../nucleo/pistas.ts';
import { llamado } from './ayuda.ts';
import { explicado, type Caja } from './ModoAyuda.ts';
import { dentro } from './comandos.ts';
import { destino, pintarNivel, pintarSello, trazarPlano, type Aspecto, type Ctx, type Encuadre, type Imagenes, type Plano } from './dibujo.ts';
import { medidas, type Sello } from './sellos.ts';
import type { Corte } from './trazo.ts';
import { letraColumna } from '../nucleo/descripcion.ts';
import { ajustar, alAbrir, ampliar, barra, BORDILLO, casillaDe, casillasEntre, centrar, desdeBarra, enReglas, enRejilla, LADO_NORMAL, limitar, pasoRegla, REGLA, reglas, type Medidas, type Vista, type Zona } from './vista.ts';

/** Lo que hace el botón del ratón mientras está pulsado. */
export interface Gesto {
  /** `casillas`: las que pisa el cursor, sin huecos y sin repetir la anterior. Pueden estar fuera de la rejilla. `punto`: dónde está, en casillas y con decimales. */
  seguir(casillas: readonly Casilla[], punto: Casilla): void;
  terminar(): void;
  cancelar(): void;
}

/** En vez de un gesto, arrastrar mueve la vista. `clic`: si se suelta sin haberla movido. */
export interface MoverVista {
  readonly clic: () => void;
}

/** Un objeto dentro de su casilla. `caja`: lo que ocupa, sobre 100. */
export interface MarcaObjeto {
  readonly casilla: Casilla;
  readonly caja: { readonly x: number; readonly y: number; readonly w: number; readonly h: number };
}

/** Lo que se dibuja encima del nivel. */
export interface Encima {
  readonly cursor: Casilla | null;
  /** Lo que se pondría al soltar o al hacer clic. `vale: false`: ahí no se puede. */
  readonly sello: { readonly sello: Sello; readonly donde: Casilla; readonly vale: boolean } | null;
  /** Lo seleccionado: sus casillas, el rectángulo que se marcó, si es una zona, o el objeto. */
  readonly seleccion: { readonly casillas: readonly Casilla[]; readonly zona: Zona | null; readonly objeto: MarcaObjeto | null } | null;
  /** Bloque de la pista seleccionada: se rodea, sin taparlo. */
  readonly suBloque: readonly Casilla[];
  /** Cuánto se está corriendo la selección, en casillas. */
  readonly corrida: Casilla | null;
  /** Objeto bajo el cursor que se seleccionaría con un clic. */
  readonly objetoBajo: MarcaObjeto | null;
  /** Puntero del ratón, como en CSS: dice qué va a pasar. */
  readonly puntero: string;
  readonly resaltada: Casilla | null;
  readonly borrando: boolean;
  /** Camino que se está trazando, y dónde no se ha podido unir. */
  readonly trazo: { readonly camino: readonly Casilla[]; readonly cortes: readonly Corte[] } | null;
  /** Brazo que se tocaría con un clic. */
  readonly brazo: { readonly casilla: Casilla; readonly lado: Lado; readonly quita: boolean } | null;
  /** Casillas que se señalan con un velo claro. */
  readonly senaladas: readonly Casilla[];
}

/** Teclas pulsadas la última vez que se movió el ratón. */
export interface Modificadores {
  readonly control: boolean;
  readonly mayusculas: boolean;
}

export interface Oyentes {
  /** `null`: no hace nada. */
  readonly empezar: (boton: 'izquierdo' | 'derecho', punto: Casilla) => Gesto | MoverVista | null;
  readonly dobleClic: (punto: Casilla) => void;
  /** El cursor se ha movido, o ha salido (`null`). `punto`: dónde está, en casillas y con decimales. */
  readonly apuntar: (punto: Casilla | null, teclas: Modificadores) => void;
  readonly redimensionar: (lado: Lado, cuanto: 1 | -1) => void;
  readonly encima: () => Encima;
  readonly alMoverVista: (vista: Vista) => void;
}

const COLOR = {
  regla: '#fff8e6',
  filo: '#33240f',
  numero: '#33240f',
  aqui: '#ffb800',
  sobreAqui: '#3b2500',
  cursor: '#ffffff',
  seleccion: '#1487ff',
  /** Alrededor del bloque de la pista seleccionada. */
  bloque: '#ffffff',
  no: '#ff4a36',
} as const;
/** Lo que hay que mover el ratón, en px, para que un clic sea un arrastre de la vista. */
const UMBRAL_VISTA = 4;
const LETRA_REGLA = 16;
/** Zoom de un paso de la rueda y de los botones. */
const PASO_ZOOM = 1.2;
/** «Ir a» deja la casilla al menos de este tamaño. */
const LADO_IR_A = 48;
const LATIDO_MS = 1400;
/** Lo que tarda en irse el destello de lo que se acaba de poner. */
const DESTELLO_MS = 320;
const NOMBRE_LADO: Readonly<Record<Lado, string>> = { N: 'una fila arriba', S: 'una fila abajo', E: 'una columna a la derecha', O: 'una columna a la izquierda' };

export class Lienzo {
  readonly caja = explicado(elemento('div', 'lienzo'), 'tablero');
  readonly #fondo = elemento('canvas');
  readonly #frente = elemento('canvas', 'frente');
  readonly #bordes: Readonly<Record<Lado, HTMLElement>>;
  readonly #oyentes: Oyentes;
  readonly #imagenes: Imagenes;
  #plano: Plano;
  #vista: Vista = { x: 0, y: 0, lado: 1 };
  #tamano: Medidas = { ancho: 0, alto: 0 };
  /** Se está viendo el nivel entero: sigue así aunque la ventana cambie de tamaño, hasta que se mueva la vista. */
  #entero = false;
  #pendiente = { fondo: false, frente: false };
  #fotograma = 0;
  /** Último punto del cursor, en px desde la esquina del lienzo. */
  #raton: { readonly px: number; readonly py: number } | null = null;
  #teclas: Modificadores = { control: false, mayusculas: false };
  #gesto: { readonly gesto: Gesto; readonly puntero: number; punto: Casilla } | null = null;
  #arrastreVista: { readonly puntero: number; px: number; py: number; movido: boolean; readonly clic: (() => void) | null } | null = null;
  readonly #barras: Readonly<Record<'x' | 'y', { readonly carril: HTMLElement; readonly tirador: HTMLElement }>>;
  /** Un nivel recién abierto se encuadra cuando se sepa cuánto mide el lienzo. */
  #porEncuadrar = true;
  /** Casillas que se acaban de poner, con el momento. */
  #destellos: { readonly casilla: Casilla; readonly desde: number }[] = [];
  /** Lo que se dice junto a una pista: sus avisos. */
  readonly #comentario = elemento('div', 'comentario');
  #comentada: Casilla | null = null;
  #guia: readonly Casilla[] = [];
  #espacio = false;
  #aspecto: Aspecto = { colores: true, marcas: null };
  #latido = 0;

  constructor(nivel: Nivel, imagenes: Imagenes, oyentes: Oyentes) {
    this.#plano = trazarPlano(nivel);
    this.#imagenes = imagenes;
    this.#oyentes = oyentes;
    this.#frente.setAttribute('aria-label', 'Rejilla del nivel');
    this.#frente.setAttribute('role', 'img');
    this.#bordes = Object.fromEntries(LADOS.map((l) => [l, this.#crearBorde(l)])) as Record<Lado, HTMLElement>;
    this.#barras = { x: this.#crearBarra('x'), y: this.#crearBarra('y') };
    this.#comentario.hidden = true;
    this.caja.append(this.#fondo, this.#frente, ...Object.values(this.#bordes), this.#comentario, this.#barras.x.carril, this.#barras.y.carril);
    new ResizeObserver(() => this.#medir()).observe(this.caja);

    const f = this.#frente;
    f.addEventListener('pointerdown', (e) => this.#abajo(e));
    f.addEventListener('pointermove', (e) => this.#mover(e));
    f.addEventListener('pointerup', (e) => this.#arriba(e));
    f.addEventListener('pointercancel', () => this.cancelar());
    f.addEventListener('lostpointercapture', () => this.cancelar());
    f.addEventListener('pointerleave', () => {
      if (!this.ocupado) this.#situar(null);
    });
    f.addEventListener('dblclick', (e) => {
      const { px, py } = this.#local(e.clientX, e.clientY);
      if (!this.#enReglas(px, py)) this.#oyentes.dobleClic(enRejilla(this.#vista, px, py));
    });
    f.addEventListener('contextmenu', (e) => e.preventDefault());
    f.addEventListener('mousedown', (e) => e.preventDefault()); // el botón central abriría el desplazamiento del navegador
    this.caja.addEventListener('wheel', (e) => this.rueda(e), { passive: false });
  }

  /** Tamaño de una casilla en la pantalla. */
  get lado(): number {
    return this.#vista.lado;
  }

  get vista(): Vista {
    return this.#vista;
  }

  /** Cómo se dibuja el nivel. */
  set aspecto(aspecto: Aspecto) {
    this.#aspecto = aspecto;
    this.repintar();
  }

  /** Hay un botón del ratón pulsado haciendo algo. */
  get ocupado(): boolean {
    return this.#gesto !== null || this.#arrastreVista !== null;
  }

  /** El nivel ha cambiado. `corrido`: si han entrado columnas a la izquierda o filas arriba, para que lo que se veía no se mueva. */
  mostrar(nivel: Nivel, corrido: Casilla): void {
    this.#plano = trazarPlano(nivel);
    const { x, y, lado } = this.#vista;
    const entero = this.#entero;
    this.#fijarVista({ x: x + corrido.x, y: y + corrido.y, lado });
    this.#entero = entero;
  }

  /** Se abre otro nivel: con la vista que tenía o, si es la primera vez, a un tamaño que se lea y alrededor de su inicio. */
  abrir(nivel: Nivel, vista: Vista | null): void {
    this.cancelar();
    this.#plano = trazarPlano(nivel);
    this.#destellos = [];
    if (vista) this.#fijarVista(vista);
    else this.#encuadrarInicio();
  }

  #encuadrarInicio(): void {
    this.#porEncuadrar = !this.#tamano.ancho;
    if (this.#porEncuadrar) return;
    const { nivel } = this.#plano;
    const { inicio, pistas, ancho, alto } = nivel;
    const vista = alAbrir(nivel, this.#tamano, inicio ?? pistas[0] ?? { x: (ancho - 1) / 2, y: (alto - 1) / 2 });
    this.#fijarVista(vista);
    this.#entero = vista.lado === ajustar(nivel, this.#tamano).lado;
  }

  /** Un destello en lo que se acaba de poner: se nota que ha entrado. */
  destellar(casillas: readonly Casilla[]): void {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const desde = performance.now();
    this.#destellos.push(...casillas.map((casilla) => ({ casilla, desde })));
    this.refrescar();
  }

  /** Pone un zoom concreto, sin mover el centro. 1 es el tamaño normal. */
  ponerZoom(cuanto: number): void {
    const { ancho, alto } = this.#tamano;
    this.#fijarVista(ampliar(this.#vista, (cuanto * LADO_NORMAL) / this.#vista.lado, (ancho + REGLA) / 2, (alto + REGLA) / 2));
  }

  verEntero(): void {
    if (this.#tamano.ancho) this.#fijarVista(ajustar(this.#plano.nivel, this.#tamano));
    this.#entero = true;
  }

  /** Acerca o aleja un paso, sin mover el centro. */
  zoom(pasos: number): void {
    const { ancho, alto } = this.#tamano;
    this.#fijarVista(ampliar(this.#vista, PASO_ZOOM ** pasos, (ancho + REGLA) / 2, (alto + REGLA) / 2));
  }

  /** En casillas. */
  desplazar(dx: number, dy: number): void {
    this.#fijarVista({ ...this.#vista, x: this.#vista.x + dx, y: this.#vista.y + dy });
  }

  /** Pone la casilla en el centro y hace latir su marca. */
  irA(casilla: Casilla): void {
    this.#latido = performance.now();
    this.#fijarVista(centrar(this.#vista, casilla, this.#tamano, LADO_IR_A));
  }

  /** Escribe junto a una casilla, sin tapar lo que se hace con el ratón. `null`: nada. */
  comentar(casilla: Casilla | null, contenido: readonly Node[] = []): void {
    this.#comentada = casilla;
    this.#comentario.hidden = !casilla;
    this.#comentario.replaceChildren(...contenido);
    this.repintar();
  }

  /** Señala casillas en las que hay algo que hacer: si son varias, arrastrando de la primera a la última. */
  guiar(casillas: readonly Casilla[]): void {
    if (JSON.stringify(casillas) === JSON.stringify(this.#guia)) return;
    this.#guia = casillas;
    this.refrescar();
  }

  /** Mientras está pulsado, arrastrar mueve la vista. */
  set espacio(pulsado: boolean) {
    this.#espacio = pulsado;
    this.#ponerCursor();
  }

  /** Deja a medias lo que se estuviera haciendo con el ratón. */
  cancelar(): void {
    const { gesto } = this.#gesto ?? {};
    this.#gesto = null;
    this.#arrastreVista = null;
    this.#ponerCursor();
    gesto?.cancelar();
    this.refrescar();
  }

  /** Casilla bajo un punto de la página, o `null` si no cae en el lienzo. Puede estar fuera de la rejilla. */
  casillaBajo(clientX: number, clientY: number): Casilla | null {
    const punto = this.puntoBajo(clientX, clientY);
    return punto && casillaDe(punto);
  }

  /** Lo mismo, con decimales: dónde dentro de la casilla. */
  puntoBajo(clientX: number, clientY: number): Casilla | null {
    const { px, py } = this.#local(clientX, clientY);
    const { ancho, alto } = this.#tamano;
    return px >= 0 && py >= 0 && px < ancho && py < alto && !this.#enReglas(px, py) ? enRejilla(this.#vista, px, py) : null;
  }

  /** Dónde está una casilla en la página. */
  cajaDe({ x, y }: Casilla): Caja {
    const { left, top } = this.#frente.getBoundingClientRect();
    const { lado } = this.#vista;
    return { left: left + (x - this.#vista.x) * lado, top: top + (y - this.#vista.y) * lado, width: lado, height: lado };
  }

  /** Si el punto cae en las letras o en los números, dónde están en la página. */
  reglaBajo(clientX: number, clientY: number): Caja | null {
    const { px, py } = this.#local(clientX, clientY);
    if (!this.#enReglas(px, py)) return null;
    const { left, top } = this.#frente.getBoundingClientRect();
    const { arriba, izquierda } = reglas(this.#vista);
    const { nivel } = this.#plano;
    const { x, y, lado } = this.#vista;
    const tramo = (desde: number, cuantas: number, largo: number): [number, number] => {
      const a = Math.max(0, -desde * lado);
      return [a, Math.min(largo, (cuantas - desde) * lado) - a];
    };
    if (py >= arriba && py < arriba + REGLA) {
      const [a, largo] = tramo(x, nivel.ancho, this.#tamano.ancho);
      return { left: left + a, top: top + arriba, width: largo, height: REGLA };
    }
    const [a, largo] = tramo(y, nivel.alto, this.#tamano.alto);
    return { left: left + izquierda, top: top + a, width: REGLA, height: largo };
  }

  /** Trae la casilla a la vista, si no se ve entera. */
  asegurar(casilla: Casilla): void {
    const { px, py } = this.#local(this.cajaDe(casilla).left, this.cajaDe(casilla).top);
    const { lado } = this.#vista;
    if (px < REGLA || py < REGLA || px + lado > this.#tamano.ancho || py + lado > this.#tamano.alto) this.irA(casilla);
  }

  /** Vuelve a donde se estaba mirando. */
  volverA(vista: Vista): void {
    this.#fijarVista(vista);
    this.#entero = vista.lado === ajustar(this.#plano.nivel, this.#tamano).lado;
  }

  /** Rehace lo que va encima del nivel. */
  refrescar(): void {
    this.#pedir('frente');
  }

  /** Rehace todo. */
  repintar(): void {
    this.#pedir('fondo');
  }

  #local(clientX: number, clientY: number): { px: number; py: number } {
    const { left, top } = this.#frente.getBoundingClientRect();
    return { px: clientX - left, py: clientY - top };
  }

  /** En las letras y los números no hay casillas. */
  #enReglas(px: number, py: number): boolean {
    return enReglas(this.#vista, this.#plano.nivel, px, py);
  }

  #medir(): void {
    const { clientWidth: ancho, clientHeight: alto } = this.caja;
    if (!ancho || !alto) return;
    // Al cambiar la ventana de tamaño, el centro sigue en el centro.
    const { x, y, lado } = this.#vista;
    const vista = { x: x + (this.#tamano.ancho - ancho) / 2 / lado, y: y + (this.#tamano.alto - alto) / 2 / lado, lado };
    this.#tamano = { ancho, alto };
    if (this.#porEncuadrar) this.#encuadrarInicio();
    else if (this.#entero) this.verEntero();
    else this.#fijarVista(vista);
  }

  #fijarVista(vista: Vista): void {
    this.#entero = false;
    this.#vista = this.#tamano.ancho ? limitar(vista, this.#plano.nivel, this.#tamano) : vista;
    this.#oyentes.alMoverVista(this.#vista);
    this.#pedir('fondo');
    // Lo que hay bajo el cursor ha cambiado aunque él no se mueva.
    if (this.#gesto) this.#seguir();
    else if (this.#raton) this.#situar(this.#raton);
  }

  // ---------- Ratón ----------

  #abajo(e: PointerEvent): void {
    if (this.ocupado) return;
    (document.activeElement as HTMLElement | null)?.blur?.(); // los atajos vuelven a la rejilla
    const raton = this.#local(e.clientX, e.clientY);
    this.#teclas = { control: e.ctrlKey || e.metaKey, mayusculas: e.shiftKey };
    this.#situar(raton);
    if (e.button === 1 || (e.button === 0 && this.#espacio)) {
      this.#arrastreVista = { puntero: e.pointerId, ...raton, movido: true, clic: null };
    } else {
      if ((e.button !== 0 && e.button !== 2) || this.#enReglas(raton.px, raton.py)) return;
      const punto = enRejilla(this.#vista, raton.px, raton.py);
      const gesto = this.#oyentes.empezar(e.button === 2 ? 'derecho' : 'izquierdo', punto);
      if (!gesto) return;
      if ('clic' in gesto) this.#arrastreVista = { puntero: e.pointerId, ...raton, movido: false, clic: gesto.clic };
      else this.#gesto = { gesto, puntero: e.pointerId, punto };
    }
    this.#frente.setPointerCapture(e.pointerId);
    this.#ponerCursor();
    this.refrescar();
  }

  #mover(e: PointerEvent): void {
    const raton = this.#local(e.clientX, e.clientY);
    this.#teclas = { control: e.ctrlKey || e.metaKey, mayusculas: e.shiftKey };
    const a = this.#arrastreVista;
    if (a?.puntero === e.pointerId) {
      if (!a.movido && Math.hypot(raton.px - a.px, raton.py - a.py) < UMBRAL_VISTA) return;
      a.movido = true;
      this.#ponerCursor();
      const { x, y, lado } = this.#vista;
      const vista = { x: x - (raton.px - a.px) / lado, y: y - (raton.py - a.py) / lado, lado };
      [a.px, a.py] = [raton.px, raton.py];
      this.#raton = raton;
      this.#fijarVista(vista);
      return;
    }
    if (this.#gesto && this.#gesto.puntero !== e.pointerId) return;
    this.#situar(raton);
    if (this.#gesto) this.#seguir();
  }

  #seguir(): void {
    if (!this.#gesto || !this.#raton) return;
    const antes = this.#gesto.punto;
    const punto = enRejilla(this.#vista, this.#raton.px, this.#raton.py);
    this.#gesto.punto = punto;
    this.#gesto.gesto.seguir(casillasEntre(antes, punto).slice(1), punto);
    this.refrescar();
  }

  #arriba(e: PointerEvent): void {
    if (this.#gesto?.puntero === e.pointerId) {
      const { gesto } = this.#gesto;
      this.#gesto = null;
      gesto.terminar();
    } else if (this.#arrastreVista?.puntero === e.pointerId) {
      const { movido, clic } = this.#arrastreVista;
      this.#arrastreVista = null;
      if (!movido) clic?.();
    }
    this.#ponerCursor();
    this.#situar(this.#local(e.clientX, e.clientY));
    this.refrescar();
  }

  /** Mueve la vista o, con Control, el zoom. */
  rueda(e: WheelEvent): void {
    e.preventDefault(); // con Control, el navegador ampliaría la página
    const unidad = [1, 33, this.#tamano.alto][e.deltaMode] ?? 1;
    const { px, py } = this.#local(e.clientX, e.clientY);
    if (e.ctrlKey || e.metaKey) {
      // Un paso de rueda son 100 px; un panel táctil manda muchos más pequeños.
      this.#fijarVista(ampliar(this.#vista, PASO_ZOOM ** (-Math.max(-300, Math.min(300, e.deltaY * unidad)) / 100), px, py));
      return;
    }
    const [dx, dy] = e.shiftKey && !e.deltaX ? [e.deltaY, 0] : [e.deltaX, e.deltaY];
    this.desplazar((dx * unidad) / this.#vista.lado, (dy * unidad) / this.#vista.lado);
  }

  #situar(raton: { readonly px: number; readonly py: number } | null): void {
    this.#raton = raton;
    const enRegla = raton !== null && this.#enReglas(raton.px, raton.py);
    this.#oyentes.apuntar(raton && !enRegla ? enRejilla(this.#vista, raton.px, raton.py) : null, this.#teclas);
  }

  #ponerCursor(): void {
    this.#frente.style.cursor = this.#arrastreVista?.movido ? 'grabbing' : this.#espacio ? 'grab' : this.#oyentes.encima().puntero;
  }

  // ---------- Barras de desplazamiento ----------

  #crearBarra(eje: 'x' | 'y'): { readonly carril: HTMLElement; readonly tirador: HTMLElement } {
    const carril = explicado(elemento('div', `barra-${eje}`), 'desplazar');
    const tirador = elemento('div', 'tirador');
    carril.append(tirador);
    const [largo, inicio] = eje === 'x' ? (['width', 'left'] as const) : (['height', 'top'] as const);
    /** Dónde se ha cogido el tirador, en px desde su principio. */
    let cogido: number | null = null;
    const llevar = (e: PointerEvent): void => {
      if (cogido === null) return;
      const caja = carril.getBoundingClientRect();
      const donde = ((eje === 'x' ? e.clientX : e.clientY) - caja[inicio] - cogido) / caja[largo];
      const { nivel } = this.#plano;
      const { ancho, alto } = this.#tamano;
      const v = this.#vista;
      this.#fijarVista(eje === 'x' ? { ...v, x: desdeBarra(donde, nivel.ancho, ancho, v.lado) } : { ...v, y: desdeBarra(donde, nivel.alto, alto, v.lado) });
    };
    carril.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      const caja = tirador.getBoundingClientRect();
      const punto = (eje === 'x' ? e.clientX : e.clientY) - caja[inicio];
      // Pulsando fuera del tirador, salta hasta ahí y se queda cogido por el centro.
      cogido = punto >= 0 && punto <= caja[largo] ? punto : caja[largo] / 2;
      carril.setPointerCapture(e.pointerId);
      llevar(e);
    });
    carril.addEventListener('pointermove', llevar);
    for (const fin of ['pointerup', 'pointercancel'] as const) carril.addEventListener(fin, () => (cogido = null));
    return { carril, tirador };
  }

  #colocarBarras(): void {
    const { x, y, lado } = this.#vista;
    const { ancho, alto } = this.#tamano;
    const { nivel } = this.#plano;
    for (const [eje, b] of [['x', barra(x, nivel.ancho, ancho, lado)], ['y', barra(y, nivel.alto, alto, lado)]] as const) {
      const { carril, tirador } = this.#barras[eje];
      carril.hidden = !b;
      if (!b) continue;
      const [largo, inicio] = eje === 'x' ? (['width', 'left'] as const) : (['height', 'top'] as const);
      tirador.style[largo] = `${b.parte * 100}%`;
      tirador.style[inicio] = `${b.inicio * 100}%`;
    }
  }

  // ---------- Botones de los bordes ----------

  #crearBorde(lado: Lado): HTMLElement {
    const borde = elemento('div', `borde ${lado}`);
    for (const cuanto of [1, -1] as const) {
      const que = `${cuanto > 0 ? 'Añadir' : 'Quitar'} ${NOMBRE_LADO[lado]}`;
      const boton = explicado(elemento('button', '', cuanto > 0 ? '+' : '−'), llamado(cuanto > 0 ? 'anadir' : 'quitar', que));
      boton.type = 'button';
      boton.setAttribute('aria-label', que);
      boton.addEventListener('mousedown', (e) => e.preventDefault());
      boton.addEventListener('click', () => this.#oyentes.redimensionar(lado, cuanto));
      borde.append(boton);
    }
    return borde;
  }

  /** En el centro de la parte visible de cada borde, por fuera de las letras y los números. */
  #colocarBordes(): void {
    const { x, y, lado } = this.#vista;
    const { nivel } = this.#plano;
    const { ancho, alto } = this.#tamano;
    const [x0, y0, x1, y1] = [-x * lado, -y * lado, (nivel.ancho - x) * lado, (nivel.alto - y) * lado];
    const medio = (a: number, b: number, fin: number): number => (Math.max(a, REGLA) + Math.min(b, fin)) / 2;
    const [cx, cy] = [medio(x0, x1, ancho), medio(y0, y1, alto)];
    const SEPARACION = 23;
    const TRAS_REGLA = BORDILLO + REGLA + 16;
    const sitios: Record<Lado, [number, number]> = { N: [cx, y0 - TRAS_REGLA], S: [cx, y1 + SEPARACION], E: [x1 + SEPARACION, cy], O: [x0 - TRAS_REGLA, cy] };
    for (const l of LADOS) {
      const [bx, by] = sitios[l];
      const { style } = this.#bordes[l];
      style.translate = `calc(${Math.round(bx)}px - 50%) calc(${Math.round(by)}px - 50%)`;
      // A medias, o detrás de los números, no se podrían pulsar.
      style.visibility = (l === 'O' ? bx < 12 : l === 'N' ? by < 12 : (l === 'E' ? bx : by) < REGLA + 12) ? 'hidden' : '';
    }
  }

  /** Encima de su casilla o, si no cabe, debajo. */
  #colocarComentario(): void {
    const c = this.#comentada;
    if (!c) return;
    const { x, y, lado } = this.#vista;
    const { ancho, alto } = this.#tamano;
    const [medio, arriba, abajo] = [(c.x + 0.5 - x) * lado, (c.y - y) * lado, (c.y + 1 - y) * lado];
    const { offsetWidth: w, offsetHeight: h } = this.#comentario;
    const debajo = arriba - h - 12 < REGLA;
    const { style, classList } = this.#comentario;
    const izquierda = Math.max(REGLA + 6, Math.min(ancho - w - 24, medio - w / 2));
    style.translate = `${Math.round(izquierda)}px ${Math.round(debajo ? abajo + 12 : arriba - h - 12)}px`;
    style.setProperty('--pico', `${Math.round(Math.max(14, Math.min(w - 14, medio - izquierda)))}px`);
    classList.toggle('debajo', debajo);
    // Su pista no se ve: no hay a qué señalar.
    style.visibility = medio < REGLA || medio > ancho || abajo < REGLA || arriba > alto ? 'hidden' : '';
  }

  // ---------- Pintar ----------

  #pedir(que: 'fondo' | 'frente'): void {
    this.#pendiente[que] = true;
    this.#fotograma ||= requestAnimationFrame(() => this.#pintar());
  }

  #encuadre(): Encuadre {
    const escala = window.devicePixelRatio || 1;
    const { x, y } = this.#vista;
    const lado = this.#vista.lado * escala;
    return { x: Math.round(-x * lado), y: Math.round(-y * lado), lado, escala };
  }

  #preparar(canvas: HTMLCanvasElement, escala: number): Ctx {
    const [w, h] = [Math.round(this.#tamano.ancho * escala), Math.round(this.#tamano.alto * escala)];
    if (canvas.width !== w || canvas.height !== h) Object.assign(canvas, { width: w, height: h });
    return canvas.getContext('2d')!;
  }

  #pintar(): void {
    this.#fotograma = 0;
    if (!this.#tamano.ancho) return;
    const e = this.#encuadre();
    if (this.#pendiente.fondo) {
      const ctx = this.#preparar(this.#fondo, e.escala);
      pintarNivel(ctx, this.#plano, this.#imagenes, e, { ancho: ctx.canvas.width, alto: ctx.canvas.height }, this.#aspecto);
      this.#colocarBordes();
      this.#colocarBarras();
      this.#colocarComentario();
    }
    this.#pendiente = { fondo: false, frente: false };
    this.#pintarFrente(this.#preparar(this.#frente, e.escala), e);
  }

  #pintarFrente(ctx: Ctx, e: Encuadre): void {
    const { cursor, sello, seleccion, suBloque, corrida, objetoBajo, puntero, resaltada, borrando, trazo, brazo, senaladas } = this.#oyentes.encima();
    ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    if (!this.#arrastreVista && !this.#espacio) this.#frente.style.cursor = puntero;
    const marco = (z: Zona, color: string, { relleno = 0, grosor = 2, rayas = false, fuera = 0 } = {}): void => {
      const d = destino(e, z);
      const [x, y, w, h] = [Math.round(d.x) - fuera, Math.round(d.y) - fuera, Math.round(z.ancho * e.lado) + 2 * fuera, Math.round(z.alto * e.lado) + 2 * fuera];
      ctx.save();
      if (relleno) {
        ctx.globalAlpha = relleno;
        ctx.fillStyle = color;
        ctx.fillRect(x, y, w, h);
        ctx.globalAlpha = 1;
      }
      // Un filo oscuro por debajo: se ve igual sobre el amarillo que sobre el fondo.
      ctx.lineWidth = (grosor + 2) * e.escala;
      ctx.strokeStyle = 'rgb(0 0 0 / 0.55)';
      ctx.strokeRect(x, y, w, h);
      if (rayas) ctx.setLineDash([6 * e.escala, 4 * e.escala]);
      ctx.lineWidth = grosor * e.escala;
      ctx.strokeStyle = color;
      ctx.strokeRect(x, y, w, h);
      ctx.restore();
    };
    const una = (c: Casilla): Zona => ({ x: c.x, y: c.y, ancho: 1, alto: 1 });

    this.#pintarDestellos(ctx, e);
    this.#pintarGuia(ctx, e);
    if (senaladas.length) this.#rodear(ctx, e, senaladas, { color: COLOR.cursor, relleno: 0.28 });
    if (suBloque.length) this.#rodear(ctx, e, suBloque, { color: COLOR.bloque, grosor: 2, rayas: true });
    if (seleccion) {
      if (seleccion.zona) marco(seleccion.zona, COLOR.seleccion, { relleno: 0.16, rayas: corrida !== null });
      else if (seleccion.objeto) this.#pintarObjeto(ctx, e, seleccion.objeto, COLOR.seleccion, 0.22);
      else this.#rodear(ctx, e, seleccion.casillas, { color: COLOR.seleccion, relleno: 0.13, grosor: 4, halo: '#ffffff', rayas: corrida !== null });
    }
    if (sello) {
      ctx.save();
      ctx.globalAlpha = sello.vale ? 0.75 : 0.35;
      const { donde } = sello;
      pintarSello(ctx, sello.sello, this.#imagenes, e, donde, this.#plano.nivel.pistas.find((p) => p.x === donde.x && p.y === donde.y));
      ctx.restore();
      const color = sello.vale ? COLOR.aqui : COLOR.no;
      if (corrida && seleccion && !seleccion.objeto) this.#rodear(ctx, e, seleccion.casillas.map((c) => ({ x: c.x + corrida.x, y: c.y + corrida.y })), { color, grosor: 3 });
      else marco({ ...sello.donde, ...medidas(sello.sello) }, color);
    } else if (objetoBajo) this.#pintarObjeto(ctx, e, objetoBajo, COLOR.cursor, 0.25);
    else if (cursor && dentro(this.#plano.nivel, cursor)) marco(una(cursor), borrando ? COLOR.no : COLOR.cursor, { relleno: borrando ? 0.25 : 0 });
    if (brazo) this.#pintarBrazo(ctx, e, brazo);
    if (trazo) this.#pintarTrazo(ctx, e, trazo);
    if (resaltada) {
      const t = (performance.now() - this.#latido) / LATIDO_MS;
      const quieto = matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (t < 1 && !quieto) {
        ctx.globalAlpha = 1 - t;
        marco(una(resaltada), COLOR.aqui, { fuera: 60 * e.escala * ((t * 2) % 1) });
        ctx.globalAlpha = 1;
        this.refrescar();
      }
      marco(una(resaltada), COLOR.aqui, { grosor: 4, fuera: 3 * e.escala });
    }
    this.#pintarReglas(ctx, e, cursor, seleccion?.objeto?.casilla ?? (seleccion?.casillas.length === 1 ? seleccion.casillas[0]! : resaltada));
  }

  #pintarDestellos(ctx: Ctx, e: Encuadre): void {
    const ahora = performance.now();
    this.#destellos = this.#destellos.filter(({ desde }) => ahora - desde < DESTELLO_MS);
    if (!this.#destellos.length) return;
    ctx.save();
    for (const { casilla, desde } of this.#destellos) {
      const t = (ahora - desde) / DESTELLO_MS;
      const { x, y, lado } = destino(e, casilla);
      const crece = lado * 0.16 * (1 - (1 - t) ** 3);
      ctx.beginPath();
      ctx.roundRect(x - crece, y - crece, lado + 2 * crece, lado + 2 * crece, lado * 0.16);
      ctx.globalAlpha = 0.5 * (1 - t);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.globalAlpha = 1 - t;
      ctx.lineWidth = 3 * e.escala;
      ctx.strokeStyle = '#fff3a0';
      ctx.stroke();
    }
    ctx.restore();
    this.refrescar();
  }

  /** Casillas que laten y, si son varias, un punto que las recorre: por ahí se arrastra. */
  #pintarGuia(ctx: Ctx, e: Encuadre): void {
    const [primera] = this.#guia;
    if (!primera) return;
    const ultima = this.#guia.at(-1)!;
    const quieto = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const t = quieto ? 0.5 : (performance.now() % 1600) / 1600;
    ctx.save();
    ctx.globalAlpha = 0.45 + 0.35 * Math.sin(t * 2 * Math.PI);
    ctx.fillStyle = '#ffffff';
    const a = destino(e, primera);
    const m = a.lado * 0.08;
    const ancho = (ultima.x - primera.x + 1) * e.lado - 2 * m;
    ctx.beginPath();
    ctx.roundRect(a.x + m, a.y + m, ancho, a.lado - 2 * m, a.lado * 0.2);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = COLOR.seleccion;
    ctx.lineWidth = 4 * e.escala;
    ctx.setLineDash([9 * e.escala, 6 * e.escala]);
    ctx.stroke();
    if (this.#guia.length > 1 && !this.#gesto) {
      const avance = quieto ? 1 : Math.min(1, t * 1.35);
      const [x, y] = [a.x + a.lado / 2 + avance * (ultima.x - primera.x) * e.lado, a.y + a.lado / 2];
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.moveTo(a.x + a.lado / 2, y);
      ctx.lineTo(x, y);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(x, y, 11 * e.escala, 0, 2 * Math.PI);
      ctx.fillStyle = COLOR.seleccion;
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3 * e.escala;
      ctx.stroke();
    }
    ctx.restore();
    if (!quieto) this.refrescar();
  }

  /** Un marco redondeado alrededor de un objeto. */
  #pintarObjeto(ctx: Ctx, e: Encuadre, { casilla, caja }: MarcaObjeto, color: string, relleno: number): void {
    const { x, y, lado } = destino(e, casilla);
    const k = lado / PISTA;
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(x + caja.x * k, y + caja.y * k, caja.w * k, caja.h * k, 6 * k);
    ctx.globalAlpha = relleno;
    ctx.fillStyle = color;
    ctx.fill();
    ctx.globalAlpha = 1;
    for (const [c, grosor] of [['rgb(0 0 0 / 0.55)', 5], [color, 3]] as const) {
      ctx.strokeStyle = c;
      ctx.lineWidth = grosor * e.escala;
      ctx.stroke();
    }
    ctx.restore();
  }

  /** Una raya por fuera de un conjunto de casillas y, si se pide, un velo encima. */
  #rodear(ctx: Ctx, e: Encuadre, casillas: readonly Casilla[], { color, relleno = 0, grosor = 2, rayas = false, halo = 'rgb(0 0 0 / 0.55)' }: { readonly color: string; readonly relleno?: number; readonly grosor?: number; readonly rayas?: boolean; readonly halo?: string }): void {
    const hay = new Set(casillas.map((c) => `${c.x},${c.y}`));
    ctx.save();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.globalAlpha = relleno;
    for (const c of casillas) {
      const { x, y, lado } = destino(e, c);
      if (relleno) ctx.fillRect(x, y, lado, lado);
      for (const l of LADOS) {
        const [dx, dy] = VECINO[l];
        if (hay.has(`${c.x + dx},${c.y + dy}`)) continue;
        const [mx, my, m] = [x + lado / 2, y + lado / 2, lado / 2];
        ctx.moveTo(mx + (dx - dy) * m, my + (dy - dx) * m);
        ctx.lineTo(mx + (dx + dy) * m, my + (dy + dx) * m);
      }
    }
    ctx.globalAlpha = 1;
    ctx.lineCap = 'square';
    for (const [c, ancho] of [[halo, grosor + 3], [color, grosor]] as const) {
      ctx.strokeStyle = c;
      ctx.lineWidth = ancho * e.escala;
      if (rayas && c === color) {
        ctx.lineCap = 'butt';
        ctx.setLineDash([7 * e.escala, 5 * e.escala]);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  /** La parte del pasillo que ocupa, o que ocuparía, el brazo. */
  #pintarBrazo(ctx: Ctx, e: Encuadre, { casilla, lado, quita }: NonNullable<Encima['brazo']>): void {
    const d = destino(e, casilla);
    const { x, y, w, h } = BRAZO[lado];
    const k = d.lado / PISTA;
    ctx.save();
    ctx.fillStyle = ctx.strokeStyle = quita ? COLOR.no : COLOR.seleccion;
    ctx.globalAlpha = 0.45;
    ctx.fillRect(d.x + x * k, d.y + y * k, w * k, h * k);
    ctx.globalAlpha = 1;
    ctx.lineWidth = 2 * e.escala;
    ctx.strokeRect(d.x + x * k, d.y + y * k, w * k, h * k);
    ctx.restore();
  }

  #pintarTrazo(ctx: Ctx, e: Encuadre, { camino, cortes }: NonNullable<Encima['trazo']>): void {
    const centro = (c: Casilla): [number, number] => {
      const d = destino(e, c);
      return [d.x + d.lado / 2, d.y + d.lado / 2];
    };
    ctx.save();
    ctx.lineCap = ctx.lineJoin = 'round';
    for (const [color, grosor] of [['rgb(0 0 0 / 0.6)', 6], [COLOR.seleccion, 3]] as const) {
      ctx.strokeStyle = ctx.fillStyle = color;
      ctx.lineWidth = grosor * e.escala;
      ctx.beginPath();
      for (const c of camino) ctx.lineTo(...centro(c));
      ctx.stroke();
      const [x, y] = centro(camino.at(-1)!);
      ctx.beginPath();
      ctx.arc(x, y, (3 + grosor) * e.escala, 0, 2 * Math.PI);
      ctx.fill();
    }
    // Una barra en el borde por el que no se han unido.
    ctx.lineCap = 'butt';
    ctx.strokeStyle = COLOR.no;
    ctx.lineWidth = 5 * e.escala;
    for (const { casilla, lado } of cortes) {
      const [x, y] = centro(casilla);
      const [dx, dy] = VECINO[lado];
      const m = e.lado / 2;
      ctx.beginPath();
      ctx.moveTo(x + dx * m - dy * m * 0.6, y + dy * m - dx * m * 0.6);
      ctx.lineTo(x + dx * m + dy * m * 0.6, y + dy * m + dx * m * 0.6);
      ctx.stroke();
    }
    ctx.restore();
  }

  /**
   * Letras de columna y números de fila, por fuera del tablero o, si su borde no se ve, en el de la ventana. La casilla del cursor y
   * la elegida se señalan en las dos reglas, y salen aunque no les toque.
   */
  #pintarReglas(ctx: Ctx, e: Encuadre, cursor: Casilla | null, elegida: Casilla | null): void {
    const { nivel } = this.#plano;
    const { escala } = e;
    const { width, height } = ctx.canvas;
    const { arriba, izquierda } = reglas(this.#vista);
    const g = REGLA * escala;
    const [ax, ay] = [Math.round(izquierda * escala), Math.round(arriba * escala)];
    const paso = pasoRegla(e.lado / escala);
    const una = (c: Casilla | null): Casilla | null => (c && dentro(nivel, c) ? c : null);
    const senales = [[una(elegida), COLOR.seleccion, '#ffffff'], [una(cursor), COLOR.aqui, COLOR.sobreAqui]] as const;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const regla = (eje: 'x' | 'y'): void => {
      const [cuantas, origen, largo] = eje === 'x' ? [nivel.ancho, e.x, width] : [nivel.alto, e.y, height];
      const texto = eje === 'x' ? letraColumna : (n: number): string => String(n + 1);
      // Si las dos están pegadas a la ventana, la esquina es de la otra.
      const libre = eje === 'x' ? (ay === 0 && e.x < ax + g ? ax + g : 0) : ax === 0 && e.y < ay + g ? ay + g : 0;
      const [desde, hasta] = [Math.max(libre, origen), Math.min(largo, origen + cuantas * e.lado)];
      if (hasta <= desde) return;
      const caja = (a: number, b: number): [number, number, number, number] => (eje === 'x' ? [a, ay, b - a, g] : [ax, a, g, b - a]);
      ctx.fillStyle = COLOR.filo;
      ctx.beginPath();
      const [x, y, w, h] = caja(desde, hasta);
      ctx.roundRect(x - escala, y - escala, w + 2 * escala, h + 2 * escala, 7 * escala);
      ctx.fill();
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, 6 * escala);
      ctx.fillStyle = COLOR.regla;
      ctx.fill();
      ctx.clip();
      const centro = (n: number): number => origen + (n + 0.5) * e.lado;
      const escribir = (n: number, c: number, color: string): void => {
        const letras = texto(n);
        const cabe = letras.length > 2 ? 0.8 : 1;
        ctx.font = `800 ${LETRA_REGLA * escala * cabe}px system-ui, sans-serif`;
        ctx.fillStyle = color;
        ctx.fillText(letras, eje === 'x' ? c : ax + g / 2, (eje === 'x' ? ay + g / 2 : c) + escala);
      };
      const marcadas = senales.flatMap(([c, fondo, tinta]) => (c ? [{ n: c[eje], fondo, tinta }] : []));
      const minimo = 13 * escala;
      const cerca = (n: number): boolean => marcadas.some((m) => m.n !== n && Math.abs(centro(m.n) - centro(n)) < 2 * minimo - escala);
      for (let n = Math.max(0, Math.floor((desde - origen) / e.lado / paso) * paso); n < cuantas && centro(n) < hasta + e.lado; n += paso) if (!cerca(n)) escribir(n, centro(n), COLOR.numero);
      for (const { n, fondo, tinta } of marcadas) {
        const m = Math.max(minimo, e.lado / 2);
        const c = Math.max(desde + minimo, Math.min(hasta - minimo, centro(n)));
        ctx.fillStyle = fondo;
        ctx.fillRect(...caja(Math.max(desde, c - m), Math.min(hasta, c + m)));
        escribir(n, c, tinta);
      }
      ctx.restore();
    };
    regla('x');
    regla('y');
    ctx.restore();
  }
}
