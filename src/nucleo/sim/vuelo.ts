// Saltos y rampas (plan, 5.6). Durante un vuelo el carro no choca ni recoge nada; el resto del mundo sigue.
import {
  CARRO,
  MARGEN_PASILLO,
  PASILLO,
  PISTA,
  RAMPA_DISTANCIA,
  RAMPA_MS,
  RAMPA_SALTO_DISTANCIA,
  RAMPA_SALTO_MS,
  RAMPA_SALTO_ZONA,
  RAMPA_ZONA,
  SALTO_DISTANCIA,
  SALTO_HOLGURA,
  SALTO_MS,
  SALTO_POR_POTENCIA,
  ZONA_CENTRAL,
  pasos,
} from '../constantes.ts';
import { contiene, intersecta, moverEje, type Caja } from '../geometria.ts';
import { esDanino } from '../items.ts';
import { cajaItem } from '../muros.ts';
import type { Casilla } from '../nivel.ts';
import { BRAZO, esHueco, VECINO, type Lado } from '../pistas.ts';
import { tapaElVuelo } from './compuertas.ts';
import { caerEnHueco, morir } from './danio.ts';
import type { Mundo, Vuelo } from './estado.ts';
import { actualizarPista, casillasEn, enMundo, itemEn, ladoHacia, murosCerca, pistaBajo, salidaCerrada } from './laberinto.ts';

/** Franja del pasillo entre `desde` y `hasta` px, medidos en el sentido de `lado`. */
export function franja(lado: Lado, desde: number, hasta: number): Caja {
  const largo = hasta - desde;
  const inicio = lado === 'E' || lado === 'S' ? desde : PISTA - hasta;
  return lado === 'E' || lado === 'O'
    ? { x: inicio, y: MARGEN_PASILLO, w: largo, h: PASILLO }
    : { x: MARGEN_PASILLO, y: inicio, w: PASILLO, h: largo };
}

/** Lo que barre el carro al avanzar en línea recta. */
function recorrido({ x, y, w, h }: Caja, lado: Lado, distancia: number): Caja {
  const [dx, dy] = VECINO[lado];
  return { x: x + Math.min(0, dx * distancia), y: y + Math.min(0, dy * distancia), w: w + Math.abs(dx) * distancia, h: h + Math.abs(dy) * distancia };
}

function despegar({ estado, eventos }: Mundo, tipo: Vuelo['tipo'], lado: Lado, distancia: number, ms: number): void {
  const { x, y } = estado.carro;
  const [dx, dy] = VECINO[lado];
  estado.vuelo = {
    tipo,
    lado,
    desde: { x, y },
    hasta: { x: x + dx * distancia, y: y + dy * distancia },
    inicio: estado.paso,
    duracion: Math.max(1, pasos(ms)),
  };
  eventos.push({ tipo: 'despegue', vuelo: tipo });
}

/** Un vuelo desde una rampa, que no se recorta. `false` si una compuerta cerrada lo impide: entonces no despega. */
function despegarDeRampa(mundo: Mundo, tipo: 'rampa' | 'rampaConSalto', lado: Lado, distancia: number, ms: number): boolean {
  if (tapaElVuelo(mundo, recorrido(mundo.estado.carro, lado, distancia))) return false;
  despegar(mundo, tipo, lado, distancia, ms);
  return true;
}

/** La rampa lanza por sí sola a quien llega a su extremo. */
export function lanzarDesdeRampa(mundo: Mundo): void {
  const { laberinto, estado } = mundo;
  const p = laberinto.pistas[estado.actual]!;
  if (!p.rampa || !contiene(enMundo(p, franja(p.rampa, PISTA - RAMPA_ZONA, PISTA)), estado.carro)) return;
  despegarDeRampa(mundo, 'rampa', p.rampa, RAMPA_DISTANCIA, RAMPA_MS);
}

/** Parte de la rampa en la que usar un salto lanza lejos. */
export const zonaSaltoLargo = (p: Casilla, rampa: Lado): Caja => enMundo(p, franja(rampa, MARGEN_PASILLO, MARGEN_PASILLO + RAMPA_SALTO_ZONA));

/** Usa un salto, que siempre se gasta. Avanza lo que quepa y dura lo mismo aunque no quepa nada: en el sitio también esquiva. */
export function saltar(mundo: Mundo): true {
  const { laberinto, estado } = mundo;
  const { carro } = estado;
  const p = laberinto.pistas[estado.actual]!;
  if (p.rampa && contiene(zonaSaltoLargo(p, p.rampa), carro) && despegarDeRampa(mundo, 'rampaConSalto', p.rampa, RAMPA_SALTO_DISTANCIA, RAMPA_SALTO_MS)) return true;
  const distancia = alcance(mundo, SALTO_DISTANCIA + SALTO_POR_POTENCIA * estado.jugador.vehiculo.potenciaSalto);
  // Alargado para librar un objeto, dura lo mismo.
  despegar(mundo, 'salto', carro.mira, librar(mundo, distancia), SALTO_MS * Math.max(1, distancia / SALTO_DISTANCIA));
  return true;
}

/** Un salto de `distancia` px que iba a caer sobre un objeto dañino se alarga lo justo para librarlo, si cabe (5.6). */
function librar(mundo: Mundo, distancia: number): number {
  const { laberinto, estado } = mundo;
  const { carro } = estado;
  const [dx, dy] = VECINO[carro.mira];
  const caida = { ...carro, x: carro.x + dx * distancia, y: carro.y + dy * distancia };
  for (const { x, y } of casillasEn(caida)) {
    const i = laberinto.en(x, y);
    const item = i === undefined ? undefined : itemEn(laberinto, estado, i);
    if (i === undefined || !item || !esDanino(item) || estado.itemsGastados[i]) continue;
    const objeto = enMundo({ x, y }, cajaItem(laberinto.pistas[i]!, item));
    if (!intersecta(objeto, caida)) continue;
    // De centro a centro, y lo que falta para que el carro lo deje entero detrás.
    const entre = dx * (objeto.x + objeto.w / 2 - carro.x - carro.w / 2) + dy * (objeto.y + objeto.h / 2 - carro.y - carro.h / 2);
    const hace = entre + ((dx ? objeto.w : objeto.h) + CARRO) / 2 + SALTO_HOLGURA;
    return alcance(mundo, hace) < hace ? distancia : hace;
  }
  return distancia;
}

/** Lo que avanza un salto normal: `maxima`, recortada por el primer muro o por el borde de otro bloque. Puede ser 0. */
function alcance({ laberinto, estado }: Mundo, maxima: number): number {
  const { carro } = estado;
  const { mira } = carro;
  const [dx, dy] = VECINO[mira];
  const zona = recorrido(carro, mira, maxima);
  const muros = murosCerca(laberinto, estado, zona);
  for (const { x, y } of casillasEn(zona)) {
    const q = laberinto.pistas[laberinto.en(x, y) ?? -1];
    if (!q || q.bloque === estado.bloqueActivo) continue;
    const otroBloque = enMundo(q, { x: 0, y: 0, w: PISTA, h: PISTA });
    // Ya asoma a ese bloque sin haber entrado: no puede adentrarse, pero sí saltar hacia atrás.
    if (intersecta(otroBloque, carro) && ladoHacia(laberinto.pistas[estado.actual]!, q) === mira) return 0;
    muros.push(otroBloque);
  }
  return Math.abs(moverEje({ ...carro }, dx ? 'x' : 'y', (dx || dy) * maxima, muros));
}

/** Avanza el vuelo en curso. Devuelve `false` si no hay ninguno. */
export function avanzarVuelo(mundo: Mundo): boolean {
  const { estado } = mundo;
  const { carro, vuelo } = estado;
  if (!vuelo) return false;
  const { desde, hasta } = vuelo;
  const avance = (estado.paso - vuelo.inicio) / vuelo.duracion;
  if (avance < 1) {
    carro.x = desde.x + (hasta.x - desde.x) * avance;
    carro.y = desde.y + (hasta.y - desde.y) * avance;
    return true;
  }
  carro.x = hasta.x;
  carro.y = hasta.y;
  estado.vuelo = null;
  aterrizar(mundo, vuelo);
  return true;
}

function aterrizar(mundo: Mundo, { tipo, lado }: Vuelo): void {
  const { laberinto, estado, eventos } = mundo;
  const { carro } = estado;
  const i = pistaBajo(laberinto, carro);
  const p = laberinto.pistas[i ?? -1];
  if (i === undefined || !p) return morir(mundo);
  if (esHueco(p)) return caerEnHueco(mundo, i);
  // El salto normal ya viene recortado. Una rampa puede dejar el carro sobre el brazo de enfrente
  // aunque por ahí no se pueda salir: se corre hacia el centro lo justo.
  if (tipo !== 'salto' && salidaCerrada(mundo, i, lado) && intersecta(enMundo(p, BRAZO[lado]), carro)) {
    const centro = enMundo(p, ZONA_CENTRAL);
    carro.x = Math.min(Math.max(carro.x, centro.x), centro.x + centro.w - carro.w);
    carro.y = Math.min(Math.max(carro.y, centro.y), centro.y + centro.h - carro.h);
  }
  eventos.push({ tipo: 'aterrizaje' });
  actualizarPista(mundo, lado);
}
