// Lo que se ve detrás de la portada (plan, 5.16): un nivel pequeño que se juega solo, una y otra vez.
import { expect, test } from 'vitest';
import portada from '../src/datos/portada.json';
import { Piloto } from '../src/juego/piloto.ts';
import { analizar } from '../src/nucleo/analisis.ts';
import { leerNivel } from '../src/nucleo/nivel.ts';
import { jugadorInicial } from '../src/nucleo/sim/estado.ts';
import { Simulacion } from '../src/nucleo/sim/Simulacion.ts';

const nivel = leerNivel(portada);

test('el piloto llega a EUREKA sin un golpe, cada vez que empieza', () => {
  const piloto = new Piloto(nivel);
  for (let vez = 0; vez < 2; vez++) {
    const sim = new Simulacion(nivel, jugadorInicial(), vez);
    const tipos: string[] = [];
    while (!sim.estado.fin && sim.estado.paso < 60 * 60) tipos.push(...sim.paso(piloto.leer(sim.estado)).map((e) => e.tipo));
    expect(sim.estado.fin).toBe('nivelCompleto');
    expect(sim.estado.jugador.energia).toBe(3);
    expect(sim.estado.paso / 60).toBeGreaterThan(20);
    for (const t of ['itemRecogido', 'despegue', 'tunelAbierto', 'bloqueDescubierto']) expect(tipos).toContain(t);
    expect(tipos).not.toContain('muerte');
  }
});

test('su nivel no tiene avisos importantes, y no es uno de los que se juegan', () => {
  expect(analizar({ ...nivel, desarrollo: false }).avisos.filter((a) => a.importancia === 'importante')).toEqual([]);
  expect(nivel.desarrollo).toBe(true);
});
