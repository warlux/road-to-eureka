// El jefe (plan, 5.14, 6.1 y 6.3): duerme hasta que el carro entra en su bloque. Entonces va por el centro del pasillo hacia
// él, sin salir de ese bloque, y dispara cada vez más deprisa. Al morir suelta una llave.
import {
  CONTACTO_JEFE_DANIO, CONTACTO_JEFE_ESPERA_MS, DESPERTAR_MS, ESPERA_MINIMA, FASES_JEFE, ITEM_SUELTO_CAJA, JEFE_ATURDIDO_MS, JEFE_CAJA, JEFE_INVULNERABLE_MS, JEFE_VIDA, MEDIA_VUELTA_JEFE_MS,
  PASOS_POR_SEGUNDO, PISTA, PRESENTACION_MS, SIERRA_CHISPAS_MS, SIERRA_DANIO_JEFE, SIERRA_TREGUA_MS, TNT_DANIO_JEFE, VELOCIDAD_JEFE, ZONA_CENTRAL, pasos,
} from '../constantes.ts';
import { siguienteAzar } from '../azar.ts';
import { intersecta, tocaCirculo, type Caja } from '../geometria.ts';
import type { Arma, ItemId } from '../items.ts';
import type { PistaNivel } from '../nivel.ts';
import { esHueco, LADOS, OPUESTO, VECINO, type Lado, type Tablero } from '../pistas.ts';
import { aturdido, embestido, empujar } from './choque.ts';
import { invencible, muerto, recibirDanio } from './danio.ts';
import type { EstadoSim, Gastado, ItemSuelto, Jefe, Mundo, SoloLectura } from './estado.ts';
import { compuertaCerrada, pistaBajo, salidaCerrada, type Laberinto } from './laberinto.ts';
import { apagarProyectiles, centroDe, dispararBolaFuego, dispararLaser, dispararMortero, esCarga, estallando, type Punto } from './proyectiles.ts';

const RECOMPENSA: ItemId = 'llaveN';

const ejeDe = (lado: Lado): Tablero => (lado === 'E' || lado === 'O' ? 'H' : 'V');

/** Uno dormido en cada pista con `jefe1`. */
export function crearJefes(pistas: readonly PistaNivel[], gastados: Readonly<Record<number, Gastado>> = {}): Jefe[] {
  return pistas.flatMap((p, casa) => (p.item === 'jefe1' && !gastados[casa] ? [enCasa(pistas, { casa, vida: JEFE_VIDA, presentado: false })] : []));
}

/** En un nivel reciclado, los jefes vencidos ya no están, y su llave espera en su sitio (etapa 2, 3.8). */
export const llavesDeVencidos = (pistas: readonly PistaNivel[], gastados: Readonly<Record<number, Gastado>>): ItemSuelto[] =>
  pistas.flatMap((p, casa) => (p.item === 'jefe1' && gastados[casa] ? [{ item: RECOMPENSA, ...esquinaEn(p), ...ITEM_SUELTO_CAJA }] : []));

function enCasa(pistas: readonly PistaNivel[], { casa, vida, presentado }: Pick<Jefe, 'casa' | 'vida' | 'presentado'>): Jefe {
  const { x, y } = esquinaEn(pistas[casa]!);
  return {
    casa, vida, presentado, modo: 'dormido', despiertaEn: 0, x, y, ...JEFE_CAJA, previa: { x, y }, mira: 'N', pista: casa, destino: null, avance: 0,
    giraHasta: 0, aturdidoHasta: 0, invulnerableHasta: 0, contactoDesde: 0, laserEn: 0, bolaFuegoEn: 0, morteroEn: 0, vivo: true,
  };
}

/** Su bloque es el activo, y ya se ha descubierto: el carro está en la arena. */
export const enSuArena = ({ pistas }: Pick<Laberinto, 'pistas'>, { bloqueActivo, fase }: Pick<SoloLectura<EstadoSim>, 'bloqueActivo' | 'fase'>, { casa }: Pick<Jefe, 'casa'>): boolean =>
  fase === 'activo' && pistas[casa]!.bloque === bloqueActivo;

/** Despierta a los jefes de la arena en la que está el carro, y duerme en su casilla a los de las demás. */
export function actualizarModo(mundo: Mundo): void {
  const { laberinto, estado, eventos } = mundo;
  if (muerto(estado)) return;
  estado.jefes = estado.jefes.map((jefe) => {
    const { casa, modo, presentado } = jefe;
    if (!enSuArena(laberinto, estado, jefe)) {
      if (modo === 'dormido') return jefe;
      eventos.push({ tipo: 'jefeDuerme', casa, ...centroDe(jefe) });
      return enCasa(laberinto.pistas, jefe);
    }
    if (modo === 'dormido') {
      jefe.modo = 'entrando';
      jefe.despiertaEn = estado.paso + pasos(presentado ? DESPERTAR_MS : PRESENTACION_MS);
      jefe.presentado = true;
      eventos.push({ tipo: 'jefeDespierta', casa, primera: !presentado, ...centroDe(jefe) });
    } else if (modo === 'entrando' && estado.paso >= jefe.despiertaEn) {
      jefe.modo = 'despierto';
      // Antes de cada ataque hay una espera, también del primero.
      const ritmo = ritmoDe(jefe);
      jefe.laserEn = estado.paso + pasos(ritmo.laserMs);
      jefe.bolaFuegoEn = estado.paso + espera(estado, ritmo.bolaFuegoMs);
      jefe.morteroEn = estado.paso + espera(estado, ritmo.morteroMs);
    }
    return jefe;
  });
}

const despierto = ({ modo, vivo }: SoloLectura<Jefe>): boolean => vivo && modo === 'despierto';

/** De 0 a 2, según la parte de su vida que le queda. */
export const faseDe = ({ vida }: Pick<Jefe, 'vida'>): number => FASES_JEFE.filter(({ hasta }) => vida <= hasta * JEFE_VIDA).length - 1;
const ritmoDe = (jefe: Pick<Jefe, 'vida'>): (typeof FASES_JEFE)[number] => FASES_JEFE[faseDe(jefe)]!;

/** Cada jefe que siga vivo, a su casilla con la vida que le quede. */
export function volverACasa({ laberinto, estado }: Mundo): void {
  estado.jefes = estado.jefes.map((jefe) => enCasa(laberinto.pistas, jefe));
}

/** Al azar entre una parte de `maximoMs` y él entero: así no se amontonan varias ráfagas. */
const espera = (serie: { azar: number }, maximoMs: number): number =>
  Math.round(pasos(maximoMs) * (ESPERA_MINIMA + (1 - ESPERA_MINIMA) * siguienteAzar(serie)));

const esquinaEn = ({ x, y }: { readonly x: number; readonly y: number }): Punto => ({ x: x * PISTA + ZONA_CENTRAL.x, y: y * PISTA + ZONA_CENTRAL.y });

/** Aún no se le puede volver a herir. */
export const invulnerable = ({ invulnerableHasta }: SoloLectura<Jefe>, paso: number): boolean => paso < invulnerableHasta;

/** Acaban de herirlo: durante un instante no se mueve, no ataca ni golpea a quien lo toca. */
export const tocado = ({ aturdidoHasta }: SoloLectura<Jefe>, paso: number): boolean => paso < aturdidoHasta;

/** Pivota en el sitio hacia el lado contrario: lo que le toque disparar espera. */
export const dandoLaVuelta = ({ giraHasta }: SoloLectura<Jefe>, paso: number): boolean => paso < giraHasta;

/** Los despiertos se mueven y disparan. Con el jugador muerto se quedan quietos. */
export function avanzarJefes(mundo: Mundo): void {
  const { estado } = mundo;
  for (const jefe of estado.jefes) {
    jefe.previa = { x: jefe.x, y: jefe.y };
    if (muerto(estado) || !despierto(jefe)) continue;
    if (tocado(jefe, estado.paso)) {
      // Aturdido, el reloj de sus ataques también se para.
      jefe.laserEn++;
      jefe.bolaFuegoEn++;
      jefe.morteroEn++;
      if (dandoLaVuelta(jefe, estado.paso)) jefe.giraHasta++;
      continue;
    }
    if (dandoLaVuelta(jefe, estado.paso)) continue;
    mover(mundo, jefe);
    // Si acaba de empezar a darse la vuelta, dispara al terminarla.
    if (!dandoLaVuelta(jefe, estado.paso)) atacar(mundo, jefe);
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
    if (lado === OPUESTO[jefe.mira]) {
      // Sin esto, echaría a andar de espaldas.
      Object.assign(jefe, { mira: lado, destino: null, avance: 0, giraHasta: mundo.estado.paso + pasos(MEDIA_VUELTA_JEFE_MS) });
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

/** Pista de su mismo bloque a la que un jefe puede pasar desde `i` por `lado`. Las puertas, que solo se cierran tras el jugador, no lo frenan. */
function pasoA(mundo: Mundo, i: number, lado: Lado): number | undefined {
  const { laberinto, estado } = mundo;
  // El extremo de salida de una rampa no se cruza en ningún sentido.
  if (salidaCerrada(mundo, i, lado) || laberinto.pistas[i]!.rampa === lado) return undefined;
  const j = vecina(laberinto, i, lado);
  const q = laberinto.pistas[j ?? -1];
  if (j === undefined || !q || q.bloque !== laberinto.pistas[i]!.bloque || esHueco(q) || !q.brazos.includes(OPUESTO[lado]) || q.rampa === OPUESTO[lado] || compuertaCerrada(estado, j, OPUESTO[lado])) return undefined;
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
  const ritmo = ritmoDe(jefe);
  if (paso >= jefe.laserEn) {
    dispararLaser(mundo, centroDe(jefe), jefe.mira);
    jefe.laserEn = paso + pasos(ritmo.laserMs);
  }
  if (paso >= jefe.bolaFuegoEn) {
    dispararBolaFuego(mundo, centroDe(jefe), jefe.mira);
    jefe.bolaFuegoEn = paso + espera(estado, ritmo.bolaFuegoMs);
  }
  if (paso >= jefe.morteroEn) {
    dispararMortero(mundo, ritmo.morteros);
    jefe.morteroEn = paso + espera(estado, ritmo.morteroMs);
  }
}

/** La TNT que estalla quita 1 a cada jefe que toque, una sola vez. */
export function herirJefes(mundo: Mundo): void {
  const { estado } = mundo;
  for (const tnt of estado.proyectiles) {
    if (!esCarga(tnt) || tnt.tipo !== 'tnt' || !estallando(tnt, estado.paso)) continue;
    for (const jefe of estado.jefes) {
      if (!despierto(jefe) || invulnerable(jefe, estado.paso) || tnt.jefesHeridos.includes(jefe.casa) || !tocaCirculo(tnt, jefe)) continue;
      tnt.jefesHeridos.push(jefe.casa);
      herir(mundo, jefe, TNT_DANIO_JEFE, 'tnt');
    }
  }
}

function herir(mundo: Mundo, jefe: Jefe, unidades: number, con: Arma): void {
  const { estado, eventos } = mundo;
  const antes = faseDe(jefe);
  jefe.vida = Math.max(0, jefe.vida - unidades);
  jefe.invulnerableHasta = estado.paso + pasos(JEFE_INVULNERABLE_MS);
  jefe.aturdidoHasta = estado.paso + pasos(JEFE_ATURDIDO_MS) + 1;
  const { casa, vida } = jefe;
  if (vida > 0) {
    eventos.push({ tipo: 'jefeHerido', con, casa, vida, ...centroDe(jefe) });
    const fase = faseDe(jefe);
    if (fase === antes) return;
    eventos.push({ tipo: 'jefeFase', casa, fase, ...centroDe(jefe) });
    // Lo que tenía pendiente se adelanta a su nuevo ritmo.
    const { paso } = estado;
    const { laserMs, bolaFuegoMs, morteroMs } = ritmoDe(jefe);
    jefe.laserEn = Math.min(jefe.laserEn, paso + pasos(laserMs));
    jefe.bolaFuegoEn = Math.min(jefe.bolaFuegoEn, paso + espera(estado, bolaFuegoMs));
    jefe.morteroEn = Math.min(jefe.morteroEn, paso + espera(estado, morteroMs));
    return;
  }
  jefe.vivo = false;
  estado.sueltos.push({ item: RECOMPENSA, x: jefe.x, y: jefe.y, ...ITEM_SUELTO_CAJA });
  eventos.push({ tipo: 'jefeDerrotado', con, casa, ...centroDe(jefe) });
  // Que nada estropee la victoria. Con otro jefe en la arena, la pelea sigue.
  if (!estado.jefes.some(despierto)) apagarProyectiles(mundo);
}

/**
 * La sierra, en `caja`, toca a un jefe: le quita 1 y el carro sale rebotado, sin daño y con un segundo de tregua. Si es
 * invulnerable, solo saltan chispas. Devuelve `true` si ha cortado, y entonces se apaga (5.14).
 */
export function cortarJefe(mundo: Mundo, caja: Caja): boolean {
  const { laberinto, estado, eventos } = mundo;
  for (const jefe of estado.jefes) {
    if (!despierto(jefe) || !intersecta(caja, jefe) || aOtraAltura(laberinto, estado, jefe)) continue;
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
    if (estado.vuelo || muerto(estado) || aturdido(estado) || invencible(estado)) return;
    if (!despierto(jefe) || tocado(jefe, estado.paso) || estado.paso < jefe.contactoDesde || !intersecta(jefe, estado.carro) || aOtraAltura(mundo.laberinto, estado, jefe)) continue;
    jefe.contactoDesde = estado.paso + pasos(CONTACTO_JEFE_ESPERA_MS);
    if (recibirDanio(mundo, CONTACTO_JEFE_DANIO, 'jefe')) embestido(estado, ladoEntre(centroDe(jefe), centroDe(estado.carro)) ?? OPUESTO[estado.carro.mira]);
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
export function aOtraAltura({ pistas }: Laberinto, { actual, ejePuente }: Pick<SoloLectura<EstadoSim>, 'actual' | 'ejePuente'>, jefe: SoloLectura<Jefe>): boolean {
  return ejePuente !== null && pistas[actual]!.tablero !== undefined && pistaDelJefe(jefe) === actual && ejeDe(jefe.mira) !== ejePuente;
}

export function limpiarJefes(estado: EstadoSim): void {
  if (estado.jefes.some((j) => !j.vivo)) estado.jefes = estado.jefes.filter((j) => j.vivo);
}
