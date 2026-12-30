// El jefe (plan, 6.1 y 6.3): va por el centro del pasillo hacia el carro, dispara y, al morir, suelta una llave.
import {
  BOLA_FUEGO_ESPERA_MAX_MS, CONTACTO_JEFE_DANIO, CONTACTO_JEFE_ESPERA_MS, ITEM_SUELTO_CAJA, JEFE_CAJA, JEFE_INVULNERABLE_MS, JEFE_VIDA, LASER_CADA_MS,
  PASOS_POR_SEGUNDO, PISTA, RAFAGA_MORTERO_ESPERA_MAX_MS, SIERRA_CHISPAS_MS, SIERRA_DANIO_JEFE, SIERRA_TREGUA_MS, TNT_DANIO_JEFE, VELOCIDAD_JEFE, ZONA_CENTRAL, pasos,
} from '../constantes.ts';
import { siguienteAzar } from '../azar.ts';
import { intersecta, tocaCirculo, type Caja } from '../geometria.ts';
import type { ItemId } from '../items.ts';
import type { PistaNivel } from '../nivel.ts';
import { esHueco, LADOS, OPUESTO, VECINO, type Lado, type Tablero } from '../pistas.ts';
import { aturdido, aturdir, empujar } from './choque.ts';
import { muerto, recibirDanio } from './danio.ts';
import type { Arma, EstadoSim, Jefe, Mundo, SoloLectura } from './estado.ts';
import { pistaBajo, salidaCerrada, type Laberinto } from './laberinto.ts';
import { centroDe, dispararBolaFuego, dispararLaser, dispararMortero, esCarga, estallando, type Punto } from './proyectiles.ts';

const RECOMPENSA: ItemId = 'llaveN';

const ejeDe = (lado: Lado): Tablero => (lado === 'E' || lado === 'O' ? 'H' : 'V');

/** Uno en cada pista con `jefe1`, desde el principio aunque su bloque no se haya descubierto. */
export function crearJefes(pistas: readonly PistaNivel[], serie: { azar: number }): Jefe[] {
  return pistas.flatMap((p, casa) => (p.item === 'jefe1' ? [enCasa(pistas, casa, JEFE_VIDA, 0, serie)] : []));
}

function enCasa(pistas: readonly PistaNivel[], casa: number, vida: number, paso: number, serie: { azar: number }): Jefe {
  const { x, y } = esquinaEn(pistas[casa]!);
  return {
    casa, vida, x, y, ...JEFE_CAJA, previa: { x, y }, mira: 'N', pista: casa, destino: null, avance: 0,
    invulnerableHasta: 0, contactoDesde: 0, vivo: true,
    // Antes de cada ataque hay una espera, también del primero: así nadie dispara nada más empezar.
    laserEn: paso + pasos(LASER_CADA_MS),
    bolaFuegoEn: paso + espera(serie, BOLA_FUEGO_ESPERA_MAX_MS),
    morteroEn: paso + espera(serie, RAFAGA_MORTERO_ESPERA_MAX_MS),
  };
}

/** Cada jefe que siga vivo, a su casilla con la vida que le quede. */
export function volverACasa({ laberinto, estado }: Mundo): void {
  estado.jefes = estado.jefes.map(({ casa, vida }) => enCasa(laberinto.pistas, casa, vida, estado.paso, estado));
}

/** Al azar entre 0 y `maximoMs`, y nunca menos de un paso. */
const espera = (serie: { azar: number }, maximoMs: number): number => 1 + Math.floor(siguienteAzar(serie) * pasos(maximoMs));

const esquinaEn = ({ x, y }: { readonly x: number; readonly y: number }): Punto => ({ x: x * PISTA + ZONA_CENTRAL.x, y: y * PISTA + ZONA_CENTRAL.y });

/** Aún no se le puede volver a herir. */
export const invulnerable = ({ invulnerableHasta }: SoloLectura<Jefe>, paso: number): boolean => paso < invulnerableHasta;

/** Se mueven y disparan. Con el jugador muerto se quedan quietos. */
export function avanzarJefes(mundo: Mundo): void {
  const { estado } = mundo;
  for (const jefe of estado.jefes) {
    jefe.previa = { x: jefe.x, y: jefe.y };
    if (muerto(estado)) continue;
    mover(mundo, jefe);
    atacar(mundo, jefe);
  }
}

// ---------------------------------------------------------------------------
// Movimiento
// ---------------------------------------------------------------------------

/** Solo cambia de rumbo en el centro de una pista. Lo que le sobre al llegar lo avanza ya hacia la siguiente. */
function mover(mundo: Mundo, jefe: Jefe): void {
  const { pistas } = mundo.laberinto;
  jefe.avance += VELOCIDAD_JEFE / PASOS_POR_SEGUNDO;
  while (jefe.destino === null || jefe.avance >= PISTA) {
    if (jefe.destino !== null) {
      jefe.avance -= PISTA;
      jefe.pista = jefe.destino;
    }
    const lado = rumbo(mundo, jefe);
    if (!lado) {
      jefe.destino = null;
      jefe.avance = 0;
      break;
    }
    jefe.mira = lado;
    jefe.destino = vecina(mundo.laberinto, jefe.pista, lado)!;
  }
  const { x, y } = esquinaEn(pistas[jefe.pista]!);
  const [dx, dy] = VECINO[jefe.mira];
  jefe.x = x + dx * jefe.avance;
  jefe.y = y + dy * jefe.avance;
}

function vecina({ pistas, en }: Laberinto, i: number, lado: Lado): number | undefined {
  const { x, y } = pistas[i]!;
  return en(x + VECINO[lado][0], y + VECINO[lado][1]);
}

/** Pista a la que un jefe puede pasar desde `i` por `lado`. Las puertas, que solo se cierran tras el jugador, no lo frenan. */
function pasoA(mundo: Mundo, i: number, lado: Lado): number | undefined {
  const { laberinto, estado } = mundo;
  // El extremo de salida de una rampa no se cruza en ningún sentido.
  if (salidaCerrada(mundo, i, lado) || laberinto.pistas[i]!.rampa === lado) return undefined;
  const j = vecina(laberinto, i, lado);
  const q = laberinto.pistas[j ?? -1];
  if (j === undefined || !q || esHueco(q) || !q.brazos.includes(OPUESTO[lado]) || q.rampa === OPUESTO[lado]) return undefined;
  if (q.tablero === ejeDe(lado) && estado.puentesRotos.includes(j)) return undefined;
  return j;
}

/**
 * Primer lado de la ruta con menos pistas hacia el carro (corrige L9: búsqueda en anchura y con flechas). Sin ruta, hacia
 * la pista alcanzable más cercana a él. `null`: ya está donde quiere.
 */
export function rumbo(mundo: Mundo, { pista, mira }: Pick<Jefe, 'pista' | 'mira'>): Lado | null {
  const { laberinto, estado } = mundo;
  const { pistas } = laberinto;
  const meta = pistaBajo(laberinto, estado.carro) ?? estado.actual;
  /** En un puente no se cambia de eje, y los dos pasan a distinta altura. */
  const mismaAltura = (i: number, eje: Tablero): boolean => i !== estado.actual || !estado.ejePuente || eje === estado.ejePuente;
  if (pista === meta && mismaAltura(pista, ejeDe(mira))) return haciaElBrazo(mundo, pista, mira);

  const distancia = (i: number): number => Math.hypot(pistas[i]!.x - pistas[meta]!.x, pistas[i]!.y - pistas[meta]!.y);
  let cerca: { readonly lado: Lado | null; readonly d: number } = { lado: null, d: distancia(pista) };
  const clave = (i: number, eje: Tablero): string => (pistas[i]!.tablero ? `${i}${eje}` : `${i}`);
  const vistas = new Set([clave(pista, ejeDe(mira))]);
  const cola: { readonly i: number; readonly eje: Tablero; readonly primero: Lado | null }[] = [{ i: pista, eje: ejeDe(mira), primero: null }];
  for (let n = 0; n < cola.length; n++) {
    const { i, eje, primero } = cola[n]!;
    for (const lado of LADOS) {
      if (pistas[i]!.tablero && ejeDe(lado) !== eje) continue;
      const j = pasoA(mundo, i, lado);
      if (j === undefined || vistas.has(clave(j, ejeDe(lado)))) continue;
      vistas.add(clave(j, ejeDe(lado)));
      const salida = primero ?? lado;
      if (j === meta && mismaAltura(j, ejeDe(lado))) return salida;
      if (distancia(j) < cerca.d) cerca = { lado: salida, d: distancia(j) };
      cola.push({ i: j, eje: ejeDe(lado), primero: salida });
    }
  }
  return cerca.lado;
}

/** Con el carro en su misma pista, va hacia el brazo en el que esté. */
function haciaElBrazo(mundo: Mundo, i: number, mira: Lado): Lado | null {
  const { laberinto, estado } = mundo;
  const p = laberinto.pistas[i]!;
  const [centro, carro] = [centroDe({ ...esquinaEn(p), ...JEFE_CAJA }), centroDe(estado.carro)];
  const lado = ladoEntre(centro, carro);
  const lejos = Math.max(Math.abs(carro.x - centro.x), Math.abs(carro.y - centro.y)) > ZONA_CENTRAL.w / 2;
  if (!lado || !lejos || (p.tablero && ejeDe(lado) !== ejeDe(mira))) return null;
  return pasoA(mundo, i, lado) === undefined ? null : lado;
}

/** Lado de `a` que mira hacia `b`. `null` si coinciden. */
function ladoEntre(a: Punto, b: Punto): Lado | null {
  const [dx, dy] = [b.x - a.x, b.y - a.y];
  if (Math.max(Math.abs(dx), Math.abs(dy)) < 1e-6) return null;
  if (Math.abs(dx) >= Math.abs(dy)) return dx > 0 ? 'E' : 'O';
  return dy > 0 ? 'S' : 'N';
}

// ---------------------------------------------------------------------------
// Ataques y daño
// ---------------------------------------------------------------------------

function atacar(mundo: Mundo, jefe: Jefe): void {
  const { estado } = mundo;
  const { paso } = estado;
  if (paso >= jefe.laserEn) {
    dispararLaser(mundo, centroDe(jefe), jefe.mira);
    jefe.laserEn = paso + pasos(LASER_CADA_MS);
  }
  if (paso >= jefe.bolaFuegoEn) {
    dispararBolaFuego(mundo, centroDe(jefe), jefe.mira);
    jefe.bolaFuegoEn = paso + espera(estado, BOLA_FUEGO_ESPERA_MAX_MS);
  }
  if (paso >= jefe.morteroEn) {
    dispararMortero(mundo);
    jefe.morteroEn = paso + espera(estado, RAFAGA_MORTERO_ESPERA_MAX_MS);
  }
}

/** La TNT que estalla quita 1 a cada jefe que toque, una sola vez. */
export function herirJefes(mundo: Mundo): void {
  const { estado } = mundo;
  for (const tnt of estado.proyectiles) {
    if (!esCarga(tnt) || tnt.tipo !== 'tnt' || !estallando(tnt, estado.paso)) continue;
    for (const jefe of estado.jefes) {
      if (!jefe.vivo || invulnerable(jefe, estado.paso) || tnt.jefesHeridos.includes(jefe.casa) || !tocaCirculo(tnt, jefe)) continue;
      tnt.jefesHeridos.push(jefe.casa);
      herir(mundo, jefe, TNT_DANIO_JEFE, 'tnt');
    }
  }
}

function herir({ estado, eventos }: Mundo, jefe: Jefe, unidades: number, con: Arma): void {
  jefe.vida = Math.max(0, jefe.vida - unidades);
  jefe.invulnerableHasta = estado.paso + pasos(JEFE_INVULNERABLE_MS);
  const { casa, vida } = jefe;
  if (vida > 0) return void eventos.push({ tipo: 'jefeHerido', con, casa, vida, ...centroDe(jefe) });
  jefe.vivo = false;
  estado.sueltos.push({ item: RECOMPENSA, x: jefe.x, y: jefe.y, ...ITEM_SUELTO_CAJA });
  eventos.push({ tipo: 'jefeDerrotado', con, casa, ...centroDe(jefe) });
}

/**
 * La sierra, en `caja`, toca a un jefe: le quita 1 y el carro sale rebotado, sin daño y con un segundo de tregua. Si es
 * invulnerable, solo saltan chispas. Devuelve `true` si ha cortado, y entonces se apaga (5.14).
 */
export function cortarJefe(mundo: Mundo, caja: Caja): boolean {
  const { laberinto, estado, eventos } = mundo;
  for (const jefe of estado.jefes) {
    if (!jefe.vivo || !intersecta(caja, jefe) || aOtraAltura(laberinto, estado, jefe)) continue;
    if (invulnerable(jefe, estado.paso)) {
      if ((estado.sierraHasta - estado.paso) % pasos(SIERRA_CHISPAS_MS) === 0) eventos.push({ tipo: 'sierraChispas', ...centroDe(caja) });
      continue;
    }
    jefe.contactoDesde = Math.max(jefe.contactoDesde, estado.paso + pasos(SIERRA_TREGUA_MS));
    empujar(estado, ladoEntre(centroDe(jefe), centroDe(estado.carro)) ?? OPUESTO[estado.carro.mira]);
    herir(mundo, jefe, SIERRA_DANIO_JEFE, 'sierra');
    return true;
  }
  return false;
}

/** Tocar a un jefe golpea, aturde y hace rebotar como un obstáculo (5.9). Aturdido no se recibe otro choque. */
export function chocarConJefes(mundo: Mundo): void {
  const { estado } = mundo;
  for (const jefe of estado.jefes) {
    if (estado.vuelo || muerto(estado) || aturdido(estado)) return;
    if (!jefe.vivo || estado.paso < jefe.contactoDesde || !intersecta(jefe, estado.carro) || aOtraAltura(mundo.laberinto, estado, jefe)) continue;
    jefe.contactoDesde = estado.paso + pasos(CONTACTO_JEFE_ESPERA_MS);
    const protegido = estado.escudoActivo;
    recibirDanio(mundo, CONTACTO_JEFE_DANIO, 'jefe');
    if (!protegido) aturdir(mundo, ladoEntre(centroDe(jefe), centroDe(estado.carro)) ?? OPUESTO[estado.carro.mira]);
  }
}

/** Pista en la que está la mayor parte del jefe. */
export const pistaDelJefe = ({ pista, destino, avance }: SoloLectura<Jefe>): number => (destino !== null && avance > PISTA / 2 ? destino : pista);

/** Circula por debajo del tablero de un puente entero. */
export function bajoTablero({ pistas }: Laberinto, { puentesRotos }: Pick<SoloLectura<EstadoSim>, 'puentesRotos'>, jefe: SoloLectura<Jefe>): boolean {
  const i = pistaDelJefe(jefe);
  const { tablero } = pistas[i]!;
  return tablero !== undefined && tablero !== ejeDe(jefe.mira) && !puentesRotos.includes(i);
}

/** En el mismo puente que el carro, pero uno por arriba y otro por abajo. */
function aOtraAltura({ pistas }: Laberinto, { actual, ejePuente }: EstadoSim, jefe: Jefe): boolean {
  return ejePuente !== null && pistas[actual]!.tablero !== undefined && pistaDelJefe(jefe) === actual && ejeDe(jefe.mira) !== ejePuente;
}

export function limpiarJefes(estado: EstadoSim): void {
  if (estado.jefes.some((j) => !j.vivo)) estado.jefes = estado.jefes.filter((j) => j.vivo);
}
