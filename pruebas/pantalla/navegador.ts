// Abre el juego de verdad en un navegador, para las pruebas en pantalla (plan, 5.28). Usa el que haya instalado, sin ventana y con un perfil
// vacío: no toca las partidas de quien las pasa. El tiempo no corre solo: avanza cuando la prueba lo dice, y así sale siempre lo mismo.
import { mkdtempSync, rmSync } from 'node:fs';
import type {} from '../../src/juego/desarrollo.ts'; // `window.__juego`
import { tmpdir } from 'node:os';
import { chromium, type Browser, type BrowserContext, type Page } from 'playwright-core';
import { build, createServer, preview } from 'vite';

/** Donde se ve. Con `dedo`, como en un celular. */
export interface Ventana {
  readonly ancho: number;
  readonly alto: number;
  readonly dedo?: true;
}

export const VENTANAS = {
  computadora: { ancho: 1280, alto: 720 },
  pequena: { ancho: 900, alto: 600 },
  dePie: { ancho: 375, alto: 812, dedo: true },
  tumbado: { ancho: 812, alto: 375, dedo: true },
} as const satisfies Record<string, Ventana>;

export interface Abrir {
  /** La página y lo que lleva detrás: `?dev&abierto`. */
  readonly ruta?: string;
  readonly ventana?: Ventana;
  /** Lo que ya hay guardado en el navegador. */
  readonly guardado?: Readonly<Record<string, string>>;
}

/** Lo que se espera, como mucho, a que cargue algo. */
const CARGA_MS = 10_000;

/** El juego servido: `dev`, como al desarrollar, con `window.__juego`; `publicado`, lo que se sube a la web. */
export type Version = 'dev' | 'publicado';

const RAIZ = new URL('../../', import.meta.url).pathname.replace(/^\/(?=[A-Za-z]:)/, '');

/** Un navegador y un servidor propios para un archivo de pruebas. */
export class Navegador {
  readonly #navegador: Browser;
  readonly #direccion: string;
  readonly #parar: () => Promise<void>;
  #abiertas: BrowserContext[] = [];

  private constructor(navegador: Browser, direccion: string, parar: () => Promise<void>) {
    this.#navegador = navegador;
    this.#direccion = direccion;
    this.#parar = parar;
  }

  static async abrir(version: Version, raiz = RAIZ): Promise<Navegador> {
    const [navegador, servidor] = await Promise.all([lanzar(), version === 'dev' ? servirDev(raiz) : servirPublicado(raiz)]);
    return new Navegador(navegador, servidor.direccion, servidor.parar);
  }

  /** Abre una página nueva, sin nada de las anteriores. */
  async pagina({ ruta = '', ventana = VENTANAS.computadora, guardado = {} }: Abrir = {}): Promise<Pantalla> {
    const contexto = await this.#navegador.newContext({
      viewport: { width: ventana.ancho, height: ventana.alto }, hasTouch: ventana.dedo ?? false, isMobile: ventana.dedo ?? false, locale: 'es', timezoneId: 'UTC',
    });
    this.#abiertas.push(contexto);
    const pagina = await contexto.newPage();
    const pantalla = new Pantalla(pagina);
    await pagina.clock.install({ time: new Date('2027-01-01T12:00:00Z') });
    await pagina.clock.pauseAt(new Date('2027-01-01T12:00:01Z'));
    await pagina.addInitScript(preparar, guardado);
    await pagina.goto(this.#direccion + ruta, { waitUntil: 'load' });
    return pantalla;
  }

  /** Cierra las páginas abiertas: entre una prueba y otra no queda nada. */
  async limpiar(): Promise<void> {
    for (const c of this.#abiertas.splice(0)) await c.close();
  }

  async cerrar(): Promise<void> {
    await this.limpiar();
    await this.#navegador.close();
    await this.#parar();
  }
}

/** Chrome o, si no está, Edge, que viene con Windows. */
async function lanzar(): Promise<Browser> {
  // Donde no hay tarjeta gráfica, como en los equipos de GitHub, dibuja el procesador.
  const opciones = { headless: true, args: ['--enable-unsafe-swiftshader', '--mute-audio'] };
  try {
    return await chromium.launch({ ...opciones, channel: 'chrome' });
  } catch {
    return chromium.launch({ ...opciones, channel: 'msedge' });
  }
}

interface Servidor {
  readonly direccion: string;
  readonly parar: () => Promise<void>;
}

/** Con su propia carpeta de trabajo: el servidor de desarrollo que pueda haber en marcha usa la suya. */
async function servirDev(root: string): Promise<Servidor> {
  const cacheDir = mkdtempSync(`${tmpdir()}/eureka-dev-`);
  const servidor = await createServer({ root, cacheDir, logLevel: 'error', server: { port: 0, host: '127.0.0.1', hmr: false, watch: null } });
  await servidor.listen();
  return {
    direccion: servidor.resolvedUrls!.local[0]!,
    parar: async () => {
      await servidor.close();
      rmSync(cacheDir, { recursive: true });
    },
  };
}

async function servirPublicado(root: string): Promise<Servidor> {
  const outDir = mkdtempSync(`${tmpdir()}/eureka-web-`);
  // Vitest dice que esto es una prueba, y así saldría con lo que solo hay al desarrollar.
  const { NODE_ENV } = process.env;
  process.env.NODE_ENV = 'production';
  await build({ root, logLevel: 'error', build: { outDir, emptyOutDir: true } });
  process.env.NODE_ENV = NODE_ENV;
  const servidor = await preview({ root, logLevel: 'error', build: { outDir }, preview: { port: 0, host: '127.0.0.1' } });
  return {
    direccion: servidor.resolvedUrls!.local[0]!,
    parar: async () => {
      await servidor.close();
      rmSync(outDir, { recursive: true });
    },
  };
}

/** Corre en la página antes que nada: pone lo guardado, quita el azar y hace que las animaciones sigan el reloj de la prueba. */
function preparar(guardado: Readonly<Record<string, string>>): void {
  if (!sessionStorage.getItem('preparada')) {
    for (const [clave, valor] of Object.entries(guardado)) localStorage.setItem(clave, valor);
    sessionStorage.setItem('preparada', 'si');
  }
  let semilla = 7;
  Math.random = () => {
    semilla = (semilla * 48271) % 2147483647;
    return semilla / 2147483647;
  };
  let antes = performance.now();
  const paso = (): void => {
    const ahora = performance.now();
    for (const a of document.getAnimations()) {
      if (a.playState === 'finished') continue;
      const va = Number(a.currentTime ?? 0);
      if (a.playState !== 'paused') {
        // Recién empezada: cuenta desde ahora.
        a.pause();
        a.currentTime = Math.min(va, 0);
        continue;
      }
      const fin = Number(a.effect?.getComputedTiming().endTime ?? 0);
      const sigue = va + ahora - antes;
      if (Number.isFinite(fin) && sigue >= fin) a.finish();
      else a.currentTime = sigue;
    }
    antes = ahora;
    requestAnimationFrame(paso);
  };
  requestAnimationFrame(paso);
}

/** Una página abierta. */
export class Pantalla {
  readonly pagina: Page;
  /** Lo que ha fallado en la página, aunque no se vea. */
  readonly errores: string[] = [];

  constructor(pagina: Page) {
    this.pagina = pagina;
    pagina.on('pageerror', (e) => this.errores.push(e.message));
    pagina.on('console', (m) => {
      if (m.type() === 'error') this.errores.push(m.text());
    });
  }

  /** Deja pasar ese tiempo, en ms. */
  async avanzar(ms: number): Promise<void> {
    await this.pagina.clock.runFor(ms);
  }

  /** Deja pasar tiempo hasta que se cumpla. Falla si no pasa en `max` ms del juego, ni en los segundos de verdad que pueda tardar en cargar. */
  async hasta(que: string, seCumple: () => Promise<boolean>, max = 15_000, cada = 200): Promise<void> {
    const empezo = Date.now();
    for (let t = 0; t <= max || Date.now() - empezo < CARGA_MS; t += cada) {
      if (await seCumple()) return;
      await this.avanzar(cada);
      await new Promise((listo) => setTimeout(listo, 5)); // lo que se esté cargando necesita un respiro
    }
    throw new Error(`No llega a pasar: ${que}. Se ve: ${await this.texto()}. Errores: ${this.errores.join(' | ') || 'ninguno'}`);
  }

  /** Pulsa una tecla, o varias a la vez (`Control+KeyZ`), y la suelta. `ms`: lo que la mantiene. */
  async tecla(codigo: string, ms = 50): Promise<void> {
    const teclas = codigo.split('+');
    for (const t of teclas) await this.pagina.keyboard.down(t);
    await this.avanzar(ms);
    for (const t of teclas.reverse()) await this.pagina.keyboard.up(t);
    await this.avanzar(20);
  }

  async seVe(selector: string): Promise<boolean> {
    return this.pagina.locator(selector).first().isVisible();
  }

  /** Lo que se lee, sin saltos de línea. */
  async texto(selector = 'body'): Promise<string> {
    return (await this.pagina.locator(selector).first().innerText()).replace(/\s+/g, ' ').trim();
  }

  /** Pulsa el botón que dice eso. */
  async pulsar(texto: string): Promise<void> {
    await this.pagina.locator('button:visible', { hasText: texto }).first().click({ timeout: 3000 });
    await this.avanzar(50);
  }

  /** Lo que hay guardado en el navegador con esa clave, ya leído. */
  async guardado<T>(clave: string): Promise<T | null> {
    const texto = await this.pagina.evaluate((c) => localStorage.getItem(c), clave);
    return texto === null ? null : (JSON.parse(texto) as T);
  }
}
