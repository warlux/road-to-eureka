// Lo que se lee sobre el mapa del mundo (plan, T6.1): nombre y secretos de cada nivel, ficha del nodo en el que se está y
// marcadores de la partida. HTML sobre el canvas del juego.
import { jugadorDe, secretosDe, type Partida } from '../nucleo/partida.ts';
import { NODO, sePuedeEntrar, type EstadoNodo, type NodoMundo, type Overworld } from '../nucleo/overworld.ts';
import type { Nivel } from '../nucleo/nivel.ts';
import { botonSuelto, elemento } from './dom.ts';
import type { EscenaMundo } from './EscenaMundo.ts';
import type { Rect } from './guia.ts';
import { Hud } from './Hud.ts';
import { colocarRotulo } from './rotulos.ts';
import { textoSecretos } from './textos.ts';

export interface AccionesMundo {
  /** Se ha pulsado un nodo con el ratón. */
  readonly pulsarNodo: (nodo: NodoMundo) => void;
  readonly entrar: () => void;
  /** Separa la vista del carro, o la devuelve. */
  readonly explorar: () => void;
  readonly salir: () => void;
  readonly silenciar: () => void;
}

const ESTADOS: Readonly<Record<EstadoNodo, string>> = { cerrado: 'Cerrado', proximamente: 'Próximamente', abierto: 'Por completar', completado: 'Completado' };

/** Lo que hay que mover el ratón, en px, para que sea arrastrar y no pulsar. */
const ARRASTRE = 5;
/** Del centro de un nodo a su rótulo, en px del mapa. */
const SEPARACION = 60;

export class FichaMundo {
  readonly raiz = elemento('div', 'interfaz mundo');
  readonly sonido: HTMLButtonElement;
  readonly #mundo: Overworld;
  readonly #niveles: ReadonlyMap<string, Nivel>;
  readonly #hud: Hud;
  readonly #ficha = elemento('div', 'panel ficha');
  readonly #entrar: HTMLButtonElement;
  readonly #lineas = elemento('div', 'lineas');
  /** Ocupa el sitio de la ficha mientras la vista está separada del carro. */
  readonly #explorando = elemento('div', 'panel ficha fuera');
  readonly #marcadores: HTMLElement[];
  readonly #rotulos: ReadonlyMap<NodoMundo, HTMLElement>;
  #firma = '';
  #escena: EscenaMundo | null = null;

  constructor(mundo: Overworld, niveles: ReadonlyMap<string, Nivel>, acciones: AccionesMundo) {
    this.#mundo = mundo;
    this.#niveles = niveles;
    this.raiz.hidden = true;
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
      if (n) acciones.pulsarNodo(n);
    };
    suelo.addEventListener('pointerup', soltar);
    suelo.addEventListener('pointercancel', soltar);
    this.#rotulos = new Map(mundo.nodos.filter((n) => n.nivel).map((n) => [n, elemento('div', 'rotulo-nodo')]));
    const rotulos = elemento('div', 'rotulos');
    rotulos.append(...this.#rotulos.values());
    this.raiz.append(suelo, rotulos);
    this.#hud = new Hud(this.raiz);
    this.#entrar = botonSuelto('', acciones.entrar, { clase: 'entrar' });
    this.#ficha.append(this.#lineas, this.#entrar);
    const accesos = elemento('div', 'accesos');
    this.sonido = botonSuelto('♪ N', acciones.silenciar, { clase: 'sonido', corto: '♪' });
    accesos.append(botonSuelto('Menú · Esc', acciones.salir, { corto: 'Esc' }), botonSuelto('Explorar · M', acciones.explorar, { corto: 'M' }), this.sonido);
    const volver = botonSuelto('Volver al coche', acciones.explorar, { clase: 'entrar' });
    volver.append(elemento('kbd', '', 'Esc'));
    this.#explorando.append(elemento('p', '', 'Explorando el mapa'), volver);
    this.raiz.append(this.#ficha, this.#explorando, accesos);
    this.#marcadores = [...this.raiz.querySelectorAll<HTMLElement>('.estado, .items, .accesos, .ficha')];
  }

  mostrar(escena: EscenaMundo, actual: Partida): void {
    this.#escena = escena;
    // Un nivel recién completado lo parece cuando se abre su camino.
    const partida = { ...actual, completados: escena.completadosVisibles };
    const { parada } = escena;
    const firma = JSON.stringify([partida, parada?.id]);
    if (firma !== this.#firma) {
      this.#firma = firma;
      const jugador = jugadorDe(partida);
      this.#hud.olvidar();
      this.#hud.mostrar({ jugador, seleccionado: null, escudoActivo: false, conoceFantasma: jugador.bolsa.llaveFantasma > 0, reapareceEn: null });
      for (const [nodo, rotulo] of this.#rotulos) {
        const estado = escena.estadoDe(nodo);
        const nivel = this.#niveles.get(nodo.nivel!);
        const secretos = nivel ? textoSecretos(secretosDe(partida, nivel)) : '';
        rotulo.className = `rotulo-nodo ${estado}`;
        rotulo.replaceChildren(elemento('strong', '', nodo.nombre), elemento('span', '', secretos || ESTADOS[estado]));
      }
      this.#mostrarFicha(partida, parada, parada && escena.estadoDe(parada));
    }
    this.#ficha.classList.toggle('fuera', !parada || escena.explorando);
    this.#explorando.classList.toggle('fuera', !escena.explorando);
    this.#colocarRotulos(escena);
  }

  /** Junto a su nodo, donde no los tape un marcador ni tapen a otro nodo. */
  #colocarRotulos(escena: EscenaMundo): void {
    const { left, top, width, height } = this.#rotulos.values().next().value!.parentElement!.getBoundingClientRect();
    const ocupado: Rect[] = this.#marcadores
      .filter((m) => m.checkVisibility() && !m.classList.contains('fuera'))
      .map((m) => m.getBoundingClientRect())
      .map((r) => ({ x: r.x - left, y: r.y - top, ancho: r.width, alto: r.height }));
    const centros = new Map([...this.#rotulos.keys()].map((n) => [n, escena.enPagina(n.x + NODO / 2, n.y + NODO / 2)]));
    const lejos = escena.enPagina(SEPARACION, 0).x - escena.enPagina(0, 0).x;
    const medio = lejos * 0.75; // el hexágono, sin sus esquinas
    for (const { x, y } of centros.values()) ocupado.push({ x: x - medio, y: y - medio, ancho: 2 * medio, alto: 2 * medio });
    for (const [nodo, div] of this.#rotulos) {
      const caja = colocarRotulo(centros.get(nodo)!, lejos, { ancho: div.offsetWidth, alto: div.offsetHeight }, nodo.rotulo ?? 'S', { x: 0, y: 0, ancho: width, alto: height }, ocupado);
      div.classList.toggle('fuera', !caja);
      if (!caja) continue;
      ocupado.push(caja);
      div.style.transform = `translate(${caja.x}px, ${caja.y}px)`;
    }
  }

  cerrar(): void {
    this.raiz.hidden = true;
    this.#escena = null;
    this.#firma = '';
    this.#explorando.classList.add('fuera');
    // Durante un nivel, nada en la página menciona sus secretos (5.11).
    for (const e of [this.#lineas, ...this.#rotulos.values()]) e.replaceChildren();
  }

  /** No se puede: la ficha lo dice y se agita. */
  negar(motivo: string): void {
    let nota = this.#lineas.querySelector('.motivo');
    if (!nota) this.#lineas.append((nota = elemento('p', 'motivo')));
    nota.textContent = motivo;
    this.#ficha.classList.remove('agita');
    void this.#ficha.offsetWidth; // para que la animación empiece otra vez
    this.#ficha.classList.add('agita');
  }

  #mostrarFicha(partida: Partida, nodo: NodoMundo | null, estado: EstadoNodo | null): void {
    if (!nodo || !estado) return;
    this.#ficha.classList.remove('agita');
    const nivel = this.#niveles.get(nodo.nivel!);
    const secretos = nivel ? textoSecretos(secretosDe(partida, nivel)) : '';
    const entra = sePuedeEntrar(this.#mundo, nodo, partida.completados);
    const linea = elemento('p', `estado-nodo ${estado}`, [ESTADOS[estado], secretos].filter(Boolean).join(' · '));
    this.#lineas.replaceChildren(elemento('h2', '', nodo.nombre), linea);
    if (nodo.practica && estado === 'abierto') {
      // A quien empieza se le invita; quien ya sabe tiene el camino abierto.
      const sigue = elemento('p', 'sigue', '¿Ya sabes? Sigue hacia arriba ');
      sigue.append(elemento('kbd', '', '↑'));
      this.#lineas.replaceChildren(elemento('h2', '', nodo.nombre), elemento('p', 'invita', '¿Primera vez al volante? En dos minutos, a la carretera.'), sigue);
    } else if (estado === 'completado') this.#lineas.append(elemento('p', '', entra ? (nodo.practica ? 'Vuelve cuando quieras: tu partida no cambia' : 'Repetirlo no cambia tu bolsa') : 'No se puede repetir'));
    this.#entrar.hidden = !entra;
    this.#entrar.replaceChildren(estado === 'completado' ? 'Repetir' : 'Entrar', elemento('kbd', '', 'Enter'));
  }
}
