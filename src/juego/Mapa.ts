// Minimapa siempre visible y mapa del nivel entero (plan, 5.8). HTML sobre el canvas del juego.
import {
  casillaMapaAbierto,
  limites,
  MAPA_ABIERTO_MARGEN,
  MAPA_PX,
  resumenMapa,
  ventanaMapa,
  type Limites,
} from '../nucleo/mapa.ts';
import type { Casilla, Nivel } from '../nucleo/nivel.ts';
import type { EstadoSim, SoloLectura } from '../nucleo/sim/estado.ts';
import { crearLaberinto, type Laberinto } from '../nucleo/sim/laberinto.ts';
import { ESTILO_MAPA, pintarCarroMapa, pintarMapa, pintarMuerte } from '../pintor/mapa.ts';
import { elemento } from './dom.ts';

/** Parte de la ventana que puede ocupar el mapa abierto. */
const PARTE_MAX = 0.8;
/** Hueco entre el mapa abierto y los bordes de la ventana, arriba y abajo juntos. */
const SEPARACION = 16;
/** Radio de la marca del carro, en px. */
const RADIO_CARRO = 4.5;
/** Mitad del aspa que marca la última muerte, en px. */
const RADIO_MUERTE = 3.5;
/** Hueco alrededor del nivel en la textura: ahí van los puntos de las salidas del borde. */
const MARGEN = 1;

export class Mapa {
  /** Se puede pulsar para abrir el mapa. */
  readonly minimapa = elemento('canvas', 'panel minimapa');
  /** Mapa abierto, con su leyenda. */
  readonly abierto = elemento('div', 'mapa');
  readonly #lienzo = elemento('canvas');
  /** Entrada de la leyenda que solo sale si hay una muerte marcada. */
  readonly #leyendaMuerte = elemento('span');
  readonly #laberinto: Laberinto;
  readonly #limites: Limites;
  /** El nivel entero, tal como se conoce, a la escala del minimapa. */
  readonly #textura = document.createElement('canvas');
  #firma = '';

  constructor(nivel: Nivel) {
    this.#laberinto = crearLaberinto(nivel);
    this.#limites = limites(nivel.pistas);
    this.minimapa.title = 'Mapa (M)';
    const leyenda = elemento('div', 'leyenda');
    for (const [clase, color, texto] of [
      ['rombo', ESTILO_MAPA.inicio.color, 'Inicio'],
      ['', ESTILO_MAPA.activo, 'Bloque activo'],
      ['', ESTILO_MAPA.descubierto, 'Descubierto'],
      ['punto', ESTILO_MAPA.salida, 'Por explorar'],
      ['linea', ESTILO_MAPA.puerta, 'Puerta cerrada'],
      ['', ESTILO_MAPA.tunel, 'Túnel'],
      ['', ESTILO_MAPA.meta, 'EUREKA'],
    ] as const) {
      const muestra = elemento('i', clase);
      muestra.style.background = color;
      const entrada = elemento('span');
      entrada.append(muestra, texto);
      leyenda.append(entrada);
    }
    const muestra = elemento('canvas');
    muestra.width = muestra.height = 28;
    pintarMuerte(muestra.getContext('2d')!, 14, 14, 9);
    this.#leyendaMuerte.append(muestra, 'Última muerte');
    leyenda.append(this.#leyendaMuerte);
    this.abierto.append(this.#lienzo, leyenda);
  }

  /** Dibuja el minimapa. `carro`: su centro interpolado, en casillas. `muerte`: casilla de la última, si se marca. `tamano`: el de los marcadores respecto al normal. */
  mostrar(estado: SoloLectura<EstadoSim>, carro: { x: number; y: number }, muerte: Casilla | null, tamano: number): void {
    const { x, y, casilla } = ventanaMapa(this.#limites, carro.x, carro.y);
    const escala = window.devicePixelRatio * tamano;
    const lado = casilla * escala;
    this.#actualizarTextura(estado, lado);
    const ctx = preparar(this.minimapa, MAPA_PX * tamano, MAPA_PX * tamano, window.devicePixelRatio);
    const { x: x0, y: y0 } = this.#limites;
    ctx.drawImage(this.#textura, Math.round((x0 - MARGEN - x) * lado), Math.round((y0 - MARGEN - y) * lado));
    if (muerte) pintarMuerte(ctx, (muerte.x + 0.5 - x) * lado, (muerte.y + 0.5 - y) * lado, RADIO_MUERTE * escala);
    pintarCarroMapa(ctx, (carro.x - x) * lado, (carro.y - y) * lado, RADIO_CARRO * escala);
  }

  /** Dibuja el nivel entero, tan grande como quepa en una ventana de `ancho` × `alto`. */
  mostrarAbierto(estado: SoloLectura<EstadoSim>, carro: { x: number; y: number }, muerte: Casilla | null, ancho: number, alto: number): void {
    const lim = this.#limites;
    const escala = window.devicePixelRatio;
    // En una ventana baja, lo que dejen la leyenda y el botón.
    const resto = this.abierto.offsetHeight - this.#lienzo.offsetHeight;
    const casilla = casillaMapaAbierto(lim, ancho * PARTE_MAX, Math.min(alto * PARTE_MAX, alto - resto - SEPARACION));
    const m = MAPA_ABIERTO_MARGEN;
    const ctx = preparar(this.#lienzo, (lim.ancho + 2 * m) * casilla, (lim.alto + 2 * m) * casilla, escala);
    const origen = { x: lim.x - m, y: lim.y - m };
    const lado = casilla * escala;
    pintarMapa(ctx, resumenMapa(this.#laberinto, estado), origen, lado);
    this.#leyendaMuerte.hidden = !muerte;
    if (muerte) {
      const radio = Math.max(RADIO_MUERTE * escala, 0.24 * lado);
      pintarMuerte(ctx, (muerte.x + 0.5 - origen.x) * lado, (muerte.y + 0.5 - origen.y) * lado, radio);
    }
    pintarCarroMapa(ctx, (carro.x - origen.x) * lado, (carro.y - origen.y) * lado, Math.max(RADIO_CARRO * escala, 0.3 * lado));
  }

  /** La rehace solo si cambia algo de lo que enseña. */
  #actualizarTextura(estado: SoloLectura<EstadoSim>, lado: number): void {
    const { descubiertos, bloqueActivo, fase, puerta, tunelesAbiertos } = estado;
    const firma = JSON.stringify([lado, descubiertos, bloqueActivo, fase, puerta, tunelesAbiertos]);
    if (firma === this.#firma) return;
    this.#firma = firma;
    const { x, y, ancho, alto } = this.#limites;
    this.#textura.width = Math.ceil((ancho + 2 * MARGEN) * lado);
    this.#textura.height = Math.ceil((alto + 2 * MARGEN) * lado);
    const origen = { x: x - MARGEN, y: y - MARGEN };
    pintarMapa(this.#textura.getContext('2d')!, resumenMapa(this.#laberinto, estado), origen, lado);
  }
}

/** Deja el canvas en blanco, con `ancho` × `alto` px de CSS y nítido con cualquier escala de pantalla. */
function preparar(canvas: HTMLCanvasElement, ancho: number, alto: number, escala: number): CanvasRenderingContext2D {
  const [w, h] = [Math.round(ancho * escala), Math.round(alto * escala)];
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
    canvas.style.width = `${ancho}px`;
    canvas.style.height = `${alto}px`;
  }
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);
  return ctx;
}
