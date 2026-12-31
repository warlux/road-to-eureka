// Lo que tiene lo seleccionado, y cómo cambiarlo (plan, 9.1 y T7.7). Con varias cosas enseña lo que tienen en común.
import { contenidoCartel } from '../juego/CapaCartel.ts';
import { elemento } from '../juego/dom.ts';
import type { Aviso } from '../nucleo/analisis.ts';
import { NOMBRE_LADO, textoCasilla } from '../nucleo/descripcion.ts';
import { ITEMS, seGana, type ItemId } from '../nucleo/items.ts';
import { ejeTunel, type Nivel, type PistaNivel } from '../nucleo/nivel.ts';
import { CARTEL_MAX, limpiarCartel } from '../nucleo/nombre.ts';
import { esHueco, LADOS } from '../nucleo/pistas.ts';
import { coloresDe } from './bloques.ts';
import { llamado, type Ayuda, type Mando } from './ayuda.ts';
import { explicado } from './ModoAyuda.ts';
import { nombreItem } from './catalogo.ts';
import { esDeTunel, type CambiosPista, type Comando } from './comandos.ts';
import { bloquesVecinos, comun, type Seleccion } from './seleccion.ts';
import { icono, type Icono } from './iconos.ts';
import { tocarBrazo, type ComoToca } from './trazo.ts';
import { ZONA } from '../nucleo/palabras.ts';

export interface OyentesPropiedades {
  /** A todas las pistas seleccionadas. */
  readonly cambiar: (cambios: CambiosPista) => void;
  /** `gesto`: lo que lleve el mismo se deshace de una vez. */
  readonly aplicar: (comando: Comando, gesto?: symbol) => void;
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
    case 'perderLlanta': return `Quita una llanta, y eso frena.${vuelve}`;
    case 'peaje': return `Cobra ${e.precio.toLocaleString('es')}.${vuelve}`;
    case 'robo': return 'Quita lo ganado en este nivel, menos la llave normal y las llantas.';
    case 'aparicionJefe': return `Aquí aparece el jefe. Su ${ZONA.uno} es la arena.`;
    case 'cartel': return 'Se lee al pasar. No frena ni se gasta.';
    default: return '';
  }
}

const TIPOS: Readonly<Record<PistaNivel['tipo'], string>> = { pista: 'Pista', rampa: 'Rampa', puente: 'Puente', tunel: 'Túnel', abismo: 'Abismo', agua: 'Agua' };

const cuantas = (n: number): string => (n === 1 ? '1 pista' : `${n} pistas`);

export class PanelPropiedades {
  readonly caja = explicado(elemento('section', 'propiedades'), 'panel');
  /** Lo que se ve sin nada seleccionado: los datos del nivel. */
  readonly #nivel: HTMLElement;
  readonly #oyentes: OyentesPropiedades;
  #firma = '';
  #datos: DatosPropiedades | null = null;
  /** Donde se escribe lo que dice un cartel, si está a la vista. */
  #campo: HTMLTextAreaElement | null = null;

  constructor(oyentes: OyentesPropiedades, nivel: HTMLElement) {
    this.#oyentes = oyentes;
    this.#nivel = nivel;
    this.caja.append(nivel);
    this.caja.setAttribute('aria-label', 'Propiedades');
  }

  mostrar(datos: DatosPropiedades | null): void {
    // Rehacerlo le quitaría el foco a quien escribe en él.
    const firma = this.#firmar(datos);
    this.#datos = datos;
    if (firma === this.#firma) return;
    this.#firma = firma;
    this.#campo = null;
    this.caja.replaceChildren(...(datos?.pistas.length ? this.#partes(datos) : [this.#nivel]));
    this.caja.scrollTop = 0;
  }

  /** Lo que se ve. Sin el texto de un cartel mientras se escribe en él. */
  #firmar(datos: DatosPropiedades | null): string {
    if (!datos) return '';
    const escribe = this.#campo !== null && document.activeElement === this.#campo;
    const pistas = escribe ? datos.pistas.map(({ texto: _, ...p }) => p) : datos.pistas;
    return JSON.stringify([escribe, datos.seleccion, pistas, datos.nivel.inicio, !escribe && datos.avisos, datos.seleccion.clase === 'bloque' && bloquesVecinos(datos.nivel, datos.seleccion.bloque)]);
  }

  #partes({ seleccion, pistas, nivel, avisos }: DatosPropiedades): Node[] {
    const [p] = pistas as [PistaNivel];
    const una = seleccion.clase === 'objeto' || (seleccion.clase === 'pista' && pistas.length === 1);
    const partes: Node[] = [this.#cabecera(seleccion, pistas)];
    if (seleccion.clase === 'objeto') {
      const texto = efecto(p.item!);
      if (texto) partes.push(elemento('p', 'nota', texto));
      partes.push(p.item === 'cartel' ? this.#cartel(p) : this.#secretoObjeto([p]), this.#botones([
        ['Ver su pista', 'verPista', () => this.#oyentes.seleccionar({ clase: 'pista', casilla: p })],
        ['Quitar', 'borrarElegido', this.#oyentes.borrar, 'peligro'],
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
        ...(seleccion.clase === 'pista' ? [['▶ Probar desde aquí', 'probarAqui', this.#oyentes.probarDesde] as const] : []),
        ...(seleccion.clase === 'pista' ? [[`Elegir su ${ZONA.uno}`, 'elegirSuZona', () => this.#oyentes.seleccionar({ clase: 'bloque', bloque: p.bloque })] as const] : []),
        ['Borrar', 'borrarElegido', this.#oyentes.borrar, 'peligro'],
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
          const eje = p.tipo === 'tunel' && ejeTunel(p) === 'V' ? ' vertical' : '';
          return [TIPOS[p.tipo] + extra + cual + eje, pistas.length > 1 ? `De ${textoCasilla(p)} a ${textoCasilla(pistas.at(-1)!)}` : textoCasilla(p)];
        }
      }
    })();
    const cabecera = elemento('header');
    const volver = this.#boton('‹ Nivel', 'volverNivel', this.#oyentes.soltar, 'volver');
    cabecera.append(volver, elemento('h2', '', titulo), elemento('small', '', donde));
    return cabecera;
  }

  #bloque(s: Seleccion, pistas: readonly PistaNivel[], nivel: Nivel): HTMLElement {
    const caja = elemento('div', 'grupo');
    const actual = comun(pistas, (p) => p.bloque);
    const varios = new Set(pistas.map((p) => p.bloque)).size > 1;
    const colores = coloresDe(nivel.pistas);
    const fila = explicado(elemento('label', 'fila'), 'cambiarZona');
    const campo = explicado(elemento('input'), 'cambiarZona');
    campo.value = varios ? '' : actual;
    campo.placeholder = varios ? 'varios' : '';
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
          const ficha = this.#boton(v.bloque, 'unirZona', () => this.#oyentes.ponerBloque(v.bloque));
          ficha.setAttribute('aria-label', `Unir con ${ZONA.el} ${v.bloque}, de ${cuantas(v.pistas)}`);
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
    const caja = explicado(elemento('div', 'limites'), 'limites');
    const dibujo = elemento('canvas');
    this.#oyentes.pintar(dibujo, p);
    caja.append(dibujo);
    for (const l of LADOS) {
      const hay = p.brazos.includes(l);
      const mandos = elemento('div', `lado ${l}`);
      const mando = (cual: Icono | '+' | '×', como: ComoToca, puesto: boolean, ayuda: Mando, que: string): void => {
        const toque = tocarBrazo(p, l, como);
        if (!toque) return;
        const b = this.#boton(cual === '+' || cual === '×' ? cual : '', llamado(ayuda, que), () => this.#oyentes.aplicar(toque.comando));
        if (cual !== '+' && cual !== '×') {
          b.append(icono(cual));
          b.setAttribute('aria-pressed', String(puesto));
        }
        b.setAttribute('aria-label', que);
        mandos.append(b);
      };
      const lado = NOMBRE_LADO[l];
      if (!hay) mando('+', 'clic', false, 'abrirLado', `Abrir el lado ${lado}`);
      else {
        mando('entrar', 'clic', p.flechas.includes(l), 'soloEntrarLado', `Solo entrar por el ${lado}`);
        mando('compuerta', 'control', p.compuertas?.includes(l) ?? false, 'compuertaLado', `Compuerta al ${lado}`);
        mando('×', 'mayusculas', false, 'cerrarLado', `Cerrar el lado ${lado}`);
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
    return this.#interruptor('Pista secreta', 'pistaSecreta', 'Se encuentra al entrar en ella', cuantos, pistas.length, (secreto) => this.#oyentes.aplicar({ tipo: 'cambiar', casillas: pistas, cambios: { secreto } }));
  }

  #secretoObjeto(pistas: readonly PistaNivel[]): HTMLElement {
    const posibles = pistas.filter((p) => p.item && seGana(p.item));
    const caja = this.#interruptor(
      pistas.length === 1 ? 'Objeto secreto' : 'Objetos secretos',
      'objetoSecreto',
      posibles.length ? 'Se encuentra al recogerlo' : 'Solo puede serlo algo que se gana',
      posibles.filter((p) => p.itemSecreto).length,
      posibles.length,
      (itemSecreto) => this.#oyentes.cambiar({ itemSecreto }),
    );
    return caja;
  }

  /** Lo que dice, y cómo se verá. Escribirlo de una vez es un solo paso de deshacer. */
  #cartel(p: PistaNivel): HTMLElement {
    const caja = explicado(elemento('div', 'grupo cartel-texto'), 'textoCartel');
    const campo = explicado(elemento('textarea'), 'textoCartel');
    Object.assign(campo, { value: p.texto ?? '', maxLength: 2 * CARTEL_MAX, rows: 3, spellcheck: false, placeholder: '¿Qué dice?' });
    campo.setAttribute('aria-label', 'Qué dice el cartel');
    const muestra = elemento('div', 'muestra-cartel');
    const cuenta = elemento('small');
    const ver = (): void => {
      const dice = limpiarCartel(campo.value) ?? '';
      muestra.replaceChildren(...(dice ? contenidoCartel(dice) : ['Sin nada escrito']));
      muestra.classList.toggle('vacio', !dice);
      const quedan = CARTEL_MAX - [...campo.value.trim()].length;
      cuenta.textContent = quedan < 0 ? 'No cabe entero: se corta' : `Quedan ${quedan} letras`;
      cuenta.classList.toggle('mal', quedan < 0);
    };
    const gesto = Symbol('cartel');
    // Mientras se escribe, lo que cambia es el propio texto: no hay que rehacer nada.
    campo.addEventListener('focus', () => (this.#firma = this.#firmar(this.#datos)));
    campo.addEventListener('input', () => {
      ver();
      this.#oyentes.aplicar({ tipo: 'cambiar', casillas: [p], cambios: { texto: campo.value } }, gesto);
    });
    campo.addEventListener('keydown', (e) => {
      if ((e.key !== 'Enter' && e.key !== 'Escape') || e.isComposing) return;
      e.preventDefault(); // un cartel es una sola línea
      e.stopPropagation();
      campo.blur();
    });
    ver();
    const pista = elemento('small', '', 'Entre corchetes, una tecla: [Espacio]');
    caja.append(campo, cuenta, muestra, pista);
    this.#campo = campo;
    return caja;
  }

  /** Pone el cursor donde se escribe el cartel elegido. */
  escribir(): void {
    this.#campo?.focus();
    this.#campo?.select();
  }

  /** Lo que hay encima de una sola pista. */
  #contenido(p: PistaNivel, nivel: Nivel): HTMLElement {
    const caja = elemento('div', 'grupo');
    const objeto = p.item && !esDeTunel(p.item) ? p.item : null;
    const fila = explicado(elemento('div', 'fila'), 'objetoDePista');
    fila.append(elemento('span', '', objeto ? `Objeto: ${nombreItem(objeto)}` : 'Sin objeto'));
    if (objeto) fila.append(this.#boton('Elegirlo', 'elegirObjeto', () => this.#oyentes.seleccionar({ clase: 'objeto', casilla: p })));
    caja.append(fila);
    const esInicio = nivel.inicio?.x === p.x && nivel.inicio.y === p.y;
    if (!esHueco(p)) caja.append(this.#interruptor('Inicio del nivel', 'inicioNivel', 'El carro empieza aquí', esInicio ? 1 : 0, 1, (si) => this.#oyentes.aplicar({ tipo: 'inicio', casilla: si ? { x: p.x, y: p.y } : null })));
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

  #interruptor(texto: string, cual: Mando, ayuda: string, cuantos: number, total: number, alCambiar: (si: boolean) => void): HTMLElement {
    const etiqueta = explicado(elemento('label', 'interruptor'), cual);
    const caja = this.#marca(cual, cuantos > 0 && cuantos === total, (si) => alCambiar(si));
    caja.indeterminate = cuantos > 0 && cuantos < total;
    caja.disabled = !total;
    const textos = elemento('span', '', texto);
    textos.append(elemento('small', '', ayuda));
    etiqueta.append(caja, textos);
    return etiqueta;
  }

  #marca(cual: Mando, puesta: boolean, alCambiar: (si: boolean) => void): HTMLInputElement {
    const caja = explicado(elemento('input'), cual);
    caja.type = 'checkbox';
    caja.checked = puesta;
    caja.addEventListener('change', () => {
      caja.blur(); // Espacio y los atajos vuelven a la rejilla
      alCambiar(caja.checked);
    });
    return caja;
  }

  #botones(botones: readonly (readonly [string, Mando, () => void, string?])[]): HTMLElement {
    const fila = elemento('div', 'botones');
    fila.append(...botones.map(([texto, cual, accion, clase]) => this.#boton(texto, cual, accion, clase)));
    return fila;
  }

  #boton(texto: string, ayuda: Mando | Ayuda, accion: () => void, clase = ''): HTMLButtonElement {
    const b = explicado(elemento('button', clase, texto), ayuda);
    b.type = 'button';
    b.addEventListener('mousedown', (e) => e.preventDefault());
    b.addEventListener('click', accion);
    return b;
  }
}
