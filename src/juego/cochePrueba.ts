// Coche para probar la etapa 2 mientras no haya tiendas (plan de la etapa 2, T10.1 y T10.2). Se pide en la dirección, con `?dev` o con
// `npm run dev`: `?dev&coche=todoterreno&mejorado`, o a medida, `?dev&coraza=3&resiste=fuego`. Se quita cuando los coches se puedan comprar.
import { cocheDe, SIN_MEJORAS, TOPES, vehiculoCon } from '../nucleo/coches.ts';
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
