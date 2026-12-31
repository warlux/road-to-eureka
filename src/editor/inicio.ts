// El inicio se pone solo con la primera pista del nivel (plan, T7.10): sin él es fácil perderse. Sin DOM.
import type { Casilla, Nivel } from '../nucleo/nivel.ts';
import type { TipoPista } from '../nucleo/pistas.ts';
import { clave, dentro, type Comando } from './comandos.ts';

/** El carro se sostiene en ella, y no es la boca de un túnel: por ahí no se empieza. */
const sirve = (tipo: TipoPista): boolean => tipo !== 'abismo' && tipo !== 'agua' && tipo !== 'tunel';

/** Los mismos comandos y, si con ellos llega la primera pista, el inicio en ella: es el mismo paso de deshacer. */
export function conInicio(nivel: Nivel, comandos: readonly Comando[]): readonly Comando[] {
  if (nivel.pistas.some((p) => sirve(p.tipo)) || comandos.some((c) => c.tipo === 'inicio')) return comandos;
  const nuevas = comandos.flatMap((c): (Casilla & { readonly tipo: TipoPista })[] => (c.tipo === 'forma' ? [{ ...c.casilla, tipo: c.forma.tipo }] : c.tipo === 'poner' ? [...c.pistas] : []))
    .filter((p) => sirve(p.tipo) && dentro(nivel, p));
  const [primera] = nuevas;
  const { inicio } = nivel;
  if (!primera || (inicio && nuevas.some((p) => clave(p) === clave(inicio)))) return comandos;
  return [...comandos, { tipo: 'inicio', casilla: { x: primera.x, y: primera.y } }];
}
