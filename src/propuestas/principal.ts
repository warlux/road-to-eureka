// Página para comparar las propuestas de portada: http://localhost:5173/propuestas.html. Provisional: se borra al elegir (plan, T8.5).
import { OPCIONES, type Escena, type EstadoMenu } from './comun.ts';
import { Carretera } from './carretera.ts';
import { Mapa } from './mapa.ts';
import { Noche } from './noche.ts';

const donde = document.querySelector('#escenas')!;
const lienzo = (): HTMLCanvasElement => {
  const c = document.createElement('canvas');
  donde.append(c);
  return c;
};
const escenas: readonly Escena[] = [new Carretera(lienzo()), new Mapa(lienzo()), new Noche(lienzo())];
const menu: EstadoMenu = { elegida: 0, panel: null, fila: 0, volumen: 8, sacudida: true, sale: null };
let cual = Math.min(escenas.length, Math.max(1, Number(new URLSearchParams(location.search).get('v')) || 1)) - 1;

const barra = document.querySelector('#barra')!;
const botones = escenas.map((e, i) => {
  const b = document.createElement('button');
  b.type = 'button';
  b.innerHTML = `<b>${i + 1}</b> `;
  b.append(e.nombre);
  b.addEventListener('click', () => ver(i));
  barra.append(b);
  return b;
});
const idea = document.createElement('span');
barra.append(idea);

function ver(i: number): void {
  cual = i;
  Object.assign(menu, { panel: null, sale: null, fila: 0 });
  escenas.forEach((_, j) => ((donde.children[j] as HTMLElement).style.display = j === i ? 'block' : 'none'));
  botones.forEach((b, j) => {
    b.setAttribute('aria-pressed', String(j === i));
    b.blur();
  });
  idea.textContent = escenas[i]!.idea;
  history.replaceState(null, '', `?v=${i + 1}`);
}

function aceptar(): void {
  if (menu.sale !== null) return;
  if (menu.panel) {
    if (menu.panel === 'opciones' && menu.fila === 1) menu.sacudida = !menu.sacudida;
    else if (menu.panel === 'controles' || menu.fila === 2) menu.panel = null;
  } else if (OPCIONES[menu.elegida] === 'OPCIONES' || OPCIONES[menu.elegida] === 'CONTROLES') Object.assign(menu, { panel: OPCIONES[menu.elegida] === 'OPCIONES' ? 'opciones' : 'controles', fila: 0 });
  else menu.sale = 0;
}

addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const horizontal = cual === 1 && !menu.panel; // en la segunda, las opciones están en fila
  const [antes, despues] = horizontal ? [['ArrowLeft', 'KeyA', 'ArrowUp'], ['ArrowRight', 'KeyD', 'ArrowDown']] : [['ArrowUp', 'KeyW'], ['ArrowDown', 'KeyS']];
  const n = antes!.includes(e.code) ? -1 : despues!.includes(e.code) ? 1 : 0;
  if (/^Digit[123]$/.test(e.code)) ver(Number(e.code.at(-1)) - 1);
  else if (e.code === 'Enter' || e.code === 'Space') aceptar();
  else if (e.code === 'Escape') Object.assign(menu, { panel: null, sale: null });
  else if (menu.sale !== null) return;
  else if (menu.panel === 'opciones' && (e.code === 'ArrowLeft' || e.code === 'ArrowRight')) {
    const d = e.code === 'ArrowRight' ? 1 : -1;
    if (menu.fila === 0) menu.volumen = Math.min(10, Math.max(0, menu.volumen + d));
    else if (menu.fila === 1) menu.sacudida = !menu.sacudida;
  } else if (n && menu.panel === 'opciones') menu.fila = (menu.fila + n + 3) % 3;
  else if (n && !menu.panel) menu.elegida = (menu.elegida + n + OPCIONES.length) % OPCIONES.length;
  else return;
  e.preventDefault();
});
const bajo = (e: PointerEvent): number => escenas[cual]!.zonas().findIndex((z) => e.clientX >= z.x && e.clientX <= z.x + z.w && e.clientY >= z.y && e.clientY <= z.y + z.h);
donde.addEventListener('pointermove', (e) => {
  const i = bajo(e as PointerEvent);
  (donde as HTMLElement).style.cursor = i >= 0 && !menu.panel ? 'pointer' : '';
  if (i >= 0 && !menu.panel && menu.sale === null) menu.elegida = i;
});
donde.addEventListener('click', (e) => {
  if (menu.panel) menu.panel = null;
  else if (bajo(e as PointerEvent) >= 0) aceptar();
});

let antes = performance.now();
const quieto = matchMedia('(prefers-reduced-motion: reduce)').matches;
let reloj = 0;
function cuadro(ahora: number): void {
  const dt = Math.min(0.05, (ahora - antes) / 1000);
  antes = ahora;
  if (!quieto) reloj += dt;
  if (menu.sale !== null && (menu.sale += dt) > 2.2) menu.sale = null; // aquí no hay juego: vuelve a la portada
  escenas[cual]!.pintar(reloj, dt, menu);
  requestAnimationFrame(cuadro);
}
ver(cual);
requestAnimationFrame(cuadro);
