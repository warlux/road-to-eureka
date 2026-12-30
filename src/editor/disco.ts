// Los archivos de niveles vistos desde el editor (plan, T7.6). Al desarrollar los lee y los escribe `herramientas/plugin-niveles.ts`;
// en la versión publicada solo están los del mapa, y no se puede guardar.
import delMapa from 'virtual:niveles/mapa';

const RUTA = '/__niveles';

export type Textos = Readonly<Record<string, string>>;

/** Lo que responde el complemento. `texto`: lo que hay ahora en el archivo, o `null` si no existe. */
export type Respuesta =
  | { readonly estado: 'guardado'; readonly texto: string }
  | { readonly estado: 'existe' | 'cambiado'; readonly texto: string | null }
  | { readonly estado: 'rechazado'; readonly motivo: string };

export const PUEDE_GUARDAR: boolean = import.meta.env.DEV;

const SIN_SERVIDOR = 'no responde el servidor de desarrollo (npm run dev)';

/** El texto de cada nivel, tal como está ahora en su archivo. */
export async function leerNiveles(): Promise<Textos> {
  if (!PUEDE_GUARDAR) return delMapa;
  const respuesta = await fetch(RUTA).catch(() => null);
  if (!respuesta?.ok) throw new Error(SIN_SERVIDOR);
  return (await respuesta.json()) as Textos;
}

/** Solo escribe si en el archivo sigue estando `base`, o si con `null` no existe todavía. */
export async function guardarEnDisco(id: string, texto: string, base: string | null): Promise<Respuesta> {
  try {
    const respuesta = await fetch(RUTA, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, texto, base }) });
    return (await respuesta.json()) as Respuesta;
  } catch {
    return { estado: 'rechazado', motivo: SIN_SERVIDOR };
  }
}
