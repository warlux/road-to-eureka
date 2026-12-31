// Crea el juego de Phaser dentro de la página y lo mantiene a su tamaño. Lo usan el juego y la prueba de un nivel desde el editor.
import * as Phaser from 'phaser';
import { areaDeJuego, escalaInterfaz, esCompacta, FRANJA_DE_PIE, MARCO_PARA_MARCADORES } from './ajustes.ts';
import { conDedo } from './dedo.ts';
import type { Rect } from './guia.ts';

/** `alEncuadrar`: dónde queda el área de juego, en px de la página. Se llama al empezar y cada vez que cambia. */
export function montarJuego(contenedor: HTMLElement): { readonly juego: Phaser.Game; readonly alEncuadrar: (encuadrar: (area: Rect) => void) => void; readonly listo: Promise<void> } {
  /**
   * Medida del canvas en px reales de la pantalla, para que se vea nítido con cualquier escala de Windows. La hoja de estilo
   * coloca lo demás a partir de `--area-*`, en px de la página. Si el marco de los lados es ancho, los marcadores van en él (5.10).
   */
  const medir = () => {
    const zoom = 1 / window.devicePixelRatio;
    // Con el dedo, de pie los mandos van debajo del juego; tumbado, a los lados.
    const dePie = conDedo() && contenedor.clientHeight > contenedor.clientWidth;
    contenedor.classList.toggle('de-pie', dePie);
    contenedor.classList.toggle('tumbado', conDedo() && !dePie);
    const { ancho: width, alto: height, x, y } = areaDeJuego(Math.round(contenedor.clientWidth / zoom), Math.round(contenedor.clientHeight / zoom), dePie ? FRANJA_DE_PIE / zoom : undefined);
    const area = { x: x * zoom, y: y * zoom, ancho: width * zoom, alto: height * zoom };
    for (const [nombre, v] of Object.entries(area)) contenedor.style.setProperty(`--area-${nombre}`, `${v}px`);
    const escala = escalaInterfaz(area.ancho);
    document.documentElement.style.fontSize = `${16 * escala}px`;
    contenedor.classList.toggle('compacto', esCompacta(area.ancho));
    contenedor.classList.toggle('con-marco', area.x >= MARCO_PARA_MARCADORES * escala);
    return { zoom, width, height, area };
  };

  const { zoom, width, height, area } = medir();
  const juego = new Phaser.Game({
    type: Phaser.WEBGL,
    parent: contenedor,
    zoom,
    width,
    height,
    backgroundColor: '#1d2733',
    scale: { mode: Phaser.Scale.NONE },
    input: { keyboard: false, mouse: false, touch: false },
    banner: false,
  });

  return {
    juego,
    listo: juego.isRunning ? Promise.resolve() : new Promise((listo) => juego.events.once(Phaser.Core.Events.READY, () => listo())),
    alEncuadrar(encuadrar) {
      encuadrar(area);
      window.addEventListener('resize', () => {
        const { zoom, width, height, area } = medir();
        encuadrar(area);
        juego.scale.zoom = zoom;
        juego.scale.resize(width, height);
        // `resize` no toca el estilo si el zoom vuelve a ser 1.
        juego.canvas.style.width = `${width * zoom}px`;
        juego.canvas.style.height = `${height * zoom}px`;
      });
    },
  };
}
