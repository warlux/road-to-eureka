// La casa del inicio (plan, 5.25): cuándo saluda la familia y cuándo corre el perro.
import { expect, test } from 'vitest';
import { Bienvenida, BIENVENIDA_CASA } from '../src/juego/bienvenida.ts';

const PASO = 1000 / 60;
const { rondaMs, carreras, carreraMs, primeroMs } = BIENVENIDA_CASA;

/** Deja pasar `ms` con el carro junto a la casa o lejos. Devuelve cuántas veces han empezado a saludar y a correr. */
function pasar(b: Bienvenida, ms: number, junto: boolean): { saludos: number; carreras: number } {
  const cuenta = { saludos: 0, carreras: 0 };
  for (let t = 0; t < ms; t += PASO) {
    const [saludaba, corria] = [b.saludo !== null, b.perro.corre !== null];
    b.avanzar(PASO, junto);
    if (!saludaba && b.saludo !== null) cuenta.saludos++;
    if (!corria && b.perro.corre !== null) cuenta.carreras++;
  }
  return cuenta;
}

test('sin el carro al lado nadie saluda, y el perro no corre', () => {
  const b = new Bienvenida();
  expect(pasar(b, 60_000, false)).toEqual({ saludos: 0, carreras: 0 });
});

test('al llegar saludan y el perro echa a correr; si sigue ahí, lo repiten cada cierto rato, con un descanso en medio', () => {
  const b = new Bienvenida();
  expect(pasar(b, 1000, true)).toEqual({ saludos: 1, carreras: 1 });
  // Ya han terminado los dos, y descansan.
  pasar(b, primeroMs + carreras * carreraMs, true);
  expect([b.saludo, b.perro.corre]).toEqual([null, null]);
  expect(rondaMs - primeroMs - carreras * carreraMs).toBeGreaterThan(3000);
  expect(pasar(b, 3 * rondaMs, true)).toEqual({ saludos: 3, carreras: 3 });
  expect(b.perro.ronda).toBe(4); // y cada vuelta es distinta
});

test('si el carro se va, el saludo se corta, pero el perro termina su vuelta; al volver, empiezan otra vez', () => {
  const b = new Bienvenida();
  pasar(b, 1500, true);
  b.avanzar(PASO, false);
  expect(b.saludo).toBeNull();
  expect(b.perro.corre).toBeGreaterThan(0);
  expect(pasar(b, carreras * carreraMs, false)).toEqual({ saludos: 0, carreras: 0 });
  expect(b.perro.corre).toBeNull();
  expect(pasar(b, 1000, true)).toEqual({ saludos: 1, carreras: 1 });
});
