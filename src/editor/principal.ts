import './editor.css';
import { Editor } from './Editor.ts';

const sesion = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
const CERROJO = 'editor:sesion:';

/** Páginas del editor abiertas ahora mismo. Cada una mantiene un cerrojo, que el navegador suelta al cerrarla, también si se cuelga. */
async function sesionesVivas(): Promise<ReadonlySet<string>> {
  if (!('locks' in navigator)) return new Set(); // sin ellos, se ofrecería también lo de otra pestaña abierta
  void navigator.locks.request(CERROJO + sesion, () => new Promise(() => {}));
  const { held = [] } = await navigator.locks.query();
  return new Set(held.flatMap(({ name }) => (name?.startsWith(CERROJO) ? [name.slice(CERROJO.length)] : [])));
}

const editor = new Editor(document.querySelector<HTMLElement>('#editor')!, sesion);
// Solo al desarrollar: `editor.nivel` en la consola enseña el nivel que se está editando.
if (import.meta.env.DEV) Object.assign(window, { editor });

const vivas = await sesionesVivas();
await editor.empezar(new URLSearchParams(location.search).get('nivel') ?? 'n1');
editor.ofrecer(vivas);
