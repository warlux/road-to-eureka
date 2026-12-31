// Los suelos de tierra del mapa del mundo: colores y bordes de lo que no está asfaltado.
import type { Ctx } from './casa.ts';

export const TIERRA = { borde: '#8a6238', base: '#c1935f', clara: '#d2a873', rodada: '#a97a48' } as const;

/** Siempre el mismo número para la misma semilla, de 0 a 1. */
export const azar = (n: number): number => {
  const x = Math.sin(n * 91.7 + 4.3) * 24634.6345;
  return x - Math.floor(x);
};

/** Añade al trazo un claro de borde irregular. */
export function claro(ctx: Ctx, x: number, y: number, rx: number, ry: number, semilla: number): void {
  const n = 40;
  for (let i = 0; i <= n; i++) {
    const a = (2 * Math.PI * i) / n;
    const d = (azar((i % n) + semilla) - 0.5) * 6;
    const [px, py] = [x + Math.cos(a) * (rx + d), y + Math.sin(a) * (ry + d)];
    if (i) ctx.lineTo(px, py);
    else ctx.moveTo(px, py);
  }
  ctx.closePath();
}
