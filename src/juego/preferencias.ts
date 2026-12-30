// Opciones que no son del sonido (plan, T6.2). Se guardan aparte de la partida: borrarla no las pierde. Sin DOM: recibe el almacén.
export const ESTILOS = { clasico: 'Clásico' } as const;
export type EstiloVisual = keyof typeof ESTILOS;

export interface Preferencias {
  /** La cámara se sacude con los golpes. Aun así, no lo hace si el sistema pide movimiento reducido. */
  readonly sacudida: boolean;
  readonly estilo: EstiloVisual;
}

export const CLAVE_PREFERENCIAS = 'opciones:juego';
export const PREFERENCIAS_DE_FABRICA: Preferencias = { sacudida: true, estilo: 'clasico' };

type Almacen = Pick<Storage, 'getItem' | 'setItem'>;

/** Lo que falte o esté estropeado vale lo de fábrica. */
export function leerPreferencias(almacen: () => Almacen): Preferencias {
  try {
    const { sacudida, estilo } = JSON.parse(almacen().getItem(CLAVE_PREFERENCIAS) ?? '{}') as Partial<Record<keyof Preferencias, unknown>>;
    return {
      sacudida: typeof sacudida === 'boolean' ? sacudida : PREFERENCIAS_DE_FABRICA.sacudida,
      estilo: typeof estilo === 'string' && Object.hasOwn(ESTILOS, estilo) ? (estilo as EstiloVisual) : PREFERENCIAS_DE_FABRICA.estilo,
    };
  } catch {
    return PREFERENCIAS_DE_FABRICA;
  }
}

/** Sin permiso para guardar, el cambio vale hasta recargar. */
export function guardarPreferencias(almacen: () => Almacen, preferencias: Preferencias): void {
  try {
    almacen().setItem(CLAVE_PREFERENCIAS, JSON.stringify(preferencias));
  } catch {
    // Navegación privada o almacén lleno.
  }
}
