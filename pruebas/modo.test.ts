// Lo que se enseña de la etapa 2 (plan de la etapa 2, T13.2): con `?dev` o `npm run dev`, el maletero tiene su límite y las llaves negras no
// salen de su nivel; para quien juega en la web, todo sigue como antes.
import { afterEach, expect, test, vi } from 'vitest';
import { jugadorDe, partidaNueva } from '../src/nucleo/partida.ts';
import { jugadorInicial } from '../src/nucleo/sim/estado.ts';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.resetModules();
});

test.each([['', false, Infinity], ['?dev', false, 3], ['', true, 3]])('con la dirección «%s» y npm run dev: %s, caben %s de cada cosa', async (search, dev, caben) => {
  vi.stubGlobal('location', { search });
  vi.stubEnv('DEV', dev);
  vi.resetModules();
  const { ETAPA_2, segunEtapa } = await import('../src/juego/modo.ts');
  expect(ETAPA_2).toBe(caben === 3);
  const jugador = jugadorInicial({ salto: 2 });
  expect(segunEtapa(jugador)).toEqual({ ...jugador, vehiculo: { ...jugador.vehiculo, maletero: caben } });
  // Entrando desde la partida, con dos llaves que sobraron en otro nivel.
  const nueva = partidaNueva('cruce');
  const partida = { ...nueva, bolsa: { ...nueva.bolsa, llaveN: 2 } };
  expect(segunEtapa(jugadorDe(partida), partida).bolsa.llaveN).toBe(ETAPA_2 ? 0 : 2);
});
