import { describe, expect, test } from 'vitest';
import { desdeModeloV1 } from '../src/nucleo/pistas.ts';
import { ESTILO_V1 } from '../src/pintor/estilo.ts';
import { pintarPista, pintarTunel, uniforme, type EstadoPista } from '../src/pintor/pintor.ts';

/** Canvas de mentira: guarda los rectángulos, que es con lo que se pintan pasillos y bordes. */
function lienzo() {
  const cajas: { x: number; y: number; w: number; h: number; color: string }[] = [];
  const ctx = {
    fillStyle: '',
    fillRect(x: number, y: number, w: number, h: number) {
      cajas.push({ x, y, w, h, color: this.fillStyle });
    },
    save() {}, restore() {}, translate() {}, scale() {}, rotate() {}, beginPath() {}, lineTo() {}, fill() {}, stroke() {},
  };
  const del = (color: string) => cajas.filter((c) => c.color === color);
  return { ctx: ctx as unknown as CanvasRenderingContext2D, del };
}
const { activo, descubierto } = ESTILO_V1.pasillo;

test.each([7.3, 23.7, 33.35, 100, 137.5, 181.55])('dos rectas vecinas de %d px encajan sin corte ni solape', (lado) => {
  for (let i = 0; i < 30; i++) {
    const [a, b] = [lienzo(), lienzo()];
    pintarPista(a.ctx, desdeModeloV1('pRectaH'), uniforme('activo'), { x: i * lado, y: 0, lado });
    pintarPista(b.ctx, desdeModeloV1('pRectaH'), uniforme('activo'), { x: (i + 1) * lado, y: 0, lado });
    const fin = Math.max(...a.del(activo).map((c) => c.x + c.w));
    const inicio = Math.min(...b.del(activo).map((c) => c.x));

    expect(fin).toBe(inicio);
    expect(Number.isInteger(inicio)).toBe(true);
  }
});

test('un brazo cerrado lleva borde también al final, dentro de su pista; el resto queda igual', () => {
  const forma = desdeModeloV1('pRectaV');
  const [abierta, cerrada] = [lienzo(), lienzo()];
  pintarPista(abierta.ctx, forma, uniforme('activo'), { x: 0, y: 0, lado: 100 });
  pintarPista(cerrada.ctx, forma, uniforme('activo'), { x: 0, y: 0, lado: 100 }, ESTILO_V1, { cerrados: ['S'] });
  const { color, grosor } = ESTILO_V1.borde;
  const [tapa] = cerrada.del(color).slice(abierta.del(color).length);

  expect(cerrada.del(activo)).toEqual(abierta.del(activo));
  expect(tapa!.y + tapa!.h).toBe(100);
  expect(tapa!.h).toBe(Math.round(grosor + 1e-6));
  expect(tapa!.x).toBeLessThanOrEqual(30);
  expect(tapa!.x + tapa!.w).toBeGreaterThanOrEqual(70);
});

describe('brazo con flecha de otro bloque', () => {
  const forma = desdeModeloV1('pInterseccionTN1WayN');
  const pintar = (centro: EstadoPista['centro'], norte: EstadoPista['centro']) => {
    const { ctx, del } = lienzo();
    pintarPista(ctx, forma, { centro, brazos: { ...uniforme(centro).brazos, N: norte } }, { x: 0, y: 0, lado: 100 });
    return { activo: del(activo).length, descubierto: del(descubierto).length };
  };

  test('se pinta con su propio estado', () => {
    expect(pintar('activo', 'descubierto')).toEqual({ activo: 3, descubierto: 1 });
    expect(pintar('descubierto', 'activo')).toEqual({ activo: 1, descubierto: 3 });
  });

  test('lo oculto no se dibuja', () => {
    expect(pintar('activo', 'oculto')).toEqual({ activo: 3, descubierto: 0 });
    expect(pintar('oculto', 'descubierto')).toEqual({ activo: 0, descubierto: 1 });
    expect(pintar('oculto', 'oculto')).toEqual({ activo: 0, descubierto: 0 });
  });
});

describe('túnel vertical', () => {
  const { rotulo, boca, reja } = ESTILO_V1.tunel;
  const pintar = (eje: 'H' | 'V', aspecto = {}) => {
    const l = lienzo();
    pintarTunel(l.ctx, { meta: true, abierto: false, ...aspecto, eje }, { x: 0, y: 0, lado: 100 });
    return l;
  };
  const girada = ({ x, y, w, h, ...resto }: { x: number; y: number; w: number; h: number }) => ({ x: y, y: x, w: h, h: w, ...resto });

  test('es el mismo techo girado: mismas bocas y rejas', () => {
    for (const color of Object.values(ESTILO_V1.tunel).filter((c) => c !== rotulo)) expect(pintar('V').del(color)).toEqual(pintar('H').del(color).map(girada));
    expect(pintar('V', { abierto: true }).del(reja)).toEqual([]);
    expect(pintar('V', { ciego: 'S' }).del(boca)).toHaveLength(1);
    expect(pintar('V', { ciego: 'N' }).del(boca)[0]!.y).toBe(220);
  });

  test('EUREKA se lee derecho, de arriba abajo: seis letras una bajo otra, entre las dos bocas', () => {
    const puntos = pintar('V').del(rotulo);
    const filas = [...new Set(puntos.map((p) => p.y))].sort((a, b) => a - b);
    expect(filas).toHaveLength(6 * 7);
    expect(filas[0]).toBeGreaterThan(80);
    expect(Math.max(...puntos.map((p) => p.y + p.h))).toBeLessThan(220);
    // La primera fila de la primera letra es la de la E: cuatro puntos seguidos. La última, las dos patas de la A.
    expect(puntos.filter((p) => p.y === filas[0])).toHaveLength(4);
    expect(puntos.filter((p) => p.y === filas.at(-1))).toHaveLength(2);
    expect(Math.min(...puntos.map((p) => p.x))).toBe(100 - Math.max(...puntos.map((p) => p.x + p.w)));
  });
});
