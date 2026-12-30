// Lo que se lee sobre el mapa del mundo (plan, T6.1): nombre y secretos de cada nivel, ficha del nodo en el que se está y
// marcadores de la partida. HTML sobre el canvas del juego.
import { jugadorDe, secretosDe, type Partida } from '../nucleo/partida.ts';
import { NODO, sePuedeEntrar, type EstadoNodo, type NodoMundo, type Overworld } from '../nucleo/overworld.ts';
import type { Nivel } from '../nucleo/nivel.ts';
import { VECINO } from '../nucleo/pistas.ts';
import { botonSuelto, elemento } from './dom.ts';
import type { EscenaMundo } from './EscenaMundo.ts';
import { Hud } from './Hud.ts';
import { textoSecretos } from './textos.ts';

export interface AccionesMundo {
  /** Se ha pulsado un nodo con el ratón. */
  readonly pulsarNodo: (nodo: NodoMundo) => void;
  readonly entrar: () => void;
  readonly salir: () => void;
  readonly silenciar: () => void;
}

const ESTADOS: Readonly<Record<EstadoNodo, string>> = { cerrado: 'Cerrado', proximamente: 'Próximamente', abierto: 'Por completar', completado: 'Completado' };

export class FichaMundo {
  readonly raiz = elemento('div', 'interfaz mundo');
  readonly sonido: HTMLButtonElement;
  readonly #mundo: Overworld;
  readonly #niveles: ReadonlyMap<string, Nivel>;
  readonly #hud: Hud;
  readonly #ficha = elemento('div', 'panel ficha');
  readonly #entrar: HTMLButtonElement;
  readonly #lineas = elemento('div', 'lineas');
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
    suelo.addEventListener('pointermove', (e) => suelo.classList.toggle('sobre', nodo(e) !== null));
    suelo.addEventListener('click', (e) => {
      const n = nodo(e);
      if (n) acciones.pulsarNodo(n);
    });
    this.#rotulos = new Map(mundo.nodos.filter((n) => n.nivel).map((n) => [n, elemento('div', 'rotulo-nodo')]));
    const rotulos = elemento('div', 'rotulos');
    rotulos.append(...this.#rotulos.values());
    this.raiz.append(suelo, rotulos);
    this.#hud = new Hud(this.raiz);
    this.#entrar = botonSuelto('', acciones.entrar, 'entrar');
    this.#ficha.append(this.#lineas, this.#entrar);
    const accesos = elemento('div', 'accesos');
    this.sonido = botonSuelto('♪ N', acciones.silenciar, 'sonido');
    accesos.append(botonSuelto('Menú · Esc', acciones.salir), this.sonido);
    this.raiz.append(this.#ficha, accesos);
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
    for (const [{ x, y, rotulo = 'S' }, div] of this.#rotulos) {
      const [dx, dy] = VECINO[rotulo];
      const p = escena.enPagina(x + NODO / 2 + dx * 62, y + NODO / 2 + dy * 62);
      div.style.transform = `translate(${p.x}px, ${p.y}px) translate(${(dx - 1) * 50}%, ${(dy - 1) * 50}%)`;
    }
  }

  cerrar(): void {
    this.raiz.hidden = true;
    this.#escena = null;
    this.#firma = '';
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
    this.#ficha.classList.toggle('fuera', !nodo);
    if (!nodo || !estado) return;
    this.#ficha.classList.remove('agita');
    const nivel = this.#niveles.get(nodo.nivel!);
    const secretos = nivel ? textoSecretos(secretosDe(partida, nivel)) : '';
    const entra = sePuedeEntrar(this.#mundo, nodo, partida.completados);
    const linea = elemento('p', `estado-nodo ${estado}`, [ESTADOS[estado], secretos].filter(Boolean).join(' · '));
    this.#lineas.replaceChildren(elemento('h2', '', nodo.nombre), linea);
    if (estado === 'completado') this.#lineas.append(elemento('p', '', entra ? 'Repetirlo no cambia tu bolsa' : 'No se puede repetir'));
    this.#entrar.hidden = !entra;
    this.#entrar.replaceChildren(estado === 'completado' ? 'Repetir' : 'Entrar', elemento('kbd', '', 'Enter'));
  }
}
