// Pinta el viaje por el túnel de meta (plan, 5.20) con WebGL: el nivel levantado del suelo, el túnel por dentro y el carro. Solo sabe
// de geometría y de luz; la cámara y los tiempos los pone `viaje.ts`, y cuándo se ve, `ViajeMeta.ts`.
import { GLIFOS } from '../pintor/pintor.ts';
import { ESTILO_V1 } from '../pintor/estilo.ts';
import { VIAJE } from './ajustes.ts';
import { perfil, type Punto3, type Toma } from './viaje.ts';

type RGB = readonly [number, number, number];
type RGBA = readonly [number, number, number, number];

/** Una imagen puesta en el suelo: qué rectángulo del mundo enseña, con el origen en la boca. */
export interface Suelo {
  readonly imagen: HTMLCanvasElement;
  readonly x: number;
  readonly y: number;
  readonly ancho: number;
  readonly alto: number;
}

/** Trozo de borde del camino, que se levanta. */
export interface Bordillo {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

export interface Escenario {
  readonly rumbo: 1 | -1;
  readonly cerca: Suelo;
  readonly lejos: Suelo;
  readonly bordillos: readonly Bordillo[];
  /** El techo del túnel, tal como se ve en el juego: su rectángulo entero. */
  readonly techo: HTMLCanvasElement;
  readonly carro: CanvasImageSource;
  /** Los colores del coche. */
  readonly tono: { readonly vivo: string; readonly oscuro: string };
}

const { alto: ALTO, largo: LARGO, lamparas: CADA, letras: LETRAS } = VIAJE;
/** Medidas del túnel visto desde fuera: las del techo que pinta `pintarTunel`. */
const FUERA = { largo: 160, medio: 32, alto: ALTO + 9 };
const PALABRA = 'EUREKA';
/** Px de cada punto de una letra colgada. */
const PUNTO = 2;

const hex = (c: string, a = 1): RGBA => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16) / 255).concat(a) as unknown as RGBA;
const COLOR = {
  techo: hex(ESTILO_V1.tunel.techo), luz: hex(ESTILO_V1.tunel.luz), neon: hex(ESTILO_V1.pasillo.activo), negro: hex('#0c0a0b'),
  rotulo: hex(ESTILO_V1.tunel.rotulo), apagada: hex('#4a3426'), encendida: hex('#fff6c8'), lampara: hex('#ffc35a'), blanco: hex('#ffffff'),
  cristal: hex('#26323d'), rueda: hex('#141212'), viga: hex('#2a1c15'),
};
const CIELO: RGB = [0.49, 0.8, 0.95];

/** Cómo le afecta la luz a cada cara. */
const FUERA_DE_AQUI = 0;
const DENTRO = 1;
const BRILLA = 2;

const VERTICES = `#version 300 es
layout(location=0) in vec4 a_pos; layout(location=1) in vec2 a_uv; layout(location=2) in vec4 a_color; layout(location=3) in float a_modo; layout(location=4) in float a_alto;
uniform mat4 u_vista; uniform float u_alza;
out vec3 v_p; out vec2 v_uv; out vec4 v_color; flat out float v_modo; out float v_alto;
void main() {
  vec3 p = vec3(a_pos.xy, a_pos.z + a_pos.w * u_alza);
  v_p = p; v_uv = a_uv; v_color = a_color; v_modo = a_modo; v_alto = a_alto;
  gl_Position = u_vista * vec4(p, 1.0);
}`;
const FRAGMENTOS = `#version 300 es
precision highp float;
in vec3 v_p; in vec2 v_uv; in vec4 v_color; flat in float v_modo; in float v_alto;
uniform sampler2D u_tex; uniform vec3 u_ojo; uniform vec3 u_cielo; uniform float u_rumbo; uniform float u_luz; uniform float u_niebla; uniform float u_alza;
out vec4 color;
void main() {
  vec4 t = texture(u_tex, v_uv) * v_color;
  if (t.a < 0.02) discard;
  vec3 c = t.rgb;
  float d = distance(v_p, u_ojo);
  float s = v_p.x * u_rumbo;
  if (v_modo < 0.5) {
    c = mix(c, u_cielo, smoothstep(330.0, 760.0, d) * u_niebla);
  } else if (v_modo < 1.5) {
    float dentro = smoothstep(-4.0, 110.0, s);
    float lampara = pow(0.5 + 0.5 * cos(6.2831853 * (s - ${(CADA / 2).toFixed(1)}) / ${CADA.toFixed(1)}), 3.0) * mix(0.45, 1.0, smoothstep(2.0, 30.0, v_alto));
    float faros = 0.62 * exp(-d / 85.0);
    vec3 luz = mix(vec3(1.0), vec3(0.05, 0.045, 0.075) + lampara * vec3(0.95, 0.7, 0.42) + faros * vec3(1.0, 0.95, 0.8), dentro);
    c *= luz;
    c = mix(c, vec3(0.018, 0.012, 0.028), dentro * smoothstep(200.0, 900.0, d) * (1.0 - u_luz));
    float hasta = ${LARGO.toFixed(1)} - s;
    c += vec3(1.0, 0.98, 0.92) * u_luz * exp(-hasta / (40.0 + 420.0 * u_luz)) * 1.3;
  }
  color = vec4(c, t.a);
}`;

const IDENTIDAD = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
/** `x, y, z sin levantar, lo que se levanta`. */
type Esquina = readonly [number, number, number, number];
const POR_VERTICE = 12;

/** Junta caras en una lista de vértices. */
class Malla {
  readonly datos: number[] = [];
  readonly #baja: 1 | -1 | null;

  /** `baja`: rumbo del túnel, si lo que se añade va dentro de él y sigue su cuesta. */
  constructor(baja: 1 | -1 | null = null) {
    this.#baja = baja;
  }

  get vertices(): number {
    return this.datos.length / POR_VERTICE;
  }

  /** Cuatro esquinas seguidas y el trozo de textura que les toca. */
  cara(esquinas: readonly [Esquina, Esquina, Esquina, Esquina], color: RGBA, modo: number, [u0, v0, u1, v1]: RGBA = [0, 0, 1, 1]): void {
    const uv = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]] as const;
    for (const i of [0, 1, 2, 0, 2, 3] as const) {
      const [x, y, base, alto] = esquinas[i];
      this.datos.push(x, y, base, alto + (this.#baja ? perfil(x * this.#baja).z : 0), ...uv[i], ...color, modo, alto);
    }
  }

  /** Caja recta, sin su base. `alza`: si sus alturas crecen con el nivel. */
  caja([x0, x1]: readonly [number, number], [y0, y1]: readonly [number, number], [z0, z1]: readonly [number, number], tapa: RGBA, lados: RGBA, modo: number, base = 0.2): void {
    const abajo = (x: number, y: number): Esquina => [x, y, base, z0];
    const arriba = (x: number, y: number): Esquina => [x, y, base, z1];
    this.cara([arriba(x0, y0), arriba(x1, y0), arriba(x1, y1), arriba(x0, y1)], tapa, modo);
    for (const [ax, ay, bx, by] of [[x0, y0, x1, y0], [x1, y0, x1, y1], [x1, y1, x0, y1], [x0, y1, x0, y0]] as const) this.cara([arriba(ax, ay), arriba(bx, by), abajo(bx, by), abajo(ax, ay)], lados, modo);
  }
}

function lienzo(ancho: number, alto: number, pintar: (ctx: CanvasRenderingContext2D) => void): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = ancho;
  c.height = alto;
  pintar(c.getContext('2d')!);
  return c;
}

/** Ladrillos de 16 × 8 px, del color del techo del túnel. */
const ladrillos = (): HTMLCanvasElement =>
  lienzo(32, 32, (ctx) => {
    ctx.fillStyle = '#4b2f20';
    ctx.fillRect(0, 0, 32, 32);
    for (let f = 0; f < 4; f++) {
      for (let c = -1; c < 2; c++) {
        const [x, y] = [c * 16 + (f % 2 ? 8 : 0), f * 8];
        ctx.fillStyle = ['#b97a57', '#a96c4b', '#c28662'][(f * 2 + c + 3) % 3]!;
        ctx.fillRect(x + 1, y + 1, 15, 7);
        ctx.fillStyle = '#d29a78';
        ctx.fillRect(x + 1, y + 1, 15, 1);
      }
    }
  });

const asfalto = (): HTMLCanvasElement =>
  lienzo(32, 32, (ctx) => {
    ctx.fillStyle = '#4d4757';
    ctx.fillRect(0, 0, 32, 32);
    for (let i = 0; i < 60; i++) {
      ctx.fillStyle = i % 2 ? '#56505f' : '#443e4d';
      ctx.fillRect((i * 13) % 32, (i * 23 + (i >> 2)) % 32, 1 + (i % 2), 1);
    }
  });

/** Mancha de luz que se apaga hacia fuera. */
const halo = (): HTMLCanvasElement =>
  lienzo(64, 64, (ctx) => {
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    for (const [donde, a] of [[0, 1], [0.2, 0.62], [0.5, 0.2], [0.8, 0.04], [1, 0]] as const) g.addColorStop(donde, `rgba(255,255,255,${a})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
  });

/**
 * El túnel es mucho más largo por dentro que por fuera, y baja por debajo del nivel. Lo de `dentro` se ve solo a través de la boca, y al
 * cruzarla, entero. Lo de `fuera` deja de existir al entrar: si no, se atravesarían.
 */
type Cuando = 'dentro' | 'fuera';
type Textura = 'cerca' | 'lejos' | 'techo' | 'carro' | 'ladrillo' | 'asfalto' | 'halo' | 'liso';

const conAlfa = ([r, g, b]: RGBA, a: number): RGBA => [r, g, b, a];
const azar = (a: number, b: number): number => {
  const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return v - Math.floor(v);
};

export class Viaje3D {
  readonly #gl: WebGL2RenderingContext;
  readonly #programa: WebGLProgram;
  readonly #texturas = new Map<Textura, WebGLTexture>();
  readonly #quieta: { readonly textura: Textura; readonly desde: number; readonly cuantos: number; readonly cuando: Cuando }[] = [];
  readonly #fijo: WebGLBuffer;
  readonly #vivo: WebGLBuffer;
  readonly #rumbo: 1 | -1;
  readonly #tono: Escenario['tono'];

  /** Lanza un error si no hay WebGL: entonces se pasa sin viaje. */
  constructor(donde: HTMLCanvasElement, escenario: Escenario) {
    const gl = donde.getContext('webgl2', { antialias: true, alpha: false, stencil: true });
    if (!gl) throw new Error('Sin WebGL');
    this.#gl = gl;
    this.#rumbo = escenario.rumbo;
    this.#tono = escenario.tono;
    this.#programa = compilar(gl);
    this.#fijo = gl.createBuffer()!;
    this.#vivo = gl.createBuffer()!;
    const { cerca, lejos, techo, carro } = escenario;
    const pixel = lienzo(1, 1, (ctx) => {
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, 1, 1);
    });
    // El coche inicial es de px gordos; los demás, no.
    const suaves: readonly Textura[] = ['cerca', 'lejos', 'halo', 'techo', ...(carro instanceof HTMLCanvasElement ? ['carro' as const] : [])];
    const imagenes: Readonly<Record<Textura, CanvasImageSource>> = { cerca: cerca.imagen, lejos: lejos.imagen, techo, carro, ladrillo: ladrillos(), asfalto: asfalto(), halo: halo(), liso: pixel };
    for (const [clave, imagen] of Object.entries(imagenes) as [Textura, CanvasImageSource][]) this.#texturas.set(clave, this.#subir(imagen, suaves.includes(clave), clave === 'ladrillo' || clave === 'asfalto'));
    this.#construir(escenario);
  }

  #subir(imagen: CanvasImageSource, suave: boolean, repite: boolean): WebGLTexture {
    const gl = this.#gl;
    const t = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, imagen as TexImageSource);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, suave ? gl.LINEAR : gl.NEAREST);
    // Los ladrillos se ven casi de canto: sin esto, a lo lejos serían una papilla.
    const fino = gl.getExtension('EXT_texture_filter_anisotropic');
    if (fino) gl.texParameterf(gl.TEXTURE_2D, fino.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(fino.MAX_TEXTURE_MAX_ANISOTROPY_EXT) as number));
    for (const eje of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, eje, repite ? gl.REPEAT : gl.CLAMP_TO_EDGE);
    return t;
  }

  /** Todo lo que no se mueve. */
  #construir({ cerca, lejos, bordillos }: Escenario): void {
    const r = this.#rumbo;
    const datos: number[] = [];
    const grupo = (textura: Textura, llenar: (m: Malla) => void, cuando: Cuando = 'fuera'): void => {
      const m = new Malla(cuando === 'dentro' ? r : null);
      llenar(m);
      this.#quieta.push({ textura, desde: datos.length / POR_VERTICE, cuantos: m.vertices, cuando });
      for (const v of m.datos) datos.push(v);
    };
    const suelo = ({ x, y, ancho, alto }: Suelo, z: number) => (m: Malla): void => m.cara([[x, y, z, 0], [x + ancho, y, z, 0], [x + ancho, y + alto, z, 0], [x, y + alto, z, 0]], COLOR.blanco, FUERA_DE_AQUI);
    grupo('lejos', suelo(lejos, -0.8));
    grupo('cerca', suelo(cerca, 0));

    const { largo, medio, alto } = FUERA;
    const orden = (a: number, b: number): readonly [number, number] => (r > 0 ? [a, b] : [-b, -a]);
    // Los bordes que hay bajo su techo o que asoman dentro de la boca se cruzarían con sus paredes.
    const cruza = ({ x, y, w, h }: Bordillo): boolean => Math.max(r * x, r * (x + w)) > 0.5 && y < medio && y + h > -medio;
    const bajoElTecho = ({ x, y, w, h }: Bordillo): boolean => Math.min(r * x, r * (x + w)) > -1 && Math.max(r * x, r * (x + w)) < largo + 1 && y > -medio && y + h < medio;
    // El que llega hasta la boca y asoma un poco dentro, se corta en ella.
    const hastaLaBoca = (b: Bordillo): Bordillo => {
      const [s0, s1] = [Math.min(r * b.x, r * (b.x + b.w)), Math.max(r * b.x, r * (b.x + b.w))];
      return s0 < -1 && s1 > 0 && cruza(b) && s1 < largo ? { ...b, x: r > 0 ? b.x : 0, w: -s0 } : b;
    };
    grupo('liso', (m) => {
      for (const { x, y, w, h } of bordillos.map(hastaLaBoca)) if (!bajoElTecho({ x, y, w, h })) m.caja([x, x + w], [y, y + h], [0, 7], hex('#1d1b1e'), hex('#0a090a'), FUERA_DE_AQUI, 0.1);
    });

    // El túnel por fuera: techo, costados y la fachada con su boca.
    const [x0, x1] = orden(0, largo);
    grupo('techo', (m) => m.cara([[x0, -medio, 0.6, alto], [x1, -medio, 0.6, alto], [x1, medio, 0.6, alto], [x0, medio, 0.6, alto]], COLOR.blanco, FUERA_DE_AQUI));
    const sombra: RGBA = [0.62, 0.6, 0.66, 1];
    const pared = (m: Malla, ax: number, ay: number, bx: number, by: number, desde: number, hasta: number, tinte: RGBA): void => {
      const l = Math.hypot(bx - ax, by - ay) / 24;
      m.cara([[ax, ay, 0.2, hasta], [bx, by, 0.2, hasta], [bx, by, 0.2, desde], [ax, ay, 0.2, desde]], tinte, FUERA_DE_AQUI, [0, -hasta / 24, l, -desde / 24]);
    };
    grupo('ladrillo', (m) => {
      for (const y of [-medio, medio]) pared(m, x0, y, x1, y, 0, alto, sombra);
      pared(m, 0, -medio, 0, -20, 0, alto, COLOR.blanco);
      pared(m, 0, 20, 0, medio, 0, alto, COLOR.blanco);
      pared(m, 0, -20, 0, 20, ALTO, alto, COLOR.blanco);
    });
    const antes = -0.5 * r;
    grupo('liso', (m) => {
      const tira = (y0: number, y1: number, z0: number, z1: number, color: RGBA, x = antes): void => m.cara([[x, y0, 0.2, z1], [x, y1, 0.2, z1], [x, y1, 0.2, z0], [x, y0, 0.2, z0]], color, FUERA_DE_AQUI);
      // Marco de la boca y cornisa.
      tira(-23, -20, 0, ALTO + 3, COLOR.negro);
      tira(20, 23, 0, ALTO + 3, COLOR.negro);
      tira(-23, 23, ALTO, ALTO + 3, COLOR.negro);
      tira(-medio, medio, alto - 2, alto, COLOR.negro);
      for (const y of [-medio, medio - 2]) tira(y, y + 2, 0, alto, COLOR.negro);
    });

    this.#interior(grupo, orden);

    const gl = this.#gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.#fijo);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(datos), gl.STATIC_DRAW);
  }

  #interior(grupo: (textura: Textura, llenar: (m: Malla) => void, cuando: Cuando) => void, orden: (a: number, b: number) => readonly [number, number]): void {
    const r = this.#rumbo;
    // Por tramos cortos, para que las caras largas puedan curvarse con la cuesta.
    const TRAMO = 25;
    const tramos = Array.from({ length: LARGO / TRAMO }, (_, i) => ({ caras: orden(i * TRAMO, (i + 1) * TRAMO), u0: (r * i * TRAMO) / 30, u1: (r * (i + 1) * TRAMO) / 30 }));
    /** Banda a lo largo del túnel entre dos bordes `[y, z]`. */
    const banda = (m: Malla, [ya, za]: readonly [number, number], [yb, zb]: readonly [number, number], color: RGBA, modo: number, v = 1): void => {
      for (const { caras: [a, b], u0, u1 } of tramos) m.cara([[a, ya, 0.3, za], [b, ya, 0.3, za], [b, yb, 0.3, zb], [a, yb, 0.3, zb]], color, modo, r > 0 ? [u0, 0, u1, v] : [u1, 0, u0, v]);
    };
    const v = ALTO / 24;
    grupo('asfalto', (m) => banda(m, [-20, 0], [20, 0], [0.9, 0.88, 1, 1], DENTRO, 40 / 30), 'dentro');
    grupo('ladrillo', (m) => {
      for (const y of [-20, 20]) banda(m, [y, ALTO], [y, 0], COLOR.blanco, DENTRO, v);
      banda(m, [-20, ALTO], [20, ALTO], [0.55, 0.5, 0.58, 1], DENTRO, 40 / 30);
    }, 'dentro');
    grupo('liso', (m) => {
      // Los bordes del camino siguen encendidos: es el mismo verde de fuera.
      for (const y of [-19.9, 18.3]) banda(m, [y, 0.3], [y + 1.6, 0.3], COLOR.neon, BRILLA);
      for (let s = 10; s < LARGO; s += 34) {
        const [c, d] = orden(s, s + 16);
        m.cara([[c, -1, 0.5, 0], [d, -1, 0.5, 0], [d, 1, 0.5, 0], [c, 1, 0.5, 0]], [1.3, 1.25, 1.1, 1], DENTRO);
      }
      for (let s = CADA / 2; s < LARGO; s += CADA) {
        const [c, d] = orden(s - 5, s + 5);
        for (const y of [-19.7, 17.9]) {
          m.caja([c, d], [y, y + 1.8], [30, 35], COLOR.lampara, COLOR.lampara, BRILLA);
          const [e, f] = orden(s - 7, s + 7);
          m.caja([e, f], [y, y + 1.9], [35, 36.5], COLOR.negro, COLOR.negro, DENTRO);
        }
      }
      // Costillas del techo de las que cuelgan las letras, y la salida.
      for (let i = 0; i < LETRAS.cuantas; i++) {
        const s = LETRAS.primera + i * LETRAS.cada;
        const [c, d] = orden(s, s + 5);
        m.caja([c, d], [-20, 20], [ALTO - 3.5, ALTO], COLOR.viga, COLOR.viga, DENTRO);
        for (const y of [-20, 17]) m.caja([c, d], [y, y + 3], [0, ALTO], COLOR.viga, COLOR.viga, DENTRO);
      }
      const x = this.#rumbo * LARGO;
      m.cara([[x, -20, 0.3, ALTO], [x, 20, 0.3, ALTO], [x, 20, 0.3, 0], [x, -20, 0.3, 0]], COLOR.blanco, BRILLA);
    }, 'dentro');
  }

  pintar(toma: Toma, ms: number): void {
    const gl = this.#gl;
    const { width, height } = gl.canvas;
    // Al principio la cámara está justo encima, que no es dentro.
    const dentro = toma.ojo[0] * this.#rumbo > -1 && toma.ojo[2] < ALTO;
    gl.viewport(0, 0, width, height);
    const [r, g, b] = CIELO;
    gl.clearColor(r, g, b, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT | gl.STENCIL_BUFFER_BIT);
    gl.disable(gl.STENCIL_TEST);
    gl.enable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.useProgram(this.#programa);
    const u = (nombre: string): WebGLUniformLocation | null => gl.getUniformLocation(this.#programa, nombre);
    const vista = camara(toma, width / height);
    gl.uniformMatrix4fv(u('u_vista'), false, vista);
    gl.uniform1f(u('u_alza'), toma.alza);
    gl.uniform3fv(u('u_ojo'), toma.ojo);
    gl.uniform3fv(u('u_cielo'), CIELO);
    gl.uniform1f(u('u_rumbo'), this.#rumbo);
    gl.uniform1f(u('u_luz'), toma.luz);
    gl.uniform1f(u('u_niebla'), toma.alza);
    gl.uniform1i(u('u_tex'), 0);

    if (!dentro) {
      this.#quietas((cuando) => cuando === 'fuera');
      // A partir de aquí solo se pinta en el hueco de la boca, y como si detrás de ella no hubiera nada.
      gl.enable(gl.STENCIL_TEST);
      gl.stencilFunc(gl.ALWAYS, 1, 1);
      gl.stencilOp(gl.KEEP, gl.KEEP, gl.REPLACE);
      gl.colorMask(false, false, false, false);
      gl.depthMask(false);
      this.#suelta('liso', (m) => m.cara([[0, -20, 0.2, ALTO], [0, 20, 0.2, ALTO], [0, 20, 0.2, 0], [0, -20, 0.2, 0]], COLOR.blanco, BRILLA), false);
      gl.stencilFunc(gl.EQUAL, 1, 1);
      gl.stencilOp(gl.KEEP, gl.KEEP, gl.KEEP);
      gl.depthMask(true);
      gl.depthFunc(gl.ALWAYS);
      gl.uniformMatrix4fv(u('u_vista'), false, IDENTIDAD);
      this.#suelta('liso', (m) => m.cara([[-1, -1, 0.99999, 0], [1, -1, 0.99999, 0], [1, 1, 0.99999, 0], [-1, 1, 0.99999, 0]], COLOR.blanco, BRILLA), false);
      gl.uniformMatrix4fv(u('u_vista'), false, vista);
      gl.depthFunc(gl.LESS);
      gl.colorMask(true, true, true, true);
    }
    this.#quietas((cuando) => cuando === 'dentro');

    this.#suelta('liso', (m) => this.#carroMacizo(m, toma));
    this.#suelta('carro', (m) => this.#carroEncima(m, toma));
    this.#suelta('liso', (m) => this.#letras(m, toma));
    // Lo que solo suma luz, al final y sin tapar nada.
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
    gl.depthMask(false);
    this.#suelta('halo', (m) => this.#halos(m, toma));
    this.#suelta('liso', (m) => this.#rayas(m, toma, ms));
    gl.depthMask(true);
  }

  #quietas(cuales: (cuando: Cuando) => boolean): void {
    const gl = this.#gl;
    this.#usar(this.#fijo);
    for (const { textura, desde, cuantos, cuando } of this.#quieta) {
      if (!cuales(cuando)) continue;
      gl.bindTexture(gl.TEXTURE_2D, this.#texturas.get(textura)!);
      gl.drawArrays(gl.TRIANGLES, desde, cuantos);
    }
  }

  #usar(buffer: WebGLBuffer): void {
    const gl = this.#gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    let salto = 0;
    [4, 2, 4, 1, 1].forEach((n, i) => {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, n, gl.FLOAT, false, POR_VERTICE * 4, salto * 4);
      salto += n;
    });
  }

  #suelta(textura: Textura, llenar: (m: Malla) => void, enElTunel = true): void {
    const gl = this.#gl;
    const m = new Malla(enElTunel ? this.#rumbo : null);
    llenar(m);
    if (!m.vertices) return;
    this.#usar(this.#vivo);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(m.datos), gl.DYNAMIC_DRAW);
    gl.bindTexture(gl.TEXTURE_2D, this.#texturas.get(textura)!);
    gl.drawArrays(gl.TRIANGLES, 0, m.vertices);
  }

  /** Cajas del carro. `a`: hacia el morro; `l`: a lo ancho. La cabina desaparece cuando la cámara se sienta dentro. */
  #carroMacizo(m: Malla, { s, ojo }: Toma): void {
    const r = this.#rumbo;
    const caja = (a0: number, a1: number, l0: number, l1: number, z0: number, z1: number, tapa: RGBA, lados: RGBA, modo = DENTRO): void => {
      const [x0, x1] = [r * (s + a0), r * (s + a1)];
      m.caja([Math.min(x0, x1), Math.max(x0, x1)], [l0, l1], [z0, z1], tapa, lados, modo, 0.6);
    };
    for (const a of [-8.5, 3.5]) for (const l of [-9.5, 6.5]) caja(a, a + 5, l, l + 3, 0, 5, COLOR.rueda, COLOR.rueda);
    const [vivo, oscuro] = [hex(this.#tono.vivo), hex(this.#tono.oscuro)];
    caja(-10, 9.5, -7, 7, 1.5, 7.6, vivo, vivo);
    for (const l of [-6, 3.5]) caja(-10.4, -10, l, l + 2.5, 4, 6, hex('#ff3b30'), hex('#ff3b30'), BRILLA);
    if (Math.abs(ojo[0] * r - s) < 24) return;
    caja(-6, 3, -5, 5, 7.6, 11, COLOR.cristal, COLOR.cristal);
    caja(-5, 1.5, -4.6, 4.6, 11, 11.8, oscuro, oscuro);
  }

  /** Su dibujo de siempre, visto desde arriba: es lo único que se ve de él antes de levantarse. */
  #carroEncima(m: Malla, { s, alza, ojo }: Toma): void {
    const r = this.#rumbo;
    const z = Math.abs(ojo[0] * r - s) < 24 ? 7.8 : mezclaAltura(alza);
    // El dibujo mira al norte: su alto es lo largo del carro.
    const esquina = (a: number, l: number): Esquina => [r * (s + a), r * l, 0.7, z];
    m.cara([esquina(9.5, -10), esquina(9.5, 10), esquina(-10.5, 10), esquina(-10.5, -10)], COLOR.blanco, DENTRO);
  }

  #letras(m: Malla, { letras }: Toma): void {
    const r = this.#rumbo;
    letras.forEach((v, i) => {
      const x = r * (LETRAS.primera + i * LETRAS.cada);
      const filas = GLIFOS[PALABRA[i]!]!;
      const [ancho, alto] = [4 * PUNTO, 7 * PUNTO];
      const techo = ALTO - 5;
      const placa = (margen: number, z: number, color: RGBA, modo: number): void => {
        const [l, h] = [ancho / 2 + margen, techo + margen];
        m.cara([[x - r * z, -l, 0.3, h], [x - r * z, l, 0.3, h], [x - r * z, l, 0.3, h - alto - 2 * margen], [x - r * z, -l, 0.3, h - alto - 2 * margen]], color, modo);
      };
      placa(2.6, 0.2, COLOR.negro, DENTRO);
      placa(1.7, 0.3, hex('#5b3a28'), DENTRO);
      // Al encenderse da un fogonazo y se queda en el amarillo del rótulo.
      const chispa = Math.max(0, 1 - Math.abs(v - 0.5) * 2);
      const color = COLOR.apagada.map((c, k) => c + ((v > 0.5 ? COLOR.rotulo : COLOR.encendida)[k]! - c) * Math.min(1, v * 3) + chispa * 0.4) as unknown as RGBA;
      filas.forEach((fila, f) =>
        [...fila].forEach((p, c) => {
          if (p !== '#') return;
          // Mirando hacia el fondo, la derecha es el sur si se va al este.
          const l0 = r * (c * PUNTO - ancho / 2);
          const l1 = l0 + r * PUNTO;
          const z = techo - f * PUNTO;
          m.cara([[x - r * 0.6, l0, 0.3, z], [x - r * 0.6, l1, 0.3, z], [x - r * 0.6, l1, 0.3, z - PUNTO], [x - r * 0.6, l0, 0.3, z - PUNTO]], conAlfa(color, 1), v > 0 ? BRILLA : DENTRO);
        }),
      );
    });
  }

  #halos(m: Malla, { letras, luz, ojo }: Toma): void {
    const r = this.#rumbo;
    /** De frente a la cámara. */
    const mancha = (s: number, l: number, z: number, medio: number, color: RGBA, alfa: number): void => {
      if (alfa > 0.01) m.cara([[r * s, l - medio, 0.3, z + medio], [r * s, l + medio, 0.3, z + medio], [r * s, l + medio, 0.3, z - medio], [r * s, l - medio, 0.3, z - medio]], conAlfa(color, alfa), BRILLA);
    };
    const desde = ojo[0] * r;
    // De atrás hacia delante no hace falta: solo suman.
    for (let s = CADA / 2; s < LARGO; s += CADA) {
      if (s < desde + 4 || s > desde + 700) continue;
      for (const l of [-17, 17]) mancha(s, l, 32.5, 13, COLOR.lampara, 0.34);
    }
    letras.forEach((v, i) => mancha(LETRAS.primera + i * LETRAS.cada - 1.5, 0, ALTO - 12, 26, COLOR.rotulo, 0.5 * v));
    mancha(LARGO - 1, 0, ALTO / 2, 26 + 120 * luz, COLOR.blanco, 0.35 + 0.65 * luz);
    mancha(LARGO - 2, 0, ALTO / 2, 60 + 420 * luz ** 2, hex('#fff1cf'), 0.9 * luz ** 1.5);
  }

  /** Líneas de velocidad pegadas a las paredes, que se alargan con el turbo. */
  #rayas(m: Malla, { ojo, turbo }: Toma, ms: number): void {
    if (turbo <= 0) return;
    const r = this.#rumbo;
    const VENTANA = 420;
    const desde = ojo[0] * r;
    for (let i = 0; i < 46; i++) {
      const s = desde + VENTANA - ((ms * (0.5 + 0.7 * azar(i, 1)) * (1 + turbo) + azar(i, 2) * VENTANA) % VENTANA);
      const largo = 10 + 70 * turbo * azar(i, 3);
      const a = 2 * Math.PI * azar(i, 4);
      const [l, z] = [Math.cos(a) * 17.5, 23 + Math.sin(a) * 19];
      const color = i % 3 ? COLOR.lampara : COLOR.blanco;
      m.cara([[r * s, l, 0.3, z + 0.35], [r * (s + largo), l, 0.3, z + 0.35], [r * (s + largo), l, 0.3, z - 0.35], [r * s, l, 0.3, z - 0.35]], conAlfa(color, 0.55 * turbo), BRILLA);
    }
  }

  /** Suelta la tarjeta gráfica: los navegadores solo dejan unos pocos contextos a la vez. */
  cerrar(): void {
    this.#gl.getExtension('WEBGL_lose_context')?.loseContext();
  }
}

/** El dibujo va al ras del suelo y sube hasta la chapa. */
const mezclaAltura = (alza: number): number => 7.8 * Math.min(1, alza + 0.001);

function compilar(gl: WebGL2RenderingContext): WebGLProgram {
  const programa = gl.createProgram();
  for (const [tipo, codigo] of [[gl.VERTEX_SHADER, VERTICES], [gl.FRAGMENT_SHADER, FRAGMENTOS]] as const) {
    const s = gl.createShader(tipo)!;
    gl.shaderSource(s, codigo);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? 'sombreador');
    gl.attachShader(programa, s);
  }
  gl.linkProgram(programa);
  if (!gl.getProgramParameter(programa, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(programa) ?? 'programa');
  return programa;
}

/** Vista y perspectiva juntas, por columnas. */
function camara({ ojo, frente, arriba, campo }: Toma, aspecto: number): Float32Array {
  const [f, u] = [frente, arriba];
  // `y` va al sur: los ejes son zurdos, y la derecha es arriba × frente.
  const d: Punto3 = [u[1] * f[2] - u[2] * f[1], u[2] * f[0] - u[0] * f[2], u[0] * f[1] - u[1] * f[0]];
  const en = (e: Punto3): number => -(e[0] * ojo[0] + e[1] * ojo[1] + e[2] * ojo[2]);
  const [cerca, lejos] = [0.8, 4000];
  const q = 1 / Math.tan(campo / 2);
  const [pz, pw] = [(lejos + cerca) / (cerca - lejos), (2 * lejos * cerca) / (cerca - lejos)];
  // Por filas: x' = q/aspecto · d; y' = q · u; z' = pz · (-f) + pw; w' = f.
  const filas = [
    [...d.map((v) => (v * q) / aspecto), (en(d) * q) / aspecto],
    [...u.map((v) => v * q), en(u) * q],
    [...f.map((v) => -v * pz), -en(f) * pz + pw],
    [...f, en(f)],
  ];
  return new Float32Array([0, 1, 2, 3].flatMap((c) => filas.map((fila) => fila[c]!)));
}
