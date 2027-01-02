// El editor, tal como se publica: se dibuja un nivel, se prueba sin salir y queda guardado en Mis niveles.
import { afterAll, afterEach, beforeAll, describe, expect, test } from 'vitest';
import { malColocado } from './juego.ts';
import { Navegador, VENTANAS, type Pantalla, type Ventana } from './navegador.ts';

let n: Navegador;
beforeAll(async () => {
  n = await Navegador.abrir('publicado');
});
afterEach(() => n.limpiar());
afterAll(() => n.cerrar());

async function abrir(ventana: Ventana = VENTANAS.computadora): Promise<Pantalla> {
  const p = await n.pagina({ ruta: 'editor.html', ventana });
  await p.hasta('ofrece el tutorial', () => p.seVe('button:visible >> text=Ahora no'));
  await p.pulsar('Ahora no');
  await p.avanzar(500);
  return p;
}

/** Arrastra de un punto a otro del dibujo, en partes de su ancho y de su alto. */
async function arrastrar(p: Pantalla, de: readonly [number, number], a: readonly [number, number]): Promise<void> {
  const caja = (await p.pagina.locator('.centro canvas').first().boundingBox())!;
  const punto = ([x, y]: readonly [number, number]): [number, number] => [caja.x + x * caja.width, caja.y + y * caja.height];
  await p.pagina.mouse.move(...punto(de));
  await p.pagina.mouse.down();
  await p.pagina.mouse.move(...punto(a), { steps: 12 });
  await p.pagina.mouse.up();
  await p.avanzar(300);
}

describe.each([['computadora', VENTANAS.computadora], ['pequena', VENTANAS.pequena]] as const)('en una pantalla %s', (_, ventana) => {
  test('la barra y los paneles caben', async () => {
    const p = await abrir(ventana);
    for (const caja of ['#editor .barra', '#editor .construir', '#editor .lateral', '#editor .pie']) expect(await malColocado(p, caja), caja).toEqual([]);
    expect(p.errores).toEqual([]);
  });
});

test('se dibuja un camino, se deshace y se rehace, se prueba y se guarda', async () => {
  const p = await abrir();
  const cuentas = (): Promise<string> => p.texto('.lateral');
  expect(await cuentas()).toContain('0 pistas');
  await arrastrar(p, [0.35, 0.45], [0.65, 0.45]);
  const dibujado = /([1-9]\d*) pistas/.exec(await cuentas())?.[0];
  expect(dibujado).toBeDefined();
  await p.tecla('Control+KeyZ');
  expect(await cuentas()).toContain('0 pistas');
  await p.tecla('Control+KeyY');
  expect(await cuentas()).toContain(dibujado);
  await p.pulsar('Probar');
  await p.hasta('se abre la prueba', () => p.pagina.frameLocator('iframe').locator('.marcadores').isVisible());
  await p.pulsar('Volver al editor');
  expect(await cuentas()).toContain(dibujado);

  await p.pulsar('Guardar');
  await p.hasta('se guarda', async () => (await p.texto('.pie')).includes('Guardado'));
  await p.pulsar('Mis niveles');
  await p.hasta('sale en Mis niveles', () => p.seVe('.mis-niveles'));
  await p.avanzar(500);
  expect(await p.texto('.mis-niveles')).toContain('Mi nivel');
  expect(p.errores).toEqual([]);
});
