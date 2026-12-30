import './editor.css';
import { Editor } from './Editor.ts';
import { ABRIBLES } from './niveles.ts';

const editor = new Editor(document.querySelector<HTMLElement>('#editor')!);
// Solo al desarrollar: `editor.nivel` en la consola enseña el nivel que se está editando.
if (import.meta.env.DEV) Object.assign(window, { editor });

const pedido = new URLSearchParams(location.search).get('nivel') ?? '';
void editor.abrir(ABRIBLES.has(pedido) ? pedido : 'n1');
