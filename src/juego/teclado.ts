// Conecta los eventos del navegador con la lógica de teclas.
import { escucharDedo } from './dedo.ts';
import { esTeclaDelJuego, Teclas } from './teclas.ts';

export function escucharTeclado(): Teclas {
  const teclas = new Teclas();
  escucharDedo(esTeclaDelJuego);
  window.addEventListener('keydown', (e) => {
    // Alt y la tecla de Windows son atajos del sistema. Control no: cambia de item.
    if (!esTeclaDelJuego(e.code) || e.altKey || e.metaKey) return;
    e.preventDefault(); // las flechas y el espacio desplazarían la página
    teclas.pulsar(e.code, e.repeat);
  });
  window.addEventListener('keyup', (e) => teclas.soltar(e.code));
  window.addEventListener('blur', () => teclas.soltarTodo());
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) teclas.soltarTodo();
  });
  return teclas;
}
