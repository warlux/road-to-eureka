// Niveles que se pueden abrir. En la versión publicada, los del juego; al desarrollar, también los de pruebas (plan, 6.5).
import { NIVELES } from '../juego/niveles.ts';
import { leerNivel, type Nivel } from '../nucleo/nivel.ts';

const archivos: Readonly<Record<string, () => Promise<unknown>>> = import.meta.env.DEV ? import.meta.glob<unknown>('../datos/niveles/*.json', { import: 'default' }) : {};

/** Cada uno se lee al abrirlo: si está estropeado, los demás se abren igual. Lanza `ErrorNivel`. */
export const ABRIBLES: ReadonlyMap<string, () => Promise<Nivel>> = new Map([
  ...[...NIVELES].map(([id, nivel]) => [id, () => Promise.resolve(nivel)] as const),
  ...Object.entries(archivos).map(([ruta, leer]) => [/([^/]+)\.json$/.exec(ruta)![1]!, async () => leerNivel(await leer())] as const),
]);
