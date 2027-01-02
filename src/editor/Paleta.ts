// Las piezas que se pueden poner, en tres pestañas. Se eligen con un clic o se arrastran a la rejilla (plan, 9.1).
import { elemento } from '../juego/dom.ts';
import { seGana } from '../nucleo/items.ts';
import { ayudaPieza } from './ayuda.ts';
import { explicado } from './ModoAyuda.ts';
import { CATALOGO, type Pestana, type Pieza } from './catalogo.ts';
import { pintarSello, type Imagenes } from './dibujo.ts';
import { ejeTunel } from '../nucleo/nivel.ts';
import { desdeModeloV1, type Tablero } from '../nucleo/pistas.ts';
import { medidas, type Sello } from './sellos.ts';

/** Lo que mide una casilla en la muestra, en px. */
const LADO = 76;
/** Los túneles van juntos: los horizontales, uno sobre otro, y los verticales, de pie a su lado. De estos se recorta el césped. */
const TUNEL = { H: { lado: 52, ancho: 3, alto: 0.72 }, V: { lado: 65, ancho: 0.72, alto: 3 } } as const;
/** Lo que hay que mover el ratón para que un clic sea un arrastre, en px. */
const UMBRAL = 5;

/** Eje de un túnel entero, o `null` si es otra cosa. */
const ejeDe = (sello: Sello): Tablero | null => (sello.clase === 'pieza' && sello.partes.length > 1 ? ejeTunel(sello.partes[0]!.forma) : null);

export interface OyentesPaleta {
  /** Se ha elegido «Trazo libre». */
  readonly trazar: () => void;
  readonly elegir: (sello: Sello) => void;
  /** Se está arrastrando la pieza por ese punto de la página. */
  readonly arrastrar: (sello: Sello, x: number, y: number) => void;
  readonly soltar: (sello: Sello, x: number, y: number) => void;
  readonly cancelar: () => void;
}

export class Paleta {
  readonly caja = explicado(elemento('section', 'paleta'), 'piezas');
  readonly #oyentes: OyentesPaleta;
  readonly #imagenes: Imagenes;
  readonly #piezas = new Map<Sello, HTMLButtonElement>();
  readonly #muestras: (() => void)[] = [];
  #arrastre: { readonly sello: Sello; readonly puntero: number; readonly x: number; readonly y: number; movido: boolean } | null = null;
  readonly #trazo = explicado(elemento('button', 'pieza trazo'), 'trazo');
  #abrir: (cual: number) => void = () => {};
  #pestanas: HTMLElement[] = [];
  /** El clic que llega al soltar un arrastre no elige la pieza. */
  #ignorarClic = false;

  /** `propio`: se edita uno de Mis niveles, y no salen las piezas que solo valen en los del juego. */
  constructor(imagenes: Imagenes, oyentes: OyentesPaleta, propio: boolean) {
    this.#imagenes = imagenes;
    this.#oyentes = oyentes;
    const lista = elemento('div', 'pestanas');
    lista.setAttribute('role', 'tablist');
    const paneles = CATALOGO.map((p) => this.#crearPanel({ ...p, piezas: p.piezas.filter((x) => !(propio && x.soloDelJuego)) }));
    const botones = CATALOGO.map(({ nombre }, i) => {
      const boton = explicado(elemento('button', '', nombre), `pestana${nombre}` as const);
      boton.type = 'button';
      boton.setAttribute('role', 'tab');
      boton.addEventListener('mousedown', (e) => e.preventDefault());
      boton.addEventListener('click', () => abrir(i));
      return boton;
    });
    const abrir = (cual: number): void => {
      paneles.forEach((p, i) => (p.hidden = i !== cual));
      botones.forEach((b, i) => b.setAttribute('aria-selected', String(i === cual)));
    };
    this.#abrir = abrir;
    this.#pestanas = botones;
    paneles[0]!.prepend(this.#crearTrazo());
    lista.append(...botones);
    this.caja.setAttribute('aria-label', 'Piezas');
    this.caja.append(lista, ...paneles);
    abrir(0);
    this.repintar();
  }

  /** La pestaña a la vista. */
  get abierta(): HTMLElement {
    return this.#pestanas.find((p) => p.getAttribute('aria-selected') === 'true')!;
  }

  /** Enseña esa pestaña. Si no es ninguna, no hace nada. */
  abrir(pestana: HTMLElement): void {
    const i = this.#pestanas.indexOf(pestana);
    if (i >= 0) this.#abrir(i);
  }

  /** Resalta la pieza con la que se está trabajando. */
  marcar(sello: Sello | 'trazo' | null): void {
    this.#trazo.setAttribute('aria-pressed', String(sello === 'trazo'));
    if (sello === 'trazo') this.#abrir(0);
    for (const [s, boton] of this.#piezas) boton.setAttribute('aria-pressed', String(s === sello));
  }

  /** El botón de una pieza, y el de su pestaña si no está a la vista. Para señalarlas. */
  boton(cual: 'trazo' | ((s: Sello) => boolean)): HTMLElement | undefined {
    const pieza = cual === 'trazo' ? this.#trazo : [...this.#piezas].find(([s]) => cual(s))?.[1];
    const panel = pieza?.closest<HTMLElement>('.piezas');
    return panel?.hidden ? this.#pestanas[[...this.caja.querySelectorAll('.piezas')].indexOf(panel)] : pieza;
  }

  /** Hay una pieza en el aire. */
  get arrastrando(): boolean {
    return this.#arrastre?.movido ?? false;
  }

  cancelar(): void {
    if (!this.#arrastre) return;
    this.#ignorarClic = this.#arrastre.movido;
    this.#arrastre = null;
    this.#oyentes.cancelar();
  }

  /** Rehace las muestras: al cargar un dibujo. */
  repintar(): void {
    for (const pintar of this.#muestras) pintar();
  }

  /** La primera de todas: no es una pieza, sino dibujar el camino a mano. */
  #crearTrazo(): HTMLElement {
    const boton = this.#trazo;
    boton.type = 'button';
    const muestra = elemento('canvas');
    const textos = elemento('span', '', 'Trazo libre');
    textos.append(elemento('small', '', 'Arrastra y el camino se une solo'));
    boton.append(muestra, textos);
    boton.addEventListener('mousedown', (e) => e.preventDefault());
    boton.addEventListener('click', () => this.#oyentes.trazar());
    this.#muestras.push(() => {
      const escala = window.devicePixelRatio || 1;
      const l = 32 * escala;
      Object.assign(muestra, { width: 3 * l, height: 2 * l });
      Object.assign(muestra.style, { width: '96px', height: '64px' });
      const ctx = muestra.getContext('2d')!;
      const forma = (modelo: string, x: number, y: number): void => pintarSello(ctx, { clase: 'pieza', partes: [{ forma: desdeModeloV1(modelo) }] }, this.#imagenes, { x: 0, y: 0, lado: l, escala }, { x, y });
      for (const [modelo, x, y] of [['pRectaH', 0, 1], ['pCurvaNO', 1, 1], ['pCurvaSE', 1, 0], ['pRectaH', 2, 0]] as const) forma(modelo, x, y);
      // El trazo del lápiz por encima.
      ctx.lineCap = ctx.lineJoin = 'round';
      for (const [color, grosor] of [['#0b3a75', 6], ['#39a3ff', 3.4]] as const) {
        ctx.strokeStyle = ctx.fillStyle = color;
        ctx.lineWidth = grosor * escala;
        ctx.beginPath();
        for (const [x, y] of [[0.25, 1.5], [1.5, 1.5], [1.5, 0.5], [2.5, 0.5]] as const) ctx.lineTo(x * l, y * l);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(2.5 * l, 0.5 * l, (grosor + 1.5) * escala, 0, 2 * Math.PI);
        ctx.fill();
      }
    });
    return boton;
  }

  #crearPanel({ nombre, piezas }: Pestana): HTMLElement {
    const panel = elemento('div', 'piezas');
    panel.setAttribute('role', 'tabpanel');
    panel.setAttribute('aria-label', nombre);
    // Los límites van en su propia fila: no son pistas, se ponen encima de ellas.
    const limites = elemento('div', 'fila-limites');
    const tuneles = elemento('div', 'fila-tuneles');
    for (const p of piezas) {
      const eje = ejeDe(p.sello);
      (p.sello.clase === 'limite' ? limites : eje ? tuneles : panel).append(this.#crearPieza(p, eje ? eje === 'H' : nombre !== 'Pistas' || p.sello.clase === 'limite'));
    }
    for (const fila of [limites, tuneles]) if (fila.childElementCount) panel.append(fila);
    return panel;
  }

  #crearPieza({ nombre, sello }: Pieza, conNombre: boolean): HTMLElement {
    const eje = ejeDe(sello);
    const boton = explicado(elemento('button', `pieza${eje === 'V' ? ' de-pie' : ''}${sello.clase === 'objeto' ? (sello.item === 'cartel' ? ' neutra' : seGana(sello.item) ? ' premio' : ' peligrosa') : sello.clase === 'limite' ? ' limite' : ''}`), ayudaPieza(nombre, sello));
    boton.type = 'button';
    boton.setAttribute('aria-label', nombre);
    const muestra = elemento('canvas');
    const { lado: tamano, ancho, alto } = eje ? TUNEL[eje] : { lado: LADO, ...medidas(sello) };
    boton.append(muestra, ...(conNombre ? [elemento('span', '', nombre)] : []));
    this.#muestras.push(() => {
      const escala = window.devicePixelRatio || 1;
      const lado = tamano * escala;
      Object.assign(muestra, { width: Math.round(ancho * lado), height: Math.round(alto * lado) });
      Object.assign(muestra.style, { width: `${ancho * tamano}px`, height: `${alto * tamano}px` });
      // Los objetos ocupan solo el centro de su dibujo: se amplían para que se distingan.
      const zoom = sello.clase !== 'objeto' ? 1 : sello.item === 'muro' || sello.item === 'muroGrande' ? 1.5 : sello.item === 'peaje' ? 1.15 : 1.7;
      const margen = ((1 - zoom) / 2) * lado;
      if (sello.clase === 'objeto' && sello.item === 'cartel') {
        // El suyo no está en el centro, sino en una esquina.
        const aumento = 2.1;
        return pintarSello(muestra.getContext('2d')!, sello, this.#imagenes, { x: (0.5 - 0.84 * aumento) * lado, y: (0.5 - 0.165 * aumento) * lado, lado: lado * aumento, escala }, { x: 0, y: 0 });
      }
      const [x, y] = [eje === 'V' ? ((ancho - 1) / 2) * lado : margen, eje === 'H' ? ((alto - 1) / 2) * lado : margen];
      pintarSello(muestra.getContext('2d')!, sello, this.#imagenes, { x, y, lado: lado * zoom, escala }, { x: 0, y: 0 });
    });

    boton.addEventListener('mousedown', (e) => e.preventDefault()); // no coge el foco: los atajos siguen en la rejilla
    boton.addEventListener('pointerdown', (e) => {
      this.#ignorarClic = false;
      if (e.button !== 0 || this.#arrastre) return;
      this.#arrastre = { sello, puntero: e.pointerId, x: e.clientX, y: e.clientY, movido: false };
      boton.setPointerCapture(e.pointerId);
    });
    boton.addEventListener('pointermove', (e) => {
      const a = this.#arrastre;
      if (a?.puntero !== e.pointerId) return;
      a.movido ||= Math.hypot(e.clientX - a.x, e.clientY - a.y) > UMBRAL;
      if (a.movido) this.#oyentes.arrastrar(sello, e.clientX, e.clientY);
    });
    boton.addEventListener('pointerup', (e) => {
      const a = this.#arrastre;
      if (a?.puntero !== e.pointerId) return;
      this.#arrastre = null;
      this.#ignorarClic = a.movido;
      if (a.movido) this.#oyentes.soltar(sello, e.clientX, e.clientY);
    });
    boton.addEventListener('pointercancel', () => this.cancelar());
    boton.addEventListener('lostpointercapture', () => this.cancelar());
    boton.addEventListener('contextmenu', (e) => e.preventDefault());
    boton.addEventListener('click', () => {
      if (this.#ignorarClic) this.#ignorarClic = false;
      else this.#oyentes.elegir(sello);
    });
    this.#piezas.set(sello, boton);
    return boton;
  }
}
