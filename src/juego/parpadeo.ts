// El aviso de que el escudo se acaba: se ve y no se ve, cada vez más despacio, hasta que desaparece (plan, 5.9).
import { ESCUDO } from './ajustes.ts';

/** Cuánto se ve el escudo, de 0 a 1, cuando le quedan `queda` ms. Cada parpadeo empieza apagándose y acaba encendido: desaparece del todo justo al vencerse. */
export function aguanteDelEscudo(queda: number): number {
  let hasta = ESCUDO.parpadeos.reduce((suma, ms) => suma + ms, 0);
  if (queda >= hasta) return 1;
  for (const ms of ESCUDO.parpadeos) {
    const van = hasta - queda;
    hasta -= ms;
    if (queda < hasta) continue;
    const apagado = ms * ESCUDO.apagado;
    return van < apagado ? 1 - suave(van / ESCUDO.cambiaMs) : suave((van - apagado) / ESCUDO.cambiaMs);
  }
  return 1;
}

function suave(t: number): number {
  const v = Math.min(1, Math.max(0, t));
  return v * v * (3 - 2 * v);
}
