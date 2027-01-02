// Avance de la partida paso a paso (plan, 4.1 y 5.2). Las reglas están en los otros archivos de esta carpeta.
import { CARRO, FRENO_SIN_LLANTAS, PASOS_POR_SEGUNDO, TRAMO_MAX, VELOCIDAD_MINIMA } from '../constantes.ts';
import { moverEje, type Caja } from '../geometria.ts';
import type { Nivel } from '../nivel.ts';
import { aturdido, rebotando, rebotar } from './choque.ts';
import { avanzarMuerte, llantasQueFaltan, morir, muerto, vencerEscudo } from './danio.ts';
import type { Antes, Entrada, EstadoSim, Evento, Jugador, Mundo, SoloLectura } from './estado.ts';
import { moverCompuertas } from './compuertas.ts';
import { rearmar } from './rearme.ts';
import { actualizarModo, avanzarJefes, chocarConJefes, crearJefes, herirJefes, limpiarJefes, llaveDe, volverACasa } from './jefe.ts';
import { actualizarPista, caerDelTablero, crearLaberinto, murosCerca, posicionInicial, type Laberinto } from './laberinto.ts';
import { avanzarProyectiles, daniarJugador, limpiarProyectiles } from './proyectiles.ts';
import { elegirItem, golpearFrente, recogerSueltos, revisarEleccion, siguienteItem, tocarCentro, usarItem } from './recoger.ts';
import { avanzarVuelo, lanzarDesdeRampa } from './vuelo.ts';

export type { Entrada, EstadoSim, Evento, Jugador } from './estado.ts';

/** Un avance menor, en px, es solo error de redondeo. */
const SIN_AVANCE = 1e-3;

/** Único punto que decide la velocidad del carro, en px/s (4.4). Cada llanta que falta lo frena, y menos cuantas más lleve (6.2). */
export function velocidadCarro({ jugador }: Pick<SoloLectura<EstadoSim>, 'jugador'>): number {
  const { velocidad, llantas } = jugador.vehiculo;
  const pinchado = velocidad * (1 - (FRENO_SIN_LLANTAS * llantasQueFaltan(jugador)) / llantas);
  return Math.max(pinchado, Math.min(velocidad, VELOCIDAD_MINIMA));
}

export class Simulacion {
  /** Quien la usa lo lee, nunca lo escribe. Es siempre el mismo objeto y cambia con cada paso. */
  readonly estado: SoloLectura<EstadoSim>;
  readonly #mundo: Mundo;
  /** En el paso siguiente muere. */
  #rendicion = false;

  /** `jugador` no se modifica: sus valores al terminar están en `estado.jugador`. `antes`: cómo se dejó, si se vuelve a un nivel completado. */
  constructor(nivel: Nivel, jugador: Jugador, semilla: number, antes: Antes | null = null) {
    const laberinto = crearLaberinto(nivel);
    const estado = estadoInicial(laberinto, jugador, semilla, antes);
    this.#mundo = { laberinto, estado, eventos: [] };
    this.estado = estado;
  }

  /** Quien juega da la vida por perdida: muere ahí mismo, aunque vaya volando, y con la última es un GAME OVER (etapa 2, 3.7). */
  rendirse(): void {
    const { estado } = this.#mundo;
    if (estado.fin || muerto(estado)) return;
    estado.vuelo = null;
    this.#rendicion = true;
  }

  /** Avanza 1/60 s y devuelve lo que ha ocurrido. Con la partida terminada no hace nada. */
  paso(entrada: Entrada): Evento[] {
    const mundo = this.#mundo;
    const { estado } = mundo;
    mundo.eventos = [];
    if (estado.fin) return mundo.eventos;
    estado.topes = [];

    const { carro } = estado;
    estado.paso++;
    carro.previa = { x: carro.x, y: carro.y };
    if (this.#rendicion) morir(mundo);
    this.#rendicion = false;
    vencerEscudo(mundo);
    const estabaMuerto = muerto(estado);
    if (!avanzarMuerte(mundo, entrada)) {
      // También en el aire: ahí se puede elegir, pero no usar.
      if (entrada.siguienteItem) siguienteItem(estado);
      if (entrada.elegir) elegirItem(estado, entrada.elegir);
      if (!avanzarVuelo(mundo)) this.#porTierra(entrada);
    }
    // Para que reaparecer sea justo, nada de lo que había en el aire sigue ahí y los jefes empiezan de nuevo (6.3).
    if (estabaMuerto && !muerto(estado)) {
      estado.proyectiles = [];
      volverACasa(mundo);
    }
    if (!estado.fin) combatir(mundo);
    revisarEleccion(estado);
    if (estado.fin || muerto(estado) || aturdido(estado)) estado.topes = [];
    return mundo.eventos;
  }

  /** Puntos 2 a 6 de 5.2. Si el carro despega a mitad, el resto queda para cuando aterrice. */
  #porTierra(entrada: Entrada): void {
    const mundo = this.#mundo;
    const { estado } = mundo;
    if (aturdido(estado)) rebotar(mundo);
    else {
      if (entrada.mira) estado.carro.mira = entrada.mira;
      if (entrada.usarItem) usarItem(mundo);
      if (estado.vuelo) return;
      if (rebotando(estado)) rebotar(mundo);
      else conducir(mundo, entrada);
      if (estado.vuelo) return;
    }
    golpearFrente(mundo);
    tocarCentro(mundo);
    recogerSueltos(mundo);
  }
}

/** Puntos 7 y 8 de 5.2. También con el carro en vuelo o muerto: el resto del mundo sigue. */
function combatir(mundo: Mundo): void {
  actualizarModo(mundo);
  avanzarJefes(mundo);
  avanzarProyectiles(mundo);
  herirJefes(mundo);
  daniarJugador(mundo);
  chocarConJefes(mundo);
  limpiarProyectiles(mundo.estado);
  limpiarJefes(mundo.estado);
  rearmar(mundo);
  moverCompuertas(mundo);
}

function estadoInicial(laberinto: Laberinto, jugador: Jugador, semilla: number, antes: Antes | null): EstadoSim {
  const { x, y } = posicionInicial(laberinto);
  const { bloque } = laberinto.pistas[laberinto.inicio]!;
  const estado: EstadoSim = {
    paso: 0,
    fin: null,
    azar: semilla,
    jugador: { ...jugador, vehiculo: { ...jugador.vehiculo }, bolsa: { ...jugador.bolsa } },
    seleccionado: null,
    seQuedoSin: false,
    carro: { x, y, w: CARRO, h: CARRO, previa: { x, y }, mira: 'N' },
    topes: [],
    vuelo: null,
    actual: laberinto.inicio,
    bloqueActivo: bloque,
    fase: 'activo',
    puerta: null,
    compuertas: [],
    descubiertos: [...new Set([bloque, ...(antes?.descubiertos ?? [])])],
    ejePuente: null,
    puentesRotos: [...(antes?.puentesRotos ?? [])],
    tunelesAbiertos: [],
    aturdidoHasta: 0,
    invencibleHasta: 0,
    rebote: null,
    reboteDesde: 0,
    sierraHasta: 0,
    escudoActivo: false,
    escudoHasta: 0,
    escudoListoEn: 0,
    itemsGastados: { ...antes?.gastados },
    fijos: Object.keys(antes?.gastados ?? {}).map(Number),
    conoceFantasma: jugador.bolsa.llaveFantasma > 0,
    ganado: { dinero: 0, salto: 0, escudo: 0, sierra: 0, tnt: 0, llanta: 0, llaveN: 0, llaveFantasma: 0 },
    hallados: {},
    reapareceEn: null,
    huecosVistos: [...(antes?.huecosVistos ?? [])],
    secretos: [],
    itemsSecretos: [],
    proyectiles: [],
    jefes: crearJefes(laberinto.pistas, antes?.vencidos),
    vencidos: [...(antes?.vencidos ?? [])],
    sueltos: (antes?.vencidos ?? []).map(llaveDe),
    rearme: null,
    repuestos: {},
  };
  revisarEleccion(estado);
  return estado;
}

/** Mueve el carro y aplica las reglas de la pista en la que queda. */
function conducir(mundo: Mundo, { dx, dy }: Entrada): void {
  const { laberinto, estado } = mundo;
  const { carro } = estado;
  const avance = velocidadCarro(estado) / PASOS_POR_SEGUNDO;
  // A mucha velocidad, un solo avance se saltaría el cruce o el centro de una pista.
  const tramos = Math.max(1, Math.ceil(avance / TRAMO_MAX));
  const d = avance / tramos;
  const avanzado = { x: 0, y: 0 };
  for (let i = 0; i < tramos; i++) {
    const zona: Caja = { x: carro.x - d, y: carro.y - d, w: CARRO + 2 * d, h: CARRO + 2 * d };
    const muros = murosCerca(laberinto, estado, zona);
    avanzado.x += Math.abs(moverEje(carro, 'x', dx * d, muros));
    avanzado.y += Math.abs(moverEje(carro, 'y', dy * d, muros));
    actualizarPista(mundo);
    lanzarDesdeRampa(mundo);
    if (estado.vuelo || caerDelTablero(mundo)) return;
  }
  // Llegar a la pared aún es avanzar: el tope empieza cuando ya no se mueve nada.
  if (dx && avanzado.x < SIN_AVANCE) estado.topes.push(dx > 0 ? 'E' : 'O');
  if (dy && avanzado.y < SIN_AVANCE) estado.topes.push(dy > 0 ? 'S' : 'N');
}
