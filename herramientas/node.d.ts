// Lo mínimo de Node que usan los scripts, para revisar sus tipos sin añadir @types/node.
declare module 'node:fs' {
  interface Datos {
    isFile(): boolean;
  }
  export function readFileSync(ruta: string | URL, codificacion: 'utf8'): string;
  export function writeFileSync(ruta: string | URL | number, datos: string): void;
  export function readdirSync(ruta: string | URL): string[];
  export function mkdirSync(ruta: string | URL, opciones: { recursive: true }): void;
  export function mkdtempSync(prefijo: string): string;
  export function rmSync(ruta: string, opciones: { recursive: true }): void;
  export function existsSync(ruta: string): boolean;
  export function lstatSync(ruta: string): Datos;
  export function openSync(ruta: string, modo: 'r' | 'wx'): number;
  export function fsyncSync(archivo: number): void;
  export function closeSync(archivo: number): void;
  export function renameSync(de: string, a: string): void;
  export function unlinkSync(ruta: string): void;
}
declare const process: { readonly env: Record<string, string | undefined> };
declare module 'node:worker_threads' {
  export class Worker {
    constructor(codigo: string, opciones: { eval: true; workerData: unknown });
    terminate(): Promise<number>;
  }
}
declare module 'node:os' {
  export function tmpdir(): string;
}
