// Página en la que el editor prueba un nivel (plan, T7.5): la escena y los menús del juego, sin portada, mapa ni partida.
// Vive en un marco del editor y se tira entera al volver, así que no deja nada acumulado.
import { recuentoSecretos } from '../nucleo/sim/secretos.ts';
import { jugadorInicial } from '../nucleo/sim/estado.ts';
import { Reproductor } from '../sonido/Reproductor.ts';
import { EscenaNivel } from './EscenaNivel.ts';
import { Interfaz } from './Interfaz.ts';
import { segunEtapa } from './modo.ts';
import './interfaz.css';
import { montarJuego } from './montaje.ts';
import { Opciones } from './Opciones.ts';
import { AlmacenEnMemoria, type AlEditor, type APrueba } from './prueba.ts';
import { escucharTeclado } from './teclado.ts';

const alEditor = (mensaje: AlEditor): void => window.parent.postMessage(mensaje, location.origin);

const fallar = (error: unknown): void => alEditor({ tipo: 'fallo', mensaje: error instanceof Error ? error.message : String(error) });
window.addEventListener('error', (e) => fallar(e.error ?? e.message));
window.addEventListener('unhandledrejection', (e) => fallar(e.reason));

async function empezar({ nivel, copia }: APrueba): Promise<void> {
  // Antes de crear nada: desde aquí, todo lo que el juego guarde se queda en esta página.
  const almacen = new AlmacenEnMemoria(copia);
  Object.defineProperty(window, 'localStorage', { value: almacen });
  const volver = (): void => alEditor({ tipo: 'volver', copia: almacen.copia });

  const contenedor = document.querySelector<HTMLElement>('#juego')!;
  const teclas = escucharTeclado();
  window.addEventListener('keydown', (e) => {
    if (e.key !== 'F5' || e.ctrlKey) return;
    e.preventDefault();
    if (!e.repeat) volver(); // sin soltarla desde el editor, volvería nada más empezar
  });
  const { juego, alEncuadrar, listo } = montarJuego(contenedor);
  const sonido = new Reproductor();
  const opciones = new Opciones(sonido);
  let jugando = false;
  const escena = new EscenaNivel({
    nivel,
    jugador: () => segunEtapa(jugadorInicial()),
    sacude: () => opciones.sacude,
    leerEntrada: () => teclas.leer(),
    enPausa: () => interfaz.enPausa,
    alDibujar: (e, fotograma) => {
      if (!jugando) alEditor({ tipo: 'jugando' });
      jugando = true;
      if (fotograma.eventos.some(({ tipo }) => tipo === 'nivelCompleto')) alEditor({ tipo: 'completado' });
      interfaz.mostrar(e, fotograma);
    },
  });
  const interfaz = new Interfaz(contenedor, teclas, sonido, opciones, {
    salida: 'Volver al editor',
    salirAlMapa: volver,
    volverAlMenu: volver,
    avisoSalida: () => '',
    final: () => {
      const { estado } = escena.sim;
      return { hallados: estado.hallados, dinero: estado.jugador.dinero, secretos: recuentoSecretos(nivel.pistas, estado), porPoco: estado.jugador.energia === 1 };
    },
  });
  opciones.alCambiarSonido = () => interfaz.mostrarSilencio();
  alEncuadrar((area) => interfaz.encuadrar(area));
  await listo;
  juego.scene.add('nivel', escena, true);
  // El navegador tarda en soltar un contexto de WebGL, y solo admite unos pocos a la vez.
  window.addEventListener('pagehide', () => juego.canvas.getContext('webgl')?.getExtension('WEBGL_lose_context')?.loseContext());
}

let empezada = false;
window.addEventListener('message', (e: MessageEvent<APrueba>) => {
  if (empezada || e.source !== window.parent || e.origin !== location.origin) return;
  empezada = true;
  empezar(e.data).catch(fallar);
});
alEditor({ tipo: 'lista' });
