// Moverse con las flechas entre tarjetas de distinto tamaño. Sin DOM.
type Rectangulo = Pick<DOMRectReadOnly, 'left' | 'right' | 'top' | 'bottom'>;

/** Lo que cuesta ir de `a` a `b` con una flecha: a los lados, solo en la misma fila; arriba y abajo, a la fila más cercana. `null` si no está hacia ahí. */
export function distanciaHacia(a: Rectangulo, b: Rectangulo, [dx, dy]: readonly [number, number]): number | null {
  const aLoAncho = (a.left + a.right - b.left - b.right) / 2;
  const aLoAlto = (a.top + a.bottom - b.top - b.bottom) / 2;
  const mismaFila = b.top < a.bottom && b.bottom > a.top;
  if (dx) return mismaFila && -aLoAncho * dx > 0 ? Math.abs(aLoAncho) : null;
  return !mismaFila && -aLoAlto * dy > 0 ? Math.abs(aLoAlto) * 10 + Math.abs(aLoAncho) : null;
}
