// Lo que hace el ladrón, momento a momento (plan, T5.7). Solo tiempos y posiciones, sin Phaser ni DOM: las reglas del robo están en
// el núcleo y aquí no cambia ninguna.
import type { ItemContable } from '../nucleo/items.ts';
import { SELECTOR } from '../nucleo/items.ts';
import type { Evento } from '../nucleo/sim/estado.ts';
import type { DibujoItem } from './imagenesItems.ts';
import { ROBO } from './ajustes.ts';
import { textoDinero } from './resumenHud.ts';

export type Robado = Extract<Evento, { tipo: 'robado' }>;

/** Una pieza del botín. Con `texto`, la primera de su clase, que dice cuánto se lleva en total. */
export interface Pieza {
  readonly item: DibujoItem;
  readonly texto: string;
}

const PIEZAS_MAX = 9;
/** De cada cosa se ven unas pocas: la cantidad la dice el texto. */
const COPIAS_MAX = 3;

/** El botín, en el orden en que sale de los marcadores. Vacío si no había nada que robar. */
export function botinDe({ dinero, items }: Robado): Pieza[] {
  const clases: Pieza[][] = [];
  const agregar = (item: DibujoItem, cuantas: number, texto: string): void => {
    clases.push(Array.from({ length: Math.min(COPIAS_MAX, cuantas) }, (_, n) => ({ item, texto: n ? '' : texto })));
  };
  if (dinero) agregar('moneda', COPIAS_MAX, `−${textoDinero(dinero)}`);
  const orden: readonly ItemContable[] = [...SELECTOR, 'llanta', 'llaveFantasma'];
  for (const item of orden) if (items[item]) agregar(item, items[item], `−${items[item]}`);
  // Si no caben todas, sobran copias: de cada clase sale siempre la que dice cuánto.
  for (let sobran = clases.flat().length - PIEZAS_MAX; sobran > 0; sobran--) {
    const mayor = clases.reduce((a, b) => (b.length > a.length ? b : a));
    if (mayor.length < 2) break;
    mayor.pop();
  }
  return clases.flat();
}

/** Ms a los que cada pieza sale de su marcador. */
export const saleEn = (n: number, total: number): number => ROBO.botinMs + n * Math.min(ROBO.cadaMs, ROBO.botinMaxMs / Math.max(1, total - 1));
/** Ms a los que se la traga. */
export const llegaEn = (n: number, total: number): number => saleEn(n, total) + ROBO.vuelaMs;

const frena = (t: number): number => 1 - (1 - t) ** 3;
const parte = (t: number, desde: number, dura: number): number => Math.min(1, Math.max(0, (t - desde) / dura));
const mezcla = (a: number, b: number, t: number): number => a + (b - a) * t;
/** Se pasa un poco y vuelve. */
const salta = (t: number): number => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2;

export type Boca = 'quieta' | 'sonrisa' | 'abierta' | 'pena';

export interface Pose {
  /** De 0, en su casilla, a 1, encima del carro. */
  readonly encima: number;
  /** Aumento a lo ancho y a lo alto. */
  readonly ancho: number;
  readonly alto: number;
  /** Lo que ha recorrido huyendo, en casillas. */
  readonly huye: number;
  readonly opacidad: number;
  readonly boca: Boca;
  /** De 0 a 1. */
  readonly bocaAbierta: number;
  /** Hacia dónde mira cuando no es al carro, de −1 a 1. */
  readonly mirada: number | null;
  /** Oscuridad del resto de la escena, de 0 a 1. */
  readonly sombra: number;
  readonly acabado: boolean;
}

/** El robo a los `t` ms de tocar al carro. `piezas`: las del botín; 0, si no había nada. `quieto`: con movimiento reducido. */
export function poseDelRobo(t: number, piezas: number, quieto = false): Pose {
  return piezas ? conBotin(t, piezas, quieto) : sinBotin(t, quieto);
}

function conBotin(t: number, piezas: number, quieto: boolean): Pose {
  const { saltaMs, momentoMs, huyeMs, huidaMs } = ROBO;
  const lleno = llegaEn(piezas - 1, piezas);
  const grande = quieto ? 1.35 : 2.3;
  const s = parte(t, 0, saltaMs);
  let tamano = mezcla(1, grande, quieto ? frena(s) : salta(s));
  // A cada bocado se hincha un poco más.
  let bocado = 0;
  for (let n = 0; n < piezas; n++) {
    const desde = t - llegaEn(n, piezas);
    if (desde >= 0) bocado += 0.03 + 0.11 * Math.max(0, 1 - desde / 130);
  }
  const saciado = frena(parte(t, lleno + 60, 180));
  tamano = mezcla(tamano, quieto ? 1.2 : 1.45, saciado);
  // Se ríe a saltitos antes de salir corriendo.
  const risa = !quieto && t > lleno + 200 && t < huyeMs ? Math.abs(Math.sin((t - lleno - 200) / 52)) * 0.09 : 0;
  const v = parte(t, huyeMs, huidaMs);
  const encoge = quieto ? 0 : parte(t, huyeMs - 120, 120) * (1 - parte(t, huyeMs, 80));
  return {
    encima: frena(s),
    ancho: tamano * (1 + bocado * 0.9 + encoge * 0.18 - 0.35 * (quieto ? 0 : v)),
    alto: tamano * (1 + bocado * 0.4 - risa - encoge * 0.25 + 0.5 * (quieto ? 0 : v)),
    huye: quieto ? 0 : 5 * v ** 2.2,
    opacidad: quieto ? 1 - v : 1 - parte(v, 0.75, 0.25),
    boca: t < lleno + 90 ? 'abierta' : 'sonrisa',
    bocaAbierta: t < lleno + 90 ? frena(parte(t, 20, saltaMs)) : 1,
    mirada: null,
    sombra: parte(t, 0, 110) * (1 - parte(t, momentoMs, 260)),
    acabado: t >= huyeMs + huidaMs,
  };
}

/** Se abalanza, rebusca, mira a los lados y se hunde en el suelo con cara de pena. */
function sinBotin(t: number, quieto: boolean): Pose {
  const { saltaMs, momentoVacioMs, vacioMs, hundeMs } = ROBO;
  const s = parte(t, 0, saltaMs);
  const vuelve = frena(parte(t, momentoVacioMs, 260));
  const chasco = t > momentoVacioMs * 0.8;
  const hunde = parte(t, vacioMs, hundeMs);
  const tamano = mezcla(mezcla(1, quieto ? 1.2 : 1.8, quieto ? frena(s) : salta(s)), 1, vuelve);
  const rebusca = !quieto && !chasco && t > saltaMs ? Math.sin((t - saltaMs) / 24) * 0.05 : 0;
  return {
    encima: frena(s) * (1 - vuelve),
    ancho: tamano * (1 + rebusca + 0.3 * hunde ** 2),
    alto: tamano * (1 - rebusca) * (quieto ? 1 : 1 - hunde ** 1.5),
    huye: 0,
    opacidad: quieto ? 1 - hunde : 1 - parte(hunde, 0.7, 0.3),
    boca: chasco ? 'pena' : 'abierta',
    bocaAbierta: chasco ? 1 : frena(parte(t, 20, saltaMs)),
    mirada: chasco && t < vacioMs ? Math.sign(Math.sin((t - momentoVacioMs * 0.8) / 95)) : null,
    sombra: 0.6 * parte(t, 0, 110) * (1 - parte(t, momentoVacioMs * 0.7, 200)),
    acabado: t >= vacioMs + hundeMs,
  };
}

/** Lo que tarda en verse el resto que deja. */
export const restoDelRobo = (piezas: number): number => (piezas ? ROBO.huyeMs : ROBO.vacioMs + ROBO.hundeMs * 0.5);
/** Lo que se detiene el juego. */
export const momentoDelRobo = (piezas: number): number => (piezas ? ROBO.momentoMs : ROBO.momentoVacioMs);
/** El texto con lo perdido espera: antes lo taparía él. */
export const textoDelRobo = (piezas: number): number => (piezas ? llegaEn(piezas - 1, piezas) : ROBO.momentoVacioMs);
