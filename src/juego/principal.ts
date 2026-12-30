import * as Phaser from 'phaser';
import n1 from '../datos/niveles/n1.json';
import { leerNivel } from '../nucleo/nivel.ts';
import { jugadorInicial } from '../nucleo/sim/estado.ts';
import { areaDeJuego } from './ajustes.ts';
import { EscenaNivel, type OpcionesNivel } from './EscenaNivel.ts';
import { Interfaz } from './Interfaz.ts';
import { escucharTeclado } from './teclado.ts';
import { Reproductor } from '../sonido/Reproductor.ts';

const contenedor = document.querySelector<HTMLElement>('#juego')!;
const teclas = escucharTeclado();
const interfaz = new Interfaz(contenedor, teclas, new Reproductor());
let opciones: OpcionesNivel = {
  nivel: leerNivel(n1),
  jugador: jugadorInicial(),
  leerEntrada: () => teclas.leer(),
  enPausa: () => interfaz.enPausa,
  alDibujar: (escena, fotograma) => interfaz.mostrar(escena, fotograma),
};
if (import.meta.env.DEV) {
  const { conAyudas } = await import('./desarrollo.ts');
  opciones = conAyudas(opciones);
}

/**
 * Medida del canvas en px reales de la pantalla, para que se vea nítido con cualquier escala de Windows. Coloca también
 * los marcadores alrededor de él.
 */
const medida = () => {
  const zoom = 1 / window.devicePixelRatio;
  const { ancho, alto, x, y } = areaDeJuego(Math.round(contenedor.clientWidth / zoom), Math.round(contenedor.clientHeight / zoom));
  interfaz.encuadrar({ x: x * zoom, y: y * zoom, ancho: ancho * zoom, alto: alto * zoom });
  return { zoom, width: ancho, height: alto };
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
