// Dónde va la guía hacia un jefe que está fuera de la vista (plan, 5.14). Sin DOM. Todo en px de la página.
export interface Punto {
  readonly x: number;
  readonly y: number;
}
export interface Rect extends Punto {
  readonly ancho: number;
  readonly alto: number;
}

/** Hueco entre la guía y el borde o un marcador. */
const HUECO = 6;
/** Sitios que se prueban alrededor del área cuando un marcador estorba. */
const SITIOS = 480;

const dentro = (r: Rect, { x, y }: Punto, margen: number): boolean => x > r.x - margen && x < r.x + r.ancho + margen && y > r.y - margen && y < r.y + r.alto + margen;

/** `true` si no se ve nada de una caja de `medio` px de medio lado centrada en `p`. */
export const fueraDeVista = (area: Rect, p: Punto, medio: number): boolean => !dentro(area, p, medio);

/**
 * Centro de una guía de `radio` px junto al borde de `area`, en la dirección del `objetivo`, y hacia dónde apunta, en radianes.
 * Si ahí hay un marcador, se corre por el borde lo justo para no taparlo.
 */
export function colocarGuia(area: Rect, objetivo: Punto, radio: number, marcadores: readonly Rect[]): Punto & { readonly angulo: number } {
  const margen = radio + HUECO;
  const centro = { x: area.x + area.ancho / 2, y: area.y + area.alto / 2 };
  const [mx, my] = [Math.max(1, area.ancho / 2 - margen), Math.max(1, area.alto / 2 - margen)];
  const [dx, dy] = [objetivo.x - centro.x, objetivo.y - centro.y];
  const k = Math.min(mx / Math.max(1e-6, Math.abs(dx)), my / Math.max(1e-6, Math.abs(dy)));
  let sitio: Punto = { x: centro.x + dx * k, y: centro.y + dy * k };
  const libre = (p: Punto): boolean => !marcadores.some((m) => dentro(m, p, margen));
  if (!libre(sitio)) {
    const ideal = sitio;
    const lejos = (p: Punto): number => Math.hypot(p.x - ideal.x, p.y - ideal.y);
    let mejor = Infinity;
    for (let i = 0; i < SITIOS; i++) {
      // Vuelta entera al rectángulo: cada cuarto de `t` es un lado.
      const t = (4 * i) / SITIOS;
      const s = 2 * (t % 1) - 1;
      const [ux, uy] = t < 1 ? [s, -1] : t < 2 ? [1, s] : t < 3 ? [-s, 1] : [-1, -s];
      const p = { x: centro.x + ux * mx, y: centro.y + uy * my };
      if (lejos(p) >= mejor || !libre(p)) continue;
      mejor = lejos(p);
      sitio = p;
    }
  }
  return { ...sitio, angulo: Math.atan2(objetivo.y - sitio.y, objetivo.x - sitio.x) };
}
