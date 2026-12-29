// Lee las 56 clases P*.java de v1 (solo lectura) y guarda sus sólidos y flechas en pruebas/modelos-v1.json.
// Uso, desde la raíz del repo:  node herramientas/extraer-fixture-modelos.ts
// No usa src/nucleo a propósito: el fixture tiene que salir del Java.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';

const ORIGEN = new URL('../../JuegoWarlux/src/main/java/com/warlux/domain/pistas/modelo/', import.meta.url);
const DESTINO = new URL('../pruebas/modelos-v1.json', import.meta.url);
const LADO: Record<string, string> = { Norte: 'N', Sur: 'S', Este: 'E', Oeste: 'O' };

function capturas(texto: string, patron: RegExp): string[][] {
  return [...texto.matchAll(patron)].map((m) => m.slice(1).map((g) => g ?? ''));
}

function leerModelo(archivo: string): [string, { solidos: number[][]; flechas: string }] {
  const fuente = readFileSync(new URL(archivo, ORIGEN), 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
  const nombre = fuente.match(/nombre = "(\w+)"/)?.[1];
  if (!nombre) throw new Error(`${archivo}: sin nombre`);

  const rectangulos = new Map(
    capturas(fuente, /(\w+) = new Rectangle\(([^)]*)\)/g).map(([variable = '', valores = '']) => [
      variable,
      valores.split(',').map(Number),
    ]),
  );
  const solidos = capturas(fuente, /colisiones\.add\((\w+)\)/g).map(([variable = '']) => {
    const r = rectangulos.get(variable);
    if (!r || r.length !== 4 || !r.every(Number.isInteger)) throw new Error(`${archivo}: no se entiende ${variable}`);
    return r;
  });
  if (!solidos.length) throw new Error(`${archivo}: sin colisiones`);

  // En una intersección, las flechas son los brazos con paseInterseccionX o paseXCondicional.
  const flechas = /interseccion = true/.test(fuente)
    ? [...rectangulos.keys()]
        .filter((v) => /^paseInterseccion|Condicional$/.test(v))
        .map((v) => LADO[v.match(/Norte|Sur|Este|Oeste/)?.[0] ?? ''] ?? '')
    : [];

  return [nombre, { solidos, flechas: [...'NSEO'].filter((l) => flechas.includes(l)).join('') }];
}

const modelos = readdirSync(ORIGEN)
  .filter((f) => /^P\w+\.java$/.test(f))
  .sort()
  .map(leerModelo);
if (modelos.length !== 56 || new Set(modelos.map(([n]) => n)).size !== 56) {
  throw new Error(`Se esperaban 56 modelos distintos y hay ${modelos.length}`);
}

// Un modelo por línea, para que los cambios se lean bien.
const lineas = modelos.map(([nombre, datos]) => `  ${JSON.stringify(nombre)}: ${JSON.stringify(datos)}`);
writeFileSync(DESTINO, `{\n${lineas.join(',\n')}\n}\n`);
console.log(`${modelos.length} modelos guardados en pruebas/modelos-v1.json`);
