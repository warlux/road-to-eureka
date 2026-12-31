import { Reproductor } from '../sonido/Reproductor.ts';
import { Director } from './Director.ts';
import './interfaz.css';
import { PIDE_DEV, recordarJuego } from './modo.ts';
import { montarJuego } from './montaje.ts';
import { escucharTeclado } from './teclado.ts';

recordarJuego(PIDE_DEV);
const contenedor = document.querySelector<HTMLElement>('#juego')!;
const teclas = escucharTeclado();
const ayudas = import.meta.env.DEV ? (await import('./desarrollo.ts')).crearAyudas() : null;

const { juego, alEncuadrar, listo } = montarJuego(contenedor);
const director = new Director(juego, contenedor, teclas, new Reproductor(), ayudas, PIDE_DEV);
alEncuadrar((area) => director.encuadrar(area));
await listo;
void director.empezar();
