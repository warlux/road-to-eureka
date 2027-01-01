// Lo que se enseña de la etapa 2 (plan de la etapa 2, T13.2): con `?dev` o `npm run dev`, el maletero tiene su límite; a quien juega en la web, no.
import { afterEach, expect, test, vi } from 'vitest';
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
  const { segunEtapa } = await import('../src/juego/modo.ts');
  const jugador = jugadorInicial({ salto: 2 });
  expect(segunEtapa(jugador)).toEqual({ ...jugador, vehiculo: { ...jugador.vehiculo, maletero: caben } });
});
