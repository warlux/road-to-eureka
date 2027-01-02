// Lo que se hace una y otra vez en las pruebas en pantalla: llegar al mapa o a un nivel con una partida, y mirar que nada se salga de su sitio.
import { CLAVE_PARTIDA, CLAVE_PARTIDA_DEV, escribirPartida } from '../../src/juego/guardado.ts';
import type { EstadoSim } from '../../src/nucleo/sim/estado.ts';
import { partidaNueva, type Partida } from '../../src/nucleo/partida.ts';
import type { Pantalla } from './navegador.ts';

/** Una partida guardada, distinta de una nueva en esto. */
export const conPartida = (cambios: Partial<Partida>, clave = CLAVE_PARTIDA_DEV): Record<string, string> => ({ [clave]: escribirPartida({ ...partidaNueva('cruce'), ...cambios }) });
export const conPartidaNormal = (cambios: Partial<Partida>): Record<string, string> => conPartida(cambios, CLAVE_PARTIDA);

export const enPortada = (p: Pantalla): Promise<void> => p.hasta('se ve la portada', () => p.seVe('.portada .menu button'));

/** De la portada al mapa, con la partida guardada, o con una nueva si no hay. */
export async function alMapa(p: Pantalla): Promise<void> {
  await enPortada(p);
  await p.pulsar(await p.seVe('button:visible >> text=Continuar') ? 'Continuar' : 'Nueva partida');
  await enMapa(p);
}

export async function enMapa(p: Pantalla): Promise<void> {
  await p.hasta('se ve el mapa', () => p.seVe('.pieza-mundo'));
  await p.avanzar(1000); // hasta que se abre del todo
}

/** Entra en el nivel o en el sitio donde está el carro. */
export async function entrar(p: Pantalla): Promise<void> {
  await p.tecla('Enter');
  await p.hasta('se ve el nivel', () => p.seVe('.marcadores'));
  await p.avanzar(1200);
}

/** Lo que pasa en el nivel. Solo con la versión `dev`. */
export const estado = (p: Pantalla): Promise<EstadoSim> => p.pagina.evaluate(() => structuredClone(window.__juego!.sim.estado) as EstadoSim);

/** Cambia algo de lo que pasa en el nivel, para no tener que jugarlo entero. */
export const poner = (p: Pantalla, cambia: (estado: EstadoSim) => void): Promise<void> => p.pagina.evaluate(`(${cambia.toString()})(window.__juego.sim.estado)`);

/** Termina el Nivel 1 por su meta y vuelve al mapa. */
export async function completarNivel1(p: Pantalla): Promise<void> {
  await entrar(p);
  await poner(p, ({ carro, jugador }) => {
    Object.assign(carro, { x: 1740, y: 1840 }); // junto al túnel de la meta
    jugador.bolsa.llaveN = 1;
  });
  await p.tecla('ArrowRight', 800);
  await p.tecla('Digit5');
  await p.tecla('Space');
  await p.tecla('ArrowRight', 2000);
  await p.hasta('se acaba el viaje', () => p.seVe('button:visible >> text=Continuar'), 20_000);
  await p.pulsar('Continuar'); // la primera vez enseña de golpe todo lo encontrado
  await p.pulsar('Continuar');
  await enMapa(p);
}

/**
 * Lo que está mal colocado dentro de `raiz`: se sale de la ventana o de su caja, o tiene el texto cortado. Una lista vacía es que todo está en su sitio.
 */
export const malColocado = (p: Pantalla, raiz: string): Promise<string[]> =>
  p.pagina.evaluate((selector) => {
    const caja = [...document.querySelectorAll<HTMLElement>(selector)].find((e) => e.offsetParent !== null || e.getClientRects().length > 0);
    if (!caja) return [`no se ve ${selector}`];
    const fuera = caja.getBoundingClientRect();
    const quien = (e: Element): string => `${e.tagName.toLowerCase()}.${[...e.classList].join('.')} «${(e.textContent ?? '').trim().slice(0, 24)}»`;
    const pegas: string[] = [];
    if (fuera.left < -1 || fuera.top < -1 || fuera.right > innerWidth + 1 || fuera.bottom > innerHeight + 1) pegas.push(`${quien(caja)} se sale de la ventana`);
    for (const e of caja.querySelectorAll<HTMLElement>('button, h1, h2, h3, p, strong, b, label, small, .nombre, .texto-boton')) {
      const r = e.getBoundingClientRect();
      const estilo = getComputedStyle(e);
      if (!r.width || !r.height || estilo.visibility === 'hidden' || estilo.opacity === '0') continue;
      if (r.left < fuera.left - 2 || r.right > fuera.right + 2) pegas.push(`${quien(e)} sobresale a los lados`);
      if (estilo.display !== 'inline' && e.scrollWidth > e.clientWidth + 2) pegas.push(`${quien(e)} no cabe a lo ancho`);
      const boton = e.parentElement?.closest('button');
      if (boton) {
        const b = boton.getBoundingClientRect();
        if (r.left < b.left - 2 || r.right > b.right + 2 || r.top < b.top - 3 || r.bottom > b.bottom + 3) pegas.push(`${quien(e)} se sale de su botón`);
      }
    }
    return [...new Set(pegas)];
  }, raiz);
