// Ventana con todos los niveles y sus miniaturas (plan, T7.6).
import { elemento } from '../juego/dom.ts';
import { ErrorNivel, leerNivel, type Nivel } from '../nucleo/nivel.ts';
import type { NodoMundo } from '../nucleo/overworld.ts';
import { cuandoFue, type Borrador } from './borradores.ts';
import { abrirVentana, boton } from './Dialogo.ts';
import type { Imagenes } from './dibujo.ts';
import { pintarMiniatura } from './miniatura.ts';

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
      tarjeta.append(mal ? elemento('div', 'miniatura rota', '!') : miniatura(leido, imagenes), elemento('strong', '', mal ? id : (leido.nombre ?? id)), elemento('span', mal ? 'mal' : '', !mal && leido.nombre ? `${id}.json · ${datos}` : datos), elemento('small', '', notas.join(' · ')));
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

function miniatura(nivel: Nivel, imagenes: Imagenes): HTMLCanvasElement {
  const canvas = elemento('canvas', 'miniatura');
  pintarMiniatura(canvas, nivel, imagenes, MINIATURA);
  return canvas;
}
