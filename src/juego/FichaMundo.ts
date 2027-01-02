// Lo que se ve sobre el mapa del mundo (plan, 5.24 y T6.1): arriba, lo que se lleva y el menú; abajo, el nombre del nivel en el que se
// está. Todo lo demás lo dice el propio mapa. HTML sobre el canvas del juego.
import { jugadorDe, quedaAlgo, secretosDe, type Partida } from '../nucleo/partida.ts';
import { SELECTOR, type ItemContable } from '../nucleo/items.ts';
import type { EstadoNodo, Lugar, NodoMundo } from '../nucleo/overworld.ts';
import type { Nivel } from '../nucleo/nivel.ts';
import { botonSuelto, elemento, icono } from './dom.ts';
import type { EscenaMundo } from './EscenaMundo.ts';
import { BIENVENIDA, deEstas, REPASO, TALLER, VENDEDOR, VENDEDORA } from './frases.ts';
import { iconoMenu } from './iconosMenu.ts';
import imagenCarro from './imagenes/carro.png';
import imagenCoraza from './imagenes/coraza.png';
import { IMAGENES_ITEMS } from './imagenesItems.ts';
import type { Sonidos } from './Local.ts';
import { Locales } from './Locales.ts';
import { Menu, type DatosMenu } from './Menu.ts';
import { ETAPA_2, segunEtapa } from './modo.ts';
import type { Opciones } from './Opciones.ts';
import { dice, type Quien } from './retrato.ts';
import { NOMBRES, textoDinero } from './resumenHud.ts';
import type { Teclas } from './teclas.ts';
import { Volante } from './Volante.ts';

export interface AccionesMundo {
  /** Se ha pulsado un nodo con el ratón. */
  readonly pulsarNodo: (nodo: NodoMundo) => void;
  readonly entrar: () => void;
  /** Separa la vista del carro, o la devuelve. */
  readonly explorar: () => void;
  readonly salir: () => void;
  readonly silenciar: () => void;
  readonly sonar: (que: Sonidos) => void;
  readonly partida: () => Partida;
  /** Se ha comprado algo. */
  readonly cambiar: (partida: Partida) => void;
}

/** Lo que hay que mover el ratón, en px, para que sea arrastrar y no pulsar. */
const ARRASTRE = 5;
/** Lo que se lee por qué no se puede. */
const MOTIVO_MS = 2600;
/** Lo que se queda a la vista el recado de un vendedor. */
const RECADO_MS = 6500;

export class FichaMundo {
  readonly raiz = elemento('div', 'interfaz mundo');
  readonly sonido: HTMLButtonElement;
  readonly #niveles: ReadonlyMap<string, Nivel>;
  readonly #opciones: Opciones;
  readonly #acciones: AccionesMundo;
  readonly #lleva = elemento('div', 'lleva');
  readonly #donde: HTMLButtonElement;
  readonly #volante: Volante;
  readonly #motivo = elemento('div', 'motivo');
  readonly #burbuja = elemento('div', 'burbuja');
  readonly #volver: HTMLButtonElement;
  readonly #teclas = elemento('div', 'accesos teclas solo-ayuda');
  readonly #teclaEntrar: HTMLButtonElement;
  readonly #menu: Menu;
  readonly #locales: Locales;
  /** Lo que un vendedor manda decir al volver al mapa. */
  readonly #recado = elemento('div', 'recado');
  /** Qué hace Escape con el menú abierto. */
  #atras: () => void = () => {};
  #firma = '';
  /** Lo que dice quien atiende en el nodo en el que se está. `de`: a qué responde, para no cambiarlo mientras tanto. */
  #dicho = { de: '', frase: '' };
  #escena: EscenaMundo | null = null;

  constructor(niveles: ReadonlyMap<string, Nivel>, teclas: Teclas, opciones: Opciones, acciones: AccionesMundo) {
    this.#niveles = niveles;
    this.#opciones = opciones;
    this.#acciones = acciones;
    this.raiz.hidden = true;
    this.#donde = botonSuelto('', acciones.entrar, { clase: 'donde' });
    const menu = botonSuelto('', () => this.abrirMenu(), { clase: 'cuadrado' });
    menu.append(iconoMenu('menu'));
    menu.title = 'Menú';
    const accesos = elemento('div', 'accesos');
    accesos.append(menu);
    // Las teclas, abajo y juntas: en la barra no cabrían con la bolsa llena.
    this.sonido = botonSuelto('♪', acciones.silenciar, { clase: 'sonido', tecla: 'N' });
    this.#teclaEntrar = botonSuelto('Entrar', acciones.entrar, { tecla: 'Enter' });
    this.#teclas.append(
      this.#teclaEntrar,
      botonSuelto('Explorar', acciones.explorar, { tecla: 'M' }),
      this.sonido,
      botonSuelto('Menú', () => this.abrirMenu(), { tecla: 'Esc' }),
    );
    const barra = elemento('div', 'barra-mundo');
    barra.append(this.#lleva, accesos);
    this.#motivo.setAttribute('role', 'status');
    this.#volver = botonSuelto('Volver al coche', acciones.explorar, { clase: 'volver-coche', tecla: 'Esc' });
    this.#volver.hidden = true;
    this.#burbuja.setAttribute('role', 'status');
    this.#burbuja.hidden = true;
    const suelo = this.#crearSuelo(acciones.pulsarNodo);
    suelo.append(this.#burbuja); // mide desde la misma esquina que el canvas
    // Con el dedo, la misma palanca que en un nivel: va de nodo en nodo, como las flechas.
    this.#volante = new Volante(teclas);
    const mandos = elemento('div', 'mandos');
    mandos.append(this.#volante.raiz);
    this.#recado.setAttribute('role', 'status');
    this.#recado.hidden = true;
    this.#recado.addEventListener('click', () => (this.#recado.hidden = true));
    this.raiz.append(suelo, mandos, barra, this.#donde, this.#motivo, this.#volver, this.#teclas, this.#recado);
    this.#menu = new Menu(this.raiz, acciones.sonar);
    this.#locales = new Locales(this.raiz, acciones);
  }

  /** Por donde se arrastra el mapa y se pulsan los nodos. */
  #crearSuelo(pulsarNodo: AccionesMundo['pulsarNodo']): HTMLElement {
    const suelo = elemento('div', 'suelo');
    const nodo = (e: MouseEvent): NodoMundo | null => {
      const { left, top } = suelo.getBoundingClientRect();
      return this.#escena?.nodoEn(e.clientX - left, e.clientY - top) ?? null;
    };
    /** Dónde está el ratón mientras se mantiene pulsado, y si ya se ha movido lo bastante. */
    let agarre: { x: number; y: number; arrastra: boolean } | null = null;
    suelo.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      agarre = { x: e.clientX, y: e.clientY, arrastra: false };
      suelo.setPointerCapture(e.pointerId);
    });
    suelo.addEventListener('pointermove', (e) => {
      suelo.classList.toggle('sobre', !agarre?.arrastra && nodo(e) !== null);
      if (!agarre) return;
      const [dx, dy] = [e.clientX - agarre.x, e.clientY - agarre.y];
      if (!agarre.arrastra && Math.hypot(dx, dy) < ARRASTRE) return;
      suelo.classList.add('arrastra');
      this.#escena?.arrastrar(dx, dy);
      agarre = { x: e.clientX, y: e.clientY, arrastra: true };
    });
    const soltar = (e: PointerEvent): void => {
      const n = agarre && !agarre.arrastra && e.type === 'pointerup' ? nodo(e) : null;
      agarre = null;
      suelo.classList.remove('arrastra');
      if (n) pulsarNodo(n);
    };
    suelo.addEventListener('pointerup', soltar);
    suelo.addEventListener('pointercancel', soltar);
    return suelo;
  }

  // ---------- Menú ----------

  get enMenu(): boolean {
    return this.#menu.abierto || this.#locales.abierto;
  }

  /** Entra en una tienda o en un taller. */
  entrarEnLocal(lugar: Lugar, nodo: string): void {
    this.#menu.cerrar();
    this.#recado.hidden = true;
    this.#locales.abrir(lugar, nodo, () => this.#acciones.sonar('cerrar'));
  }

  /** Un vendedor manda decir algo. Se va solo, o al tocarlo. */
  recado(quien: Quien, frase: string): void {
    this.#recado.replaceChildren(dice(quien, frase));
    this.#recado.hidden = false;
    this.#recado.getAnimations().forEach((a) => a.cancel());
    this.#recado.animate([{ opacity: 0, translate: '0 2rem' }, { opacity: 1, translate: '0 0', offset: 0.05 }, { opacity: 1, translate: '0 0', offset: 0.94 }, { opacity: 0, translate: '0 1rem' }], RECADO_MS).onfinish = () => (this.#recado.hidden = true);
  }

  abrirMenu(elegida?: string): void {
    if (!this.#escena) return;
    if (!this.enMenu) this.#acciones.sonar('abrir');
    this.#atras = () => {
      this.#menu.cerrar();
      this.#acciones.sonar('cerrar');
    };
    this.#menu.abrir({
      titulo: 'Pausa',
      clase: 'pausa',
      opciones: [
        { texto: 'Seguir', icono: 'jugar', tono: 'principal', tecla: 'Esc', accion: () => this.#atras() },
        { texto: 'Opciones', icono: 'opciones', accion: () => this.#opciones.abrir(this.#menu, (atras) => (this.#atras = atras), () => this.abrirMenu('Opciones')) },
        {
          texto: 'Salir al título', icono: 'volver', accion: () => {
            this.#menu.cerrar();
            this.#acciones.salir();
          },
        },
      ],
      ...(elegida && { elegida }),
    });
  }

  /** Una pregunta sobre el mapa. Escape la cierra. */
  preguntar(crear: (cerrar: () => void) => DatosMenu): void {
    this.#acciones.sonar('abrir');
    this.#atras = () => this.#menu.cerrar();
    this.#menu.abrir(crear(() => this.#atras()));
  }

  /** Escape: abre el menú o, dentro de él, vuelve un paso. */
  atras(): void {
    if (this.#locales.abierto) return this.#locales.atras();
    if (!this.enMenu) return this.abrirMenu();
    this.#acciones.sonar('menuVolver');
    this.#atras();
  }

  /** El volumen ha cambiado con una tecla. */
  refrescar(): void {
    this.#menu.refrescar();
  }

  // ---------- Barra ----------

  mostrar(escena: EscenaMundo, actual: Partida): void {
    this.#escena = escena;
    // Un nivel recién completado lo parece cuando se abre su camino.
    const partida = { ...actual, completados: escena.completadosVisibles };
    // Al explorar, la vista no está donde el coche: abajo queda solo el botón para volver.
    const parada = escena.explorando ? null : escena.parada;
    const entra = parada !== null && escena.entra(parada);
    const firma = JSON.stringify([{ ...partida, huellas: null }, parada?.id, entra]); // las huellas son largas, y aquí no cambian
    if (firma !== this.#firma) {
      this.#firma = firma;
      this.#mostrarLoQueLleva(partida);
      this.#mostrarDonde(partida, parada, parada && escena.estadoDe(parada));
      this.#donde.classList.toggle('entra', entra);
    }
    this.#hablar(escena, partida, parada);
    this.#volver.hidden = !escena.explorando;
    // Mientras se explora, Escape vuelve al coche: lo dice ese botón.
    this.#teclas.hidden = escena.explorando;
    this.#teclaEntrar.hidden = !parada;
  }

  /** El mecánico recibe a quien llega a su escuela, y quien atiende, a quien llega a su tienda. Sale de él, y lo sigue si se mueve el mapa. */
  #hablar(escena: EscenaMundo, partida: Partida, parada: NodoMundo | null): void {
    // Con un menú abierto asomaría por detrás.
    const de = parada && !this.enMenu ? escena.bocaEnPagina(parada) : null;
    this.#burbuja.hidden = !de;
    if (!parada) this.#dicho = { de: '', frase: this.#dicho.frase };
    if (!de) return;
    const texto = this.#saludo(parada!, partida);
    this.#burbuja.dataset.casa = parada!.casa ?? '';
    if (this.#burbuja.textContent !== texto) this.#burbuja.replaceChildren(elemento('p', '', texto));
    this.#burbuja.style.left = `${de.x}px`;
    this.#burbuja.style.top = `${de.y}px`;
  }

  #saludo({ id, practica, nivel, lugar }: NodoMundo, { completados, novedades }: Partida): string {
    if (practica) return completados.includes(nivel!) ? REPASO : BIENVENIDA;
    const nuevo = novedades.includes(id);
    const de = `${id} ${nuevo}`;
    if (this.#dicho.de !== de) {
      const frases = lugar === 'items' ? (nuevo ? VENDEDOR.novedad : VENDEDOR.afuera) : lugar === 'coches' ? VENDEDORA.afuera : TALLER.afuera;
      this.#dicho = { de, frase: deEstas(frases, Math.random(), this.#dicho.frase) };
    }
    return this.#dicho.frase;
  }

  /** Vidas, dinero y, solo si se tiene algo más, eso. La energía no: al entrar en un nivel está llena. La coraza sí, porque no vuelve sola. */
  #mostrarLoQueLleva(partida: Partida): void {
    const { vidas, dinero, bolsa, coraza, vehiculo: { corazaMax } } = segunEtapa(jugadorDe(partida), partida);
    const pieza = (dibujo: HTMLElement, cuanto: string, nombre: string, clase = ''): HTMLElement => {
      const p = elemento('span', `pieza-mundo ${clase}`.trim());
      p.title = nombre;
      p.append(dibujo, elemento('b', '', cuanto));
      return p;
    };
    const items = ([...SELECTOR, 'llaveFantasma'] as readonly ItemContable[]).filter((i) => bolsa[i] > 0);
    this.#lleva.replaceChildren(
      pieza(icono(imagenCarro, 'carro'), String(vidas), 'Vidas'),
      ...(corazaMax ? [pieza(icono(imagenCoraza, 'coraza'), `${coraza}/${corazaMax}`, `Coraza: ${coraza} de ${corazaMax}`)] : []),
      pieza(icono(IMAGENES_ITEMS.moneda), textoDinero(dinero), 'Dinero'),
      ...(ETAPA_2 && partida.permisos ? [pieza(iconoMenu('chatarra'), String(partida.permisos), 'Permisos de chatarrería', 'permiso')] : []),
      ...items.map((i) => pieza(icono(IMAGENES_ITEMS[i]), String(bolsa[i]), NOMBRES[i], 'objeto')),
    );
  }

  /** La señal de que se puede volver con un permiso. */
  #papel(): HTMLElement {
    const papel = iconoMenu('chatarra');
    papel.classList.add('papel');
    papel.title = 'Puedes volver con un permiso de chatarrería';
    return papel;
  }

  /** El nombre del nivel o del lugar. Completado lleva su señal, y sus secretos, sus rombos: llenos los encontrados (5.11). */
  #mostrarDonde(partida: Partida, nodo: NodoMundo | null, estado: EstadoNodo | null): void {
    this.#motivo.classList.remove('visto');
    this.#donde.className = `donde ${estado ?? 'fuera'}`;
    if (!nodo || !estado) return;
    const nivel = nodo.nivel ? this.#niveles.get(nodo.nivel) : undefined;
    const { encontrados, total } = nivel ? secretosDe(partida, nivel) : { encontrados: 0, total: 0 };
    const marcas = elemento('span', 'marcas');
    marcas.append(...Array.from({ length: total ?? encontrados }, (_, i) => elemento('i', i < encontrados ? 'si' : '')));
    // Con un permiso se puede volver por lo que se dejó.
    const vuelve = ETAPA_2 && estado === 'completado' && !nodo.repetible && partida.permisos > 0 && nivel && quedaAlgo(partida, nivel);
    marcas.title = total === null ? `Secretos encontrados: ${encontrados}` : `Secretos: ${encontrados} de ${total}`;
    this.#donde.replaceChildren(
      ...(estado === 'completado' ? [iconoMenu('hecho')] : []),
      elemento('strong', '', nodo.nombre),
      ...(marcas.childElementCount ? [marcas] : []),
      ...(estado === 'proximamente' ? [elemento('small', '', 'Próximamente')] : []),
      ...(vuelve ? [this.#papel()] : []),
    );
  }

  cerrar(): void {
    this.#volante.soltar();
    this.#locales.cerrar();
    this.#recado.hidden = true;
    this.#menu.cerrar();
    this.raiz.hidden = true;
    this.#escena = null;
    this.#firma = '';
    this.#volver.hidden = true;
    this.#burbuja.hidden = true;
    // Durante un nivel, nada en la página menciona sus secretos (5.11).
    this.#donde.replaceChildren();
    this.#motivo.classList.remove('visto');
  }

  /** No se puede: se dice por qué, un momento, sobre el nombre. */
  negar(motivo: string): void {
    this.#motivo.textContent = motivo;
    this.#motivo.getAnimations().forEach((a) => a.cancel());
    this.#motivo.classList.add('visto');
    this.#motivo.animate([{ opacity: 1 }, { opacity: 1, offset: 0.85 }, { opacity: 0 }], MOTIVO_MS).onfinish = () => this.#motivo.classList.remove('visto');
  }
}
