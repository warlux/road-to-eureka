// Si se está jugando con el dedo, o con el teclado y el ratón (plan, 5.27). La página lleva la clase `con-dedo`, y la hoja de estilo hace
// el resto: `solo-dedo` y `solo-teclado` se ven o no según ella, también en lo que ya estaba abierto al cambiar.
const CLASE = 'con-dedo';

export const conDedo = (): boolean => document.documentElement.classList.contains(CLASE);

/** Lo que dice un movimiento o una pulsación. `null`: nada, se sigue como se estaba. */
export function dedoSegun({ type, pointerType, movementX = 0, movementY = 0 }: Pick<PointerEvent, 'type' | 'pointerType'> & Partial<Pick<PointerEvent, 'movementX' | 'movementY'>>): boolean | null {
  // Pasar por encima solo lo hace un ratón. El navegador finge a veces un movimiento sin que nadie lo mueva: ese no cuenta.
  if (type === 'pointermove') return pointerType === 'mouse' && (movementX !== 0 || movementY !== 0) ? false : null;
  return pointerType === 'touch';
}

/** Empieza según el aparato, y cambia con lo que se use: un toque, el ratón o una tecla. Así vale también en un portátil con pantalla táctil. */
export function escucharDedo(esTecla: (codigo: string) => boolean): void {
  const poner = (si: boolean | null): void => {
    if (si === null || conDedo() === si) return;
    document.documentElement.classList.toggle(CLASE, si);
    window.dispatchEvent(new Event('resize')); // lo que hay en la pantalla se coloca de otra forma
  };
  const aparato = window.matchMedia('(hover: none) and (pointer: coarse)');
  document.documentElement.classList.toggle(CLASE, aparato.matches);
  aparato.addEventListener('change', () => poner(aparato.matches));
  for (const tipo of ['pointerdown', 'pointermove'] as const) window.addEventListener(tipo, (e) => poner(dedoSegun(e)), { capture: true, passive: true });
  window.addEventListener('keydown', (e) => {
    if (esTecla(e.code)) poner(false);
  }, { capture: true });
  // Safari amplía la página con dos dedos aunque se le pida que no.
  document.addEventListener('gesturestart', (e) => e.preventDefault());
}
