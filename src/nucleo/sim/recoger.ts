// Items: uso de la bolsa, sierra y efecto de lo que hay en el centro de la pista (plan, 6.2).
import { ESCUDO_MS, PISTA, pasos, SIERRA_CAJA, SIERRA_DESPLAZAMIENTO, SIERRA_MS, ZONA_CENTRAL } from '../constantes.ts';
import { contiene, intersecta, type Caja } from '../geometria.ts';
import { EN_MALETERO, type Arreglo, ITEMS, seGana, SELECTOR, type ItemContable, type ItemId } from '../items.ts';
import { cajaItem } from '../muros.ts';
import { ejeTunel, interiorDe, type Casilla } from '../nivel.ts';
import { esHueco, VECINO } from '../pistas.ts';
import { aturdido, aturdir } from './choque.ts';
import { caerEnHueco, morir, muerto, recibirDanio } from './danio.ts';
import { terminar, type EstadoSim, type Ganable, type Jugador, type Mundo, type NoAbre, type SoloLectura } from './estado.ts';
import { cortarJefe } from './jefe.ts';
import { caerDelTablero, enMundo, enTablero, itemEn, tunelCerrado } from './laberinto.ts';
import { ponerTnt } from './proyectiles.ts';
import { buscarSecreto } from './secretos.ts';
import { saltar } from './vuelo.ts';

/** Qué hace cada item al usarlo. Devuelve `true` si se gasta una unidad. */
const USOS: Partial<Record<ItemContable, (mundo: Mundo) => boolean>> = {
  salto: saltar,
  escudo: encenderEscudo,
  sierra: encenderSierra,
  llaveN: abrirTunel,
  tnt: ponerTnt,
};

/** La casilla tiene algo. La de las llaves vale por las dos (5.13). */
export const tiene = ({ jugador: { bolsa } }: SoloLectura<EstadoSim>, item: ItemContable): boolean =>
  bolsa[item] > 0 || (item === 'llaveN' && bolsa.llaveFantasma > 0);

/** La primera casilla con algo después de la elegida, dando la vuelta hasta ella misma. `null` si todas están vacías. */
export function siguienteItem(estado: EstadoSim): void {
  const desde = estado.seleccionado ? SELECTOR.indexOf(estado.seleccionado) : -1;
  estado.seleccionado = SELECTOR.map((_, i) => SELECTOR[(desde + 1 + i) % SELECTOR.length]!).find((item) => tiene(estado, item)) ?? null;
  estado.seQuedoSin = false;
}

export function elegirItem(estado: EstadoSim, item: ItemContable): void {
  if (!SELECTOR.includes(item) || !tiene(estado, item)) return;
  estado.seleccionado = item;
  estado.seQuedoSin = false;
}

/**
 * Al gastar el último del elegido no queda ninguno: pasar a otro haría usarlo sin querer. Sigue así hasta que se elija. Con la bolsa vacía, lo
 * primero que se coge sí queda elegido, igual que al empezar.
 */
export function revisarEleccion(estado: EstadoSim): void {
  if (estado.seleccionado && !tiene(estado, estado.seleccionado)) {
    estado.seleccionado = null;
    estado.seQuedoSin = true;
  }
  if (!SELECTOR.some((item) => tiene(estado, item))) estado.seQuedoSin = false;
  else if (!estado.seleccionado && !estado.seQuedoSin) siguienteItem(estado);
}

export function usarItem(mundo: Mundo): void {
  const { estado, eventos } = mundo;
  const { bolsa } = estado.jugador;
  const item = estado.seleccionado;
  // Con solo la llave fantasma, su casilla está llena pero aún no hay nada que abra (6.2).
  if (item === 'llaveN' && bolsa.llaveN <= 0 && bolsa.llaveFantasma > 0) return void eventos.push({ tipo: 'llaveSinUso', por: 'otraLlave' });
  if (!item || bolsa[item] <= 0) return void eventos.push({ tipo: 'usoVacio', item });
  if (!USOS[item]?.(mundo)) {
    if (item === 'llaveN') eventos.push({ tipo: 'llaveSinUso', por: porQueNoAbre(mundo) });
    return;
  }
  bolsa[item]--;
  eventos.push({ tipo: 'itemUsado', item });
}

function porQueNoAbre({ laberinto, estado: { actual, tunelesAbiertos } }: Mundo): NoAbre {
  const tunel = laberinto.tuneles[actual];
  if (tunel !== undefined) return tunelesAbiertos.includes(tunel) ? 'tunelAbierto' : 'fueraDeLaBoca';
  // Dentro de un túnel: si ha entrado, es que está abierto.
  return laberinto.pistas[actual]!.tipo === 'tunel' ? 'tunelAbierto' : 'sinTunel';
}

/** Se gasta al encenderlo, y no se puede apagar. Hasta perder ese, y unos segundos después, no se enciende otro. */
function encenderEscudo({ estado, eventos }: Mundo): boolean {
  if (estado.escudoActivo || estado.paso < estado.escudoListoEn) {
    eventos.push({ tipo: 'escudoBloqueado', por: estado.escudoActivo ? 'encendido' : 'espera' });
    return false;
  }
  estado.escudoActivo = true;
  estado.escudoHasta = estado.paso + pasos(ESCUDO_MS);
  eventos.push({ tipo: 'escudo', encendido: true });
  return true;
}

/** Solo abre con el carro entero en el centro de una boca cerrada. Todas piden la llave normal; las de la fantasma son de la etapa 2 (4.4). */
function abrirTunel({ laberinto, estado, eventos }: Mundo): boolean {
  const { actual } = estado;
  const tunel = laberinto.tuneles[actual];
  if (tunel === undefined || !tunelCerrado(laberinto, estado, actual)) return false;
  if (!contiene(enMundo(laberinto.pistas[actual]!, ZONA_CENTRAL), estado.carro)) return false;
  estado.tunelesAbiertos.push(tunel);
  eventos.push({ tipo: 'tunelAbierto', pista: tunel });
  return true;
}

export const sierraActiva = (estado: SoloLectura<EstadoSim>): boolean => estado.paso < estado.sierraHasta;

function encenderSierra({ estado }: Mundo): boolean {
  if (sierraActiva(estado)) return false;
  estado.sierraHasta = estado.paso + pasos(SIERRA_MS);
  return true;
}

/** Donde corta la sierra: justo delante del carro. */
export function cajaSierra({ carro }: SoloLectura<EstadoSim>): Caja {
  const [dx, dy] = VECINO[carro.mira];
  return { x: carro.x + dx * SIERRA_DESPLAZAMIENTO, y: carro.y + dy * SIERRA_DESPLAZAMIENTO, ...SIERRA_CAJA };
}

/** Único punto donde la sierra actúa (4.4). Corta a un jefe, un puente o un obstáculo, y se apaga: un daño por uso. */
export function golpearFrente(mundo: Mundo): void {
  const { laberinto, estado, eventos } = mundo;
  const { actual, itemsGastados } = estado;
  if (!sierraActiva(estado)) return;
  const p = laberinto.pistas[actual]!;
  const item = itemEn(laberinto, estado, actual);
  const centro = enMundo(p, ZONA_CENTRAL);
  const sierra = cajaSierra(estado);
  if (cortarJefe(mundo, sierra)) {
    estado.sierraHasta = 0;
    return;
  }
  if (enTablero(mundo) && !estado.puentesRotos.includes(actual) && contiene(centro, sierra)) {
    estado.puentesRotos.push(actual);
    estado.sierraHasta = 0;
    eventos.push({ tipo: 'puenteRoto', pista: actual });
    caerDelTablero(mundo);
  } else if (item && !itemsGastados[actual] && ITEMS[item].sierraLoDestruye && intersecta(enMundo(p, cajaItem(p, item)), sierra)) {
    itemsGastados[actual] = 'destruido';
    estado.sierraHasta = 0;
    eventos.push({ tipo: 'itemDestruido', item, ...centroDe(p) });
  }
}

/** Centro de una pista, en px de mundo. */
const centroDe = (p: Casilla): { x: number; y: number } => ({ x: (p.x + 0.5) * PISTA, y: (p.y + 0.5) * PISTA });

/** El carro ha entrado entero por una boca abierta del túnel de meta. Ya no tiene por dónde fallar: el nivel termina ahí (5.5). */
function enLaMeta({ laberinto, estado }: Mundo): boolean {
  const { actual, carro } = estado;
  if (laberinto.tuneles[actual] === undefined || tunelCerrado(laberinto, estado, actual)) return false;
  const { pistas, en } = laberinto;
  const p = pistas[actual]!;
  const lado = interiorDe(p);
  const [dx, dy] = VECINO[lado];
  const meta = pistas[en(p.x + dx, p.y + dy) ?? -1];
  if (meta?.item !== 'pasarNivel' || ejeTunel(meta) !== ejeTunel(p)) return false;
  const centro = enMundo(p, ZONA_CENTRAL);
  switch (lado) {
    case 'E': return carro.x >= centro.x + centro.w - HOLGURA;
    case 'O': return carro.x + carro.w <= centro.x + HOLGURA;
    case 'S': return carro.y >= centro.y + centro.h - HOLGURA;
    case 'N': return carro.y + carro.h <= centro.y + HOLGURA;
  }
}
const HOLGURA = 1e-6;

/** El abismo, el agua y los items actúan al tocar el centro de su pista; un muro, al tocarlo a él. Aturdido, solo se cae. */
export function tocarCentro(mundo: Mundo): void {
  if (enLaMeta(mundo)) return terminar(mundo, 'nivelCompleto');
  const { laberinto, estado } = mundo;
  const { actual, itemsGastados } = estado;
  const p = laberinto.pistas[actual]!;
  const item = itemEn(laberinto, estado, actual);
  if (!intersecta(enMundo(p, cajaItem(p, item)), estado.carro)) return;
  if (esHueco(p)) caerEnHueco(mundo, actual);
  else if (aturdido(estado)) return; // el choque con un jefe puede empujarlo hasta un item: lo coge al recuperarse
  else if (item === 'pasarNivel') terminar(mundo, 'nivelCompleto');
  else if (item && !itemsGastados[actual] && seRecoge(item)) {
    if (estaLleno(estado.jugador, item)) dejar(mundo, item, enMundo(p, cajaItem(p, item)));
    else {
      itemsGastados[actual] = 'usado';
      recoger(mundo, item, centroDe(p));
    }
    buscarSecreto(mundo, actual, 'item');
  }
}

/** De eso ya no le cabe ni uno más, o no le hace falta. */
export function estaLleno({ vehiculo, bolsa, energia }: SoloLectura<Jugador>, item: ItemId): item is ItemContable | Arreglo {
  if (item === 'reparacion') return energia >= vehiculo.energiaMax;
  if (item === 'llanta') return bolsa.llanta >= vehiculo.llantas;
  return EN_MALETERO.some((i) => i === item && bolsa[i] >= vehiculo.maletero);
}

/** No le cabe: sigue en la pista. Se dice una vez, al llegar a ella. */
function dejar({ estado, eventos }: Mundo, item: ItemContable | Arreglo, caja: Caja): void {
  const { carro, jugador } = estado;
  if (intersecta(caja, { ...carro.previa, w: carro.w, h: carro.h }) || eventos.some((e) => e.tipo === 'noCabe')) return;
  eventos.push({ tipo: 'noCabe', item, lleva: item === 'reparacion' ? jugador.energia : jugador.bolsa[item] });
}

/** Lo que ha soltado un jefe se coge tocando su caja (6.3). Aturdido no se recoge nada. */
export function recogerSueltos(mundo: Mundo): void {
  const { estado } = mundo;
  if (estado.fin || muerto(estado) || aturdido(estado)) return;
  const tocados = estado.sueltos.filter((s) => intersecta(s, estado.carro));
  if (!tocados.length) return;
  estado.sueltos = estado.sueltos.filter((s) => !tocados.includes(s));
  for (const { item, x, y, w, h } of tocados) recoger(mundo, item, { x: x + w / 2, y: y + h / 2 });
}

/** Los túneles van con la llave, `jefe1` solo marca un sitio y un cartel solo se lee. */
const seRecoge = (item: ItemId): boolean => !['tunel', 'aparicionJefe', 'cartel'].includes(ITEMS[item].efecto.tipo);

/** Aplica el efecto de un item (6.2), esté donde esté. */
function recoger(mundo: Mundo, item: ItemId, { x, y }: { x: number; y: number }): void {
  const { estado, eventos } = mundo;
  const { jugador } = estado;
  const { bolsa } = jugador;
  const { efecto } = ITEMS[item];
  /** Encendido, el escudo se lleva también la sacudida (5.9). */
  const protegido = estado.escudoActivo;
  const repara = efecto.tipo === 'reparar' ? Math.min(efecto.unidades, jugador.vehiculo.energiaMax - jugador.energia) : 0;
  eventos.push({ tipo: 'itemRecogido', item, x, y, ...(repara && { cantidad: repara }) });
  jugador.energia += repara;
  if (seGana(item) && efecto.tipo !== 'reparar') estado.hallados[item] = (estado.hallados[item] ?? 0) + 1;
  switch (efecto.tipo) {
    case 'dinero':
      ganar(estado, 'dinero', efecto.cantidad);
      break;
    case 'sumarItem':
      ganar(estado, efecto.item, 1);
      if (efecto.item === 'llaveFantasma') estado.conoceFantasma = true;
      break;
    case 'danio':
      if (recibirDanio(mundo, efecto.unidades, item)) aturdir(mundo);
      break;
    case 'perderLlanta': {
      const antes = bolsa.llanta;
      bolsa.llanta = Math.max(0, antes - efecto.cantidad);
      eventos.push({ tipo: 'pinchazo', perdidas: antes - bolsa.llanta });
      if (!protegido) aturdir(mundo);
      break;
    }
    case 'peaje': {
      const cobra = Math.min(efecto.precio, jugador.dinero);
      jugador.dinero -= cobra;
      eventos.push({ tipo: 'cobrado', dinero: cobra });
      break;
    }
    case 'robo':
      robar(mundo);
      break;
    case 'muerte':
      morir(mundo);
      break;
  }
}

/** Suma `cantidad`, que puede ser negativa, sin bajar de 0. */
function sumar({ jugador }: EstadoSim, que: Ganable, cantidad: number): void {
  if (que === 'dinero') jugador.dinero = Math.max(0, jugador.dinero + cantidad);
  else jugador.bolsa[que] = Math.max(0, jugador.bolsa[que] + cantidad);
}

function ganar(estado: EstadoSim, que: Ganable, cantidad: number): void {
  sumar(estado, que, cantidad);
  estado.ganado[que] += cantidad;
}

/**
 * Quita lo ganado en el nivel. Lo que ya se usó no se descuenta: por eso puede llegar a 0 (6.2). Tampoco se lleva el escudo encendido, que ya está
 * gastado.
 * La llave normal no la toca, como en v1: sin ella el nivel podría quedarse sin salida. Las llantas tampoco: van puestas en el carro.
 */
function robar({ estado, eventos }: Mundo): void {
  const { jugador } = estado;
  const antes = { dinero: jugador.dinero, bolsa: { ...jugador.bolsa } };
  for (const que of Object.keys(estado.ganado) as Ganable[]) {
    if (que === 'llaveN' || que === 'llanta') continue;
    sumar(estado, que, -estado.ganado[que]);
    estado.ganado[que] = 0;
  }
  const items: Partial<Record<ItemContable, number>> = {};
  for (const item of Object.keys(jugador.bolsa) as ItemContable[]) if (jugador.bolsa[item] < antes.bolsa[item]) items[item] = antes.bolsa[item] - jugador.bolsa[item];
  eventos.push({ tipo: 'robado', dinero: antes.dinero - jugador.dinero, items });
}
