// Catálogo de coches: cómo sale cada uno de la tienda, lo que cuesta y hasta dónde se puede mejorar (plan de la etapa 2, 3.3 y 3.4).
// Solo datos y cuentas. Qué coches se tienen, y con qué mejoras, lo dice la partida.
import { VELOCIDAD_CARRO } from './constantes.ts';
import { VEHICULO_V1, type Resistencia, type Vehiculo } from './vehiculos.ts';

export type Mejora = 'energia' | 'coraza' | 'velocidad' | 'maletero';
export const MEJORAS: readonly Mejora[] = ['energia', 'coraza', 'velocidad', 'maletero'];
/** Cuántas de cada clase. */
export type Mejoras = Readonly<Record<Mejora, number>>;
export const SIN_MEJORAS: Mejoras = { energia: 0, coraza: 0, velocidad: 0, maletero: 0 };

export interface Coche {
  readonly nombre: string;
  /** Su sitio en la tienda, del 1 al `PUESTOS`. Los que faltan salen como «Próximamente». */
  readonly puesto: number;
  /** Cada coche, unas 1,6 veces el anterior. El inicial no se vende: 0. */
  readonly precio: number;
  /** El nivel en el que está escondida su pieza única, sin la que no se vende (3.6). `null` si no pide ninguna. */
  readonly pieza: string | null;
  /** Sin mejoras. Su `id` es también el del coche. */
  readonly deFabrica: Vehiculo;
  /** Las mejoras que admite. 0: ni se ofrece. */
  readonly admite: Mejoras;
}

/** De lo cotidiano a lo extravagante. */
export const PUESTOS = 10;
/** De lo que no pasa ningún coche, con todas sus mejoras. La velocidad, en px/s. */
export const TOPES = { energia: 6, coraza: 6, velocidad: porCiento(140) } as const;

/** Parte de la velocidad del coche inicial. */
function porCiento(n: number): number {
  return (VELOCIDAD_CARRO * n) / 100;
}

type Numeros = readonly [energia: number, coraza: number, llantas: number, velocidad: number, maletero: number];
type Admite = readonly [energia: number, coraza: number, velocidad: number, maletero: number];

/** Una fila de la tabla de 3.3, con sus columnas en el mismo orden. La velocidad, en % de la del inicial. */
const coche = (
  id: string, nombre: string, puesto: number, precio: number,
  [energiaMax, corazaMax, llantas, velocidad, maletero]: Numeros, [energia, coraza, masVelocidad, masMaletero]: Admite,
  { pieza = null, resistencias = [] }: { readonly pieza?: string | null; readonly resistencias?: readonly Resistencia[] } = {},
): Coche => ({
  nombre, puesto, precio, pieza,
  deFabrica: { id, energiaMax, llantas, potenciaSalto: 0, velocidad: porCiento(velocidad), corazaMax, resistencias, maletero },
  admite: { energia, coraza, velocidad: masVelocidad, maletero: masMaletero },
});

export const COCHE_INICIAL: Coche = { nombre: 'Carcacha', puesto: 1, precio: 0, pieza: null, deFabrica: VEHICULO_V1, admite: { energia: 1, coraza: 0, velocidad: 2, maletero: 0 } };

export const COCHES: readonly Coche[] = [
  COCHE_INICIAL,
  //                                                          energía, coraza, llantas, velocidad %, maletero · mejoras: energía, coraza, velocidad, maletero
  coche('utilitario', 'Pulga', 2, 100_000, [3, 1, 4, 110, 3], [1, 1, 3, 0]),
  coche('familiar', 'Trotamundos', 3, 160_000, [4, 1, 4, 100, 4], [1, 1, 3, 1]),
  coche('todoterreno', 'Mastodonte', 4, 250_000, [4, 2, 6, 75, 4], [1, 2, 3, 0]),
  coche('llamas', 'Salamandra', 10, 4_300_000, [5, 4, 4, 120, 3], [1, 2, 4, 0], { pieza: 'n4', resistencias: ['fuego'] }),
];

export const cocheDe = (id: string): Coche | undefined => COCHES.find((c) => c.deFabrica.id === id);

/** La velocidad, como se enseña: en puntos, 20 los del inicial. Cada mejora suma uno. */
export const puntosDeVelocidad = ({ velocidad }: Vehiculo): number => Math.round((20 * velocidad) / VELOCIDAD_CARRO);

/** Lo que suma cada mejora. */
const SUMA = { energia: 1, coraza: 1, velocidad: porCiento(5), maletero: 1 } as const;

/** El coche con esas mejoras puestas. Las que no admite no cuentan. */
export function vehiculoCon({ deFabrica, admite }: Coche, mejoras: Mejoras): Vehiculo {
  const suma = (m: Mejora): number => SUMA[m] * Math.min(mejoras[m], admite[m]);
  return {
    ...deFabrica,
    energiaMax: deFabrica.energiaMax + suma('energia'),
    corazaMax: deFabrica.corazaMax + suma('coraza'),
    velocidad: deFabrica.velocidad + suma('velocidad'),
    maletero: deFabrica.maletero + suma('maletero'),
  };
}

/** Lo que vale la primera de cada clase, como parte de lo que cuesta el coche. Las de velocidad suman poco y son más: valen la mitad. */
const PRECIO_MEJORA: Mejoras = { energia: 0.2, coraza: 0.2, velocidad: 0.1, maletero: 0.2 };
/** Las del inicial, que no cuesta nada, valen como si costara esto. */
const PRECIO_DEL_INICIAL = 100_000;
/** Por cada pieza de coraza, en cualquier coche. */
export const PRECIO_REPARAR = 5000;

/** Lo que vale la siguiente mejora de esa clase, o `null` si ya no admite más. La segunda cuesta el doble que la primera; la tercera, el triple. */
export function precioMejora({ precio, admite }: Coche, puestas: Mejoras, mejora: Mejora): number | null {
  if (puestas[mejora] >= admite[mejora]) return null;
  return Math.round((precio || PRECIO_DEL_INICIAL) * PRECIO_MEJORA[mejora]) * (puestas[mejora] + 1);
}
