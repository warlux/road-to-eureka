import * as Phaser from 'phaser';
import n1 from '../datos/niveles/n1.json';
import { leerNivel } from '../nucleo/nivel.ts';
import { jugadorInicial } from '../nucleo/sim/estado.ts';
import { elemento } from './dom.ts';
import { EscenaNivel, type OpcionesNivel } from './EscenaNivel.ts';
import { Hud } from './Hud.ts';
import './interfaz.css';
import { escucharTeclado } from './teclado.ts';

const contenedor = document.querySelector<HTMLElement>('#juego')!;
const interfaz = elemento('div', 'interfaz');
contenedor.append(interfaz);
const hud = new Hud(interfaz);
const teclas = escucharTeclado();
let opciones: OpcionesNivel = {
  nivel: leerNivel(n1),
  jugador: jugadorInicial(),
  leerEntrada: () => teclas.leer(),
  alDibujar: ({ sim }) => {
    teclas.leerOrdenes(); // el mapa (T4.5) y la pausa (T4.4) aún no existen: que no se acumulen
    hud.mostrar(sim.estado);
  },
};
if (import.meta.env.DEV) {
  const { conAyudas } = await import('./desarrollo.ts');
  opciones = conAyudas(opciones);
}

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
