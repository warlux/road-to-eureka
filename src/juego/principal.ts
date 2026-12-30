import { Reproductor } from '../sonido/Reproductor.ts';
import { Director } from './Director.ts';
import './interfaz.css';
import { montarJuego } from './montaje.ts';
import { escucharTeclado } from './teclado.ts';

const contenedor = document.querySelector<HTMLElement>('#juego')!;
const teclas = escucharTeclado();
const ayudas = import.meta.env.DEV ? (await import('./desarrollo.ts')).crearAyudas() : null;

const { juego, alEncuadrar, listo } = montarJuego(contenedor);
const director = new Director(juego, contenedor, teclas, new Reproductor(), ayudas, new URLSearchParams(location.search).has('dev'));
alEncuadrar((area) => director.encuadrar(area));
await listo;
void director.empezar();
