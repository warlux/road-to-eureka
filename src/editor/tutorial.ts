// Los pasos del tutorial del editor (plan, T7.11). Se aprende construyendo: cada paso se cumple al hacerlo, no al leerlo. Sin DOM.
// El paso en el que se está sale siempre de cómo está el nivel: si se deshace algo, se vuelve al paso de antes.
import type { CodigoAviso } from '../nucleo/analisis.ts';
import { textoCasilla } from '../nucleo/descripcion.ts';
import type { Casilla, Nivel, PistaNivel } from '../nucleo/nivel.ts';
import { ZONA } from '../nucleo/palabras.ts';
import type { Sello } from './sellos.ts';

/** Cómo está todo en un instante. */
export interface Momento {
  readonly nivel: Nivel;
  /** La zona de las pistas nuevas. */
  readonly bloque: string;
  /** Avisos del nivel tal como está, o `null` mientras se comprueban. */
  readonly avisos: readonly CodigoAviso[] | null;
  readonly usando: 'trazar' | 'pintar' | Sello | null;
  /** Se ha probado alguna vez, y se ha llegado a EUREKA. */
  readonly probado: boolean;
  readonly completado: boolean;
}

/** Dónde hay que mirar: casillas del nivel, un mando o una pieza de la paleta. */
export type Senal =
  | { readonly casillas: readonly Casilla[] }
  | { readonly mando: 'trazo' | 'nueva' | 'pintar' | 'probar' | 'estado' }
  | { readonly pieza: (s: Sello) => boolean };

export interface Paso {
  readonly titulo: string;
  readonly texto: (m: Momento) => string;
  readonly hecho: (m: Momento) => boolean;
  readonly senales: (m: Momento) => readonly Senal[];
}

const FILA = 4;
const c = (x: number): Casilla => ({ x, y: FILA });
const [A, B, C, LLAVE, TUNEL] = [c(1), c(3), c(5), c(2), c(6)];
const entre = (a: Casilla, b: Casilla): Casilla[] => Array.from({ length: b.x - a.x + 1 }, (_, i) => c(a.x + i));

const en = ({ pistas }: Nivel, { x, y }: Casilla): PistaNivel | undefined => pistas.find((p) => p.x === x && p.y === y);
/** Hay camino seguido entre las dos. */
const unidas = (nivel: Nivel, a: Casilla, b: Casilla): boolean =>
  entre(a, b).every((k) => en(nivel, k) && (k.x === b.x || en(nivel, k)!.brazos.includes('E')) && (k.x === a.x || en(nivel, k)!.brazos.includes('O')));
const zonaDe = (nivel: Nivel, k: Casilla): string | undefined => en(nivel, k)?.bloque;

const esEureka = (s: Sello): boolean => s.clase === 'pieza' && s.partes[0]?.item === 'tunelMeta';
const esLlave = (s: Sello): boolean => s.clase === 'objeto' && s.item === 'llaveN';
const enMano = ({ usando }: Momento, cual: (s: Sello) => boolean): boolean => usando !== null && typeof usando === 'object' && cual(usando);
const trazando = (m: Momento, casillas: readonly Casilla[]): Senal => (m.usando === 'trazar' ? { casillas } : { mando: 'trazo' });
const [a, b, f, llave, tunel] = [A, B, C, LLAVE, TUNEL].map(textoCasilla);

/** El segundo tramo ya está, pero es de la misma zona que el primero: se trazó todo de una vez. */
const deUnTiron = ({ nivel }: Momento): boolean => unidas(nivel, B, C) && zonaDe(nivel, C) === zonaDe(nivel, B);

export const PASOS: readonly Paso[] = [
  {
    titulo: 'Traza un camino',
    texto: () => `Arrastra desde ${a} hasta ${b}. Las letras y los números del borde te dicen dónde está cada casilla.`,
    hecho: ({ nivel }) => unidas(nivel, A, B),
    senales: (m) => [trazando(m, entre(A, B))],
  },
  {
    titulo: '¡Ya puedes conducir!',
    texto: () => 'El círculo rojo es el inicio: se puso solo en tu primera pista. Pulsa Probar, date una vuelta con las flechas y vuelve con F5.',
    hecho: (m) => m.probado,
    senales: () => [{ mando: 'probar' }],
  },
  {
    titulo: `Ahora, ${ZONA.otro}`,
    texto: () => `Al entrar en ${ZONA.otro} se cierra la puerta: ¡no hay vuelta atrás! Y hasta entrar no se ve lo que hay. Pulsa Nueva.`,
    hecho: (m) => m.bloque !== zonaDe(m.nivel, B) || (unidas(m.nivel, B, C) && !deUnTiron(m)),
    senales: () => [{ mando: 'nueva' }],
  },
  {
    titulo: 'Otro color, otra sorpresa',
    texto: (m) => (deUnTiron(m) ? `Ya tenías el camino hecho. Con Pintar, pasa ${textoCasilla(c(4))} y ${f} a ${ZONA.el} nuev${ZONA.o}.` : `Traza desde ${b} hasta ${f}. Cada color es ${ZONA.un}.`),
    hecho: (m) => unidas(m.nivel, B, C) && !deUnTiron(m),
    senales: (m) => (deUnTiron(m) ? [m.usando === 'pintar' ? { casillas: entre(c(4), C) } : { mando: 'pintar' }] : [trazando(m, entre(B, C))]),
  },
  {
    titulo: 'La salida',
    texto: (m) => (falta(m, 'sinMeta') || !m.avisos ? `Todo nivel acaba en EUREKA. Está en Especiales: ponlo en ${tunel} y se unirá al camino.` : 'El camino todavía no llega a EUREKA. Únelos con Trazo libre, pasando de uno a otro.'),
    hecho: (m) => m.avisos !== null && !(['sinMeta', 'sinRuta', 'tunelIncompleto', 'sinInicio'] as const).some((codigo) => falta(m, codigo)),
    senales: (m) => (falta(m, 'sinRuta') ? [trazando(m, entre(C, TUNEL))] : [enMano(m, esEureka) ? { casillas: entre(TUNEL, c(8)) } : { pieza: esEureka }]),
  },
  {
    titulo: 'Falta algo…',
    texto: () => `Abajo a la derecha, el editor te dice siempre cómo va tu nivel. Ahora pide una llave: EUREKA está cerrado. La tienes en Objetos; ponla en ${llave}.`,
    hecho: (m) => m.avisos !== null && !falta(m, 'faltaLlave'),
    senales: (m) => [{ mando: 'estado' }, enMano(m, esLlave) ? { casillas: [LLAVE] } : { pieza: esLlave }],
  },
  {
    titulo: '¡Se puede completar!',
    texto: () => 'Pruébalo otra vez y llega hasta el final. Con Espacio se usa la llave delante del túnel.',
    hecho: (m) => m.completado,
    senales: () => [{ mando: 'probar' }],
  },
];

function falta({ avisos }: Momento, codigo: CodigoAviso): boolean {
  return avisos?.includes(codigo) ?? false;
}

/** El primero sin hacer, o `PASOS.length` si están todos. */
export function pasoActual(m: Momento): number {
  const i = PASOS.findIndex((p) => !p.hecho(m));
  return i < 0 ? PASOS.length : i;
}
