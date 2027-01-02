import { describe, expect, test } from 'vitest';
import * as c from '../src/nucleo/constantes.ts';
import { VEHICULO_V1 } from '../src/nucleo/vehiculos.ts';

// Todos los tiempos de 5.6, 6.1 y 6.2, con los pasos que les corresponden a 60 Hz.
const TIEMPOS: [number, number][] = [
  [350, 21],
  [100, 6],
  [300, 18],
  [1000, 60],
  [200, 12],
  [500, 30],
  [700, 42],
  [750, 45],
  [1200, 72],
  [1500, 90],
  [2000, 120],
  [2200, 132],
  [3000, 180],
  [3100, 186],
  [5000, 300],
  [20_000, 1200],
];

describe('pasos', () => {
  test.each(TIEMPOS)('%i ms son %i pasos exactos', (ms, n) => {
    expect((ms * c.PASOS_POR_SEGUNDO) / 1000).toBe(n);
    expect(c.pasos(ms)).toBe(n);
  });

  test('cada tiempo de constantes.ts es un número entero de pasos', () => {
    const tiempos = Object.entries(c).filter(([nombre]) => nombre.endsWith('_MS') && nombre !== 'PASO_MS');

    expect(tiempos.length).toBeGreaterThan(10);
    for (const [nombre, ms] of tiempos) {
      expect(TIEMPOS.map(([t]) => t), nombre).toContain(ms);
    }
  });

  test('redondea al paso más cercano cuando no es exacto', () => {
    // Salto recortado a 25 px: 750 × 25 / 70 = 267,9 ms.
    expect(c.pasos((c.SALTO_MS * 25) / c.SALTO_DISTANCIA)).toBe(16);
    expect(c.pasos(0)).toBe(0);
  });
});

describe('valores del plan', () => {
  test('geometría', () => {
    expect([c.PISTA, c.PASILLO, c.CARRO, c.MARGEN_PASILLO, c.INICIO_CARRO]).toEqual([100, 40, 20, 30, 40]);
    expect(c.ZONA_CENTRAL).toEqual({ x: 30, y: 30, w: 40, h: 40 });
    expect([c.MARGEN_ENTRADA, c.GROSOR_PUERTA, c.GROSOR_TAPA_RAMPA]).toEqual([3, 2, 2]);
  });

  test('vuelos', () => {
    expect([c.RAMPA_ZONA, c.RAMPA_DISTANCIA, c.RAMPA_MS]).toEqual([25, 65, 300]);
    expect([c.RAMPA_SALTO_ZONA, c.RAMPA_SALTO_DISTANCIA, c.RAMPA_SALTO_MS]).toEqual([65, 200, 750]);
    expect([c.SALTO_DISTANCIA, c.SALTO_MS]).toEqual([70, 750]);
  });

  test('velocidades', () => {
    expect([c.VELOCIDAD_CARRO, c.VELOCIDAD_JEFE, c.VELOCIDAD_PROYECTIL, c.VELOCIDAD_CARRO_OVERWORLD]).toEqual([
      188, 94, 282, 470,
    ]);
  });

  test('armas y jefe', () => {
    expect([c.SIERRA_MS, c.SIERRA_CAJA, c.SIERRA_DESPLAZAMIENTO]).toEqual([1500, { w: 20, h: 20 }, 17]);
    expect([c.SIERRA_DANIO_JEFE, c.SIERRA_TREGUA_MS]).toEqual([1, 1000]);
    expect(c.MEDIA_VUELTA_JEFE_MS).toBe(300);
    expect([c.APAGAR_MS, c.APAGAR_FRENO]).toEqual([700, 0.93]);
    expect([c.TNT_MECHA_MS, c.TNT_EXPLOSION_MS, c.EXPLOSION_RADIO, c.TNT_DANIO_JEFE]).toEqual([3000, 1500, 22, 1]);
    expect([c.MORTERO_DISPERSION, c.MORTERO_AVISO_MS, c.MORTERO_EXPLOSION_MS]).toEqual([
      100, 1500, 700,
    ]);
    expect([c.PRESENTACION_MS, c.DESPERTAR_MS, c.REARME_MS, c.ESPERA_MINIMA]).toEqual([1200, 500, 5000, 0.25]);
    expect(c.FASES_JEFE.map((f) => [f.hasta, f.laserMs, f.bolaFuegoMs, f.morteroMs, f.morteros])).toEqual([
      [1, 3200, 9500, 5200, 3],
      [0.5, 2000, 5600, 3200, 5],
      [0.25, 1100, 3200, 1700, 7],
    ]);
    for (const f of c.FASES_JEFE) for (const ms of [f.laserMs, f.bolaFuegoMs, f.morteroMs]) expect((ms * 60) / 1000 % 1).toBe(0);
    expect(c.LASER_CAJA).toEqual({ w: 70, h: 12 });
    expect(c.BOLA_FUEGO_CAJA).toEqual({ w: 30, h: 30 });
    expect([c.JEFE_VIDA, c.JEFE_CAJA, c.JEFE_INVULNERABLE_MS]).toEqual([4, { w: 40, h: 40 }, 3100]);
    expect([c.JEFE_ATURDIDO_MS, c.ATURDIDO_JEFE_MS, c.ATURDIDO_DISPARO_MS, c.INVENCIBLE_MS]).toEqual([500, 200, 100, 1000]);
    expect([c.CONTACTO_JEFE_DANIO, c.CONTACTO_JEFE_ESPERA_MS]).toEqual([1, 2000]);
    expect(c.ITEM_SUELTO_CAJA).toEqual({ w: 40, h: 40 });
  });

  test('coche inicial, que es el de v1, y vidas', () => {
    expect(VEHICULO_V1).toEqual({
      id: 'inicial',
      energiaMax: 3,
      llantas: 4,
      potenciaSalto: 0,
      velocidad: 188,
      corazaMax: 0,
      resistencias: [],
      maletero: 3,
    });
    expect(c.VIDAS_INICIALES).toBe(3);
  });
});
