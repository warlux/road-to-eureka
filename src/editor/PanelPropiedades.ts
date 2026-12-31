// Lo que tiene lo seleccionado, y cómo cambiarlo (plan, 9.1 y T7.7). Con varias cosas enseña lo que tienen en común.
import { elemento } from '../juego/dom.ts';
import type { Aviso } from '../nucleo/analisis.ts';
import { NOMBRE_LADO, textoCasilla } from '../nucleo/descripcion.ts';
import { ITEMS, seGana, type ItemId } from '../nucleo/items.ts';
import type { Nivel, PistaNivel } from '../nucleo/nivel.ts';
import { esHueco, LADOS } from '../nucleo/pistas.ts';
import { coloresDe } from './bloques.ts';
import { nombreItem } from './catalogo.ts';
import { esDeTunel, type CambiosPista, type Comando } from './comandos.ts';
import { bloquesVecinos, comun, type Seleccion } from './seleccion.ts';
import { icono, type Icono } from './iconos.ts';
import { tocarBrazo, type ComoToca } from './trazo.ts';
import { ZONA } from '../nucleo/palabras.ts';

export interface OyentesPropiedades {
  /** A todas las pistas seleccionadas. */
  readonly cambiar: (cambios: CambiosPista) => void;
  readonly aplicar: (comando: Comando) => void;
  /** Todo lo seleccionado pasa a ese bloque. Si ya existe, se une a él. */
  readonly ponerBloque: (bloque: string) => void;
  readonly seleccionar: (s: Seleccion) => void;
  /** Suelta lo elegido: vuelven los datos del nivel. */
  readonly soltar: () => void;
  /** Dibuja esa pista en grande. */
  readonly pintar: (canvas: HTMLCanvasElement, p: PistaNivel) => void;
  readonly probarDesde: () => void;
  readonly borrar: () => void;
}

export interface DatosPropiedades {
  readonly seleccion: Seleccion;
  readonly pistas: readonly PistaNivel[];
  readonly nivel: Nivel;
  /** Los que tocan a alguna de esas casillas. */
  readonly avisos: readonly Aviso[];
}

/** Qué le pasa al carro con cada objeto, en pocas palabras. */
function efecto(item: ItemId): string {
  const { efecto: e, permanente } = ITEMS[item];
  const vuelve = permanente ? ` Reaparece al volver ${ZONA.al}.` : '';
  switch (e.tipo) {
    case 'dinero': return `Da ${e.cantidad.toLocaleString('es')} de dinero.`;
    case 'sumarItem': return 'Va a la bolsa del jugador.';
    case 'danio': return `Quita ${e.unidades} de energía.`;
    case 'perderLlanta': return `Quita una llanta.${vuelve}`;
    case 'peaje': return `Cobra ${e.precio.toLocaleString('es')}.${vuelve}`;
    case 'robo': return 'Quita lo ganado en este nivel.';
    case 'aparicionJefe': return `Aquí aparece el jefe. Su ${ZONA.uno} es la arena.`;
    default: return '';
  }
}

const TIPOS: Readonly<Record<PistaNivel['tipo'], string>> = { pista: 'Pista', rampa: 'Rampa', puente: 'Puente', tunel: 'Túnel', abismo: 'Abismo', agua: 'Agua' };

const cuantas = (n: number): string => (n === 1 ? '1 pista' : `${n} pistas`);

export class PanelPropiedades {
  readonly caja = elemento('section', 'propiedades');
  /** Lo que se ve sin nada seleccionado: los datos del nivel. */
  readonly #nivel: HTMLElement;
  readonly #oyentes: OyentesPropiedades;
  #firma = '';

  constructor(oyentes: OyentesPropiedades, nivel: HTMLElement) {
    this.#oyentes = oyentes;
    this.#nivel = nivel;
    this.caja.append(nivel);
    this.caja.setAttribute('aria-label', 'Propiedades');
  }

  mostrar(datos: DatosPropiedades | null): void {
    // Rehacerlo le quitaría el foco a quien escribe en él.
    const firma = datos ? JSON.stringify([datos.seleccion, datos.pistas, datos.nivel.inicio, datos.avisos, datos.seleccion.clase === 'bloque' && bloquesVecinos(datos.nivel, datos.seleccion.bloque)]) : '';
    if (firma === this.#firma) return;
    this.#firma = firma;
    this.caja.replaceChildren(...(datos?.pistas.length ? this.#partes(datos) : [this.#nivel]));
    this.caja.scrollTop = 0;
  }

  #partes({ seleccion, pistas, nivel, avisos }: DatosPropiedades): Node[] {
    const [p] = pistas as [PistaNivel];
    const una = seleccion.clase === 'objeto' || (seleccion.clase === 'pista' && pistas.length === 1);
    const partes: Node[] = [this.#cabecera(seleccion, pistas)];
    if (seleccion.clase === 'objeto') {
      const texto = efecto(p.item!);
      if (texto) partes.push(elemento('p', 'nota', texto));
      partes.push(this.#secretoObjeto([p]), this.#botones([
        ['Ver su pista', () => this.#oyentes.seleccionar({ clase: 'pista', casilla: p })],
        ['Quitar', this.#oyentes.borrar, 'peligro'],
      ]));
    } else {
      partes.push(this.#bloque(seleccion, pistas, nivel));
      if (una && !esHueco(p)) partes.push(this.#limites(p));
      // De un túnel, solo la pista que se ha pulsado: si no, contaría tres.
      if (seleccion.clase === 'pista') partes.push(this.#secretoPista(pistas.filter(({ x, y }) => x === seleccion.casilla.x && y === seleccion.casilla.y)));
      else if (seleccion.clase === 'zona') partes.push(this.#secretoPista(pistas));
      if (una) partes.push(this.#contenido(p, nivel));
      else partes.push(...this.#objetos(pistas));
      partes.push(this.#botones([
        ...(seleccion.clase === 'pista' ? [['▶ Probar desde aquí', this.#oyentes.probarDesde] as const] : []),
        ...(seleccion.clase === 'pista' ? [[`Elegir su ${ZONA.uno}`, () => this.#oyentes.seleccionar({ clase: 'bloque', bloque: p.bloque })] as const] : []),
        ['Borrar', this.#oyentes.borrar, 'peligro'],
      ]));
    }
    if (avisos.length) {
      const lista = elemento('ul', 'suyos');
      for (const { mensaje, importancia } of avisos) lista.append(elemento('li', importancia, mensaje));
      partes.push(lista);
    }
    return partes;
  }

  #cabecera(s: Seleccion, pistas: readonly PistaNivel[]): HTMLElement {
    const [p] = pistas as [PistaNivel];
    const [titulo, donde] = ((): [string, string] => {
      switch (s.clase) {
        case 'objeto': return [nombreItem(p.item!), textoCasilla(p)];
        case 'bloque': return [`${ZONA.Uno} ${s.bloque}`, cuantas(pistas.length)];
        case 'zona': return ['Selección', `${s.zona.ancho} × ${s.zona.alto} casillas, ${cuantas(pistas.length)}`];
        case 'pista': {
          const extra = p.rampa ? ` ${NOMBRE_LADO[p.rampa]}` : p.tablero ? (p.tablero === 'H' ? ' horizontal' : ' vertical') : '';
          const cual = p.item === 'tunelMeta' ? ' EUREKA' : p.item === 'tunel' ? ' con llave' : '';
          return [TIPOS[p.tipo] + extra + cual, pistas.length > 1 ? `De ${textoCasilla(p)} a ${textoCasilla(pistas.at(-1)!)}` : textoCasilla(p)];
        }
      }
    })();
    const cabecera = elemento('header');
    const volver = this.#boton('‹ Nivel', this.#oyentes.soltar, 'volver');
    volver.title = 'Soltar lo elegido y volver a los datos del nivel (Esc)';
    cabecera.append(volver, elemento('h2', '', titulo), elemento('small', '', donde));
    return cabecera;
  }

  #bloque(s: Seleccion, pistas: readonly PistaNivel[], nivel: Nivel): HTMLElement {
    const caja = elemento('div', 'grupo');
    const actual = comun(pistas, (p) => p.bloque);
    const varios = new Set(pistas.map((p) => p.bloque)).size > 1;
    const colores = coloresDe(nivel.pistas);
    const fila = elemento('label', 'fila');
    const campo = elemento('input');
    campo.value = varios ? '' : actual;
    campo.placeholder = varios ? 'varios' : '';
    campo.title = s.clase === 'bloque' ? `Cambiar el número de ${ZONA.el}. Si ya existe, se unen` : `Pasar lo elegido a ${ZONA.otro}`;
    campo.addEventListener('change', () => {
      const pedido = campo.value.trim();
      if (pedido && (varios || pedido !== actual)) this.#oyentes.ponerBloque(pedido);
      else campo.value = varios ? '' : actual;
    });
    campo.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') campo.value = varios ? '' : actual;
      if (e.key === 'Enter' || e.key === 'Escape') campo.blur();
    });
    const muestra = elemento('i', 'muestra');
    muestra.style.background = varios ? 'linear-gradient(135deg, #7fc8ff 50%, #ff9ec4 50%)' : colores.get(actual)!;
    fila.append(muestra, ZONA.Uno, campo);
    caja.append(fila);
    if (s.clase === 'bloque') {
      const vecinos = bloquesVecinos(nivel, s.bloque);
      if (vecinos.length) {
        const fichas = elemento('div', 'fichas');
        for (const v of vecinos) {
          const ficha = this.#boton(v.bloque, () => this.#oyentes.ponerBloque(v.bloque));
          ficha.title = `Unir con ${ZONA.el} ${v.bloque}, de ${cuantas(v.pistas)}`;
          ficha.style.background = colores.get(v.bloque)!;
          fichas.append(ficha);
        }
        caja.append(elemento('p', 'nota', 'Unir con un vecino:'), fichas);
      }
    }
    return caja;
  }

  /** La pista en grande y, en cada lado, lo que se puede hacer con un clic: abrirlo o cerrarlo, «solo entrar» y la compuerta. */
  #limites(p: PistaNivel): HTMLElement {
    const caja = elemento('div', 'limites');
    const dibujo = elemento('canvas');
    this.#oyentes.pintar(dibujo, p);
    caja.append(dibujo);
    for (const l of LADOS) {
      const hay = p.brazos.includes(l);
      const mandos = elemento('div', `lado ${l}`);
      const mando = (cual: Icono | '+' | '×', como: ComoToca, puesto: boolean, que: string): void => {
        const toque = tocarBrazo(p, l, como);
        if (!toque) return;
        const b = this.#boton(cual === '+' || cual === '×' ? cual : '', () => this.#oyentes.aplicar(toque.comando));
        if (cual !== '+' && cual !== '×') {
          b.append(icono(cual));
          b.setAttribute('aria-pressed', String(puesto));
        }
        b.title = que;
        b.setAttribute('aria-label', que);
        mandos.append(b);
      };
      const lado = NOMBRE_LADO[l];
      if (!hay) mando('+', 'clic', false, `Abrir el lado ${lado}`);
      else {
        mando('entrar', 'clic', p.flechas.includes(l), `Solo entrar por el ${lado}: por ahí no se sale`);
        mando('compuerta', 'control', p.compuertas?.includes(l) ?? false, `Compuerta al ${lado}: se cierra mientras dura la pelea con el jefe`);
        mando('×', 'mayusculas', false, `Cerrar el lado ${lado}`);
      }
      caja.append(mandos);
    }
    const grupo = elemento('div', 'grupo');
    const clave = elemento('p', 'clave');
    clave.append(icono('entrar'), 'Solo entrar', icono('compuerta'), 'Compuerta');
    grupo.append(caja, clave);
    return grupo;
  }

  #secretoPista(pistas: readonly PistaNivel[]): HTMLElement {
    const cuantos = pistas.filter((p) => p.secreto).length;
    return this.#interruptor('Pista secreta', 'Se encuentra al entrar en ella', cuantos, pistas.length, (secreto) => this.#oyentes.aplicar({ tipo: 'cambiar', casillas: pistas, cambios: { secreto } }));
  }

  #secretoObjeto(pistas: readonly PistaNivel[]): HTMLElement {
    const posibles = pistas.filter((p) => p.item && seGana(p.item));
    const caja = this.#interruptor(
      pistas.length === 1 ? 'Objeto secreto' : 'Objetos secretos',
      posibles.length ? 'Se encuentra al recogerlo' : 'Solo puede serlo algo que se gana',
      posibles.filter((p) => p.itemSecreto).length,
      posibles.length,
      (itemSecreto) => this.#oyentes.cambiar({ itemSecreto }),
    );
    return caja;
  }

  /** Lo que hay encima de una sola pista. */
  #contenido(p: PistaNivel, nivel: Nivel): HTMLElement {
    const caja = elemento('div', 'grupo');
    const objeto = p.item && !esDeTunel(p.item) ? p.item : null;
    const fila = elemento('div', 'fila');
    fila.append(elemento('span', '', objeto ? `Objeto: ${nombreItem(objeto)}` : 'Sin objeto'));
    if (objeto) fila.append(this.#boton('Elegirlo', () => this.#oyentes.seleccionar({ clase: 'objeto', casilla: p })));
    caja.append(fila);
    const esInicio = nivel.inicio?.x === p.x && nivel.inicio.y === p.y;
    if (!esHueco(p)) caja.append(this.#interruptor('Inicio del nivel', 'El carro empieza aquí', esInicio ? 1 : 0, 1, (si) => this.#oyentes.aplicar({ tipo: 'inicio', casilla: si ? { x: p.x, y: p.y } : null })));
    return caja;
  }

  /** Lo que llevan varias: cuántos de cada, y si los que se ganan son secretos. */
  #objetos(pistas: readonly PistaNivel[]): HTMLElement[] {
    const cuenta = new Map<string, number>();
    for (const { item } of pistas) if (item && !esDeTunel(item)) cuenta.set(nombreItem(item), (cuenta.get(nombreItem(item)) ?? 0) + 1);
    const secretos = pistas.reduce((n, p) => n + (p.secreto ? 1 : 0) + (p.itemSecreto ? 1 : 0), 0);
    const texto = [...cuenta].map(([nombre, n]) => (n > 1 ? `${n} × ${nombre}` : nombre)).join(', ');
    return [
      ...(pistas.some((p) => p.item && seGana(p.item)) ? [this.#secretoObjeto(pistas)] : []),
      elemento('p', 'nota', [texto || 'Sin objetos', ...(secretos ? [secretos === 1 ? '1 secreto' : `${secretos} secretos`] : [])].join('. ')),
    ];
  }

  #interruptor(texto: string, ayuda: string, cuantos: number, total: number, alCambiar: (si: boolean) => void): HTMLElement {
    const etiqueta = elemento('label', 'interruptor');
    const caja = this.#marca(cuantos > 0 && cuantos === total, (si) => alCambiar(si));
    caja.indeterminate = cuantos > 0 && cuantos < total;
    caja.disabled = !total;
    const textos = elemento('span', '', texto);
    textos.append(elemento('small', '', ayuda));
    etiqueta.append(caja, textos);
    return etiqueta;
  }

  #marca(puesta: boolean, alCambiar: (si: boolean) => void): HTMLInputElement {
    const caja = elemento('input');
    caja.type = 'checkbox';
    caja.checked = puesta;
    caja.addEventListener('change', () => {
      caja.blur(); // Espacio y los atajos vuelven a la rejilla
      alCambiar(caja.checked);
    });
    return caja;
  }

  #botones(botones: readonly (readonly [string, () => void, string?])[]): HTMLElement {
    const fila = elemento('div', 'botones');
    fila.append(...botones.map(([texto, accion, clase]) => this.#boton(texto, accion, clase)));
    return fila;
  }

  #boton(texto: string, accion: () => void, clase = ''): HTMLButtonElement {
    const b = elemento('button', clase, texto);
    b.type = 'button';
    b.addEventListener('mousedown', (e) => e.preventDefault());
    b.addEventListener('click', accion);
    return b;
  }
}
