// Aspecto de las pistas (plan, T3.1 y 9.2). La fase 8 lo refina cambiando estos valores.
// Medidas en px de mundo: una pista mide 100.

export interface Estilo {
  /** Color del pasillo según el estado de su bloque. */
  readonly pasillo: { readonly activo: string; readonly descubierto: string };
  /** Línea que rodea el pasillo por fuera. */
  readonly borde: { readonly color: string; readonly grosor: number };
  /** Brazo por el que solo se entra. La barrera es la línea a rayas que lo separa del centro. */
  readonly flecha: { readonly color: string; readonly barrera: string; readonly rayas: number };
  /** `brillo`: halo de los galones donde un salto lanza lejos. */
  readonly rampa: { readonly color: string; readonly grosor: number; readonly brillo: string };
  readonly tablero: { readonly color: string; readonly borde: string; readonly rotura: string };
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
  tablero: { color: '#3f48cc', borde: '#000000', rotura: '#e01010' },
  tunel: { techo: '#b97a57', luz: '#d29a78', borde: '#000000', boca: '#14100d', reja: '#d5dbe3', rotulo: '#ffdf6b' },
  abismo: ['#b97a57', '#95603f', '#6d452c', '#482c1b', '#28180e', '#000000'],
  agua: { fondo: '#0a24e6', anillos: ['#081cc0', '#061596', '#040e6c'], olas: '#8fa6ff' },
  velo: 'rgba(0, 0, 0, 0.35)',
  puerta: '#ff0000',
};
