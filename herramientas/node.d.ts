// Lo mínimo de Node que usan los scripts, para revisar sus tipos sin añadir @types/node.
declare module 'node:fs' {
  export function readFileSync(ruta: string | URL, codificacion: 'utf8'): string;
  export function writeFileSync(ruta: string | URL, datos: string): void;
  export function readdirSync(ruta: string | URL): string[];
  export function mkdirSync(ruta: string | URL, opciones: { recursive: true }): void;
}
