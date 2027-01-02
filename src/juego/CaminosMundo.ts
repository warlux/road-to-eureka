// Por dónde se puede ir en el mapa: las casillas de cada nodo, las flechas de las salidas y las vallas de lo que aún está cerrado, con cómo se
// abren. Las reglas están en `nucleo/overworld.ts`.
import * as Phaser from 'phaser';
import {
  avanzarViaje, estadoNodo, nodoDe, posicionViaje, salidasAbiertas, sePuedeEntrar, tramosCerrados, type Completados, type NodoMundo, type Overworld, type Viaje,
} from '../nucleo/overworld.ts';
import { VECINO, type Lado } from '../nucleo/pistas.ts';
import { CASA_SITIO } from '../pintor/sitios.ts';
import { MUNDO_VISTA } from './ajustes.ts';
import { CAPA, CENTRO, COLOR, type DecoradoMundo, type Imagen } from './DecoradoMundo.ts';

export interface OpcionesCaminos {
  readonly mundo: Overworld;
  readonly viaje: Readonly<Viaje>;
  readonly completados: Completados;
  readonly vistos: Completados;
  /** Nodos de las tiendas a las que ha llegado algo que aún no se ha visto. */
  readonly novedades: () => readonly string[];
  /** Movimiento reducido. */
  readonly quieto: () => boolean;
}

/** Cómo está el mapa en este fotograma. */
export interface MomentoCaminos {
  /** Ms desde que se ve. */
  readonly t: number;
  /** Lo completado que ya se ha visto abrirse. */
  readonly visibles: Completados;
  /** Nodo en el que está parado el carro. */
  readonly parada: NodoMundo | null;
  /** Ms desde que empezaron a abrirse los tramos nuevos, o `null`. */
  readonly abriendo: number | null;
  /** Lo lleva la grúa: no se puede elegir camino. */
  readonly remolcado: boolean;
}

export class CaminosMundo {
  readonly #opciones: OpcionesCaminos;
  /** Los que tienen nivel o lugar, con su casilla. */
  readonly nodos: readonly { readonly nodo: NodoMundo; readonly imagen: Imagen }[];
  readonly #marcas: Phaser.GameObjects.Graphics;
  readonly #tramos: Phaser.GameObjects.Graphics;
  readonly #flechas: Phaser.GameObjects.Graphics;
  readonly #barreras: Phaser.GameObjects.Graphics;

  constructor(decorado: DecoradoMundo, opciones: OpcionesCaminos) {
    this.#opciones = opciones;
    const { escena } = decorado;
    for (const clave of ['nodo', 'nodoElegido']) enAzul(escena.textures, clave);
    this.nodos = opciones.mundo.nodos.filter((n) => n.nivel || n.lugar).map((nodo) => ({ nodo, imagen: escena.add.image(0, 0, 'nodo').setDepth(CAPA.nodo) }));
    this.#tramos = decorado.capa(CAPA.tramo);
    this.#marcas = decorado.capa(CAPA.marca);
    this.#flechas = decorado.capa(CAPA.flechas);
    this.#barreras = decorado.capa(CAPA.barrera);
  }

  pintar(e: number, momento: MomentoCaminos): void {
    this.#dibujarNodos(e, momento);
    this.#dibujarFlechas(e, momento);
    this.#dibujarBarreras(e, momento);
  }

  /** Oro: se puede jugar. Azul: una tienda o un taller. Gris: ya no. Oscuro: todavía no. Una señal en la esquina lo dice también sin color. */
  #dibujarNodos(e: number, { t, visibles, parada }: MomentoCaminos): void {
    const { mundo } = this.#opciones;
    const g = this.#marcas.clear();
    for (const { nodo, imagen } of this.nodos) {
      const estado = estadoNodo(mundo, nodo, visibles);
      const entra = sePuedeEntrar(mundo, nodo, visibles);
      const [x, y] = [(nodo.x + CENTRO) * e, (nodo.y + CENTRO) * e];
      const azul = nodo.lugar && !nodo.nivel ? '-azul' : '';
      const late = entra && !this.#opciones.quieto() ? 1 + 0.035 * Math.sin(t / 320) : 1;
      imagen
        .setTexture(entra ? `${parada === nodo ? 'nodoElegido' : 'nodo'}${azul}` : 'nodoCompletado')
        .setPosition(x, y)
        .setScale(e * late)
        .setTint(estado === 'cerrado' ? 0x5c6670 : 0xffffff);
      if (estado === 'cerrado') this.#candado(g, x, y, e);
      if (estado === 'proximamente' && parada !== nodo) for (const i of [-1, 0, 1]) g.fillStyle(COLOR.gris).fillCircle(x + i * 17 * e, y, 5.5 * e);
      if (estado === 'completado') {
        const [cx, cy] = [x + 33 * e, y - 33 * e];
        g.fillStyle(COLOR.blanco).fillCircle(cx, cy, 17 * e).fillStyle(COLOR.verde).fillCircle(cx, cy, 14 * e);
        g.lineStyle(4.5 * e, COLOR.blanco).beginPath().moveTo(cx - 7 * e, cy).lineTo(cx - 2 * e, cy + 5.5 * e).lineTo(cx + 7.5 * e, cy - 5.5 * e).strokePath();
      }
      if (nodo.casa && this.#opciones.novedades().includes(nodo.id)) this.#hayAlgoNuevo(g, nodo, e, t);
    }
  }

  /** Una señal junto al letrero de la tienda, que se mece despacio: ha llegado algo. */
  #hayAlgoNuevo(g: Phaser.GameObjects.Graphics, nodo: NodoMundo, e: number, t: number): void {
    const lado = nodo.casa === 'E' ? 1 : -1;
    const mece = this.#opciones.quieto() ? 0 : 2.5 * Math.sin(t / 420);
    const [x, y] = [(nodo.x + CENTRO + lado * (CASA_SITIO.desde + CASA_SITIO.hasta) / 2 + 27) * e, (nodo.y + CENTRO + CASA_SITIO.arriba + 8 + mece) * e];
    g.fillStyle(COLOR.oscuro).fillCircle(x, y, 15 * e).fillStyle(COLOR.rojo).fillCircle(x, y, 12.5 * e);
    g.fillStyle(COLOR.blanco).fillRoundedRect(x - 2.2 * e, y - 8 * e, 4.4 * e, 9.5 * e, 2 * e).fillCircle(x, y + 5.6 * e, 2.5 * e);
  }

  #candado(g: Phaser.GameObjects.Graphics, x: number, y: number, e: number): void {
    g.lineStyle(6 * e, COLOR.blanco).beginPath().arc(x, y - 6 * e, 10 * e, Math.PI, 0).strokePath();
    g.fillStyle(COLOR.blanco).fillRoundedRect(x - 16 * e, y - 6 * e, 32 * e, 25 * e, 4 * e);
    g.fillStyle(COLOR.gris).fillCircle(x, y + 4 * e, 4 * e).fillRect(x - 1.8 * e, y + 4 * e, 3.6 * e, 9 * e);
  }

  /** Hacia dónde se puede ir desde donde está parado. */
  #dibujarFlechas(e: number, { t, visibles, remolcado }: MomentoCaminos): void {
    const { mundo, viaje } = this.#opciones;
    const g = this.#flechas.clear();
    if (viaje.hacia || remolcado) return;
    const nodo = nodoDe(mundo, viaje.nodo);
    const pulso = this.#opciones.quieto() ? 0 : 4 * Math.sin(t / 190);
    for (const l of salidasAbiertas(nodo, visibles)) {
      const [dx, dy] = VECINO[l];
      /** Punto a `a` px hacia delante y `b` de lado. */
      const p = (a: number, b: number): Phaser.Math.Vector2 => {
        const d = 66 + pulso + a;
        return new Phaser.Math.Vector2((nodo.x + CENTRO + dx * d - dy * b) * e, (nodo.y + CENTRO + dy * d + dx * b) * e);
      };
      const punta = [p(15, 0), p(-3, 17), p(2, 0), p(-3, -17)];
      g.lineStyle(5 * e, COLOR.oscuro).strokePoints(punta, true, true).fillStyle(COLOR.oro).fillPoints(punta, true);
    }
  }

  /** Vallas de los caminos cerrados, a la salida del nivel que los abre: en el otro extremo de su rama no hace falta otra. Al abrirse, sus dos mitades se apartan y una estela recorre lo que se ha abierto. */
  #dibujarBarreras(e: number, { abriendo }: MomentoCaminos): void {
    const { mundo, vistos, completados } = this.#opciones;
    const g = this.#barreras.clear();
    const estela = this.#tramos.clear();
    const cerrados = tramosCerrados(mundo, completados);
    for (const t of tramosCerrados(mundo, abriendo === null ? completados : vistos)) {
      if (t.nodo.nivel !== t.tras) continue;
      const seAbre = !cerrados.some((c) => c.nodo === t.nodo && c.lado === t.lado);
      const abre = seAbre ? Phaser.Math.Clamp(abriendo! / MUNDO_VISTA.barreraMs, 0, 1) : 0;
      const destino = nodoDe(mundo, t.nodo.salidas[t.lado]!.a);
      const [x, y] = [(t.nodo.x + destino.x) / 2 + CENTRO, (t.nodo.y + destino.y) / 2 + CENTRO];
      const vertical = VECINO[t.lado][0] !== 0; // la valla cruza el camino
      const aparta = 46 * abre ** 2;
      const alpha = 1 - abre ** 3;
      if (alpha > 0) {
        for (const m of [-1, 1]) {
          for (let i = 0; i < 3; i++) {
            const a = m === 1 ? i * 14 : -(i + 1) * 14;
            const caja = (margen: number, color: number): void => {
              const [u, v, w, h] = [a + m * aparta - margen, -8 - margen, 14 + 2 * margen, 16 + 2 * margen];
              g.fillStyle(color, alpha);
              if (vertical) g.fillRect((x + v) * e, (y + u) * e, h * e, w * e);
              else g.fillRect((x + u) * e, (y + v) * e, w * e, h * e);
            };
            caja(2.5, COLOR.oscuro);
          }
          for (let i = 0; i < 3; i++) {
            const a = (m === 1 ? i * 14 : -(i + 1) * 14) + m * aparta;
            g.fillStyle((i + (m === 1 ? 0 : 1)) % 2 ? COLOR.rojo : COLOR.blanco, alpha);
            if (vertical) g.fillRect((x - 8) * e, (y + a) * e, 16 * e, 14 * e);
            else g.fillRect((x + a) * e, (y - 8) * e, 14 * e, 16 * e);
          }
        }
      }
      if (seAbre && !this.#opciones.quieto()) this.#dibujarEstela(estela, t.nodo, t.lado, abriendo! - MUNDO_VISTA.barreraMs * 0.6, e);
    }
  }

  #dibujarEstela(g: Phaser.GameObjects.Graphics, nodo: NodoMundo, lado: Lado, t: number, e: number): void {
    if (t < 0) return;
    const { mundo, completados } = this.#opciones;
    // Un carro imaginario que hace el recorrido entero.
    const viaje: Viaje = { nodo: nodo.id, hacia: lado, avance: 0, mira: lado };
    const PUNTOS = 26;
    for (let i = 0; i < PUNTOS; i++) {
      const v = { ...viaje };
      const cuando = t - (PUNTOS - 1 - i) * 16;
      if (cuando < 0) continue;
      avanzarViaje(mundo, v, cuando, completados);
      if (!v.hacia) continue;
      const { x, y } = posicionViaje(mundo, v);
      g.fillStyle(COLOR.oro, (0.75 * (i + 1)) / PUNTOS).fillCircle(x * e, y * e, (4 + (14 * i) / PUNTOS) * e);
    }
  }
}

/** Los nodos de las tiendas y los talleres, para no confundirlos con los niveles: los mismos, con el oro vuelto azul. */
function enAzul(textures: Phaser.Textures.TextureManager, clave: string): void {
  if (textures.exists(`${clave}-azul`)) return;
  const oro = textures.get(clave).getSourceImage() as HTMLImageElement;
  const textura = textures.createCanvas(`${clave}-azul`, oro.width, oro.height)!;
  const ctx = textura.getContext();
  ctx.drawImage(oro, 0, 0);
  const imagen = ctx.getImageData(0, 0, oro.width, oro.height);
  const { data } = imagen;
  for (let i = 0; i < data.length; i += 4) [data[i], data[i + 2]] = [data[i + 2]!, data[i]!];
  ctx.putImageData(imagen, 0, 0);
  textura.refresh();
}
