// El editor tiene dos modos (plan, 5.22). Normal: los niveles del jugador, que están en su navegador. Con `?dev`: los del juego, en sus archivos.
import { PARAMETRO_TUTORIAL, PIDE_DEV, recordarModo } from '../juego/modo.ts';
import './editor.css';
import { Editor } from './Editor.ts';
import { abrirSesion, sesionesVivas } from './sesiones.ts';

if (PIDE_DEV) recordarModo(true);
const editor = new Editor(document.querySelector<HTMLElement>('#editor')!, abrirSesion(), !PIDE_DEV);
// Solo al desarrollar: `editor.nivel` en la consola enseña el nivel que se está editando.
if (import.meta.env.DEV) Object.assign(window, { editor });

const vivas = await sesionesVivas();
const parametros = new URLSearchParams(location.search);
const pedido = parametros.get('nivel');
if (PIDE_DEV) {
  await editor.empezar(pedido ?? 'n1');
  await editor.ofrecer(vivas);
} else if (parametros.has(PARAMETRO_TUTORIAL)) editor.empezarTutorial();
else if (await editor.empezarPropio(pedido, vivas)) {
  await editor.ofrecer(vivas);
  if (pedido === null) await editor.invitar();
}
