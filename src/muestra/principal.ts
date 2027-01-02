// Página de muestra del pintor: http://localhost:5173/muestra.html?lado=100
// Solo existe en desarrollo: no es una entrada de la compilación (vite.config.ts).
import textos from 'virtual:niveles/todos';
import { ejeTunel, indexar, leerNivel, tunelDe, type Nivel } from '../nucleo/nivel.ts';
import { desdeModeloV1, LADOS, MODELOS_V1, type FormaPista, type Lado } from '../nucleo/pistas.ts';
import { LARGO_TUNEL, pintarPista, pintarTunel, uniforme, type EstadoBloque, type EstadoPista } from '../pintor/pintor.ts';
import { pintarPuente } from '../pintor/puente.ts';
import { pintarResto, RESTOS, VARIANTES } from '../pintor/restos.ts';

const lado = Number(new URLSearchParams(location.search).get('lado')) || 60;
const muestra = document.querySelector('#muestra')!;

function seccion(titulo: string): HTMLElement {
  const h2 = document.createElement('h2');
  h2.textContent = titulo;
  const rejilla = document.createElement('div');
  rejilla.className = 'rejilla';
  muestra.append(h2, rejilla);
  return rejilla;
}

function lienzo(donde: HTMLElement, titulo: string, ancho: number, alto: number): CanvasRenderingContext2D {
  const figura = document.createElement('figure');
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(ancho);
  canvas.height = Math.ceil(alto);
  const pie = document.createElement('figcaption');
  pie.textContent = titulo;
  figura.append(canvas, pie);
  donde.append(figura);
  return canvas.getContext('2d')!;
}

/** Los brazos con flecha en un estado y el resto en otro. */
const conFlechas = (forma: FormaPista, centro: EstadoBloque, flechas: EstadoBloque): EstadoPista => ({
  centro,
  brazos: Object.fromEntries(LADOS.map((l) => [l, forma.flechas.includes(l) ? flechas : centro])) as Record<Lado, EstadoBloque>,
});

const modelos = seccion('Modelos de v1: descubierto, activo y, si hay flechas, brazo de otro bloque descubierto, activo y oculto; y centro oculto');
for (const nombre of MODELOS_V1) {
  const forma = desdeModeloV1(nombre);
  const estados = [uniforme('descubierto'), uniforme('activo')];
  if (forma.flechas.length) {
    estados.push(
      conFlechas(forma, 'activo', 'descubierto'),
      conFlechas(forma, 'descubierto', 'activo'),
      conFlechas(forma, 'activo', 'oculto'),
      conFlechas(forma, 'oculto', 'descubierto'),
    );
  }
  const ctx = lienzo(modelos, nombre, estados.length * (lado + 6), lado);
  estados.forEach((estado, i) => {
    const d = { x: i * (lado + 6), y: 0, lado };
    pintarPista(ctx, forma, estado, d);
    if (forma.tablero) pintarPuente(ctx, forma.tablero, false, estado.centro, d);
  });
}

const formas = seccion('Todas las combinaciones de brazos');
for (let n = 0; n < 16; n++) {
  const brazos = LADOS.filter((_, i) => n & (1 << i));
  pintarPista(lienzo(formas, brazos.join('') || 'sin brazos', lado, lado), { tipo: 'pista', brazos, flechas: [] }, uniforme('activo'), { x: 0, y: 0, lado });
}
const cruces = seccion('Cruce con todas las combinaciones de flechas');
for (let n = 1; n < 16; n++) {
  const flechas = LADOS.filter((_, i) => n & (1 << i));
  pintarPista(lienzo(cruces, flechas.join(''), lado, lado), { tipo: 'pista', brazos: LADOS, flechas }, uniforme('descubierto'), { x: 0, y: 0, lado });
}

const puentes = seccion('Puentes: apagado y encendido; entero y roto');
for (const tablero of ['H', 'V'] as const) {
  const forma = desdeModeloV1(`pPuente${tablero}`);
  for (const roto of [false, true]) {
    for (const estado of ['descubierto', 'activo'] as const) {
      const ctx = lienzo(puentes, `tablero ${tablero}, ${estado}${roto ? ', roto' : ''}`, lado, lado);
      pintarPista(ctx, forma, uniforme(estado), { x: 0, y: 0, lado });
      pintarPuente(ctx, tablero, roto, estado, { x: 0, y: 0, lado });
    }
  }
}

const tuneles = seccion('Túneles');
for (const meta of [false, true]) {
  for (const abierto of [false, true]) {
    const ctx = lienzo(tuneles, `${meta ? 'meta' : 'normal'}, ${abierto ? 'abierto' : 'cerrado'}`, lado * LARGO_TUNEL, lado);
    for (let i = 0; i < LARGO_TUNEL; i++) pintarPista(ctx, desdeModeloV1('pRectaTunel'), uniforme('activo'), { x: i * lado, y: 0, lado });
    pintarTunel(ctx, { meta, abierto }, { x: 0, y: 0, lado });
  }
}

const verticales = seccion('Túneles verticales. Los dos últimos son la alternativa descartada: el rótulo horizontal, girado');
for (const meta of [false, true]) {
  for (const abierto of [false, true]) {
    const ctx = lienzo(verticales, `${meta ? 'meta' : 'normal'}, ${abierto ? 'abierto' : 'cerrado'}`, lado, lado * LARGO_TUNEL);
    for (let i = 0; i < LARGO_TUNEL; i++) pintarPista(ctx, { tipo: 'tunel', brazos: ['N', 'S'], flechas: [] }, uniforme('activo'), { x: 0, y: i * lado, lado });
    pintarTunel(ctx, { meta, abierto, eje: 'V' }, { x: 0, y: 0, lado });
  }
}
for (const giro of [1, -1]) {
  const ctx = lienzo(verticales, giro > 0 ? 'girado, de arriba abajo' : 'girado, de abajo arriba', lado, lado * LARGO_TUNEL);
  ctx.translate(giro > 0 ? lado : 0, giro > 0 ? 0 : LARGO_TUNEL * lado);
  ctx.rotate((giro * Math.PI) / 2);
  for (let i = 0; i < LARGO_TUNEL; i++) pintarPista(ctx, desdeModeloV1('pRectaTunel'), uniforme('activo'), { x: i * lado, y: 0, lado });
  pintarTunel(ctx, { meta: true, abierto: false }, { x: 0, y: 0, lado });
}

function pintarNivel(donde: HTMLElement, nivel: Nivel, l: number): void {
  const ctx = lienzo(donde, `${nivel.id}, pista de ${l} px`, nivel.ancho * l, nivel.alto * l);
  const en = indexar(nivel.pistas);
  const destino = (p: { x: number; y: number }) => ({ x: p.x * l, y: p.y * l, lado: l });
  for (const p of nivel.pistas) {
    pintarPista(ctx, p, uniforme(Number(p.bloque) % 2 ? 'activo' : 'descubierto'), destino(p));
    if (p.tablero) pintarPuente(ctx, p.tablero, false, Number(p.bloque) % 2 ? 'activo' : 'descubierto', destino(p));
  }
  nivel.pistas.forEach((p, i) => {
    if (tunelDe(nivel.pistas, en, p) === i) pintarTunel(ctx, { meta: p.item === 'tunelMeta', abierto: false, eje: ejeTunel(p) }, destino(p));
  });
}
const montados = seccion('Niveles montados, también con tamaños no enteros: no debe haber cortes entre pistas');
for (const texto of Object.values(textos)) {
  for (const l of [23.7, 41.3]) pintarNivel(montados, leerNivel(texto), l);
}

const restos = seccion('Lo que queda tras el golpe, sobre pista activa y apagada: tres aspectos de cada uno');
for (const resto of RESTOS) {
  for (const estado of ['activo', 'descubierto'] as const) {
    const ctx = lienzo(restos, `${resto}, ${estado}`, VARIANTES * lado, lado);
    for (let i = 0; i < VARIANTES; i++) {
      const d = { x: i * lado, y: 0, lado };
      pintarPista(ctx, { tipo: 'pista', brazos: ['E', 'O'], flechas: [] }, uniforme(estado), d);
      pintarResto(ctx, resto, i, d);
    }
  }
}
