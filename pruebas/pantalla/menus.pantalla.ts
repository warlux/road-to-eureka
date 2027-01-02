// Portada, menús y opciones: se llega a todo, y nada se sale de su sitio en ninguna pantalla.
import { afterAll, afterEach, beforeAll, describe, expect, test } from 'vitest';
import { alMapa, conPartida, enPortada, entrar, malColocado } from './juego.ts';
import { Navegador, VENTANAS } from './navegador.ts';

let n: Navegador;
beforeAll(async () => {
  n = await Navegador.abrir('dev');
});
afterEach(() => n.limpiar());
afterAll(() => n.cerrar());

describe.each(Object.entries(VENTANAS))('en una pantalla %s', (_, ventana) => {
  test('portada, opciones y Mis niveles', async () => {
    const p = await n.pagina({ ventana });
    await enPortada(p);
    expect(await malColocado(p, '.portada .menu')).toEqual([]);
    await p.pulsar('Opciones');
    await p.avanzar(400);
    expect(await malColocado(p, '.portada .menu')).toEqual([]);
    await p.tecla('Escape');
    await p.pulsar('Mis niveles');
    await p.hasta('se ve Mis niveles', () => p.seVe('.mis-niveles'));
    await p.avanzar(400);
    expect(await malColocado(p, '.mis-niveles')).toEqual([]);
    expect(p.errores).toEqual([]);
  });

  test('pausa en el mapa y en un nivel, con sus preguntas', async () => {
    const p = await n.pagina({ ruta: '?dev', ventana, guardado: conPartida({ nodo: 'n1', dinero: 250_000 }) });
    await alMapa(p);
    for (const donde of ['mapa', 'nivel']) {
      if (donde === 'nivel') await entrar(p);
      await p.tecla('Escape');
      await p.avanzar(400);
      expect(await p.texto('.menu:visible'), donde).toContain('Seguir');
      expect(await malColocado(p, '.velo:not([hidden]) .menu'), donde).toEqual([]);
      if (donde === 'nivel') {
        await p.pulsar('Salir al mapa');
        await p.avanzar(400);
        expect(await malColocado(p, '.velo:not([hidden]) .menu'), 'salir').toEqual([]);
        await p.tecla('Escape');
      }
      await p.tecla('Escape');
      await p.avanzar(400);
      expect(await p.seVe('.menu:visible'), donde).toBe(false);
    }
    expect(p.errores).toEqual([]);
  });
});
