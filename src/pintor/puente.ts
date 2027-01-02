// El tablero de un puente (plan, 5.4): tablas viejas y torcidas entre dos cuerdas, que se apoyan en el camino de arriba y dejan en sombra el de
// abajo. Va encima del carro cuando este pasa por debajo: lo tapa, y solo se lo entrevé por las rendijas. En px de mundo; una pista mide 100.
import { PISTA } from '../nucleo/constantes.ts';
import type { Tablero } from '../nucleo/pistas.ts';
import { ESTILO_V1, type Estilo } from './estilo.ts';
import type { Destino, EstadoBloque } from './pintor.ts';
import { azar } from './tierra.ts';

type Ctx = CanvasRenderingContext2D;

/** De dónde a dónde llegan las tablas, a lo largo del camino de arriba, y a lo ancho. Se meten en los brazos: así se ve que es algo puesto encima. */
const LARGO = { desde: 15, hasta: 85 } as const;
const ANCHO = { desde: 26.5, hasta: 73.5 } as const;
/** El hueco por el que pasa el camino de abajo. */
const HUECO = { desde: 30, hasta: 70 } as const;
const TABLAS = 10;
/** Lo que se ve entre dos tablas. */
const RENDIJA = 2.2;
/** La que está partida por la mitad, y la rajada: por ahí se rompería. */
const PARTIDA = 5;
const RAJADA = 3;
/** Lo que llega la sombra a cada lado, sobre el camino de abajo. */
const SOMBRA = 15;

/** Una tabla, con el origen en su centro. `largo`: cuánto le queda desde arriba, de 0 a 1; si le falta algo, acaba en astillas. */
function tabla(ctx: Ctx, n: number, ancho: number, colores: Estilo['puente'], largo = 1): void {
  const alto = ANCHO.hasta - ANCHO.desde - 2.4 * azar(n + 20);
  const [x, y] = [-ancho / 2, -alto / 2];
  const fin = y + alto * largo;
  const contorno = (): void => {
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + ancho, y);
    if (largo === 1) {
      ctx.lineTo(x + ancho, fin);
      ctx.lineTo(x, fin);
    } else for (const [u, v] of [[1, -1], [0.72, 4], [0.55, -2.5], [0.3, 5.5], [0.12, 0], [0, 2.5]] as const) ctx.lineTo(x + ancho * u, fin + v);
    ctx.closePath();
  };
  contorno();
  ctx.fillStyle = colores.tablas[Math.floor(azar(n + 3) * colores.tablas.length)]!;
  ctx.fill();
  // La veta, y el canto que le da volumen.
  ctx.save();
  ctx.clip();
  ctx.strokeStyle = colores.veta;
  ctx.lineWidth = 0.7;
  for (const u of [0.35 + 0.1 * azar(n), 0.68]) {
    ctx.beginPath();
    ctx.moveTo(x + ancho * u, y);
    ctx.quadraticCurveTo(x + ancho * (u + 0.22 * (azar(n + 9) - 0.5)), y + alto / 2, x + ancho * u, y + alto);
    ctx.stroke();
  }
  ctx.fillStyle = colores.luz;
  ctx.fillRect(x, y, 1, alto);
  ctx.restore();
  contorno();
  ctx.strokeStyle = colores.canto;
  ctx.lineWidth = 1.1;
  ctx.stroke();
  ctx.fillStyle = colores.canto;
  for (const cy of largo === 1 ? [y + 4.2, y + alto - 4.2] : [y + 4.2]) {
    ctx.beginPath();
    ctx.arc(0, cy, 0.95, 0, 2 * Math.PI);
    ctx.fill();
  }
}

/** Las tablas que quedan. `roto`: solo las de los extremos y algún trozo colgando. */
function tablas(ctx: Ctx, roto: boolean, colores: Estilo['puente']): void {
  const paso = (LARGO.hasta - LARGO.desde) / TABLAS;
  for (let i = 0; i < TABLAS; i++) {
    const x = LARGO.desde + paso * (i + 0.5);
    const enElAire = x > HUECO.desde && x < HUECO.hasta;
    if (roto && enElAire) continue;
    ctx.save();
    ctx.translate(x, PISTA / 2 + 1.6 * (azar(i + 40) - 0.5));
    ctx.rotate(0.075 * (azar(i + 60) - 0.5));
    tabla(ctx, i, paso - RENDIJA, colores, i === PARTIDA ? 0.56 : 1);
    if (i === RAJADA && !roto) {
      ctx.strokeStyle = colores.canto;
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      for (const [u, v] of [[-2.6, 4], [-0.6, 7], [-1.2, 10.5], [1.1, 13], [0.4, 17], [2.6, 19]] as const) ctx.lineTo(u, v);
      ctx.stroke();
    }
    ctx.restore();
  }
}

/** Lo que cayó al romperse, sobre el camino de abajo. */
function restos(ctx: Ctx, colores: Estilo['puente']): void {
  for (const [x, y, giro, largo] of [[40, 35, 0.5, 0.34], [60, 62, -0.9, 0.28], [55, 42, 1.9, 0.2], [38, 64, 2.6, 0.24]] as const) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(giro);
    ctx.translate(0, (ANCHO.hasta - ANCHO.desde) * (0.5 - largo / 2));
    tabla(ctx, Math.round(x), 5, colores, largo);
    ctx.restore();
  }
}

/** Dos postes y su cuerda a cada lado. Rota, la cuerda cuelga hacia dentro. */
function cuerdas(ctx: Ctx, roto: boolean, { cuerda, canto, poste }: Estilo['puente']): void {
  const [a, b] = [LARGO.desde + 2.5, LARGO.hasta - 2.5];
  ctx.lineCap = 'round';
  for (const s of [-1, 1]) {
    const y = PISTA / 2 + s * 25;
    for (const [color, grosor] of [[canto, 3.6], [cuerda, 1.9]] as const) {
      ctx.strokeStyle = color;
      ctx.lineWidth = grosor;
      ctx.beginPath();
      if (roto) {
        ctx.moveTo(a, y);
        ctx.quadraticCurveTo(a + 12, y + s, a + 15, y - s * 8);
        ctx.moveTo(b, y);
        ctx.quadraticCurveTo(b - 10, y + s, b - 12, y - s * 10);
      } else {
        ctx.moveTo(a, y);
        ctx.quadraticCurveTo(PISTA / 2, y + s * 3.4, b, y);
      }
      ctx.stroke();
    }
    for (const x of [a, b]) {
      ctx.fillStyle = canto;
      ctx.beginPath();
      ctx.arc(x, y, 4.3, 0, 2 * Math.PI);
      ctx.fill();
      ctx.fillStyle = poste;
      ctx.beginPath();
      ctx.arc(x, y, 3, 0, 2 * Math.PI);
      ctx.fill();
    }
  }
  ctx.lineCap = 'butt';
}

/** `tablero`: el camino que va por arriba. `estado`: el de su bloque. */
export function pintarPuente(ctx: Ctx, tablero: Tablero, roto: boolean, estado: EstadoBloque, d: Destino, estilo: Estilo = ESTILO_V1): void {
  const colores = estado === 'activo' ? estilo.puente : { ...estilo.puente, ...estilo.puente.apagado };
  ctx.save();
  ctx.translate(d.x, d.y);
  ctx.scale(d.lado / PISTA, d.lado / PISTA);
  // Se dibuja en horizontal. En vertical es lo mismo, girado.
  if (tablero === 'V') ctx.transform(0, 1, 1, 0, 0, 0);
  if (!roto) {
    const [x, w] = [HUECO.desde, HUECO.hasta - HUECO.desde];
    for (const [y0, y1] of [[ANCHO.desde - SOMBRA, ANCHO.desde], [ANCHO.hasta + SOMBRA, ANCHO.hasta]] as const) {
      const sombra = ctx.createLinearGradient(0, y0, 0, y1);
      sombra.addColorStop(0, colores.sombra[0]);
      sombra.addColorStop(1, colores.sombra[1]);
      ctx.fillStyle = sombra;
      ctx.fillRect(x, Math.min(y0, y1), w, SOMBRA);
    }
    ctx.fillStyle = colores.sombra[1];
    ctx.fillRect(x, ANCHO.desde, w, ANCHO.hasta - ANCHO.desde);
  } else restos(ctx, colores);
  tablas(ctx, roto, colores);
  cuerdas(ctx, roto, colores);
  ctx.restore();
}
