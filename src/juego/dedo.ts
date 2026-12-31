// Si se está jugando con el dedo o con el teclado (plan, 5.27). La página lleva la clase `con-dedo`, y la hoja de estilo hace el resto.
const CLASE = 'con-dedo';

export const conDedo = (): boolean => document.documentElement.classList.contains(CLASE);

/** Empieza según el aparato, y cambia con lo que se use: un toque o una tecla. Así vale también en un portátil con pantalla táctil. */
export function escucharDedo(esTecla: (codigo: string) => boolean): void {
  const poner = (si: boolean): void => {
    if (conDedo() === si) return;
    document.documentElement.classList.toggle(CLASE, si);
    window.dispatchEvent(new Event('resize')); // lo que hay en la pantalla se coloca de otra forma
  };
  document.documentElement.classList.toggle(CLASE, window.matchMedia('(hover: none) and (pointer: coarse)').matches);
  window.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'touch') poner(true);
  }, { capture: true });
  window.addEventListener('keydown', (e) => {
    if (esTecla(e.code)) poner(false);
  }, { capture: true });
  // Safari amplía la página con dos dedos aunque se le pida que no.
  document.addEventListener('gesturestart', (e) => e.preventDefault());
}
