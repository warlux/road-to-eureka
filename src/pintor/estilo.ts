// Aspecto de las pistas (plan, T3.1 y 9.2). La fase 8 lo refina cambiando estos valores.
// Medidas en px de mundo: una pista mide 100.

export interface MaderaPuente {
  readonly tablas: readonly string[];
  readonly luz: string;
  readonly veta: string;
  readonly canto: string;
  readonly cuerda: string;
  readonly poste: string;
}

export interface Estilo {
  /** Color del pasillo según el estado de su bloque. */
  readonly pasillo: { readonly activo: string; readonly descubierto: string };
  /** Línea que rodea el pasillo por fuera. */
  readonly borde: { readonly color: string; readonly grosor: number };
  /** Brazo por el que solo se entra. La barrera es la línea a rayas que lo separa del centro. */
  readonly flecha: { readonly color: string; readonly barrera: string; readonly rayas: number };
  /** `brillo`: halo de los galones donde un salto lanza lejos. */
  readonly rampa: { readonly color: string; readonly grosor: number; readonly brillo: string };
  /** Madera vieja. `sombra`: la que da sobre el camino de abajo, de lejos y debajo. `apagado`: con su bloque apagado. */
  readonly puente: MaderaPuente & { readonly sombra: readonly [string, string]; readonly apagado: MaderaPuente };
  readonly tunel: {
    readonly techo: string;
    readonly luz: string;
    readonly borde: string;
    readonly boca: string;
    readonly reja: string;
    readonly rotulo: string;
  };
  /** Anillos, de fuera adentro. */
  readonly abismo: readonly string[];
  readonly agua: { readonly fondo: string; readonly anillos: readonly string[]; readonly olas: string };
  /** Velo sobre el abismo y el agua cuando su bloque no es el activo. */
  readonly velo: string;
  readonly puerta: string;
}

export const ESTILO_V1: Estilo = {
  pasillo: { activo: '#11fe00', descubierto: '#fef200' },
  borde: { color: '#000000', grosor: 3 },
  flecha: { color: '#8a2f00', barrera: '#8a2f00', rayas: 8 },
  rampa: { color: '#e01010', grosor: 3, brillo: '#fffbd0' },
  puente: {
    tablas: ['#b98a54', '#a87a46', '#c2955f', '#9a7043'], luz: '#d9b27c', veta: '#7d5730', canto: '#3b2413', cuerda: '#e2c891', poste: '#7a4f2a',
    sombra: ['rgba(0, 0, 0, 0)', 'rgba(0, 0, 0, 0.54)'],
    apagado: { tablas: ['#8f6c43', '#826038', '#96734a', '#775735'], luz: '#a98b61', veta: '#5f4225', canto: '#2e1c0f', cuerda: '#b5a074', poste: '#5f3e21' },
  },
  tunel: { techo: '#b97a57', luz: '#d29a78', borde: '#000000', boca: '#14100d', reja: '#d5dbe3', rotulo: '#ffdf6b' },
  abismo: ['#b97a57', '#95603f', '#6d452c', '#482c1b', '#28180e', '#000000'],
  agua: { fondo: '#0a24e6', anillos: ['#081cc0', '#061596', '#040e6c'], olas: '#8fa6ff' },
  velo: 'rgba(0, 0, 0, 0.35)',
  puerta: '#ff0000',
};
