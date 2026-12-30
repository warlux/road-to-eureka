// En modo jefe nunca faltan armas (plan, 5.14): cuando no queda ninguna, al cabo de una cuenta aparece otra en la arena.
import { siguienteAzar } from '../azar.ts';
import { PISTA, REARME_MS, pasos } from '../constantes.ts';
import { esArma } from '../items.ts';
import { muerto } from './danio.ts';
import type { EstadoSim, Mundo } from './estado.ts';
import { enSuArena } from './jefe.ts';
import { itemEn, pistaBajo, type Laberinto } from './laberinto.ts';
import { sierraActiva } from './recoger.ts';

/** Pistas de la arena que en el nivel tienen un arma: las únicas donde puede aparecer otra. */
const sitios = ({ pistas }: Laberinto, bloque: string): number[] => pistas.flatMap((p, i) => (p.bloque === bloque && esArma(p.item) ? [i] : []));

/** Queda con qué herir al jefe: por coger, en la bolsa, o encendida. */
export function hayArmas(laberinto: Laberinto, estado: EstadoSim): boolean {
  const { bolsa } = estado.jugador;
  if (bolsa.tnt > 0 || bolsa.sierra > 0 || sierraActiva(estado) || estado.proyectiles.some((p) => p.tipo === 'tnt')) return true;
  return sitios(laberinto, estado.bloqueActivo).some((i) => !estado.itemsGastados[i] && esArma(itemEn(laberinto, estado, i)));
}

/** Empieza, cancela o termina la cuenta. Qué arma será se decide al empezar, para poder enseñarla. */
export function rearmar(mundo: Mundo): void {
  const { laberinto, estado, eventos } = mundo;
  const enModo = !muerto(estado) && estado.jefes.some((j) => j.modo !== 'dormido' && enSuArena(laberinto, estado, j));
  const donde = enModo ? sitios(laberinto, estado.bloqueActivo) : [];
  if (!donde.length || hayArmas(laberinto, estado)) {
    estado.rearme = null;
    return;
  }
  const { paso } = estado;
  if (!estado.rearme) {
    const arma = siguienteAzar(estado) < 0.5 ? 'tnt' : 'sierra';
    estado.rearme = { arma, desde: paso, apareceEn: paso + pasos(REARME_MS) };
    eventos.push({ tipo: 'rearme', arma });
    return;
  }
  // Nunca bajo el carro: si no hay otro sitio, espera a que se aparte.
  const libres = donde.filter((i) => i !== estado.actual && i !== pistaBajo(laberinto, estado.carro));
  if (paso < estado.rearme.apareceEn || !libres.length) return;
  const { arma } = estado.rearme;
  const pista = libres[Math.floor(siguienteAzar(estado) * libres.length)]!;
  estado.repuestos[pista] = arma;
  delete estado.itemsGastados[pista];
  estado.rearme = null;
  const { x, y } = laberinto.pistas[pista]!;
  eventos.push({ tipo: 'armaAparece', arma, pista, x: (x + 0.5) * PISTA, y: (y + 0.5) * PISTA });
}
