// Señales del camino (plan, 5.9): el inicio pintado en el suelo, los topes, las flechas que se cruzan y la rampa que se pisa.
import * as Phaser from 'phaser';
import { CARRO, PISTA } from '../nucleo/constantes.ts';
import { siguienteAzar } from '../nucleo/azar.ts';
import type { Nivel } from '../nucleo/nivel.ts';
import { BRAZO, LADOS, VECINO, type Lado } from '../nucleo/pistas.ts';
import type { EstadoSim, SoloLectura } from '../nucleo/sim/estado.ts';
import type { Laberinto } from '../nucleo/sim/laberinto.ts';
import { ESTILO_V1 } from '../pintor/estilo.ts';
import { COMPUERTA_VISTA } from './ajustes.ts';
import { GIRO, pintarPista } from '../pintor/pintor.ts';
import { EN_PRUEBA, FLECHA_CRUZADA, INICIO, ITEM_APAGADO, RAMPA_VIVA, TOPE } from './ajustes.ts';
import imagenInicio from './imagenes/inicio.png';
import { brazosCruzados, brazosSinSalida, estadoBloque, estadoPista, fundidosDe, queFrena, rampaPisada, type Freno } from './vision.ts';

const color = (css: string): number => Phaser.Display.Color.HexStringToColor(css).color;

/** Cada límite se realza con el color con el que está pintado. */
const COLOR_FRENO: Readonly<Record<Freno, number>> = {
  pared: color(ESTILO_V1.borde.color),
  puerta: color(ESTILO_V1.puerta),
  compuerta: COMPUERTA_VISTA.raya,
  flecha: color(ESTILO_V1.flecha.barrera),
};

/** Acerca `valor` a `meta` a un ritmo de 1 cada `ms`. */
const acercar = (valor: number, meta: number, delta: number, ms: number): number =>
  valor < meta ? Math.min(meta, valor + delta / ms) : Math.max(meta, valor - delta / ms);

export class CapaSenales {
  readonly #escena: Phaser.Scene;
  readonly #nivel: Nivel;
  readonly #laberinto: Laberinto;
  readonly #inicio: Phaser.GameObjects.Image;
  readonly #palabra: Phaser.GameObjects.Image;
  readonly #topes: Readonly<Record<Lado, Phaser.GameObjects.Image>>;
  /** Opacidad de cada tope. */
  #fuerza: Record<Lado, number> = { N: 0, S: 0, E: 0, O: 0 };
  /** Velo del color del pasillo sobre cada flecha que se cruza: así se atenúa sin rehacer la pista. */
  readonly #velos = new Map<string, { readonly velo: Phaser.GameObjects.Rectangle; fuerza: number }>();
  readonly #capaSuelo: number;
  /** Copia de la rampa pisada, con sus galones en marcha. `t`: ms de ciclo. */
  readonly #rampa: Phaser.GameObjects.Image;
  readonly #lienzoRampa: Phaser.Textures.CanvasTexture;
  #marcha: { readonly pista: number; t: number; brillo: number } | null = null;

  static cargar(escena: Phaser.Scene): void {
    escena.load.image('inicio', imagenInicio);
  }

  constructor(escena: Phaser.Scene, nivel: Nivel, laberinto: Laberinto, capas: { readonly suelo: number; readonly topes: number }) {
    this.#escena = escena;
    this.#nivel = nivel;
    this.#laberinto = laberinto;
    this.#capaSuelo = capas.suelo;
    if (!escena.textures.exists('inicio-gastado')) crearTexturaInicio(escena);
    this.#inicio = escena.add.image(0, 0, 'inicio-gastado').setDepth(capas.suelo + 0.1);
    this.#palabra = escena.add.image(0, 0, 'inicio-palabra').setDepth(capas.suelo + 0.1);
    const { textures } = escena;
    this.#lienzoRampa = textures.exists('rampa-viva') ? (textures.get('rampa-viva') as Phaser.Textures.CanvasTexture) : textures.createCanvas('rampa-viva', 1, 1)!;
    this.#rampa = escena.add.image(0, 0, 'rampa-viva').setOrigin(0).setDepth(capas.suelo - 0.1).setVisible(false);
    if (!escena.textures.exists('tope')) crearTexturaTope(escena);
    // El dibujo mira al norte, con su línea más fuerte en el origen.
    const tope = (l: Lado) => escena.add.image(0, 0, 'tope').setOrigin(0.5, TOPE.fuera / (TOPE.fuera + TOPE.dentro)).setRotation(GIRO[l]).setDepth(capas.topes).setVisible(false);
    this.#topes = { N: tope('N'), S: tope('S'), E: tope('E'), O: tope('O') };
  }

  /** Al empezar el nivel de nuevo. */
  limpiar(): void {
    this.#fuerza = { N: 0, S: 0, E: 0, O: 0 };
    for (const { velo } of this.#velos.values()) velo.destroy();
    this.#velos.clear();
    this.#marcha = null;
  }

  /** `lado`: tamaño de una casilla. `x`, `y`: centro del carro. Todo en px de pantalla. */
  pintar(estado: SoloLectura<EstadoSim>, lado: number, x: number, y: number, delta: number): void {
    this.#pintarInicio(estado, lado);
    this.#pintarTopes(estado, lado / PISTA, x, y, delta);
    this.#pintarFlechas(estado, lado, delta);
    this.#pintarRampa(estado, lado, delta);
  }

  #pintarInicio(estado: SoloLectura<EstadoSim>, lado: number): void {
    const { inicio, pistas } = this.#nivel;
    const p = inicio && pistas[this.#laberinto.en(inicio.x, inicio.y) ?? -1];
    if (!p) return;
    const encendido = estadoBloque(estado, p.bloque) === 'activo';
    const escala = (INICIO.tamano * lado) / Math.max(this.#inicio.width, this.#inicio.height);
    for (const [imagen, opacidad, ampliacion] of [[this.#inicio, INICIO.opacidad, 1], [this.#palabra, INICIO.palabra.opacidad, INICIO.palabra.ampliacion]] as const) {
      imagen
        .setPosition((p.x + 0.5) * lado, (p.y + 0.5) * lado)
        .setScale(escala * ampliacion)
        .setTint(encendido ? 0xffffff : ITEM_APAGADO.tinte)
        .setAlpha(encendido ? opacidad : opacidad * ITEM_APAGADO.opacidad);
    }
  }

  #pintarTopes(estado: SoloLectura<EstadoSim>, escala: number, x: number, y: number, delta: number): void {
    const { topes, carro, fin } = estado;
    const desliza = Math.hypot(carro.x - carro.previa.x, carro.y - carro.previa.y) > 0.01;
    for (const l of LADOS) {
      const topado = topes.includes(l) && !fin;
      const meta = topado ? EN_PRUEBA.topeFuerza * (desliza ? TOPE.deslizando : 1) : 0;
      // Lo que tarda en entrar y en salir es de 0 a su opacidad completa.
      const ms = (meta > this.#fuerza[l] ? TOPE.entradaMs : TOPE.salidaMs) / Math.max(0.01, EN_PRUEBA.topeFuerza);
      this.#fuerza[l] = acercar(this.#fuerza[l], meta, delta, ms);
      if (topado) this.#topes[l].setTint(COLOR_FRENO[queFrena(this.#laberinto, estado, l)]);
      const [dx, dy] = VECINO[l];
      const cara = (CARRO / 2) * escala;
      this.#topes[l]
        .setVisible(this.#fuerza[l] > 0)
        .setAlpha(this.#fuerza[l])
        .setPosition(x + dx * cara, y + dy * cara)
        .setDisplaySize(EN_PRUEBA.topeTamano * escala, EN_PRUEBA.topeTamano * (TOPE.fuera + TOPE.dentro) * escala);
    }
  }

  #pintarFlechas(estado: SoloLectura<EstadoSim>, lado: number, delta: number): void {
    const { pistas } = this.#nivel;
    const cruzados = brazosCruzados(pistas, this.#laberinto.en, estado);
    for (const { pista, lado: l } of cruzados) {
      const clave = `${pista}:${l}`;
      if (this.#velos.has(clave)) continue;
      const velo = this.#escena.add.rectangle(0, 0, 1, 1).setOrigin(0).setDepth(this.#capaSuelo);
      this.#velos.set(clave, { velo, fuerza: 0 });
    }
    for (const [clave, v] of this.#velos) {
      const [i, l] = clave.split(':') as [string, Lado];
      const dentro = cruzados.some((c) => `${c.pista}:${c.lado}` === clave);
      v.fuerza = acercar(v.fuerza, dentro ? 1 : 0, delta, FLECHA_CRUZADA.cambioMs);
      if (!dentro && v.fuerza === 0) {
        v.velo.destroy();
        this.#velos.delete(clave);
        continue;
      }
      const p = pistas[Number(i)]!;
      const e = estadoPista(pistas, this.#laberinto.en, estado, Number(i)).brazos[l];
      // Igual que el pintor: bordes en px enteros.
      const c = BRAZO[l];
      const px = (n: number): number => Math.round((n * lado) / PISTA + 1e-6);
      v.velo
        .setPosition(p.x * lado + px(c.x), p.y * lado + px(c.y))
        .setSize(px(c.x + c.w) - px(c.x), px(c.y + c.h) - px(c.y))
        .setFillStyle(color(ESTILO_V1.pasillo[e === 'activo' ? 'activo' : 'descubierto']))
        .setAlpha(v.fuerza * FLECHA_CRUZADA.atenuacion)
        .setVisible(e !== 'oculto');
    }
  }

  /** Al salir de la rampa, sus galones acaban el avance que tuvieran a medias: así vuelven a su sitio sin saltos. */
  #pintarRampa(estado: SoloLectura<EstadoSim>, lado: number, delta: number): void {
    const pisada = estado.fin || estado.reapareceEn !== null ? null : rampaPisada(this.#laberinto, estado);
    if (pisada && this.#marcha?.pista !== pisada.pista) this.#marcha = { pista: pisada.pista, t: 0, brillo: 0 };
    const m = this.#marcha;
    if (m) {
      m.t += delta;
      m.brillo = acercar(m.brillo, pisada?.saltoLargo ? 1 : 0, delta, RAMPA_VIVA.brilloMs);
      if (m.t >= RAMPA_VIVA.cicloMs) {
        if (pisada) m.t %= RAMPA_VIVA.cicloMs;
        else this.#marcha = null;
      }
    }
    this.#rampa.setVisible(this.#marcha !== null);
    if (!this.#marcha || !m) return;
    const { pistas, en } = this.#laberinto;
    const p = pistas[m.pista]!;
    if (this.#lienzoRampa.width !== lado) this.#lienzoRampa.setSize(lado, lado);
    const ctx = this.#lienzoRampa.getContext();
    ctx.clearRect(0, 0, lado, lado);
    const fundidos = fundidosDe(this.#laberinto, estado, m.pista, EN_PRUEBA.degradado);
    const aspecto = { fase: m.t / RAMPA_VIVA.cicloMs, brillo: m.brillo };
    pintarPista(ctx, p, estadoPista(pistas, en, estado, m.pista), { x: 0, y: 0, lado }, ESTILO_V1, { rampa: aspecto, fundidos, cerrados: brazosSinSalida(pistas, en, p) });
    this.#lienzoRampa.refresh();
    this.#rampa.setTexture('rampa-viva').setPosition(p.x * lado, p.y * lado);
  }
}

/** Dónde está la palabra en el dibujo original. */
const PALABRA = { x: 26, y: 45, w: 52, h: 18 } as const;

/** El dibujo original, sin su margen y en dos partes: el aro con desconchones, como pintura vieja, y la palabra más gruesa. */
function crearTexturaInicio(escena: Phaser.Scene): void {
  const AMPLIACION = 4;
  const imagen = escena.textures.get('inicio').getSourceImage() as HTMLImageElement;
  const { x, y, w, h } = recorte(imagen);
  const lienzo = (clave: string, ancho: number, alto: number): [Phaser.Textures.CanvasTexture, CanvasRenderingContext2D] => {
    const textura = escena.textures.createCanvas(clave, ancho * AMPLIACION, alto * AMPLIACION)!;
    const ctx = textura.getContext();
    ctx.scale(AMPLIACION, AMPLIACION);
    return [textura, ctx];
  };

  const [aro, ctx] = lienzo('inicio-gastado', w, h);
  ctx.drawImage(imagen, -x, -y);
  ctx.clearRect(PALABRA.x - x, PALABRA.y - y, PALABRA.w, PALABRA.h);
  ctx.globalCompositeOperation = 'destination-out';
  // Con semilla fija: siempre igual.
  const serie = { azar: 5 };
  const azar = (max: number): number => siguienteAzar(serie) * max;
  const RADIO = 2.2;
  // Al azar, muchas caen encima de otras: por eso el logaritmo.
  const cuantas = (-Math.log(1 - INICIO.desgaste) * w * h) / (Math.PI * RADIO ** 2);
  for (let i = 0; i < cuantas; i++) {
    ctx.beginPath();
    ctx.ellipse(azar(w), azar(h), RADIO * (0.4 + azar(1.6)), RADIO * (0.3 + azar(0.9)), azar(Math.PI), 0, 2 * Math.PI);
    ctx.fill();
  }
  aro.refresh();

  const { color: tinta, cuerpo } = INICIO.palabra;
  const [palabra, p] = lienzo('inicio-palabra', PALABRA.w, PALABRA.h);
  // La misma silueta alrededor de su sitio la engorda.
  for (let i = 0; i <= 8; i++) {
    const [dx, dy] = i ? [Math.cos((i * Math.PI) / 4) * cuerpo, Math.sin((i * Math.PI) / 4) * cuerpo] : [0, 0];
    p.drawImage(imagen, PALABRA.x, PALABRA.y, PALABRA.w, PALABRA.h, dx, dy, PALABRA.w, PALABRA.h);
  }
  p.globalCompositeOperation = 'source-in';
  p.fillStyle = tinta;
  p.fillRect(0, 0, PALABRA.w, PALABRA.h);
  palabra.refresh();
}

/** Rectángulo que ocupa lo que no es transparente. */
function recorte(imagen: HTMLImageElement): { x: number; y: number; w: number; h: number } {
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [imagen.width, imagen.height];
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(imagen, 0, 0);
  const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const xs: number[] = [];
  const ys: number[] = [];
  for (let i = 0; i < data.length / 4; i++) {
    if (data[4 * i + 3]! < 16) continue;
    xs.push(i % canvas.width);
    ys.push(Math.floor(i / canvas.width));
  }
  const [x, y] = [Math.min(...xs), Math.min(...ys)];
  return { x, y, w: Math.max(...xs) - x + 1, h: Math.max(...ys) - y + 1 };
}

/** Línea blanca, para teñirla, que se desvanece hacia fuera, hacia dentro y hacia sus puntas. */
function crearTexturaTope(escena: Phaser.Scene): void {
  const [w, h] = [64, 32];
  const textura = escena.textures.createCanvas('tope', w, h)!;
  const ctx = textura.getContext();
  const fondo = ctx.createLinearGradient(0, 0, 0, h);
  fondo.addColorStop(0, '#fff0');
  fondo.addColorStop(TOPE.fuera / (TOPE.fuera + TOPE.dentro), '#fff');
  fondo.addColorStop(1, '#fff0');
  ctx.fillStyle = fondo;
  ctx.fillRect(0, 0, w, h);
  ctx.globalCompositeOperation = 'destination-in';
  const ancho = ctx.createLinearGradient(0, 0, w, 0);
  ancho.addColorStop(0, '#0000');
  ancho.addColorStop(0.2, '#000');
  ancho.addColorStop(0.8, '#000');
  ancho.addColorStop(1, '#0000');
  ctx.fillStyle = ancho;
  ctx.fillRect(0, 0, w, h);
  textura.refresh();
}
