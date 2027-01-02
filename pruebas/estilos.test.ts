// Los estilos del juego: cada pantalla en su archivo, y sin nombres que valgan para dos cosas distintas. Ya pasó varias veces: una pantalla
// nueva usaba una clase corriente, como `lleno`, y heredaba sin querer lo de otra.
import { readdirSync, readFileSync } from 'node:fs';
import { expect, test } from 'vitest';

const CARPETA = 'src/juego';
const ESTILOS = `${CARPETA}/estilos`;
const leer = (ruta: string): string => readFileSync(ruta, 'utf8').replaceAll('\r\n', '\n');
const hojas = readdirSync(ESTILOS).map((f) => ({ nombre: f, texto: leer(`${ESTILOS}/${f}`).replace(/\/\*[\s\S]*?\*\//g, '') }));
const codigo = readdirSync(CARPETA).filter((f) => f.endsWith('.ts')).map((f) => ({ nombre: f, texto: leer(`${CARPETA}/${f}`) }));

/** Las que son la misma pieza en varias pantallas. Una nueva se añade aquí solo si de verdad lo es; si no, otro nombre o su contenedor delante. */
const COMPARTIDAS = new Set([
  'accesos', 'avisos', 'interfaz', 'logo', 'mandos', 'menu', 'panel', 'portada', 'velo', // cajas
  'bocadillo', 'habla', // quien habla
  'marcas', 'recarga', 'saltar', // los rombos de los secretos, la sombra de la recarga y «Pulsa para seguir»
]);

/** Los selectores de una hoja, uno a uno. */
const selectores = (texto: string): string[] =>
  [...texto.matchAll(/(?:^|[}{;])\s*([^{}@;]+)\{/g)].flatMap((m) => m[1]!.split(/,(?![^(]*\))/).map((s) => s.trim())).filter((s) => s && !/^(from|to|\d)/.test(s));

/** Empieza por una sola clase, sin nada que diga de qué pantalla es: vale allí donde se ponga. */
const suelta = (selector: string): string | undefined => /^\.([\w-]+)(?:\s|$)/.exec(selector.replace(/:{1,2}[\w-]+(\([^)]*\))?|\[[^\]]*\]/g, ''))?.[1];

/** Las clases que pone un archivo de código. */
function clasesDe(texto: string): Set<string> {
  const listas = [
    ...[...texto.matchAll(/\b(?:elemento|botonSuelto)\(\s*'[\w-]*',\s*(['`])([^'`]*)\1/g)].map((m) => m[2]!),
    ...[...texto.matchAll(/\bclase: (['`])([^'`]*)\1/g)].map((m) => m[2]!),
    ...[...texto.matchAll(/classList\.add\(([^)]*)\)/g)].flatMap((m) => [...m[1]!.matchAll(/'([\w-]+)'/g)].map((c) => c[1]!)),
    ...[...texto.matchAll(/classList\.toggle\('([\w-]+)'/g)].map((m) => m[1]!),
    ...[...texto.matchAll(/className = (['`])([^'`]*)\1/g)].map((m) => m[2]!),
  ];
  return new Set(listas.flatMap((l) => l.replace(/\$\{[^}]*\}/g, ' ').split(/\s+/)).filter(Boolean));
}

test('la hoja principal trae todas, una vez cada una, y no tiene reglas propias', () => {
  const principal = leer(`${CARPETA}/interfaz.css`).replace(/\/\*[\s\S]*?\*\//g, '');
  const traidas = [...principal.matchAll(/@import '\.\/estilos\/([\w-]+\.css)';/g)].map((m) => m[1]!);
  expect([...traidas].sort()).toEqual(hojas.map((h) => h.nombre).sort());
  expect(principal).not.toContain('{');
});

test('una clase suelta solo la ponen varias pantallas si es una pieza compartida', () => {
  const sueltas = new Set(hojas.flatMap((h) => selectores(h.texto).map(suelta)).filter((c) => c !== undefined));
  expect(sueltas.size).toBeGreaterThan(50);
  const choques = [...sueltas].flatMap((clase) => {
    const quienes = codigo.filter((f) => clasesDe(f.texto).has(clase)).map((f) => f.nombre);
    return quienes.length > 1 && !COMPARTIDAS.has(clase) ? [`.${clase} la ponen ${quienes.join(' y ')}`] : [];
  });
  expect(choques).toEqual([]);
});

test('ninguna se ha quedado sin usar', () => {
  const todo = codigo.map((f) => f.texto).join('\n');
  const usadas = new Set([...todo.matchAll(/[\w-]+/g)].map((m) => m[0]));
  const clases = new Set(hojas.flatMap((h) => selectores(h.texto).flatMap((s) => [...s.matchAll(/\.([a-zA-Z][\w-]*)/g)].map((m) => m[1]!))));
  expect([...clases].filter((c) => !usadas.has(c))).toEqual([]);
});

test('ningún archivo pasa de 1100 líneas: antes, se parte', () => {
  for (const h of hojas) expect(leer(`${ESTILOS}/${h.nombre}`).split('\n').length, h.nombre).toBeLessThan(1100);
});
