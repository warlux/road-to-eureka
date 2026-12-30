// Volumen y silencio (plan, 5.12). Se guardan aparte de la partida (T6.3). Sin DOM: recibe el almacén.
export interface OpcionesSonido {
  /** De 0 a 100. */
  readonly volumen: number;
  readonly silencio: boolean;
}

export const CLAVE_SONIDO = 'opciones:sonido';
export const SONIDO_DE_FABRICA: OpcionesSonido = { volumen: 80, silencio: false };
export const PASO_VOLUMEN = 10;

type Almacen = Pick<Storage, 'getItem' | 'setItem'>;

/** Lo que falte o esté estropeado vale lo de fábrica. */
export function leerOpciones(almacen: () => Almacen): OpcionesSonido {
  try {
    const { volumen, silencio } = JSON.parse(almacen().getItem(CLAVE_SONIDO) ?? '{}') as Partial<Record<keyof OpcionesSonido, unknown>>;
    return {
      volumen: typeof volumen === 'number' && volumen >= 0 && volumen <= 100 ? volumen : SONIDO_DE_FABRICA.volumen,
      silencio: typeof silencio === 'boolean' ? silencio : SONIDO_DE_FABRICA.silencio,
    };
  } catch {
    return SONIDO_DE_FABRICA;
  }
}

/** Sin permiso para guardar, el cambio vale hasta recargar. */
export function guardarOpciones(almacen: () => Almacen, opciones: OpcionesSonido): void {
  try {
    almacen().setItem(CLAVE_SONIDO, JSON.stringify(opciones));
  } catch {
    // Navegación privada o almacén lleno.
  }
}

/** Volumen a partir de una fracción de 0 a 1, ajustado al paso más cercano. También quita el silencio. */
export const conFraccion = (fraccion: number): OpcionesSonido => ({
  volumen: Math.min(100, Math.max(0, Math.round((fraccion * 100) / PASO_VOLUMEN) * PASO_VOLUMEN)),
  silencio: false,
});

/** Mover el volumen quita el silencio: quien lo sube quiere oír algo. */
export const conVolumen = ({ volumen }: OpcionesSonido, pasos: number): OpcionesSonido => ({
  volumen: Math.min(100, Math.max(0, volumen + pasos * PASO_VOLUMEN)),
  silencio: false,
});
