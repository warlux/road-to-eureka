// Genera src/datos/niveles/<id>.json a partir de referencia/niveles.json.
// Uso, desde la raíz del repo:  node herramientas/convertir-niveles.ts
// Sobrescribe n0, n1 y prueba: los cambios hechos en ellos, también desde el editor, se pierden.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { escribirNivel } from '../src/nucleo/nivel.ts';
import { convertirNivel, type NivelV1 } from './niveles-v1.ts';

const ORIGEN = new URL('../referencia/niveles.json', import.meta.url);
const DESTINO = new URL('../src/datos/niveles/', import.meta.url);

const { niveles } = JSON.parse(readFileSync(ORIGEN, 'utf8')) as { niveles: NivelV1[] };

mkdirSync(DESTINO, { recursive: true });
for (const v1 of niveles) {
  const nivel = convertirNivel(v1);
  writeFileSync(new URL(`${nivel.id}.json`, DESTINO), escribirNivel(nivel));
  console.log(`${nivel.id}: ${nivel.pistas.length} pistas`);
}
