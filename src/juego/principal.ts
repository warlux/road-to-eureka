import * as Phaser from 'phaser';
import n1 from '../datos/niveles/n1.json';
import { leerNivel } from '../nucleo/nivel.ts';
import { jugadorInicial } from '../nucleo/sim/estado.ts';
import { EscenaNivel, type OpcionesNivel } from './EscenaNivel.ts';
import { escucharTeclado } from './teclado.ts';

const teclas = escucharTeclado();
let opciones: OpcionesNivel = {
  nivel: leerNivel(n1),
  jugador: jugadorInicial(),
  leerEntrada: () => teclas.leer(),
  // El mapa (T4.5) y la pausa (T4.4) aún no existen: se descartan para que no se acumulen.
  alDibujar: () => void teclas.leerOrdenes(),
};
if (import.meta.env.DEV) {
  const { conAyudas } = await import('./desarrollo.ts');
  opciones = conAyudas(opciones);
}

const contenedor = document.querySelector<HTMLElement>('#juego')!;

/** Medida del canvas en px reales de la pantalla, para que se vea nítido con cualquier escala de Windows. */
const medida = () => {
  const zoom = 1 / window.devicePixelRatio;
  return {
    zoom,
    width: Math.max(1, Math.round(contenedor.clientWidth / zoom)),
    height: Math.max(1, Math.round(contenedor.clientHeight / zoom)),
  };
};

const juego = new Phaser.Game({
  type: Phaser.WEBGL,
  parent: contenedor,
  ...medida(),
  backgroundColor: '#1d2733',
  scale: { mode: Phaser.Scale.NONE },
  input: { keyboard: false, mouse: false, touch: false },
  banner: false,
  scene: new EscenaNivel(opciones),
});

window.addEventListener('resize', () => {
  const { zoom, width, height } = medida();
  juego.scale.zoom = zoom;
  juego.scale.resize(width, height);
  // `resize` no toca el estilo si el zoom vuelve a ser 1.
  juego.canvas.style.width = `${width * zoom}px`;
  juego.canvas.style.height = `${height * zoom}px`;
});
