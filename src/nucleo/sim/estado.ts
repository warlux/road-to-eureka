// Tipos de la simulación (plan, 4.1 y 4.3). El estado son datos planos: se puede pasar por
// `JSON.stringify` y los tiempos son números de paso. Las pistas se citan por su índice en `nivel.pistas`.
import { VIDAS_INICIALES } from '../constantes.ts';
import type { Caja, Circulo } from '../geometria.ts';
import type { Arma, Arreglo, ItemContable, ItemId } from '../items.ts';
import type { Lado, Tablero } from '../pistas.ts';
import { VEHICULO_V1, type Vehiculo } from '../vehiculos.ts';
import type { Laberinto } from './laberinto.ts';

export interface Entrada {
  readonly dx: -1 | 0 | 1;
  readonly dy: -1 | 0 | 1;
  /** Última dirección pulsada que siga pulsada (5.7). Con `null` se conserva la mira anterior. */
  readonly mira: Lado | null;
  /** `true` solo en el paso en que se pulsa la tecla. */
  readonly usarItem: boolean;
  /** `true` solo en el paso en que se pulsa la tecla. */
  readonly siguienteItem: boolean;
  /** Casilla que se elige directamente, en el paso en que se pulsa su tecla. */
  readonly elegir: ItemContable | null;
}

export interface Jugador {
  vehiculo: Vehiculo;
  vidas: number;
  energia: number;
  /** Las piezas que le quedan, hasta `vehiculo.corazaMax`. */
  coraza: number;
  dinero: number;
  bolsa: Record<ItemContable, number>;
}

/** Jugador al empezar una partida nueva (6.1), con `extra` en la bolsa. De llantas, como mucho las del vehículo. */
export function jugadorInicial({ llanta = Infinity, ...extra }: Partial<Jugador['bolsa']> = {}, vehiculo = VEHICULO_V1): Jugador {
  return {
    vehiculo,
    vidas: VIDAS_INICIALES,
    energia: vehiculo.energiaMax,
    coraza: vehiculo.corazaMax,
    dinero: 0,
    bolsa: { salto: 0, escudo: 0, sierra: 0, tnt: 0, llanta: Math.min(llanta, vehiculo.llantas), llaveN: 0, llaveFantasma: 0, ...extra },
  };
}

export interface Carro extends Caja {
  /** Posición al empezar el paso, para dibujar interpolando (4.2). */
  previa: { x: number; y: number };
  mira: Lado;
}

export interface Puerta {
  pista: number;
  lado: Lado;
}

export interface Vuelo {
  /** `rampa`: lanza sola. `rampaConSalto`: gastando un salto en ella. `salto`: en cualquier otro sitio. */
  tipo: 'rampa' | 'rampaConSalto' | 'salto';
  /** Hacia dónde vuela. */
  lado: Lado;
  desde: { x: number; y: number };
  hasta: { x: number; y: number };
  /** Paso en el que despegó. */
  inicio: number;
  /** En pasos: aterriza en el paso `inicio + duracion`. */
  duracion: number;
}

/** Lo que explota en su sitio, en un círculo. Daña desde el paso `explotaEn` hasta el anterior a `acabaEn`. */
export interface Carga extends Circulo {
  tipo: 'tnt' | 'mortero';
  puestoEn: number;
  explotaEn: number;
  acabaEn: number;
  /** Ya ha dañado al jugador: no lo hará más. */
  haDaniado: boolean;
  /** Jefes a los que ya ha quitado vida, por su `casa`. */
  jefesHeridos: number[];
  /** Como en `Disparo`. */
  apagadoEn: number | null;
  /** Los que dejan de estarlo se quitan al final del paso (4.3). */
  vivo: boolean;
}

/** Lo que vuela en línea recta. */
export interface Disparo extends Caja {
  tipo: 'laser' | 'bolaFuego';
  /** Posición al empezar el paso, para dibujar interpolando. */
  previa: { x: number; y: number };
  /** Px por paso. */
  vx: number;
  vy: number;
  haDaniado: boolean;
  /** Paso en el que cayó el último jefe: desde entonces no daña, y se deshace (5.14). `null` si sigue activo. */
  apagadoEn: number | null;
  vivo: boolean;
}

export type Proyectil = Carga | Disparo;

/** Va siempre por la línea que une los centros de las pistas. */
export interface Jefe extends Caja {
  /** Pista en la que apareció. Lo distingue de los demás, y su bloque es la arena, de la que no sale. */
  casa: number;
  /** Solo `despierto` se mueve, ataca, golpea y se le puede herir. `entrando`: empieza el modo jefe. */
  modo: 'dormido' | 'entrando' | 'despierto';
  /** Paso en el que termina de entrar. */
  despiertaEn: number;
  /** Ya ha hecho su presentación entera. */
  presentado: boolean;
  vida: number;
  /** Posición al empezar el paso, para dibujar interpolando. */
  previa: { x: number; y: number };
  mira: Lado;
  /** Último centro de pista por el que ha pasado. */
  pista: number;
  /** Hacia cuál va. `null` si está parado en el centro. */
  destino: number | null;
  /** Px recorridos entre las dos. */
  avance: number;
  /** Primer paso en el que termina de darse la vuelta. Hasta entonces ni avanza ni dispara. */
  giraHasta: number;
  /** Primer paso en el que se recupera de una herida. */
  aturdidoHasta: number;
  /** Primer paso en el que se le puede volver a herir. */
  invulnerableHasta: number;
  /** Primer paso en el que tocarlo vuelve a golpear. */
  contactoDesde: number;
  /** Paso de cada próximo ataque. */
  laserEn: number;
  bolaFuegoEn: number;
  morteroEn: number;
  vivo: boolean;
}

/** Cuenta para que aparezca un arma en la arena. */
export interface Rearme {
  arma: Arma;
  desde: number;
  apareceEn: number;
}

/** Item que no está en el centro de una pista. */
export interface ItemSuelto extends Caja {
  item: ItemId;
}

/** Lo que puede dañar al jugador. */
export type Origen = ItemId | Proyectil['tipo'] | 'jefe';

/** Qué le ha pasado a un item que ya no actúa: se ha recogido o ha estallado, o lo ha roto la sierra. */
export type Gastado = 'usado' | 'destruido';

/** Un jefe que ha caído, y dónde: ahí quedan sus restos. `x`, `y`: como en `Jefe`. */
export interface Vencido {
  /** Pista en la que apareció. */
  readonly casa: number;
  readonly x: number;
  readonly y: number;
  readonly mira: Lado;
}

/** Cómo se dejó un nivel completado, para volver a él (etapa 2, 3.8). Las pistas, por su índice. */
export interface Antes {
  readonly gastados: Readonly<Record<number, Gastado>>;
  readonly descubiertos: readonly string[];
  readonly puentesRotos: readonly number[];
  readonly huecosVistos: readonly number[];
  readonly vencidos: readonly Vencido[];
}

/** Cómo ha terminado la partida. */
export type Fin = 'gameOver' | 'nivelCompleto';

/** Contadores que `robaObjetos` puede quitar. */
export type Ganable = ItemContable | 'dinero';

/** Por qué una llave no ha abierto nada (5.17). */
export type NoAbre = 'sinTunel' | 'fueraDeLaBoca' | 'tunelAbierto' | 'otraLlave';

export interface EstadoSim {
  /** Pasos dados desde el principio. */
  paso: number;
  /** `null` mientras se juega. Después, `paso` ya no cambia nada. */
  fin: Fin | null;
  /** Posición en la serie de azar. */
  azar: number;
  jugador: Jugador;
  /** Item que se usa al pulsar la tecla. Siempre es uno que se tiene; `null` si no se tiene ninguno (5.13). */
  seleccionado: ItemContable | null;
  /** Gastó el último del que llevaba elegido, y aún no ha elegido otro. */
  seQuedoSin: boolean;
  carro: Carro;
  /** Lados hacia los que se ha empujado en este paso sin avanzar nada (5.9). Vacío en vuelo, muerto o aturdido. */
  topes: Lado[];
  vuelo: Vuelo | null;
  /** Última pista en la que el carro ha entrado por completo. */
  actual: number;
  bloqueActivo: string;
  /** `entrando`: ha cruzado una flecha desde otro bloque y aún no ha llegado al centro. */
  fase: 'activo' | 'entrando';
  /** La única puerta cerrada: la que se dibuja y la que frena son esta misma. */
  puerta: Puerta | null;
  /** Compuertas cerradas ahora mismo. */
  compuertas: { pista: number; lado: Lado }[];
  /** Bloques, en el orden en que se descubrieron. */
  descubiertos: string[];
  /** Eje por el que circula en el puente actual. `null` fuera de un puente. */
  ejePuente: Tablero | null;
  puentesRotos: number[];
  /** Túneles ya abiertos, por su pista de entrada. */
  tunelesAbiertos: number[];
  /** Primer paso en el que el carro vuelve a obedecer tras un choque. */
  aturdidoHasta: number;
  /** Primer paso en el que los jefes y sus disparos vuelven a hacerle daño. */
  invencibleHasta: number;
  /** Hacia dónde lo empujó el último choque. */
  rebote: Lado | null;
  /** Primer paso de ese empujón. */
  reboteDesde: number;
  /** Primer paso en el que la sierra ya no está activa. */
  sierraHasta: number;
  /** Absorbe el próximo golpe. Ya está gastado: se descuenta al encenderlo. */
  escudoActivo: boolean;
  /** Primer paso en el que se vence. Solo cuenta con él encendido. */
  escudoHasta: number;
  /** Primer paso en el que se puede encender otro. */
  escudoListoEn: number;
  /**
   * Items que ya no actúan, por su pista. Los permanentes vuelven a actuar al activarse su bloque; hasta
   * entonces, los usados se siguen viendo y los que destruyó la sierra, no.
   */
  itemsGastados: Record<number, Gastado>;
  /** Pistas cuyos items ya no se rearman: estaban gastados al volver a un nivel completado. */
  fijos: number[];
  /** Ha tenido alguna vez la llave fantasma. Hasta entonces, nada de lo que ve el jugador la menciona (5.9). */
  conoceFantasma: boolean;
  /** Lo recogido en este nivel desde el último robo. */
  ganado: Record<Ganable, number>;
  /** Lo bueno que se ha recogido en este intento, para el final del nivel (5.18). Nada lo descuenta: ni gastarlo, ni un ladrón, ni morir. */
  hallados: Partial<Record<ItemId, number>>;
  /** Muerto: paso en el que termina la pausa. `null` si está vivo. */
  reapareceEn: number | null;
  /** Abismos y agua en los que ha caído: se dibujan aunque su bloque no se haya descubierto. */
  huecosVistos: number[];
  /** Pistas secretas en las que se ha entrado (5.11). Ni la muerte ni un ladrón las quitan. */
  secretos: number[];
  /** Pistas de las que se ha recogido su item secreto. */
  itemsSecretos: number[];
  proyectiles: Proyectil[];
  jefes: Jefe[];
  vencidos: Vencido[];
  sueltos: ItemSuelto[];
  /** `null` mientras quede alguna a mano, o fuera del modo jefe. */
  rearme: Rearme | null;
  /** Arma que ha aparecido en una pista en lugar de la que tuvo. */
  repuestos: Record<number, Arma>;
}

export type Evento =
  | { readonly tipo: 'bloqueDescubierto'; readonly bloque: string }
  | { readonly tipo: 'puertaCerrada'; readonly pista: number; readonly lado: Lado }
  | { readonly tipo: 'compuertaCerrada'; readonly pista: number; readonly lado: Lado }
  /** Todas a la vez. */
  | { readonly tipo: 'compuertasAbiertas' }
  | { readonly tipo: 'itemUsado'; readonly item: ItemContable }
  /** Ha querido usar un item y no tiene. */
  | { readonly tipo: 'usoVacio'; readonly item: ItemContable | null }
  /** Usa una llave donde no abre nada. No se gasta. */
  | { readonly tipo: 'llaveSinUso'; readonly por: NoAbre }
  /** Los clavos. `perdidas`: las llantas que se ha dejado de verdad. */
  | { readonly tipo: 'pinchazo'; readonly perdidas: number }
  /** Pasa sobre algo de lo que ya no le cabe más: lo deja donde está, por si luego le hace falta. `lleva`: los que tiene. */
  | { readonly tipo: 'noCabe'; readonly item: ItemContable | Arreglo; readonly lleva: number }
  /** Lo que el peaje ha cobrado de verdad. */
  | { readonly tipo: 'cobrado'; readonly dinero: number }
  /** Lo que el ladrón se ha llevado de verdad. */
  | { readonly tipo: 'robado'; readonly dinero: number; readonly items: Readonly<Partial<Record<ItemContable, number>>> }
  | { readonly tipo: 'despegue'; readonly vuelo: Vuelo['tipo'] }
  | { readonly tipo: 'aterrizaje' }
  | { readonly tipo: 'puenteRoto'; readonly pista: number }
  /** Cae del tablero roto al paso inferior. */
  | { readonly tipo: 'caidaPuente'; readonly pista: number }
  /** `pista`: la entrada, aunque se abra desde la salida. */
  | { readonly tipo: 'tunelAbierto'; readonly pista: number }
  /** `x`, `y`: su centro, en px de mundo. También al pisar un obstáculo, un peaje o unos clavos. */
  /** `cantidad`: lo que ha dado, si no es siempre lo mismo. */
  | { readonly tipo: 'itemRecogido'; readonly item: ItemId; readonly x: number; readonly y: number; readonly cantidad?: number }
  /** La sierra lo ha roto antes de que actuara. */
  | { readonly tipo: 'itemDestruido'; readonly item: ItemId; readonly x: number; readonly y: number }
  /** `x`, `y`: su casilla. */
  | { readonly tipo: 'secretoEncontrado'; readonly de: 'pista' | 'item'; readonly pista: number; readonly x: number; readonly y: number }
  /** Se enciende, o se vence sin que nada lo haya golpeado. */
  | { readonly tipo: 'escudo'; readonly encendido: boolean }
  /** Se ha querido encender otro, pero ya hay uno, o no han pasado los segundos de espera desde que se perdió. */
  | { readonly tipo: 'escudoBloqueado'; readonly por: 'encendido' | 'espera' }
  | { readonly tipo: 'escudoGastado'; readonly origen: Origen }
  /** `unidades`: las que ha recibido. De ellas, `coraza` se las ha llevado la coraza; si no hay ninguna, no está. */
  | { readonly tipo: 'golpe'; readonly origen: Origen; readonly unidades: number; readonly coraza?: number }
  /** El vehículo resiste ese golpe entero: no le hace nada. */
  | { readonly tipo: 'resistido'; readonly origen: Origen }
  /** `x`, `y` en los del combate: el centro, en px de mundo. */
  | { readonly tipo: 'disparo'; readonly arma: Disparo['tipo']; readonly x: number; readonly y: number }
  /** Una ráfaga va a caer alrededor de ese punto. */
  | { readonly tipo: 'morteroAviso'; readonly x: number; readonly y: number }
  | { readonly tipo: 'explosion'; readonly arma: Carga['tipo']; readonly x: number; readonly y: number }
  | { readonly tipo: 'jefeHerido'; readonly con: Arma; readonly casa: number; readonly vida: number; readonly x: number; readonly y: number }
  /** Deja su llave en ese sitio. */
  | { readonly tipo: 'jefeDerrotado'; readonly con: Arma; readonly casa: number; readonly x: number; readonly y: number }
  /** Al caer el último jefe quedaba algo suyo en el aire o ardiendo, y se apaga. */
  | { readonly tipo: 'proyectilesApagados' }
  /** Empieza o sigue el modo jefe. `primera`: con su presentación entera. */
  | { readonly tipo: 'jefeDespierta'; readonly casa: number; readonly primera: boolean; readonly x: number; readonly y: number }
  /** El carro se ha ido. `x`, `y`: de dónde desaparece para volver a su casilla. */
  | { readonly tipo: 'jefeDuerme'; readonly casa: number; readonly x: number; readonly y: number }
  /** Ataca más deprisa. `fase`: 1 o 2. */
  | { readonly tipo: 'jefeFase'; readonly casa: number; readonly fase: number; readonly x: number; readonly y: number }
  /** No queda ninguna arma: empieza la cuenta. */
  | { readonly tipo: 'rearme'; readonly arma: Arma }
  | { readonly tipo: 'armaAparece'; readonly arma: Arma; readonly pista: number; readonly x: number; readonly y: number }
  /** La sierra toca a un jefe invulnerable. */
  | { readonly tipo: 'sierraChispas'; readonly x: number; readonly y: number }
  | { readonly tipo: 'muerte' }
  | { readonly tipo: 'reaparicion' }
  | { readonly tipo: 'gameOver' }
  | { readonly tipo: 'nivelCompleto' };

/** Solo lectura en todos sus niveles: así ve el estado quien no es la simulación. */
export type SoloLectura<T> = { readonly [K in keyof T]: SoloLectura<T[K]> };

/** Lo que comparten las reglas de un paso. */
export interface Mundo {
  readonly laberinto: Laberinto;
  readonly estado: EstadoSim;
  /** Lo ocurrido en el paso en curso. */
  eventos: Evento[];
}

/** Da por terminada la partida. Si en un mismo paso hay dos finales, vale el primero. */
export function terminar({ estado, eventos }: Mundo, fin: Fin): void {
  if (estado.fin) return;
  estado.fin = fin;
  eventos.push({ tipo: fin });
}
