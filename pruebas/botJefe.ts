// Un bot que pelea con el jefe solo con las teclas: recoge TNT, la deja en el camino del jefe, espera al otro lado, coge la
// llave y sale por EUREKA. Esquiva como un jugador atento: solo lo que cabe en la vista (5.10), y mirando medio segundo por delante.
import { intersecta, moverEje, tocaCirculo, type Circulo } from '../src/nucleo/geometria.ts';
import type { ItemContable, ItemId } from '../src/nucleo/items.ts';
import { esHueco, LADOS, OPUESTO, VECINO, type Lado } from '../src/nucleo/pistas.ts';
import { muerto } from '../src/nucleo/sim/danio.ts';
import type { Carga, Entrada, Mundo, Proyectil, SoloLectura } from '../src/nucleo/sim/estado.ts';
import { invulnerable, pistaDelJefe } from '../src/nucleo/sim/jefe.ts';
import { estaLleno, sierraActiva } from '../src/nucleo/sim/recoger.ts';
import { itemEn, murosCerca, salidaCerrada, type Laberinto } from '../src/nucleo/sim/laberinto.ts';
import { esCarga, estallando } from '../src/nucleo/sim/proyectiles.ts';
import { hacia, type Conductor } from './conductor.ts';

const enCirculo = <T extends object>(p: T): p is Extract<T, Readonly<Circulo>> => 'radio' in p;

/** Pasos que mira por delante al esquivar. */
const HORIZONTE = 30;
/** Pasos que espera el mejor momento para dejar una TNT. */
const PACIENCIA = 1200;

export interface OpcionesBot {
  /** Recoge escudos y los lleva encendidos. */
  readonly escudos?: boolean;
  /** Mira lo que le viene encima. */
  readonly esquiva?: boolean;
  /** Pasos que tarda en darse cuenta de algo nuevo. Una persona, unos 18 (300 ms). */
  readonly reaccion?: number;
  /** Se detiene al derrotar a todos, sin ir a por la llave. */
  readonly soloPelea?: boolean;
  readonly limite?: number;
}

export class BotJefe {
  readonly #c: Conductor;
  readonly #conEscudos: boolean;
  readonly #esquiva: boolean;
  readonly #reaccion: number;
  /** Paso en que vio cada proyectil por primera vez. */
  readonly #visto = new WeakMap<object, number>();
  /** Dónde espera, dando vueltas entre dos pistas para que no le acierte el mortero. */
  #vaiven: number | null = null;
  readonly #conocidas = new Map<number, readonly number[]>();
  /** De qué dependen las vecinas recordadas. */
  #firma = '';
  /** Paso desde el que lleva una TNT esperando su momento. */
  #espera: number | null = null;
  /** Va a por el jefe: no lo esquiva. */
  #embiste = false;

  constructor(c: Conductor, { escudos = true, esquiva = true, reaccion = 0 }: OpcionesBot = {}) {
    this.#c = c;
    this.#esquiva = esquiva;
    this.#reaccion = reaccion;
    this.#conEscudos = escudos;
  }

  /** Un paso de juego. */
  paso(): void {
    const c = this.#c;
    const { estado } = c;
    if (muerto(estado)) return void c.paso({ usarItem: true });
    if (estado.vuelo) return void c.paso();
    if (this.#conEscudos && !estado.escudoActivo && estado.paso >= estado.escudoListoEn && estado.jugador.bolsa.escudo > 0) return this.#usar('escudo');
    if (!estado.jefes.length) return this.#salir();

    const jefe = estado.jefes[0]!;
    if (jefe.modo === 'dormido') {
      this.#vaiven = null;
      return this.#ir(jefe.casa, null);
    }
    const suya = pistaDelJefe(jefe);
    const desdeJefe = this.#distancias(suya);
    const lejos = desdeJefe.get(estado.actual) ?? 99;
    const tnt = estado.proyectiles.find((p): p is Carga => esCarga(p) && p.tipo === 'tnt');
    if (tnt) {
      this.#espera = null;
      return this.#esperarTras(tnt, suya, desdeJefe);
    }
    if (estado.jugador.bolsa.tnt > 0 && !invulnerable(jefe, estado.paso + 180)) {
      this.#espera ??= estado.paso;
      // El jefe recorre 100 px en 64 pasos: a 4 pistas, llega con la TNT ya estallando. Pero dando vueltas los dos al mismo ritmo puede
      // no estar nunca a 4: pasado un rato, se conforma.
      const harto = lejos > 1 && estado.paso - this.#espera > PACIENCIA;
      if ((lejos === 4 || harto) && this.#centrado()) return this.#usar('tnt');
      if (harto) return this.#alCentro();
      return lejos < 4 ? this.#huir(suya, desdeJefe) : this.#pasear(suya);
    }
    const { sierra } = estado.jugador.bolsa;
    if (sierraActiva(estado) || (sierra > 0 && !invulnerable(jefe, estado.paso + 20))) return this.#embestir(suya);
    const pista = this.#masCercana(['tnt', 'sierra', ...(this.#conEscudos ? ['escudo' as const] : [])], suya);
    if (pista !== null) return this.#ir(pista, suya);
    this.#huir(suya, desdeJefe);
  }

  /** Va de frente hacia el jefe y enciende la sierra al tenerlo cerca y delante. */
  #embestir(suya: number): void {
    const { estado } = this.#c;
    const [jefe, { carro }] = [estado.jefes[0]!, estado];
    const [dx, dy] = [jefe.x + 10 - carro.x, jefe.y + 10 - carro.y];
    const lado: Lado = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'E' : 'O') : dy > 0 ? 'S' : 'N';
    const alineado = Math.min(Math.abs(dx), Math.abs(dy)) < 12;
    this.#embiste = true;
    if (alineado && Math.max(Math.abs(dx), Math.abs(dy)) < 110) {
      if (!sierraActiva(estado)) {
        if (estado.seleccionado !== 'sierra') this.#c.paso({ elegir: 'sierra' });
        else this.#c.paso({ mira: lado, usarItem: true });
      } else this.#c.paso(hacia(lado));
    } else this.#ir(suya, null);
    this.#embiste = false;
  }

  /** Coge la llave, abre el túnel y llega a la meta. */
  #salir(): void {
    const c = this.#c;
    const { estado, laberinto } = c;
    const llave = estado.sueltos[0];
    if (llave) {
      const i = laberinto.en(Math.floor((llave.x + 20) / 100), Math.floor((llave.y + 20) / 100))!;
      if (estado.actual !== i) return this.#ir(i, null);
      return this.#hacia({ x: llave.x + 10, y: llave.y + 10 });
    }
    const entrada = laberinto.pistas.findIndex((p) => p.item === 'tunelMeta');
    if (estado.actual !== entrada && !estado.tunelesAbiertos.includes(entrada)) return this.#ir(entrada, null);
    if (!estado.tunelesAbiertos.includes(entrada)) return this.#centrado() ? this.#usar('llaveN') : this.#alCentro();
    this.#ir(laberinto.pistas.findIndex((p) => p.item === 'pasarNivel'), null);
  }

  /** Al otro lado de la TNT: donde el camino más corto del jefe pasa por encima de ella. */
  #esperarTras(tnt: Carga, jefe: number, desdeJefe: ReadonlyMap<number, number>): void {
    const { laberinto } = this.#c;
    const i = laberinto.en(Math.floor(tnt.x / 100), Math.floor(tnt.y / 100))!;
    const desdeTnt = this.#distancias(i);
    const buenas = [...desdeTnt].filter(([j, d]) => d >= 2 && d <= 3 && desdeJefe.get(j) === (desdeJefe.get(i) ?? 0) + d).map(([j]) => j);
    const { actual } = this.#c.estado;
    if (!buenas.length) return this.#huir(jefe, desdeJefe);
    if (buenas.includes(actual)) return this.#pasear(jefe, buenas);
    this.#vaiven = null;
    const desde = this.#distancias(actual, jefe);
    const mejor = buenas.filter((j) => desde.has(j)).sort((a, b) => desde.get(a)! - desde.get(b)!)[0];
    if (mejor === undefined) return this.#huir(jefe, desdeJefe);
    this.#ir(mejor, jefe);
  }

  /** Va y viene entre la pista en la que está y una vecina, sin acercarse al jefe. */
  #pasear(jefe: number, permitidas?: readonly number[]): void {
    const { actual } = this.#c.estado;
    if (this.#vaiven === null || this.#vaiven === actual) {
      const vecinas = this.#vecinas(actual).filter((j) => j !== jefe && (!permitidas || permitidas.includes(j)));
      const desdeJefe = this.#distancias(jefe);
      vecinas.sort((a, b) => desdeJefe.get(b)! - desdeJefe.get(a)!);
      this.#vaiven = vecinas[0] ?? null;
    }
    if (this.#vaiven === null) return this.#mover({});
    if (!this.#vecinas(actual).includes(this.#vaiven)) {
      this.#vaiven = null;
      return this.#alCentro();
    }
    this.#ir(this.#vaiven, jefe);
  }

  /** Hacia la pista a la que llega antes que el jefe y que más lejos le queda. */
  #huir(jefe: number, desdeJefe: ReadonlyMap<number, number>): void {
    const mias = this.#distancias(this.#c.estado.actual, jefe);
    const [mejor] = [...mias].filter(([j, d]) => d < (desdeJefe.get(j) ?? 99) * 1.6).sort(([a, da], [b, db]) => (desdeJefe.get(b) ?? 0) - (desdeJefe.get(a) ?? 0) || da - db);
    this.#vaiven = null;
    if (!mejor || mejor[0] === this.#c.estado.actual) return this.#pasear(jefe);
    this.#ir(mejor[0], jefe);
  }

  #masCercana(items: readonly ItemId[], jefe: number): number | null {
    const { laberinto, estado } = this.#c;
    const { itemsGastados, actual } = estado;
    // En el orden en que se dan: primero la TNT. Lo que no cabe no se va a buscar.
    for (const item of items) {
      if (estaLleno(estado.jugador, item)) continue;
      for (const [i] of this.#distancias(actual, jefe)) if (itemEn(laberinto, estado, i) === item && !itemsGastados[i]) return i;
    }
    return null;
  }

  /** Se recuerdan: solo cambian al abrir un túnel, al cerrarse una puerta o al empezar y acabar la pelea, en la que no sale de la arena. */
  #vecinas(i: number): readonly number[] {
    const { laberinto, mundo } = this.#c;
    const { tunelesAbiertos, puerta, jefes } = mundo.estado;
    const arena = jefes[0] && jefes[0].modo !== 'dormido' ? laberinto.pistas[jefes[0].casa]!.bloque : '';
    const firma = `${tunelesAbiertos.length},${puerta?.pista},${arena}`;
    if (firma !== this.#firma) this.#conocidas.clear();
    this.#firma = firma;
    let vecinas = this.#conocidas.get(i);
    if (!vecinas) this.#conocidas.set(i, (vecinas = this.#calcularVecinas(laberinto, mundo, i, arena)));
    return vecinas;
  }

  #calcularVecinas(laberinto: Laberinto, mundo: Mundo, i: number, arena: string): number[] {
    const { x, y } = laberinto.pistas[i]!;
    const { puerta } = mundo.estado;
    return LADOS.flatMap((lado) => {
      const j = laberinto.en(x + VECINO[lado][0], y + VECINO[lado][1]);
      const q = laberinto.pistas[j ?? -1];
      const cerrada = (puerta?.pista === i && puerta.lado === lado) || (puerta?.pista === j && puerta?.lado === OPUESTO[lado]);
      return j === undefined || !q || cerrada || (arena && q.bloque !== arena) || esHueco(q) || salidaCerrada(mundo, i, lado) || !q.brazos.includes(OPUESTO[lado]) ? [] : [j];
    });
  }

  /** Pistas hasta cada una, en orden de cercanía, sin pasar por `evitar`. */
  #distancias(desde: number, evitar: number | null = null): Map<number, number> {
    const d = new Map([[desde, 0]]);
    for (const [i, n] of d) for (const j of this.#vecinas(i)) if (!d.has(j) && j !== evitar) d.set(j, n + 1);
    return d;
  }

  #ir(destino: number, evitar: number | null): void {
    const { actual } = this.#c.estado;
    if (destino === actual) return this.#alCentro();
    let desde = this.#distancias(destino, evitar);
    if (!desde.has(actual)) desde = this.#distancias(destino);
    const siguiente = [...this.#vecinas(actual)].sort((a, b) => (desde.get(a) ?? 99) - (desde.get(b) ?? 99))[0]!;
    const [a, b] = [this.#c.laberinto.pistas[actual]!, this.#c.laberinto.pistas[siguiente]!];
    const lado: Lado = b.x > a.x ? 'E' : b.x < a.x ? 'O' : b.y > a.y ? 'S' : 'N';
    const { x, y } = this.#c.local(a.x, a.y);
    const desvio = VECINO[lado][0] ? y : x;
    const [antes, despues] = VECINO[lado][0] ? ['S', 'N'] : ['E', 'O'];
    this.#mover(hacia(lado + (desvio < 32 ? antes : desvio > 48 ? despues : '')));
  }

  /** Va hacia donde quiere, salvo que ahí le vaya a dar algo: entonces, por donde más tarde en darle. */
  #mover(deseo: Partial<Entrada>): void {
    if (!this.#esquiva) return void this.#c.paso(deseo);
    let mejor = { entrada: deseo, aguanta: this.#aguanta(deseo) };
    for (const entrada of [{}, ...LADOS.map(hacia)]) {
      if (mejor.aguanta === HORIZONTE) break;
      const aguanta = this.#aguanta(entrada);
      if (aguanta > mejor.aguanta) mejor = { entrada, aguanta };
    }
    this.#c.paso(mejor.entrada);
  }

  /** Pasos que tardaría en darle algo si mantuviera esas teclas. */
  #aguanta({ dx = 0, dy = 0 }: Partial<Entrada>): number {
    const { estado, laberinto } = this.#c;
    const carro = { ...estado.carro };
    const v = estado.jugador.vehiculo.velocidad / 60;
    const vista = { x: carro.x + 10 - 275, y: carro.y + 10 - 250, w: 550, h: 500 };
    const advertido = (p: SoloLectura<Proyectil>): boolean => {
      if (!(enCirculo(p) ? tocaCirculo(p, vista) : intersecta(vista, p))) return false;
      if (!this.#visto.has(p)) this.#visto.set(p, estado.paso);
      return estado.paso - this.#visto.get(p)! >= this.#reaccion;
    };
    const peligros = [...estado.proyectiles.filter((p) => !p.haDaniado && advertido(p)), ...(this.#embiste ? [] : estado.jefes)].filter((p) => (enCirculo(p) ? tocaCirculo(p, vista) : intersecta(vista, p)));
    const muros = murosCerca(laberinto, estado, { x: carro.x - 100, y: carro.y - 100, w: 220, h: 220 });
    for (let n = 1; n <= HORIZONTE; n++) {
      moverEje(carro, 'x', dx * v, muros);
      moverEje(carro, 'y', dy * v, muros);
      for (const p of peligros) {
        // Mientras parpadea, lo del jefe lo atraviesa.
        if (!('tipo' in p && p.tipo === 'tnt') && estado.paso + n < estado.invencibleHasta) continue;
        if (enCirculo(p)) {
          if (estallando(p, estado.paso + n) && tocaCirculo({ x: p.x, y: p.y, radio: p.radio + 2 }, carro)) return n;
          continue;
        }
        const [px, py] = 'vx' in p ? [p.x + p.vx * n, p.y + p.vy * n] : [p.x + (p.x - p.previa.x) * n, p.y + (p.y - p.previa.y) * n];
        if (intersecta({ x: px - 2, y: py - 2, w: p.w + 4, h: p.h + 4 }, carro)) return n;
      }
    }
    return HORIZONTE;
  }

  #centrado(): boolean {
    const [px, py] = this.#c.casilla;
    const { x, y } = this.#c.local(px, py);
    return Math.min(x, y) >= 30 && Math.max(x, y) <= 50;
  }

  #alCentro(): void {
    const [px, py] = this.#c.casilla;
    this.#hacia({ x: px * 100 + 40, y: py * 100 + 40 });
  }

  /** En línea recta hasta poner ahí la esquina del carro. */
  #hacia({ x, y }: { x: number; y: number }): void {
    const { carro } = this.#c.estado;
    const lados = (Math.abs(x - carro.x) > 3 ? (x > carro.x ? 'E' : 'O') : '') + (Math.abs(y - carro.y) > 3 ? (y > carro.y ? 'S' : 'N') : '');
    this.#mover(lados ? hacia(lados) : {});
  }

  #usar(item: ItemContable): void {
    this.#vaiven = null;
    this.#c.paso(this.#c.estado.seleccionado === item ? { usarItem: true } : { elegir: item });
  }
}

export interface Pelea {
  readonly gana: boolean;
  readonly vidasPerdidas: number;
  readonly tnt: number;
  readonly sierras: number;
  readonly escudos: number;
  readonly segundos: number;
  /** Golpes recibidos sin escudo, y los que absorbió. */
  readonly golpes: Readonly<Record<string, number>>;
}

/** Juega hasta terminar el nivel, perder o agotar `limite` pasos. */
export function pelear(c: Conductor, opciones: OpcionesBot = {}): Pelea {
  const bot = new BotJefe(c, opciones);
  const { limite = 60 * 60 * 10, soloPelea = false } = opciones;
  while (!c.estado.fin && c.estado.paso < limite && !(soloPelea && !c.estado.jefes.length)) bot.paso();
  const golpes: Record<string, number> = {};
  let [tnt, sierras, escudos] = [0, 0, 0];
  for (const e of c.eventos) {
    if (e.tipo === 'golpe' || e.tipo === 'escudoGastado') golpes[e.origen] = (golpes[e.origen] ?? 0) + 1;
    if (e.tipo === 'escudoGastado') escudos++;
    if (e.tipo === 'itemUsado' && e.item === 'tnt') tnt++;
    if (e.tipo === 'itemUsado' && e.item === 'sierra') sierras++;
  }
  const gana = soloPelea ? !c.estado.jefes.length : c.estado.fin === 'nivelCompleto';
  return { gana, vidasPerdidas: c.tipos().filter((t) => t === 'muerte').length, tnt, sierras, escudos, segundos: c.estado.paso / 60, golpes };
}
