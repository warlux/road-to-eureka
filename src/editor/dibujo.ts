// Pinta un nivel en el editor (plan, T7.2). Las pistas, los tableros y los túneles los dibuja el mismo pintor que en el juego.
import { COMPUERTA_VISTA } from '../juego/ajustes.ts';
import imagenInicio from '../juego/imagenes/inicio.png';
import imagenJefe from '../juego/imagenes/jefe.png';
import { LADRON } from '../juego/ajustes.ts';
import { escalaDe, IMAGENES_ITEMS } from '../juego/imagenesItems.ts';
import { brazosSinSalida } from '../juego/vision.ts';
import { PISTA } from '../nucleo/constantes.ts';
import type { ItemId } from '../nucleo/items.ts';
import { ejeDelCamino, esMuralla, type Muralla } from '../nucleo/muros.ts';
import { alLargo, ejeTunel, indexar, trasLaMeta, tunelDe, type Casilla, type Nivel, type PistaNivel } from '../nucleo/nivel.ts';
import { COMPUERTA, type FormaPista, type Lado } from '../nucleo/pistas.ts';
import { LARGO_TUNEL, pintarPista, pintarTunel, uniforme, type Destino } from '../pintor/pintor.ts';
import { pintarPuente } from '../pintor/puente.ts';
import { ESTILO_V1, type Estilo, type MaderaPuente } from '../pintor/estilo.ts';
import { pintarMuro } from '../pintor/muro.ts';
import { tumbarPeaje } from '../pintor/restos.ts';
import { coloresDe } from './bloques.ts';
import { clave, esDeTunel } from './comandos.ts';
import { casillasDe, type Sello } from './sellos.ts';
import type { Medidas } from './vista.ts';

export type Ctx = CanvasRenderingContext2D;

export const COLORES = {
  /** Alrededor del nivel: el mismo césped, a la sombra. */
  fuera: '#4a9152',
  /** Césped segado a cuadros, uno por casilla: hace de rejilla sin rayas encima. */
  cesped: ['#7ccb62', '#70c057'],
  /** Bordillo de circuito que rodea el nivel. */
  bordillo: ['#e3342b', '#ffffff'],
  sombra: '#4f9a42',
  bloque: '#143d14',
  /** El del aviso de secreto del juego. */
  secreto: '#8b35e0',
} as const;

const TIPO_LETRA = 'system-ui, sans-serif';
/** Por debajo de este tamaño, en px de la página, el número de bloque no se leería: lo dice la barra inferior. */
const LADO_CON_BLOQUE = 40;
/** El dibujo del jefe mide esto, en px de mundo. */
const JEFE = 40;

/** Donde se ve un objeto que aún no está en ninguna pista. */
const RECTA: Pick<FormaPista, 'brazos'> = { brazos: ['E', 'O'] };

/** Dibujos sueltos. Llegan más tarde que la página: `alCargar` avisa con cada uno. */
export class Imagenes {
  readonly #todas = new Map<string, HTMLImageElement>();
  readonly #muros = new Map<string, HTMLCanvasElement>();
  #peajeTumbado: HTMLCanvasElement | null = null;

  constructor(alCargar: () => void) {
    for (const [nombre, ruta] of Object.entries({ ...IMAGENES_ITEMS, inicio: imagenInicio, jefe1: imagenJefe })) {
      const imagen = new Image();
      imagen.addEventListener('load', alCargar);
      imagen.src = ruta;
      this.#todas.set(nombre, imagen);
    }
  }

  /** El muro, como queda en `pista`. */
  #muro(item: Muralla, pista: Pick<FormaPista, 'brazos'>): HTMLCanvasElement {
    const camino = ejeDelCamino(pista);
    const clave = `${item}${camino}`;
    let lienzo = this.#muros.get(clave);
    if (!lienzo) {
      lienzo = document.createElement('canvas');
      lienzo.width = lienzo.height = PISTA;
      pintarMuro(lienzo.getContext('2d')!, item, camino);
      this.#muros.set(clave, lienzo);
    }
    return lienzo;
  }

  /** El peaje de un camino de norte a sur. */
  #tumbar(peaje: HTMLImageElement): HTMLCanvasElement {
    if (!this.#peajeTumbado) {
      this.#peajeTumbado = document.createElement('canvas');
      this.#peajeTumbado.width = this.#peajeTumbado.height = PISTA;
      tumbarPeaje(this.#peajeTumbado.getContext('2d')!, peaje);
    }
    return this.#peajeTumbado;
  }

  /** Dibuja el objeto en su casilla. `false` si no tiene dibujo propio. `pista`: en la que está, que un muro o un peaje cruzan. */
  pintar(ctx: Ctx, nombre: ItemId | 'inicio', { x, y, lado }: Destino, pista: Pick<FormaPista, 'brazos'> = RECTA): boolean {
    if (nombre !== 'inicio' && esMuralla(nombre)) {
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(this.#muro(nombre, pista), x, y, lado, lado);
      return true;
    }
    const imagen = this.#todas.get(nombre);
    if (!imagen) return false;
    if (!imagen.complete || !imagen.naturalWidth) return true;
    // El jefe, el ladrón y lo que se recoge se ven en el juego más pequeños que su dibujo.
    const [w, h] = nombre === 'jefe1' ? [JEFE / PISTA, JEFE / PISTA] : nombre === 'robaObjetos' ? [LADRON.ancho, LADRON.alto] : [escalaDe(nombre), escalaDe(nombre)];
    const { x: cx, y: cy } = nombre === 'robaObjetos' ? LADRON.centro : { x: 0, y: 0 };
    ctx.imageSmoothingQuality = 'high';
    const dibujo = nombre === 'peaje' && ejeDelCamino(pista) === 'V' ? this.#tumbar(imagen) : imagen;
    ctx.drawImage(dibujo, x + (0.5 - (0.5 + cx / PISTA) * w) * lado, y + (0.5 - (0.5 + cy / PISTA) * h) * lado, w * lado, h * lado);
    return true;
  }
}

interface Techo {
  readonly pista: PistaNivel;
  readonly ciego: Lado | null;
}

/** Lo que se deduce de un nivel para pintarlo. Se calcula una vez por cambio, no en cada fotograma. */
export interface Plano {
  readonly nivel: Nivel;
  /** Color de cada bloque. */
  readonly colores: ReadonlyMap<string, string>;
  readonly cerrados: ReadonlyMap<PistaNivel, readonly Lado[]>;
  readonly techos: readonly Techo[];
  /** Piezas de túnel que no están bajo un techo: se rotulan, porque no se distinguirían de una recta. */
  readonly sueltas: readonly PistaNivel[];
}

export function trazarPlano(nivel: Nivel): Plano {
  const { pistas, inicio } = nivel;
  const en = indexar(pistas);
  const i = inicio && en(inicio.x, inicio.y);
  const trasMeta = i === undefined ? new Set<number>() : trasLaMeta(pistas, en, i);
  const techos = pistas.flatMap((pista, j): Techo[] => {
    if (tunelDe(pistas, en, pista) !== j) return [];
    const { x, y } = alLargo(pista, LARGO_TUNEL - 1);
    const [primero, ultimo] = ejeTunel(pista) === 'V' ? (['N', 'S'] as const) : (['O', 'E'] as const);
    return [{ pista, ciego: trasMeta.has(j) ? primero : trasMeta.has(en(x, y) ?? -1) ? ultimo : null }];
  });
  const cubiertas = new Set(techos.flatMap(({ pista }) => Array.from({ length: LARGO_TUNEL }, (_, n) => clave(alLargo(pista, n)))));
  const bajoTecho = (p: PistaNivel): boolean => cubiertas.has(clave(p));
  return {
    nivel,
    colores: coloresDe(pistas),
    cerrados: new Map(pistas.map((p) => [p, brazosSinSalida(pistas, en, p)])),
    techos,
    sueltas: pistas.filter((p) => (p.tipo === 'tunel' || esDeTunel(p.item)) && !bajoTecho(p)),
  };
}

/** Coloca la rejilla en el canvas, en px del canvas: `lado` puede tener decimales, porque el pintor ajusta cada borde. */
export interface Encuadre {
  readonly x: number;
  readonly y: number;
  readonly lado: number;
  /** Px del canvas por cada px de la página. */
  readonly escala: number;
}

export const destino = ({ x, y, lado }: Encuadre, c: Casilla): Destino => ({ x: x + c.x * lado, y: y + c.y * lado, lado });

const hex = (color: number): string => `#${color.toString(16).padStart(6, '0')}`;

/** Cerrada y sin animación; abierta o cerrada solo lo decide el jefe durante la partida (5.14). */
function pintarCompuerta(ctx: Ctx, l: Lado, d: Destino): void {
  const { x, y, w, h } = COMPUERTA[l];
  const e = d.lado / PISTA;
  const { canto, hoja, raya } = COMPUERTA_VISTA;
  const caja = (cx: number, cy: number, cw: number, ch: number, color: number): void => {
    ctx.fillStyle = hex(color);
    ctx.fillRect(d.x + cx * e, d.y + cy * e, cw * e, ch * e);
  };
  caja(x, y, w, h, canto);
  caja(x + 1, y + 1, w - 2, h - 2, hoja);
  const RAYAS = 5;
  for (let i = 0; i < RAYAS; i++) {
    const a = ((i + 0.25) * Math.max(w, h)) / RAYAS;
    const largo = (0.5 * Math.max(w, h)) / RAYAS;
    if (w > h) caja(x + a, y + 1, largo, h - 2, raya);
    else caja(x + 1, y + a, w - 2, largo, raya);
  }
}

const NOMBRE_SUELTA: Partial<Record<ItemId, string>> = { tunelSalida: 'salida', pasarNivel: 'meta' };

function rotular(ctx: Ctx, texto: string, { x, y, lado }: Destino, escala: number): void {
  const alto = Math.max(9 * escala, lado * 0.15);
  if (lado < 34 * escala) return;
  ctx.font = `600 ${alto}px ${TIPO_LETRA}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#5a2c10';
  ctx.fillText(texto, x + lado / 2, y + lado / 2, lado * 0.95);
}

/** Las casillas de `ancho` × `alto` px que se ven, con unas de más a la izquierda y arriba para el techo de los túneles. */
function visibles({ x, y, lado }: Encuadre, { ancho, alto }: Medidas): (c: Casilla) => boolean {
  const [x0, y0] = [-x / lado - LARGO_TUNEL, -y / lado - LARGO_TUNEL];
  const [x1, y1] = [(ancho - x) / lado, (alto - y) / lado];
  return (c) => c.x > x0 && c.y > y0 && c.x < x1 && c.y < y1;
}

/** Franjas rojas y blancas por fuera del nivel. */
function pintarBordillo(ctx: Ctx, x0: number, y0: number, x1: number, y1: number, escala: number): void {
  const g = 7 * escala;
  const [rojo, blanco] = COLORES.bordillo;
  ctx.save();
  ctx.strokeStyle = '#1f3d1f';
  ctx.lineWidth = g + 3 * escala;
  ctx.strokeRect(x0 - g / 2, y0 - g / 2, x1 - x0 + g, y1 - y0 + g);
  ctx.lineWidth = g;
  ctx.strokeStyle = blanco;
  ctx.strokeRect(x0 - g / 2, y0 - g / 2, x1 - x0 + g, y1 - y0 + g);
  ctx.strokeStyle = rojo;
  ctx.setLineDash([18 * escala, 18 * escala]);
  ctx.strokeRect(x0 - g / 2, y0 - g / 2, x1 - x0 + g, y1 - y0 + g);
  ctx.restore();
}

const maderaLisa = (c: string): MaderaPuente => ({ tablas: [c], luz: c, veta: c, canto: c, cuerda: c, poste: c });
/** Silueta de una pista: el mismo dibujo, todo de un color. */
const SOMBRA: Estilo = ((c) => ({
  pasillo: { activo: c, descubierto: c },
  borde: { color: c, grosor: ESTILO_V1.borde.grosor },
  flecha: { ...ESTILO_V1.flecha, color: c, barrera: c },
  rampa: { ...ESTILO_V1.rampa, color: c, brillo: c },
  puente: { ...maderaLisa(c), sombra: [c, c], apagado: maderaLisa(c) },
  tunel: { techo: c, luz: c, borde: c, boca: c, reja: c, rotulo: c },
  abismo: [c],
  agua: { fondo: c, anillos: [c], olas: c },
  velo: c,
  puerta: c,
}))(COLORES.sombra);

const estilos = new Map<string, Estilo>();
/** El del juego con otro color de pasillo. */
function estiloDe(color: string): Estilo {
  if (!estilos.has(color)) estilos.set(color, { ...ESTILO_V1, pasillo: { activo: color, descubierto: color } });
  return estilos.get(color)!;
}

/** Casillas con avisos. `viejas`: el nivel ha cambiado desde que se validó, y se ven apagadas. */
export interface Marcas {
  readonly casillas: readonly (Casilla & { readonly importante: boolean })[];
  readonly viejas: boolean;
}

export interface Aspecto {
  /** Uno por bloque; si no, como en el juego. */
  readonly colores: boolean;
  readonly marcas: Marcas | null;
  /** Miniatura: sin líneas, marco ni marcas, que a ese tamaño taparían las pistas. */
  readonly sinRejilla?: boolean;
}

/** Dibuja el nivel entero en un canvas de `lienzo` px. */
export function pintarNivel(ctx: Ctx, plano: Plano, imagenes: Imagenes, e: Encuadre, lienzo: Medidas, { colores: conColores, marcas, sinRejilla = false }: Aspecto): void {
  const { nivel, cerrados } = plano;
  ctx.fillStyle = sinRejilla ? COLORES.cesped[0] : COLORES.fuera;
  ctx.fillRect(0, 0, lienzo.ancho, lienzo.alto);
  const px = (v: number, origen: number): number => Math.round(origen + v * e.lado);
  const [x0, y0, x1, y1] = [px(0, e.x), px(0, e.y), px(nivel.ancho, e.x), px(nivel.alto, e.y)];
  ctx.fillStyle = COLORES.cesped[0];
  ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
  if (!sinRejilla) {
    ctx.fillStyle = COLORES.cesped[1];
    const [c0, c1] = [Math.max(0, Math.floor(-e.x / e.lado)), Math.min(nivel.ancho, Math.ceil((lienzo.ancho - e.x) / e.lado))];
    const [f0, f1] = [Math.max(0, Math.floor(-e.y / e.lado)), Math.min(nivel.alto, Math.ceil((lienzo.alto - e.y) / e.lado))];
    for (let y = f0; y < f1; y++) for (let x = c0 + ((c0 + y) % 2); x < c1; x += 2) ctx.fillRect(px(x, e.x), px(y, e.y), px(x + 1, e.x) - px(x, e.x), px(y + 1, e.y) - px(y, e.y));
    pintarBordillo(ctx, x0, y0, x1, y1, e.escala);
  }

  const seVe = visibles(e, lienzo);
  const pistas = nivel.pistas.filter(seVe);
  // Una sombra corta levanta las pistas del césped. Todas antes que ninguna pista, para que no caiga sobre otra.
  const caida = 0.055 * e.lado;
  if (!sinRejilla) for (const p of pistas) pintarPista(ctx, p, uniforme('descubierto'), { x: destino(e, p).x + caida, y: destino(e, p).y + caida, lado: e.lado }, SOMBRA, { cerrados: cerrados.get(p) ?? [] });
  for (const p of pistas) pintarForma(ctx, p, destino(e, p), cerrados.get(p), conColores ? estiloDe(plano.colores.get(p.bloque)!) : undefined);
  for (const p of pistas) for (const l of p.compuertas ?? []) pintarCompuerta(ctx, l, destino(e, p));
  // Como en v1, el inicio se ve en su casilla aunque aún no tenga pista. Va debajo de los objetos.
  if (nivel.inicio) imagenes.pintar(ctx, 'inicio', destino(e, nivel.inicio));
  for (const p of pistas) if (p.item) imagenes.pintar(ctx, p.item, destino(e, p), p);
  for (const p of pistas) if (p.item === 'cartel') pintarTextoCartel(ctx, p.texto, destino(e, p), e.escala);
  for (const p of plano.sueltas) if (seVe(p)) rotular(ctx, NOMBRE_SUELTA[p.item ?? 'moneda'] ?? 'túnel', destino(e, p), e.escala);
  for (const { pista, ciego } of plano.techos) {
    if (seVe(pista)) pintarTunel(ctx, { meta: pista.item === 'tunelMeta', abierto: false, ciego, eje: ejeTunel(pista) }, destino(e, pista));
  }
  // Lo que hay dentro de un túnel, el juego no lo enseña; el editor sí, a media tinta.
  ctx.globalAlpha = 0.7;
  const centros = new Set(plano.techos.map(({ pista }) => clave(alLargo(pista, 1))));
  for (const p of pistas) if (p.item && centros.has(clave(p))) imagenes.pintar(ctx, p.item, destino(e, p), p);
  ctx.globalAlpha = 1;
  if (e.lado / e.escala >= LADO_CON_BLOQUE) for (const p of pistas) pintarBloque(ctx, p, destino(e, p), e.escala);
  if (!sinRejilla) for (const p of pistas) {
    const d = destino(e, p);
    if (p.secreto) pintarSecreto(ctx, d.x + d.lado, d.y + d.lado, d.lado, e.escala);
    if (p.itemSecreto) pintarSecreto(ctx, d.x + d.lado * 0.76, d.y + d.lado * 0.44, d.lado * 0.8, e.escala);
  }
  ctx.globalAlpha = marcas?.viejas ? 0.4 : 1;
  for (const c of marcas?.casillas ?? []) if (seVe(c)) pintarAviso(ctx, destino(e, c), c.importante, e.escala);
  ctx.globalAlpha = 1;
}

/** Un triángulo en la esquina de arriba a la derecha: rojo si es importante, naranja si es leve. */
function pintarAviso(ctx: Ctx, { x, y, lado }: Destino, importante: boolean, escala: number): void {
  const t = Math.min(20 * escala, Math.max(9 * escala, lado * 0.3));
  const [x0, y0] = [x + lado - t - escala, y + escala];
  ctx.lineJoin = 'round';
  ctx.lineWidth = 2 * escala;
  ctx.strokeStyle = '#1a1208';
  ctx.fillStyle = importante ? '#ff3b2a' : '#ffa01f';
  ctx.beginPath();
  for (const [dx, dy] of [[0.5, 0], [1, 0.9], [0, 0.9]] as const) ctx.lineTo(x0 + dx * t, y0 + dy * t);
  ctx.closePath();
  ctx.stroke();
  ctx.fill();
  if (t < 12 * escala) return;
  ctx.fillStyle = importante ? '#ffffff' : '#1a1208';
  ctx.fillRect(x0 + t * 0.45, y0 + t * 0.3, t * 0.1, t * 0.3);
  ctx.fillRect(x0 + t * 0.45, y0 + t * 0.68, t * 0.1, t * 0.1);
}

/** Una interrogación con su esquina de abajo a la derecha en `(x, y)`: la de la pista, en la de su casilla; la del objeto, pegada a él. Solo existe en el editor. */
function pintarSecreto(ctx: Ctx, x: number, y: number, lado: number, escala: number): void {
  const radio = Math.min(10 * escala, Math.max(4 * escala, lado * 0.15));
  const [cx, cy] = [x - radio - escala, y - radio - escala];
  ctx.fillStyle = COLORES.secreto;
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.5 * escala;
  ctx.beginPath();
  ctx.arc(cx, cy, radio, 0, 2 * Math.PI);
  ctx.fill();
  ctx.stroke();
  if (radio < 5 * escala) return;
  ctx.font = `800 ${radio * 1.5}px ${TIPO_LETRA}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.fillText('?', cx, cy + radio * 0.1);
}

/** Lo primero que dice un cartel, en una tablilla al pie de su casilla. De lejos no se leería. */
function pintarTextoCartel(ctx: Ctx, texto: string | undefined, { x, y, lado }: Destino, escala: number): void {
  if (lado / escala < LADO_CON_BLOQUE) return;
  const alto = Math.min(13 * escala, Math.max(9.5 * escala, lado * 0.14));
  ctx.font = `650 ${alto}px ${TIPO_LETRA}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  const margen = 3 * escala;
  const cabe = lado - 4 * margen;
  let dice = texto ?? 'sin texto';
  if (ctx.measureText(dice).width > cabe) {
    while (dice && ctx.measureText(`${dice}…`).width > cabe) dice = [...dice].slice(0, -1).join('').trimEnd();
    dice += '…';
  }
  const ancho = ctx.measureText(dice).width + 2 * margen;
  const [x0, y0] = [x + (lado - ancho) / 2, y + lado - alto * 1.35 - escala];
  ctx.fillStyle = texto ? '#7d4c30' : '#b3261e';
  ctx.fillRect(x0, y0, ancho, alto * 1.35);
  ctx.fillStyle = '#fff3c4';
  ctx.fillText(dice, x0 + margen, y0 + alto * 0.72);
}

function pintarForma(ctx: Ctx, forma: FormaPista, d: Destino, cerrados: readonly Lado[] = [], estilo: Estilo = ESTILO_V1): void {
  pintarPista(ctx, forma, uniforme('descubierto'), d, estilo, { cerrados });
  if (forma.tablero) pintarPuente(ctx, forma.tablero, false, 'descubierto', d, estilo);
}

/** En la esquina, que en todas las pistas queda fuera del pasillo. */
function pintarBloque(ctx: Ctx, { bloque, tipo }: PistaNivel, { x, y, lado }: Destino, escala: number): void {
  const alto = Math.min(14 * escala, Math.max(10 * escala, lado * 0.15));
  ctx.font = `700 ${alto}px ${TIPO_LETRA}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = tipo === 'agua' ? '#ffffff' : COLORES.bloque;
  ctx.fillText(bloque, x + 3 * escala, y + 3 * escala, lado * 0.26);
}

/** Dibuja un sello con su esquina en la casilla `donde`. También hace las muestras de la paleta. `debajo`: la pista que hay ahí. */
export function pintarSello(ctx: Ctx, sello: Sello, imagenes: Imagenes, e: Encuadre, donde: Casilla, debajo?: PistaNivel): void {
  const d = (dx: number, dy = 0): Destino => destino(e, { x: donde.x + dx, y: donde.y + dy });
  if (sello.clase === 'objeto') imagenes.pintar(ctx, sello.item, d(0), debajo);
  else if (sello.clase === 'inicio') imagenes.pintar(ctx, 'inicio', d(0));
  else if (sello.clase === 'limite') {
    pintarForma(ctx, { tipo: 'pista', brazos: ['N', 'S'], flechas: sello.cual === 'flechas' ? ['S'] : [] }, d(0));
    if (sello.cual === 'compuertas') pintarCompuerta(ctx, 'S', d(0));
  }
  else if (sello.clase === 'pieza') {
    casillasDe(sello, { x: 0, y: 0 }).forEach(({ x, y }, i) => pintarForma(ctx, sello.partes[i]!.forma, d(x, y)));
    const [primera] = sello.partes;
    if (primera?.item && esDeTunel(primera.item)) pintarTunel(ctx, { meta: primera.item === 'tunelMeta', abierto: false, eje: ejeTunel(primera.forma) }, d(0));
  } else {
    const plano = trazarPlano({ id: '', ancho: sello.ancho, alto: sello.alto, pistas: sello.pistas });
    for (const p of sello.pistas) pintarForma(ctx, p, d(p.x, p.y));
    for (const p of sello.pistas) for (const l of p.compuertas ?? []) pintarCompuerta(ctx, l, d(p.x, p.y));
    for (const p of sello.pistas) for (const l of p.compuertas ?? []) pintarCompuerta(ctx, l, d(p.x, p.y));
    for (const p of sello.pistas) if (p.item) imagenes.pintar(ctx, p.item, d(p.x, p.y), p);
    for (const { pista } of plano.techos) pintarTunel(ctx, { meta: pista.item === 'tunelMeta', abierto: false, eje: ejeTunel(pista) }, d(pista.x, pista.y));
  }
}
