// TNT, mortero, láser y bola de fuego (plan, 6.1 y 6.3). Son datos en `estado.proyectiles`, con sus tiempos en pasos.
// Ningún muro los detiene, como en v1.
import {
  APAGAR_FRENO, APAGAR_MS, ATURDIDO_DISPARO_MS, BOLA_FUEGO_CAJA, BOLA_FUEGO_SALIDA, EXPLOSION_RADIO, LASER_CAJA, LASER_SALIDA, MORTERO_AVISO_MS, MORTERO_DISPERSION, MORTERO_EXPLOSION_MS,
  PASOS_POR_SEGUNDO, TNT_EXPLOSION_MS, TNT_MECHA_MS, VELOCIDAD_PROYECTIL, pasos,
} from '../constantes.ts';
import { siguienteAzar } from '../azar.ts';
import { intersecta, tocaCirculo, type Caja } from '../geometria.ts';
import { VECINO, type Lado } from '../pistas.ts';
import { detener } from './choque.ts';
import { esDeJefe, invencible, muerto, recibirDanio } from './danio.ts';
import type { Carga, Disparo, EstadoSim, Mundo, Proyectil, SoloLectura } from './estado.ts';

export interface Punto {
  readonly x: number;
  readonly y: number;
}

/** Unidades que quita cada proyectil al jugador. */
const DANIO = 1;

export const centroDe = ({ x, y, w, h }: SoloLectura<Caja>): Punto => ({ x: x + w / 2, y: y + h / 2 });
const centrada = ({ x, y }: Punto, w: number, h: number): Caja => ({ x: x - w / 2, y: y - h / 2, w, h });

export const esCarga = (p: SoloLectura<Proyectil>): p is SoloLectura<Carga> => p.tipo === 'tnt' || p.tipo === 'mortero';

/** La carga ya ha estallado y su círculo daña a quien lo toque. */
export const estallando = ({ explotaEn, acabaEn, apagadoEn }: SoloLectura<Carga>, paso: number): boolean => apagadoEn === null && paso >= explotaEn && paso < acabaEn;

/** Hay alguna TNT a punto de estallar. */
export const hayMecha = ({ proyectiles, paso }: Pick<SoloLectura<EstadoSim>, 'proyectiles' | 'paso'>): boolean =>
  proyectiles.some((p) => p.tipo === 'tnt' && p.apagadoEn === null && paso < p.explotaEn);

/** Deja una carga encendida bajo el carro. Siempre se gasta. */
export function ponerTnt({ estado }: Mundo): boolean {
  const { carro, paso } = estado;
  const explotaEn = paso + pasos(TNT_MECHA_MS);
  estado.proyectiles.push({
    tipo: 'tnt', ...centroDe(carro), radio: EXPLOSION_RADIO,
    puestoEn: paso, explotaEn, acabaEn: explotaEn + pasos(TNT_EXPLOSION_MS), haDaniado: false, jefesHeridos: [], apagadoEn: null, vivo: true,
  });
  return true;
}

/** Ráfaga de `cuantos` alrededor de donde está ahora el carro. Todos caen a la vez. */
export function dispararMortero({ estado, eventos }: Mundo, cuantos: number): void {
  const { carro, paso } = estado;
  const blanco = centroDe(carro);
  const explotaEn = paso + pasos(MORTERO_AVISO_MS);
  const desvio = (): number => (2 * siguienteAzar(estado) - 1) * MORTERO_DISPERSION;
  for (let i = 0; i < cuantos; i++) {
    estado.proyectiles.push({
      tipo: 'mortero', x: blanco.x + desvio(), y: blanco.y + desvio(), radio: EXPLOSION_RADIO, puestoEn: paso, explotaEn, acabaEn: explotaEn + pasos(MORTERO_EXPLOSION_MS), haDaniado: false, jefesHeridos: [], apagadoEn: null, vivo: true,
    });
  }
  eventos.push({ tipo: 'morteroAviso', ...blanco });
}

/** Rayo recto hacia `lado`, desde el morro de quien está en `desde`. */
export function dispararLaser(mundo: Mundo, desde: Punto, lado: Lado): void {
  const [dx, dy] = VECINO[lado];
  const { w: largo, h: ancho } = LASER_CAJA;
  lanzar(mundo, 'laser', desde, { x: dx, y: dy }, LASER_SALIDA, dx ? { w: largo, h: ancho } : { w: ancho, h: largo });
}

/** Sale hacia donde está ahora el carro, y no corrige. `lado`: hacia dónde, si está justo encima. */
export function dispararBolaFuego(mundo: Mundo, desde: Punto, lado: Lado): void {
  const blanco = centroDe(mundo.estado.carro);
  const [dx, dy] = [blanco.x - desde.x, blanco.y - desde.y];
  // Como en v1, la velocidad es la del eje por el que más avanza.
  const mayor = Math.max(Math.abs(dx), Math.abs(dy));
  const rumbo = mayor < 1 ? { x: VECINO[lado][0], y: VECINO[lado][1] } : { x: dx / mayor, y: dy / mayor };
  lanzar(mundo, 'bolaFuego', desde, rumbo, BOLA_FUEGO_SALIDA, BOLA_FUEGO_CAJA);
}

function lanzar({ estado, eventos }: Mundo, tipo: Disparo['tipo'], desde: Punto, rumbo: Punto, salida: number, { w, h }: { w: number; h: number }): void {
  const centro = { x: desde.x + rumbo.x * salida, y: desde.y + rumbo.y * salida };
  const caja = centrada(centro, w, h);
  const v = VELOCIDAD_PROYECTIL / PASOS_POR_SEGUNDO;
  estado.proyectiles.push({ tipo, ...caja, previa: { x: caja.x, y: caja.y }, vx: rumbo.x * v, vy: rumbo.y * v, haDaniado: false, apagadoEn: null, vivo: true });
  eventos.push({ tipo: 'disparo', arma: tipo, ...centro });
}

/** Nada de lo que hay en el aire, encendido o ardiendo vuelve a hacer daño: se deshace donde está. También la TNT del jugador. */
export function apagarProyectiles({ estado, eventos }: Mundo): void {
  const vivos = estado.proyectiles.filter((p) => p.vivo && p.apagadoEn === null);
  for (const p of vivos) p.apagadoEn = estado.paso;
  if (vivos.length) eventos.push({ tipo: 'proyectilesApagados' });
}

/** Mueve los disparos y hace estallar o apaga las cargas. Los que terminan se quitan al final del paso (`limpiarProyectiles`). */
export function avanzarProyectiles({ laberinto, estado, eventos }: Mundo): void {
  for (const p of estado.proyectiles) {
    if (p.apagadoEn !== null && estado.paso - p.apagadoEn >= pasos(APAGAR_MS)) p.vivo = false;
    if (esCarga(p)) {
      if (p.apagadoEn !== null) continue;
      if (estado.paso === p.explotaEn) eventos.push({ tipo: 'explosion', arma: p.tipo, x: p.x, y: p.y });
      if (estado.paso >= p.acabaEn) p.vivo = false;
      continue;
    }
    if (p.apagadoEn !== null) {
      p.vx *= APAGAR_FRENO;
      p.vy *= APAGAR_FRENO;
    }
    p.previa = { x: p.x, y: p.y };
    p.x += p.vx;
    p.y += p.vy;
    if (!intersecta(laberinto.zona, p)) p.vivo = false;
  }
}

/** Cada uno daña al jugador una sola vez. Los de un jefe lo detienen un instante y, mientras sea invencible, lo atraviesan. En vuelo pasan por debajo, y aún pueden darle al aterrizar. */
export function daniarJugador(mundo: Mundo): void {
  const { estado } = mundo;
  for (const p of estado.proyectiles) {
    if (estado.vuelo || muerto(estado)) return;
    if (esDeJefe(p.tipo) && invencible(estado)) continue;
    if (!p.vivo || p.apagadoEn !== null || p.haDaniado || !(esCarga(p) ? estallando(p, estado.paso) && tocaCirculo(p, estado.carro) : intersecta(p, estado.carro))) continue;
    p.haDaniado = true;
    const protegido = estado.escudoActivo;
    recibirDanio(mundo, DANIO, p.tipo);
    if (!protegido && esDeJefe(p.tipo)) detener(estado, ATURDIDO_DISPARO_MS);
  }
}

export function limpiarProyectiles(estado: EstadoSim): void {
  if (estado.proyectiles.some((p) => !p.vivo)) estado.proyectiles = estado.proyectiles.filter((p) => p.vivo);
}
