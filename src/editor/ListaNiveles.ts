// Ventana con todos los niveles y sus miniaturas (plan, T7.6).
import { elemento } from '../juego/dom.ts';
import { ErrorNivel, leerNivel, type Nivel } from '../nucleo/nivel.ts';
import type { NodoMundo } from '../nucleo/overworld.ts';
import { cuandoFue, type Borrador } from './borradores.ts';
import { abrirVentana, boton } from './Dialogo.ts';
import { pintarNivel, trazarPlano, type Imagenes } from './dibujo.ts';

export type Eleccion =
  | { readonly tipo: 'abrir' | 'crear'; readonly nombre: string }
  | { readonly tipo: 'recuperar' | 'descartar'; readonly borrador: Borrador }
  | { readonly tipo: 'nuevo' | 'importar' | 'exportar' };

export interface DatosLista {
  readonly textos: Readonly<Record<string, string>>;
  /** Los que están abiertos, como están ahora. */
  readonly abiertos: ReadonlyMap<string, { readonly nivel: Nivel; readonly sinGuardar: boolean }>;
  readonly actual: string;
  readonly nodos: readonly NodoMundo[];
  readonly borradores: readonly Borrador[];
  readonly imagenes: Imagenes;
}

const MINIATURA = { ancho: 150, alto: 104 };

export function elegirNivel({ textos, abiertos, actual, nodos, borradores, imagenes }: DatosLista): Promise<Eleccion | null> {
  return abrirVentana<Eleccion>('Niveles', 'niveles', (cerrar) => {
    const lista = elemento('div', 'tarjetas');
    const ids = [...new Set([...Object.keys(textos), ...abiertos.keys()])];
    for (const id of ids) {
      const nodo = nodos.find((n) => n.nivel === id);
      const abierto = abiertos.get(id);
      const leido = abierto?.nivel ?? leer(textos[id]!);
      const tarjeta = boton('', () => cerrar({ tipo: 'abrir', nombre: id }), 'tarjeta');
      if (id === actual) tarjeta.setAttribute('aria-current', 'true');
      tarjeta.autofocus = id === actual;
      const mal = leido instanceof Error;
      const datos = mal ? 'No se puede leer' : `${leido.ancho} × ${leido.alto} · ${leido.pistas.length} pistas`;
      const notas = [...(nodo ? [nodo.nombre!] : []), ...(!mal && leido.desarrollo ? ['desarrollo'] : []), ...(abierto?.sinGuardar ? ['sin guardar'] : [])];
      tarjeta.append(mal ? elemento('div', 'miniatura rota', '!') : miniatura(leido, imagenes), elemento('strong', '', id), elemento('span', mal ? 'mal' : '', datos), elemento('small', '', notas.join(' · ')));
      lista.append(tarjeta);
    }
    // Los nodos del mapa que aún no tienen nivel: basta con guardarlo con ese nombre.
    for (const { nivel, nombre } of nodos) {
      if (!nivel || ids.includes(nivel)) continue;
      const tarjeta = boton('', () => cerrar({ tipo: 'crear', nombre: nivel }), 'tarjeta falta');
      tarjeta.append(elemento('div', 'miniatura', '+'), elemento('strong', '', nivel), elemento('span', '', 'Crearlo'), elemento('small', '', `${nombre}, por venir en el mapa`));
      lista.append(tarjeta);
    }
    const partes: Node[] = [];
    if (borradores.length) {
      const seccion = elemento('section', 'borradores');
      seccion.append(elemento('h3', '', 'Quedó sin guardar'));
      for (const b of borradores) {
        const fila = elemento('div', 'fila');
        fila.append(elemento('span', '', `${b.nombre}, ${cuandoFue(b.cuando, Date.now())} · ${b.nivel.pistas.length} pistas`), boton('Recuperar', () => cerrar({ tipo: 'recuperar', borrador: b })), boton('Descartar', () => cerrar({ tipo: 'descartar', borrador: b }), 'peligro'));
        seccion.append(fila);
      }
      partes.push(seccion);
    }
    const botones = elemento('div', 'botones');
    botones.append(boton('Nuevo', () => cerrar({ tipo: 'nuevo' })), boton('Importar un archivo…', () => cerrar({ tipo: 'importar' })), boton(`Exportar ${actual}`, () => cerrar({ tipo: 'exportar' })), boton('Cerrar', () => cerrar(null)));
    return [...partes, lista, botones];
  });
}

function leer(texto: string): Nivel | Error {
  try {
    return leerNivel(texto);
  } catch (error) {
    return error instanceof ErrorNivel ? error : new Error('no se puede leer');
  }
}

/** El nivel recortado a sus pistas, como en el juego. */
function miniatura(nivel: Nivel, imagenes: Imagenes): HTMLCanvasElement {
  const canvas = elemento('canvas', 'miniatura');
  const escala = window.devicePixelRatio || 1;
  const [ancho, alto] = [MINIATURA.ancho * escala, MINIATURA.alto * escala];
  Object.assign(canvas, { width: ancho, height: alto });
  const casillas = nivel.pistas.length ? nivel.pistas : [{ x: 0, y: 0 }, { x: nivel.ancho - 1, y: nivel.alto - 1 }];
  let [x0, y0, x1, y1] = [Infinity, Infinity, 0, 0];
  for (const { x, y } of casillas) [x0, y0, x1, y1] = [Math.min(x0, x), Math.min(y0, y), Math.max(x1, x + 1), Math.max(y1, y + 1)];
  const lado = Math.min(ancho / (x1 - x0 + 0.6), alto / (y1 - y0 + 0.6), 26 * escala);
  const encuadre = { x: Math.round(ancho / 2 - ((x0 + x1) / 2) * lado), y: Math.round(alto / 2 - ((y0 + y1) / 2) * lado), lado, escala };
  pintarNivel(canvas.getContext('2d')!, trazarPlano(nivel), imagenes, encuadre, { ancho, alto }, { colores: false, marcas: null, sinRejilla: true });
  return canvas;
}
