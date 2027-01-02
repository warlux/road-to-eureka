// Las tiendas y los talleres del mapa del mundo (etapa 2, sección 4): la misma casa que la escuela, más pequeña, con sus colores y su
// letrero, un patio de tierra y el camino que lo une a la carretera. En px del mapa.
import type { Lugar } from '../nucleo/overworld.ts';
import { CASA, disco, letrero, LETRERO, pintarCasa, TINTA, type AspectoCasa, type Ctx, type EstadoCasa } from './casa.ts';
import { azar, TIERRA } from './tierra.ts';

/** La casa respecto a la de la escuela, que es la principal. */
const TALLA = 0.8;
/** Del centro de su nodo al de la casa, y a donde se apoya. */
const CASA_EN = { x: 160, suelo: 35 } as const;
/** Lo que ocupa el dibujo, y dónde está dentro de él el centro del nodo si la casa queda a su derecha. Si no, al revés. */
export const SITIO = { ancho: 300, alto: 160, x: 40, y: 82 } as const;
/** Lo que se ve de la casa, desde el centro del nodo. Pulsar en ella es pulsar en su nodo. */
export const CASA_SITIO = {
  desde: CASA_EN.x - (CASA.ancho * TALLA) / 2, hasta: CASA_EN.x + (CASA.ancho * TALLA) / 2,
  arriba: CASA_EN.suelo - (CASA.alto + LETRERO.asoma) * TALLA, abajo: CASA_EN.suelo + 30,
} as const;

/** Desde el centro del nodo: el umbral, en medio de su puerta, y el centro del letrero. Hacia la izquierda si la casa queda a ese lado. */
export const PUERTA_SITIO = { x: CASA_EN.x, y: CASA_EN.suelo } as const;
export const LETRERO_SITIO = { x: CASA_EN.x, y: CASA_SITIO.arriba + LETRERO.radio * TALLA, radio: LETRERO.radio * TALLA } as const;

/** Una llave de tuercas, que es lo que se reconoce de un taller. */
export function llaveDeTuercas(ctx: Ctx): void {
  ctx.save();
  ctx.rotate(Math.PI / 4);
  ctx.lineJoin = 'round';
  ctx.beginPath();
  // Del mango a la boca, y vuelta por el otro lado.
  ctx.moveTo(-4.5, 18);
  ctx.lineTo(-4.5, -6);
  ctx.bezierCurveTo(-13, -9, -14, -20, -7, -25);
  ctx.lineTo(-7, -15);
  ctx.lineTo(0, -11);
  ctx.lineTo(7, -15);
  ctx.lineTo(7, -25);
  ctx.bezierCurveTo(14, -20, 13, -9, 4.5, -6);
  ctx.lineTo(4.5, 18);
  ctx.arc(0, 18, 4.5, 0, Math.PI);
  ctx.closePath();
  ctx.fillStyle = '#9fb0bd';
  ctx.fill();
  ctx.strokeStyle = TINTA;
  ctx.lineWidth = 2.4;
  ctx.stroke();
  ctx.strokeStyle = '#dfe8ee';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-1.5, -4);
  ctx.lineTo(-1.5, 16);
  ctx.stroke();
  disco(ctx, 0, 17.5, 1.8, TINTA);
  ctx.restore();
}

/** Un salto: el muelle entre sus dos tablas. */
function muelle(ctx: Ctx): void {
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  const vueltas = [[-9, 11], [9, 6], [-9, 1], [9, -4], [-9, -9]] as const;
  for (const [color, grosor] of [[TINTA, 6.4], ['#aebbc4', 3]] as const) {
    ctx.strokeStyle = color;
    ctx.lineWidth = grosor;
    ctx.beginPath();
    for (const [x, y] of vueltas) ctx.lineTo(x, y);
    ctx.stroke();
  }
  ctx.strokeStyle = TINTA;
  ctx.lineWidth = 2.2;
  for (const [y, color] of [[-17, '#ffc21a'], [12, '#e0322b']] as const) {
    ctx.beginPath();
    ctx.roundRect(-16, y, 32, 7.5, 2.5);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

/** Un deportivo de lado, bajo y largo, y un destello. */
function deportivo(ctx: Ctx): void {
  ctx.save();
  ctx.translate(0, 4);
  ctx.lineJoin = 'round';
  ctx.strokeStyle = TINTA;
  ctx.lineWidth = 2.2;
  const forma = (color: string, trazar: () => void): void => {
    ctx.beginPath();
    trazar();
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
    ctx.stroke();
  };
  forma('#e0322b', () => {
    ctx.moveTo(-23, 7);
    ctx.lineTo(-23, -2);
    ctx.quadraticCurveTo(-15, -5, -10, -5);
    ctx.quadraticCurveTo(-4, -14, 4, -13);
    ctx.quadraticCurveTo(10, -12, 13, -4);
    ctx.quadraticCurveTo(22, -3, 23, 2);
    ctx.lineTo(23, 7);
  });
  forma('#9fdcf7', () => {
    ctx.moveTo(-6, -5);
    ctx.quadraticCurveTo(-2, -10.5, 3.5, -10);
    ctx.quadraticCurveTo(7, -9, 8.5, -4.5);
  });
  for (const x of [-13, 13]) {
    disco(ctx, x, 7, 6.6, TINTA);
    disco(ctx, x, 7, 3.2, '#dfe5e8');
  }
  // El destello, encima del morro.
  ctx.fillStyle = '#ffc21a';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const r = i % 2 ? 2.2 : 7;
    const a = (i * Math.PI) / 4;
    ctx.lineTo(14 + Math.sin(a) * r, -15 - Math.cos(a) * r);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

const ASPECTO: Readonly<Record<Lugar, AspectoCasa>> = {
  // El azul del overol del mecánico.
  taller: { tejado: '#4f7fc0', raya: '#3d669e', luz: '#8fb4e6', pared: '#eef1f3', alero: '#b9c5d0', icono: llaveDeTuercas },
  items: { tejado: '#f08a1c', raya: '#cf6f0c', luz: '#ffb964', pared: '#fff1d2', alero: '#d9c08c', icono: muelle },
  coches: { tejado: '#a8358f', raya: '#862672', luz: '#dc78ca', pared: '#fdeef8', alero: '#e6b93f', icono: deportivo },
};

/** Alargado y de puntas redondas: una elipse tan plana acabaría en pico. */
function patio(ctx: Ctx, x: number, y: number, rx: number, ry: number): void {
  const n = 40;
  const redondea = (v: number): number => Math.sign(v) * Math.abs(v) ** 0.55;
  for (let i = 0; i <= n; i++) {
    const a = (2 * Math.PI * i) / n;
    const d = (azar((i % n) + 700) - 0.5) * 4;
    const [px, py] = [x + redondea(Math.cos(a)) * (rx + d), y + redondea(Math.sin(a)) * (ry + d)];
    if (i) ctx.lineTo(px, py);
    else ctx.moveTo(px, py);
  }
  ctx.closePath();
}

/** El patio, delante de la casa, y el camino que baja hasta él desde la carretera. */
function contornoTierra(ctx: Ctx, crece: number): void {
  ctx.beginPath();
  // Empieza un poco dentro del asfalto, con la tierra que han dejado las ruedas.
  ctx.moveTo(33 - crece * 0.3, -19 - crece);
  ctx.lineTo(52, -17 - crece);
  ctx.quadraticCurveTo(86 + crece, -10 - crece, 96 + crece, 26);
  ctx.lineTo(96, 62 + crece);
  ctx.quadraticCurveTo(66, 52 + crece, 54, 24 + crece);
  ctx.lineTo(36, 21 + crece);
  ctx.lineTo(39, 8);
  ctx.lineTo(32, -4);
  ctx.closePath();
  patio(ctx, CASA_EN.x - 2, CASA_EN.suelo + 11, 84 + crece, 21 + crece);
}

function tierra(ctx: Ctx): void {
  contornoTierra(ctx, 3.5);
  ctx.fillStyle = TIERRA.borde;
  ctx.fill();
  contornoTierra(ctx, 0);
  ctx.fillStyle = TIERRA.base;
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.fillStyle = TIERRA.clara;
  for (let i = 0; i < 18; i++) {
    ctx.beginPath();
    ctx.ellipse(40 + azar(i + 710) * 210, -10 + azar(i + 740) * 78, 7 + 11 * azar(i + 770), 3 + 4 * azar(i + 800), 0, 0, 2 * Math.PI);
    ctx.fill();
  }
  // Rodadas hasta el portón.
  ctx.strokeStyle = TIERRA.rodada;
  ctx.lineWidth = 4;
  ctx.setLineDash([8, 4]);
  for (const s of [-7, 7]) {
    ctx.beginPath();
    ctx.moveTo(30, 2 + s);
    ctx.bezierCurveTo(84 - s, 2 + s, 66 - s, 50 + s * 0.6, 118, 50 + s * 0.6);
    ctx.lineTo(176, 48 + s * 0.6);
    ctx.stroke();
  }
  ctx.restore();
}

/** `lado`: hacia dónde queda la casa desde su nodo. El origen, en la esquina del dibujo. */
export function pintarSitio(ctx: Ctx, lugar: Lugar, lado: 'E' | 'O', estado?: EstadoCasa): void {
  const s = lado === 'E' ? 1 : -1;
  ctx.save();
  ctx.translate(s > 0 ? SITIO.x : SITIO.ancho - SITIO.x, SITIO.y);
  ctx.save();
  ctx.scale(s, 1);
  tierra(ctx);
  ctx.restore();
  // La casa no se da la vuelta: su sombra y su letrero son siempre iguales.
  ctx.translate(s * CASA_EN.x, CASA_EN.suelo);
  ctx.scale(TALLA, TALLA);
  pintarCasa(ctx, -CASA.ancho / 2, 0, ASPECTO[lugar], estado);
  ctx.restore();
}

/** Lo que ocupa el poste del taller. `x`, `y`: donde se clava. `letrero`: lo que queda su centro por encima. */
export const POSTE = { ancho: 56, alto: 88, x: 26, y: 80, letrero: 54, radio: 20 } as const;

/** El letrero del taller que hay en la escuela de manejo, en su poste. Con el origen en la esquina de su dibujo. */
export function pintarPoste(ctx: Ctx): void {
  const { x, y, letrero: sube, radio } = POSTE;
  const alto = 44;
  ctx.fillStyle = 'rgba(60, 35, 10, 0.35)';
  ctx.beginPath();
  ctx.ellipse(x + 4, y + 1, 11, 4, 0, 0, 2 * Math.PI);
  ctx.fill();
  ctx.fillStyle = TINTA;
  ctx.fillRect(x - 4, y - alto, 8, alto + 1);
  ctx.fillStyle = ASPECTO.taller.tejado;
  ctx.fillRect(x - 2, y - alto, 4, alto - 1);
  letrero(ctx, x, y - sube, radio, llaveDeTuercas, ASPECTO.taller.tejado);
}
