// Bloques, puerta, flechas, puentes y túneles (plan, 5.1 a 5.5).
import { CARRO, INICIO_CARRO, MARGEN_ENTRADA, PISTA, ZONA_CENTRAL } from '../constantes.ts';
import { contiene, intersecta, type Caja, type Muro } from '../geometria.ts';
import { indexar, interiorDe, trasLaMeta, tunelDe, type Buscar, type Casilla, type Nivel, type PistaNivel } from '../nivel.ts';
import { BORDE_CENTRO, BRAZO, COMPUERTA, OPUESTO, PUERTA, solidosFijos, type Lado, type Tablero } from '../pistas.ts';
import { ITEMS, type ItemId } from '../items.ts';
import type { EstadoSim, Mundo, SoloLectura } from './estado.ts';
import { buscarSecreto } from './secretos.ts';

/** Lo que no cambia durante la partida. */
export interface Laberinto {
  readonly pistas: readonly PistaNivel[];
  readonly en: Buscar;
  /** Pista en la que empieza y reaparece el carro. */
  readonly inicio: number;
  /** Por pista: sólidos y flechas, en px de mundo. */
  readonly muros: readonly (readonly Muro[])[];
  /** Por pista: entrada del túnel, si es una de sus dos bocas. */
  readonly tuneles: readonly (number | undefined)[];
  readonly compuertas: readonly { readonly pista: number; readonly lado: Lado }[];
  /** Pistas que hay solo detrás de la meta: no se enseñan. */
  readonly trasMeta: ReadonlySet<number>;
  /** La rejilla entera. Un disparo que sale de ella desaparece. */
  readonly zona: Caja;
}

export function crearLaberinto({ id, ancho, alto, inicio: casillaInicio, pistas }: Nivel): Laberinto {
  const en = indexar(pistas);
  const inicio = casillaInicio && en(casillaInicio.x, casillaInicio.y);
  if (inicio === undefined) throw new Error(`El nivel "${id}" no tiene una pista de inicio`);
  return {
    pistas,
    en,
    inicio,
    muros: pistas.map((p) => [
      ...solidosFijos(p).map((c) => enMundo(p, c)),
      ...p.flechas.map((lado) => soloHacia(p, lado)),
    ]),
    tuneles: pistas.map((p) => tunelDe(pistas, en, p)),
    compuertas: pistas.flatMap((p, pista) => (p.compuertas ?? []).map((lado) => ({ pista, lado }))),
    trasMeta: trasLaMeta(pistas, en, inicio),
    zona: { x: 0, y: 0, w: ancho * PISTA, h: alto * PISTA },
  };
}

/** Item de la pista `i`: el del nivel, o el arma que ha aparecido después en su lugar (5.14). */
export const itemEn = ({ pistas }: Laberinto, { repuestos }: Pick<SoloLectura<EstadoSim>, 'repuestos'>, i: number): ItemId | undefined => repuestos[i] ?? pistas[i]!.item;

/** Esquina del carro al empezar y al reaparecer, en px de mundo. */
export function posicionInicial({ pistas, inicio }: Laberinto): { x: number; y: number } {
  const { x, y } = pistas[inicio]!;
  return { x: x * PISTA + INICIO_CARRO, y: y * PISTA + INICIO_CARRO };
}

/** Pasa una caja de coordenadas locales de la pista a px de mundo. */
export const enMundo = ({ x, y }: Casilla, c: Caja): Caja => ({ x: x * PISTA + c.x, y: y * PISTA + c.y, w: c.w, h: c.h });

/** Muro direccional entre el centro y el brazo: impide salir por `lado`, pero no entrar. */
const soloHacia = (p: Casilla, lado: Lado): Muro => ({ ...enMundo(p, BORDE_CENTRO[lado]), solo: lado });

const LADOS_DE: Readonly<Record<Tablero, readonly [Lado, Lado]>> = { H: ['E', 'O'], V: ['N', 'S'] };
const otroEje = (eje: Tablero): Tablero => (eje === 'H' ? 'V' : 'H');

/** Casilla en la que cae un punto en px de mundo. */
const casilla = (px: number): number => Math.floor(px / PISTA);

/** Casillas que toca una caja, bordes incluidos. */
export function casillasEn(zona: Caja): Casilla[] {
  const casillas: Casilla[] = [];
  for (let y = casilla(zona.y); y <= casilla(zona.y + zona.h); y++) {
    for (let x = casilla(zona.x); x <= casilla(zona.x + zona.w); x++) casillas.push({ x, y });
  }
  return casillas;
}

/** Todo lo que frena al carro en las casillas que toca `zona`. Una casilla sin pista es sólida por completo. */
export function murosCerca(laberinto: Laberinto, estado: SoloLectura<EstadoSim>, zona: Caja): Muro[] {
  const { pistas, en, muros } = laberinto;
  const cerca: Muro[] = [];
  for (const { x, y } of casillasEn(zona)) {
    const i = en(x, y);
    if (i === undefined) {
      cerca.push(enMundo({ x, y }, { x: 0, y: 0, w: PISTA, h: PISTA }));
      continue;
    }
    const p = pistas[i]!;
    cerca.push(...muros[i]!);
    if (estado.puerta?.pista === i) cerca.push(enMundo(p, PUERTA[estado.puerta.lado]));
    for (const c of estado.compuertas) if (c.pista === i) cerca.push(enMundo(p, COMPUERTA[c.lado]));
    if (i === estado.actual && estado.ejePuente) {
      for (const lado of LADOS_DE[otroEje(estado.ejePuente)]) cerca.push(soloHacia(p, lado)); // barandas
    }
    if (tunelCerrado(laberinto, estado, i)) cerca.push(soloHacia(p, interiorDe(p)));
  }
  return cerca;
}

/** `true` si la pista es la boca de un túnel que aún no se ha abierto. */
export function tunelCerrado({ tuneles }: Laberinto, estado: SoloLectura<EstadoSim>, i: number): boolean {
  const tunel = tuneles[i];
  return tunel !== undefined && !estado.tunelesAbiertos.includes(tunel);
}

export const compuertaCerrada = ({ compuertas }: Pick<SoloLectura<EstadoSim>, 'compuertas'>, pista: number, lado: Lado): boolean =>
  compuertas.some((c) => c.pista === pista && c.lado === lado);

/** Tiene compuerta y en su bloque ya no queda ningún jefe: no se vuelve a cerrar, ni deja puerta tras quien la cruza, en ningún sentido (5.14). */
export const compuertaVencida = ({ pistas }: Pick<Laberinto, 'pistas'>, { jefes }: Pick<SoloLectura<EstadoSim>, 'jefes'>, pista: number, lado: Lado): boolean => {
  const { bloque, compuertas } = pistas[pista]!;
  return compuertas !== undefined && compuertas.includes(lado) && !jefes.some((j) => j.vivo && pistas[j.casa]!.bloque === bloque);
};

/** `true` si desde el centro de la pista no se puede salir por `lado`: sin brazo, con flecha, compuerta o túnel cerrado. */
export function salidaCerrada({ laberinto, estado }: Mundo, i: number, lado: Lado): boolean {
  const p = laberinto.pistas[i]!;
  if (!p.brazos.includes(lado) || p.flechas.includes(lado) || compuertaCerrada(estado, i, lado)) return true;
  return lado === interiorDe(p) && tunelCerrado(laberinto, estado, i);
}

/** Pista bajo el centro del carro. */
export function pistaBajo({ en }: Laberinto, carro: Caja): number | undefined {
  return en(casilla(carro.x + CARRO / 2), casilla(carro.y + CARRO / 2));
}

/** Lado de `p` que mira hacia `q`. */
export function ladoHacia(p: Casilla, q: Casilla): Lado {
  if (q.x !== p.x) return q.x > p.x ? 'E' : 'O';
  return q.y > p.y ? 'S' : 'N';
}

const INTERIOR: Caja = {
  x: MARGEN_ENTRADA,
  y: MARGEN_ENTRADA,
  w: PISTA - 2 * MARGEN_ENTRADA,
  h: PISTA - 2 * MARGEN_ENTRADA,
};

/** Entrada a pista y a bloque según la posición del carro. `vuelo`: hacia dónde volaba, si acaba de aterrizar. */
export function actualizarPista(mundo: Mundo, vuelo?: Lado): void {
  const { laberinto, estado } = mundo;
  const { pistas } = laberinto;
  const { carro } = estado;
  const i = pistaBajo(laberinto, carro);
  if (i !== undefined && i !== estado.actual && contiene(enMundo(pistas[i]!, INTERIOR), carro)) entrar(mundo, i, vuelo);

  // Se da por llegado al centro en cuanto el carro sale del brazo: es justo cuando la flecha ya le
  // impide volver, y no se escapa quien corta la esquina en diagonal.
  const { puerta, fase } = estado;
  if (fase !== 'entrando' || !puerta) return;
  if (puerta.pista === estado.actual && intersecta(enMundo(pistas[puerta.pista]!, BRAZO[puerta.lado]), carro)) return;
  estado.puerta = null;
  estado.fase = 'activo';
  descubrir(mundo, estado.bloqueActivo);
}

function entrar(mundo: Mundo, destino: number, vuelo: Lado | undefined): void {
  const { laberinto, estado, eventos } = mundo;
  const p = laberinto.pistas[destino]!;
  const lado = vuelo ? OPUESTO[vuelo] : ladoHacia(p, laberinto.pistas[estado.actual]!);
  const libre = compuertaVencida(laberinto, estado, destino, lado) || compuertaVencida(laberinto, estado, estado.actual, OPUESTO[lado]);
  estado.actual = destino;
  estado.ejePuente = p.tipo !== 'puente' ? null : LADOS_DE.H.includes(lado) ? 'H' : 'V';
  buscarSecreto(mundo, destino, 'pista');
  if (p.bloque === estado.bloqueActivo) return;

  // Se rearma ya, aunque la fase sea `entrando`: el carro toca el centro, y su item, antes de salir del brazo.
  cambiarBloque(mundo, p.bloque);
  const conFlecha = p.flechas.includes(lado);
  if (vuelo || (libre && !conFlecha)) {
    // Desde el aire no se cruza ningún brazo: ni puerta ni espera (5.6).
    estado.puerta = null;
    estado.fase = 'activo';
  } else {
    estado.puerta = { pista: destino, lado };
    eventos.push({ tipo: 'puertaCerrada', ...estado.puerta });
    estado.fase = conFlecha ? 'entrando' : 'activo';
  }
  if (estado.fase === 'activo') descubrir(mundo, p.bloque);
}

/** El bloque pasa a ser el activo y sus items permanentes vuelven a actuar (5.3). */
function cambiarBloque({ laberinto: { pistas }, estado }: Mundo, bloque: string): void {
  estado.bloqueActivo = bloque;
  for (const clave of Object.keys(estado.itemsGastados)) {
    const { bloque: suyo, item } = pistas[Number(clave)]!;
    if (suyo === bloque && item && ITEMS[item].permanente && !estado.fijos.includes(Number(clave))) delete estado.itemsGastados[Number(clave)];
  }
}

/** Activa y descubre un bloque sin entrar en él rodando: al reaparecer. */
export function activarBloque(mundo: Mundo, bloque: string): void {
  cambiarBloque(mundo, bloque);
  descubrir(mundo, bloque);
}

function descubrir({ estado, eventos }: Mundo, bloque: string): void {
  if (estado.descubiertos.includes(bloque)) return;
  estado.descubiertos.push(bloque);
  eventos.push({ tipo: 'bloqueDescubierto', bloque });
}

/** `true` si el carro circula por arriba en un puente. */
export function enTablero({ laberinto, estado }: Mundo): boolean {
  const { tablero } = laberinto.pistas[estado.actual]!;
  return tablero !== undefined && estado.ejePuente === tablero;
}

/** Con el tablero roto, tocar el centro por arriba es caer al paso inferior. Devuelve `true` si ha caído. */
export function caerDelTablero(mundo: Mundo): boolean {
  const { laberinto, estado, eventos } = mundo;
  const { actual, carro } = estado;
  const p = laberinto.pistas[actual]!;
  if (!p.tablero || !estado.puentesRotos.includes(actual) || !enTablero(mundo)) return false;
  if (!intersecta(enMundo(p, ZONA_CENTRAL), carro)) return false;
  carro.x = p.x * PISTA + INICIO_CARRO;
  carro.y = p.y * PISTA + INICIO_CARRO;
  estado.ejePuente = otroEje(p.tablero);
  estado.topes = [];
  eventos.push({ tipo: 'caidaPuente', pista: actual });
  return true;
}
