import * as Phaser from 'phaser';
import { Reproductor } from '../sonido/Reproductor.ts';
import { areaDeJuego, escalaInterfaz, esCompacta, MARCO_PARA_MARCADORES } from './ajustes.ts';
import { Director } from './Director.ts';
import './interfaz.css';
import { escucharTeclado } from './teclado.ts';

const contenedor = document.querySelector<HTMLElement>('#juego')!;
const teclas = escucharTeclado();
const ayudas = import.meta.env.DEV ? (await import('./desarrollo.ts')).crearAyudas() : null;

/**
 * Medida del canvas en px reales de la pantalla, para que se vea nítido con cualquier escala de Windows. La hoja de estilo
 * coloca lo demás a partir de `--area-*`, en px de la página. Si el marco de los lados es ancho, los marcadores van en él (5.10).
 */
const medir = () => {
  const zoom = 1 / window.devicePixelRatio;
  const { ancho: width, alto: height, x, y } = areaDeJuego(Math.round(contenedor.clientWidth / zoom), Math.round(contenedor.clientHeight / zoom));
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
const director = new Director(juego, contenedor, teclas, new Reproductor(), ayudas, new URLSearchParams(location.search).has('dev'));
director.encuadrar(area);
if (juego.isRunning) void director.empezar();
else juego.events.once(Phaser.Core.Events.READY, () => void director.empezar());

window.addEventListener('resize', () => {
  const { zoom, width, height, area } = medir();
  director.encuadrar(area);
  juego.scale.zoom = zoom;
  juego.scale.resize(width, height);
  // `resize` no toca el estilo si el zoom vuelve a ser 1.
  juego.canvas.style.width = `${width * zoom}px`;
  juego.canvas.style.height = `${height * zoom}px`;
});
