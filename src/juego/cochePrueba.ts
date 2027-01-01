// Coche para probar la etapa 2 mientras no haya tiendas (plan de la etapa 2, T10.1 y T10.2). Se pide en la dirección, con `?dev` o con
// `npm run dev`: `?dev&coche=todoterreno&mejorado`, o a medida, `?dev&coraza=3&resiste=fuego`. Se quita cuando los coches se puedan comprar.
//
// Con `?dev`, el `coche` se regala a la partida de desarrollo, y es suyo de verdad: lo que pierda de coraza en un nivel, perdido está. Lo
// demás, y un nivel abierto con `?nivel=`, no toca ninguna partida.
import { cocheDe, SIN_MEJORAS, TOPES, vehiculoCon } from '../nucleo/coches.ts';
import { cocheNuevo, usarCoche, type Partida } from '../nucleo/partida.ts';
import type { Jugador } from '../nucleo/sim/estado.ts';
import { RESISTENCIAS, type Vehiculo } from '../nucleo/vehiculos.ts';

/**
 * `null` si la dirección no pide ninguno. `coche` es uno del catálogo, y con `mejorado` lleva todas las mejoras que admite. `coraza` y
 * `resiste`, que admite varias separadas por comas, cambian lo que tenga. Se entra con él recién reparado.
 */
export function cocheDePrueba(direccion: string): ((jugador: Jugador) => Jugador) | null {
  const parametros = new URLSearchParams(direccion);
  const coche = cocheDe(parametros.get('coche') ?? '');
  const pedida = Number.parseInt(parametros.get('coraza') ?? '', 10);
  const resiste = (parametros.get('resiste') ?? '').split(',');
  const resistencias = RESISTENCIAS.filter((r) => resiste.includes(r));
  const cambios: Partial<Vehiculo> = {
    ...(coche && vehiculoCon(coche, parametros.has('mejorado') ? coche.admite : SIN_MEJORAS)),
    ...(pedida > 0 && { corazaMax: Math.min(TOPES.coraza, pedida) }),
    ...(resistencias.length > 0 && { resistencias }),
  };
  if (!Object.keys(cambios).length) return null;
  return (jugador) => {
    const vehiculo = { ...jugador.vehiculo, ...cambios };
    // Si le faltaba alguna llanta, le sigue faltando.
    const faltan = jugador.vehiculo.llantas - jugador.bolsa.llanta;
    return { ...jugador, vehiculo, energia: vehiculo.energiaMax, coraza: vehiculo.corazaMax, bolsa: { ...jugador.bolsa, llanta: Math.max(0, vehiculo.llantas - faltan) } };
  };
}

/** `null` si la dirección no pide un `coche` del catálogo. Si ya se tenía, sigue como estaba, salvo por las mejoras que le falten. */
export function cocheRegalado(direccion: string): ((partida: Partida) => Partida) | null {
  const parametros = new URLSearchParams(direccion);
  const id = parametros.get('coche') ?? '';
  const coche = cocheDe(id);
  if (!coche) return null;
  const mejoras = parametros.has('mejorado') ? coche.admite : null;
  return (partida) => {
    const tenia = Object.hasOwn(partida.coches, id) ? partida.coches[id]! : null;
    const nuevo = mejoras ? { coraza: vehiculoCon(coche, mejoras).corazaMax, mejoras } : cocheNuevo(id);
    const suyo = !tenia ? nuevo : mejoras && JSON.stringify(tenia.mejoras) !== JSON.stringify(mejoras) ? { ...tenia, mejoras } : tenia;
    return usarCoche(suyo === tenia ? partida : { ...partida, coches: { ...partida.coches, [id]: suyo } }, id);
  };
}

/** `?dev&abierto`: todos los caminos del mapa abiertos, sin dar por completado ningún nivel. */
export const caminosAbiertos = (direccion: string): boolean => new URLSearchParams(direccion).has('abierto');

/** Permisos de chatarrería con los que empieza la partida de desarrollo: `?dev&permisos=3`. */
export function permisosDePrueba(direccion: string): number {
  const n = Number.parseInt(new URLSearchParams(direccion).get('permisos') ?? '', 10);
  return n > 0 ? Math.min(9, n) : 0;
}
