// Complemento de Vite de los niveles (plan, T7.6).
// - Da su texto como módulo: `virtual:niveles/mapa`, los de los nodos del mapa, que es lo único que se publica, y
//   `virtual:niveles/todos`, solo al desarrollar. Así un archivo roto no rompe la página, y guardar uno no recarga ninguna.
// - Solo en `npm run dev`, deja que el editor los lea y los guarde en `/__niveles`.
import { readFileSync } from 'node:fs';
import type { Plugin, ViteDevServer } from 'vite';
import { guardarNivel, leerTodos } from './archivos-niveles.ts';

const MAPA = 'virtual:niveles/mapa';
const TODOS = 'virtual:niveles/todos';
const RUTA = '/__niveles';
/** Un nivel de 200 × 200 lleno ocupa unos 4 MB. */
const PESO_MAX = 8_000_000;

/** Lo que se usa de una petición de Node, cuyos tipos no están instalados. */
interface Peticion {
  readonly method?: string;
  readonly headers: Cabeceras;
  on(suceso: 'data', oyente: (trozo: Uint8Array) => void): void;
  on(suceso: 'end', oyente: () => void): void;
}

type Cabeceras = Readonly<Record<string, string | string[] | undefined>>;

/** Por qué no se atiende una petición, o `null` si viene de una página de este mismo servidor. */
export function porQueNoSeAtiende(metodo: string, cabeceras: Cabeceras): string | null {
  const { origin, host, 'sec-fetch-site': sitio, 'content-type': tipo } = cabeceras;
  // El navegador pone estas cabeceras, y una página de otro sitio no las puede cambiar.
  if (sitio !== 'same-origin') return 'solo puede pedirlo el propio editor';
  if (metodo === 'GET') return null;
  if (metodo !== 'POST') return 'eso no se puede pedir';
  if (typeof origin !== 'string' || typeof host !== 'string' || (origin !== `http://${host}` && origin !== `https://${host}`)) return 'solo puede pedirlo el propio editor';
  return tipo === 'application/json' ? null : 'se esperaba JSON';
}

export function pluginNiveles(): Plugin {
  let raiz = '';
  let carpeta = '';
  let compila = false;
  const modulo = (id: string): string => `\0${id}`;
  return {
    name: 'niveles',
    configResolved({ root, command }) {
      raiz = root;
      carpeta = `${root}/src/datos/niveles`;
      compila = command === 'build';
    },
    resolveId: (id) => (id === MAPA || id === TODOS ? modulo(id) : null),
    load(id) {
      if (id !== modulo(MAPA) && id !== modulo(TODOS)) return null;
      const textos = Object.entries(leerTodos(carpeta));
      const { nodos } = JSON.parse(readFileSync(`${raiz}/src/datos/overworld.json`, 'utf8')) as { nodos: { nivel?: string }[] };
      const delMapa = new Set(nodos.map((n) => n.nivel));
      // Aunque algo pidiera todos por error, los de desarrollo no se publican.
      const van = id === modulo(TODOS) && !compila ? textos : textos.filter(([nivel]) => delMapa.has(nivel));
      return `export default ${JSON.stringify(Object.fromEntries(van))};`;
    },
    // Ha cambiado un nivel, desde el editor o a mano: ninguna página se recarga sola, y al recargarla se ve el nuevo.
    hotUpdate({ file }) {
      if (!file.startsWith(`${carpeta}/`)) return undefined;
      for (const id of [MAPA, TODOS]) {
        const m = this.environment.moduleGraph.getModuleById(modulo(id));
        if (m) this.environment.moduleGraph.invalidateModule(m);
      }
      return [];
    },
    configureServer: (servidor) => atender(servidor, () => carpeta),
  };
}

function atender({ middlewares }: ViteDevServer, carpeta: () => string): void {
  middlewares.use(RUTA, (entrante, respuesta) => {
    const peticion = entrante as unknown as Peticion;
    const responder = (codigo: number, datos: unknown): void => {
      respuesta.statusCode = codigo;
      respuesta.setHeader('Content-Type', 'application/json; charset=utf-8');
      respuesta.setHeader('Cache-Control', 'no-store');
      respuesta.end(JSON.stringify(datos));
    };
    const intentar = (hacer: () => void): void => {
      try {
        hacer();
      } catch (error) {
        responder(500, { estado: 'rechazado', motivo: `no se ha podido usar la carpeta de niveles (${(error as Error).message})` });
      }
    };
    const motivo = porQueNoSeAtiende(peticion.method ?? '', peticion.headers);
    if (motivo) return responder(403, { estado: 'rechazado', motivo });
    if (peticion.method === 'GET') return intentar(() => responder(200, leerTodos(carpeta())));

    const trozos: Uint8Array[] = [];
    let peso = 0;
    peticion.on('data', (trozo: Uint8Array) => {
      peso += trozo.length;
      if (peso <= PESO_MAX) trozos.push(trozo);
    });
    peticion.on('end', () => {
      if (peso > PESO_MAX) return responder(413, { estado: 'rechazado', motivo: 'el nivel es demasiado grande' });
      let datos: unknown;
      try {
        const todo = new Uint8Array(peso);
        let sitio = 0;
        for (const t of trozos) {
          todo.set(t, sitio);
          sitio += t.length;
        }
        datos = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(todo));
      } catch {
        return responder(400, { estado: 'rechazado', motivo: 'la petición no se entiende' });
      }
      intentar(() => {
        const resultado = guardarNivel(carpeta(), datos);
        responder({ guardado: 200, existe: 409, cambiado: 409, rechazado: 400 }[resultado.estado], resultado);
      });
    });
  });
}
