// La casa de la que se sale en el mapa (plan, 5.25): la familia que saluda, el perro que corre y el humo de la chimenea. Cuándo lo hacen lo
// dice `bienvenida.ts`.
import * as Phaser from 'phaser';
import type { NodoMundo } from '../nucleo/overworld.ts';
import { CASA_RUSTICA, pintarCasaRustica } from '../pintor/casaRustica.ts';
import { MUJER, NINO, pintarMujer, pintarNino } from '../pintor/familia.ts';
import { apagar } from '../pintor/paisaje.ts';
import { PERRO, pintarPerro, POSTURAS_PERRO, type PosturaPerro } from '../pintor/perro.ts';
import { azar } from '../pintor/tierra.ts';
import { Bienvenida, BIENVENIDA_CASA } from './bienvenida.ts';
import { CAPA, CENTRO, COLOR, DETALLE, type DecoradoMundo, type Imagen, type Lugar2D } from './DecoradoMundo.ts';

/** Del centro de la carretera al final del sendero de la casa, que no llega a tocarla. */
const HASTA_LA_CASA = 54;
/** Lo que mide la casa respecto a su dibujo. Es paisaje: más pequeña que la escuela, que está a la misma distancia. */
const TALLA_CASA = 0.8;
/** La familia: su talla, y su sitio en el dibujo de la casa. Cuándo saluda lo dice `bienvenida.ts`. */
const FAMILIA = { talla: 0.4, mujer: { x: 200, y: 166 }, nino: { x: 225, y: 168 } } as const;
/**
 * El perro espera junto a la familia, en `descansa`, moviendo la cola. Con el carro al lado, corre de aquí para allá por delante de la casa. Nunca hace dos veces el mismo camino: el sitio donde gira cambia hasta en `suelto`, y cada carrera se curva hasta
 * `curva`. `brinco`: lo que salta en cada zancada. Todo, en px del dibujo de la casa.
 */
const PERRO_CORRE = {
  talla: 0.36, descansa: { x: 158, y: 176 }, izquierda: { x: -26, y: 182 }, derecha: { x: 146, y: 184 }, suelto: { x: 16, y: 7 }, curva: 13, brinco: 3,
  pasoMs: 105, colaMs: 170,
} as const;

export class HogarMundo {
  readonly #decorado: DecoradoMundo;
  readonly #quieto: () => boolean;
  /** Quienes despiden al que se va, con los dos dibujos de cada uno. */
  readonly #familia: { readonly imagen: Imagen; readonly quieto: string; readonly saluda: string }[];
  readonly #perro: { readonly imagen: Imagen; readonly x: number; readonly y: number };
  readonly #bienvenida = new Bienvenida();
  readonly #humo: Phaser.GameObjects.Graphics;
  /** La boca de la chimenea, en px del mapa. */
  readonly #chimenea: Lugar2D;

  /** `inicio`: el nodo junto al que está. `quieto`: movimiento reducido. */
  constructor(decorado: DecoradoMundo, inicio: NodoMundo, quieto: () => boolean) {
    this.#decorado = decorado;
    this.#quieto = quieto;
    this.#humo = decorado.capa(CAPA.humo);
    const [x, y] = [inicio.x + CENTRO - HASTA_LA_CASA - CASA_RUSTICA.ancho * TALLA_CASA, inicio.y + CENTRO - CASA_RUSTICA.y * TALLA_CASA];
    decorado.poner(decorado.dibujo('casa-rustica', CASA_RUSTICA.ancho, CASA_RUSTICA.alto, (ctx) => {
      pintarCasaRustica(ctx);
      apagar(ctx);
    }).setOrigin(0).setDepth(CAPA.decorado), x, y, TALLA_CASA);
    this.#familia = [this.#persona('mujer', MUJER, pintarMujer), this.#persona('nino', NINO, pintarNino)];
    this.#familia.forEach(({ imagen }, i) => {
      const sitio = i ? FAMILIA.nino : FAMILIA.mujer;
      decorado.poner(imagen, x + sitio.x * TALLA_CASA, y + sitio.y * TALLA_CASA, FAMILIA.talla);
    });
    for (const p of POSTURAS_PERRO) this.#dibujoPerro(p).destroy(); // solo hacen falta sus texturas
    this.#perro = { imagen: this.#dibujoPerro('juega').setOrigin(0.5, 1).setDepth(CAPA.mecanico + 0.05), x, y };
    this.#chimenea = { x: x + CASA_RUSTICA.humo.x * TALLA_CASA, y: y + CASA_RUSTICA.humo.y * TALLA_CASA };
  }

  #dibujoPerro(postura: PosturaPerro): Imagen {
    return this.#decorado.dibujo(`perro-${postura}`, 2 * PERRO.x, PERRO.alto, (ctx) => {
      ctx.translate(PERRO.x, PERRO.alto);
      pintarPerro(ctx, postura);
      apagar(ctx);
    });
  }

  /** Alguien de pie, con sus dos dibujos: quieto y saludando. */
  #persona(clave: string, { x, alto }: { readonly x: number; readonly alto: number }, pintar: (ctx: CanvasRenderingContext2D, saluda: boolean) => void): { imagen: Imagen; quieto: string; saluda: string } {
    const de = (nombre: string, saluda: boolean): Imagen =>
      this.#decorado.dibujo(nombre, 2 * x, alto, (ctx) => {
        ctx.translate(x, alto);
        pintar(ctx, saluda);
        apagar(ctx);
      });
    const saluda = `${clave}-saluda`;
    de(saluda, true).destroy(); // solo hace falta su textura
    return { imagen: de(clave, false).setOrigin(0.5, 1).setDepth(CAPA.mecanico), quieto: clave, saluda };
  }

  /** `junto`: el carro está parado al lado. `t`: ms desde que se ve el mapa. */
  pintar(e: number, t: number, delta: number, junto: boolean): void {
    this.#saludar(delta, junto);
    this.#correrPerro(e, t);
    this.#echarHumo(e, t);
  }

  /** Con el carro parado en el inicio, su familia lo saluda de vez en cuando. */
  #saludar(delta: number, junto: boolean): void {
    this.#bienvenida.avanzar(delta, junto);
    const n = this.#bienvenida.saludo;
    this.#familia.forEach(({ imagen, quieto, saluda }, i) => {
      const arriba = n !== null && (this.#quieto() || (n + i) % 2 === 0);
      imagen.setTexture(arriba ? saluda : quieto);
    });
  }

  #correrPerro(e: number, ahora: number): void {
    const { imagen, x, y } = this.#perro;
    const { talla, descansa, izquierda, derecha, suelto, curva, brinco, pasoMs, colaMs } = PERRO_CORRE;
    const { carreras, carreraMs } = BIENVENIDA_CASA;
    const quieto = this.#quieto();
    const { corre: t, ronda } = this.#bienvenida.perro;
    const corre = t !== null && !quieto;
    const n = corre ? Math.floor(t / carreraMs) : 0;
    /** Entre -1 y 1, distinto en cada carrera de cada ronda. */
    const suerte = (cual: number, que: number): number => 2 * azar(1000 + ronda * 37 + cual * 7 + que) - 1;
    /** Donde empieza la carrera `k`, que es donde acaba la anterior. Las pares van hacia la izquierda, y las impares, de vuelta. */
    const giro = (k: number): { x: number; y: number } => {
      if (k === 0 || k === carreras) return descansa;
      const lado = k % 2 ? izquierda : derecha;
      return { x: lado.x + suelto.x * suerte(k, 0), y: lado.y + suelto.y * suerte(k, 1) };
    };
    let [px, py, inclina] = [descansa.x, descansa.y, 0];
    if (corre) {
      const u = (t % carreraMs) / carreraMs;
      const avance = u * u * (3 - 2 * u); // frena para girar
      const [de, a] = [giro(n), giro(n + 1)];
      // A la ida se abre hacia abajo y a la vuelta, menos, hacia la casa, sin llegar a su escalón. Por el camino serpentea un poco.
      const abre = (n % 2 ? -0.7 : 1) * curva * (0.7 + 0.3 * suerte(n, 2));
      const alto = (v: number): number => de.y + (a.y - de.y) * v + abre * Math.sin(Math.PI * v) + 3.2 * Math.sin(3 * Math.PI * v + suerte(n, 3)) * Math.sin(Math.PI * v);
      px = de.x + (a.x - de.x) * avance;
      py = alto(avance) - brinco * Math.abs(Math.sin((Math.PI * ahora) / (2 * pasoMs))) * Math.sin(Math.PI * u);
      inclina = Math.atan2(alto(avance + 0.02) - alto(avance), (a.x - de.x) * 0.02);
      if (n % 2 === 0) inclina -= Math.PI; // va hacia la izquierda, y su dibujo está vuelto
    }
    const alterna = (ms: number): boolean => !quieto && Math.floor(ahora / ms) % 2 === 0;
    const postura: PosturaPerro = corre ? (alterna(pasoMs) ? 'estira' : 'recoge') : alterna(colaMs) ? 'juegaCola' : 'juega';
    imagen
      .setTexture(`perro-${postura}`)
      .setPosition((x + px * TALLA_CASA) * e, (y + py * TALLA_CASA) * e)
      .setScale((talla / DETALLE) * e)
      .setRotation(0.6 * Phaser.Math.Angle.Wrap(inclina))
      .setFlipX(corre && n % 2 === 0);
  }

  #echarHumo(e: number, t: number): void {
    const g = this.#humo.clear();
    if (this.#quieto()) return;
    const { x, y } = this.#chimenea;
    const NUBES = 4;
    for (let i = 0; i < NUBES; i++) {
      const p = (t / 3600 + i / NUBES) % 1;
      const alfa = 0.35 * Math.min(1, p * 6) * (1 - p);
      g.fillStyle(COLOR.blanco, alfa).fillCircle((x + 9 * Math.sin(p * 5 + i) + 16 * p) * e, (y - 46 * p) * e, (3 + 7 * p) * e);
    }
  }
}
