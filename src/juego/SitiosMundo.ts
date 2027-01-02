// La escuela de manejo, las tiendas y los talleres del mapa (etapa 2, sección 4): sus casas y quienes atienden, cómo abren la primera vez
// que se llega, y cómo la escuela pasa a ser también un taller.
import * as Phaser from 'phaser';
import { lugarDe, type Completados, type Lugar, type NodoMundo, type Overworld } from '../nucleo/overworld.ts';
import { ABIERTA, CERRADA, type EstadoCasa } from '../pintor/casa.ts';
import { ESCUELA, pintarEscuela } from '../pintor/escuela.ts';
import { MECANICO, pintarMecanico } from '../pintor/mecanico.ts';
import { CASA_SITIO, LETRERO_SITIO, pintarPoste, pintarSitio, POSTE, PUERTA_SITIO, SITIO } from '../pintor/sitios.ts';
import { azar } from '../pintor/tierra.ts';
import { pintarVendedor, pintarVendedora, VENDEDOR, VENDEDORA } from '../pintor/vendedores.ts';
import { CAPA, CENTRO, COLOR, type DecoradoMundo, type Imagen, type Lugar2D } from './DecoradoMundo.ts';
import { INAUGURACION, inauguracion, OBRA, obra } from './inauguracion.ts';

/** Lo que mide el mecánico respecto a su dibujo. */
const TALLA_MECANICO = 0.55;
/** Quien espera a la puerta de cada tienda: su talla, y su sitio desde el nodo si la casa queda a su derecha. El mecánico está en su escuela. */
const A_LA_PUERTA = { talla: 0.43, x: 212, y: 52 } as const;
const QUIEN_ATIENDE = { items: { clave: 'vendedor', ...VENDEDOR, pintar: pintarVendedor }, coches: { clave: 'vendedora', ...VENDEDORA, pintar: pintarVendedora }, taller: null } as const;
/** Quien atiende sale de dentro: en la puerta se ve así de pequeño y de oscuro, y llega a su sitio dando `pasos`. */
const AL_SALIR = { talla: 0.42, sombra: 0x4a3d36, aclara: 0.35, pasos: 3, brinco: 5 } as const;
/** La vista, al ir a ver la obra de la escuela, la deja a la derecha: a la izquierda habla el mecánico. */
const MIRA_OBRA = -260;

export type NovedadSitios =
  /** Una tienda o un taller abre por primera vez. */
  | { readonly tipo: 'inaugura'; readonly nodo: string }
  /** La escuela de manejo ya es también un taller: el poste sale ahora, y un poco después lo cuenta el mecánico. */
  | { readonly tipo: 'taller' | 'hablaTaller' };

export interface OpcionesSitios {
  readonly mundo: Overworld;
  readonly completados: Completados;
  readonly vistos: Completados;
  readonly visitados: () => readonly string[];
  /** Movimiento reducido: todo está ya como queda. */
  readonly quieto: () => boolean;
}

/** Una tienda o un taller junto al camino. */
interface Sitio {
  readonly nodo: NodoMundo;
  readonly pintar: (estado: EstadoCasa) => void;
  /** Quien atiende, y dónde espera, en px del mapa. */
  readonly persona: { readonly imagen: Imagen; readonly x: number; readonly y: number } | null;
}

export class SitiosMundo {
  readonly #decorado: DecoradoMundo;
  readonly #visitados: OpcionesSitios['visitados'];
  readonly #quieto: OpcionesSitios['quieto'];
  readonly #sitios: Sitio[] = [];
  readonly #brillos: Phaser.GameObjects.Graphics;
  /** De dónde sale lo que dice quien atiende en cada nodo, en px del mapa: de encima de su cabeza, o del tejado si está dentro. */
  readonly #bocas = new Map<string, { readonly x: number; readonly y: number }>();
  /** El que está abriendo por primera vez, y los ms que lleva. */
  #inaugura: { readonly sitio: Sitio; t: number } | null = null;
  /** El poste del taller de la escuela, y dónde se clava, en px del mapa. */
  #poste: { readonly imagen: Imagen; readonly x: number; readonly y: number } | null = null;
  /** Ms desde que empezó la obra, o `null` si no la hay. */
  #obra: number | null = null;
  /** Quienes esperan de pie: se les nota respirar. */
  readonly #respiran: Imagen[] = [];

  constructor(decorado: DecoradoMundo, { mundo, completados, vistos, visitados, quieto }: OpcionesSitios) {
    this.#decorado = decorado;
    this.#visitados = visitados;
    this.#quieto = quieto;
    this.#brillos = decorado.capa(CAPA.brillo);
    const practica = mundo.nodos.find((n) => n.practica);
    if (practica) {
      const [x, y] = [practica.x + CENTRO - ESCUELA.x, practica.y + CENTRO - ESCUELA.y];
      decorado.poner(decorado.dibujo('escuela', ESCUELA.ancho, ESCUELA.alto, pintarEscuela).setOrigin(0).setDepth(CAPA.decorado), x, y);
      const mecanico = decorado.dibujo('mecanico', 2 * MECANICO.x, MECANICO.alto, (ctx) => {
        ctx.translate(MECANICO.x, MECANICO.alto);
        pintarMecanico(ctx);
      }).setOrigin(0.5, 1).setDepth(CAPA.mecanico);
      this.#respiran.push(mecanico);
      decorado.poner(mecanico, x + ESCUELA.mecanico.x, y + ESCUELA.mecanico.y, TALLA_MECANICO);
      if (lugarDe(practica, completados)) {
        const poste = decorado.dibujo('poste-taller', POSTE.ancho, POSTE.alto, pintarPoste).setOrigin(POSTE.x / POSTE.ancho, POSTE.y / POSTE.alto).setDepth(CAPA.mecanico);
        this.#poste = { imagen: poste, x: x + ESCUELA.poste.x, y: y + ESCUELA.poste.y };
        decorado.poner(poste, this.#poste.x, this.#poste.y);
        if (!lugarDe(practica, vistos) && !this.#quieto()) this.#obra = 0;
      }
      this.#bocas.set(practica.id, { x: x + ESCUELA.mecanico.x, y: y + ESCUELA.mecanico.y - MECANICO.alto * TALLA_MECANICO });
    }
    for (const nodo of mundo.nodos) {
      const { id, lugar, casa, x, y } = nodo;
      if (!lugar || !casa) continue;
      const { dibujo, pintar } = this.#dibujoSitio(id, lugar, casa);
      decorado.poner(dibujo.setOrigin(0).setDepth(CAPA.decorado), x + CENTRO - (casa === 'E' ? SITIO.x : SITIO.ancho - SITIO.x), y + CENTRO - SITIO.y);
      const quien = QUIEN_ATIENDE[lugar];
      const s = casa === 'E' ? 1 : -1;
      if (!quien) {
        this.#bocas.set(id, { x: x + CENTRO + s * (CASA_SITIO.desde + CASA_SITIO.hasta) / 2, y: y + CENTRO + CASA_SITIO.arriba });
        this.#sitios.push({ nodo, pintar, persona: null });
        continue;
      }
      const persona = decorado.dibujo(quien.clave, 2 * quien.x, quien.alto, (ctx) => {
        ctx.translate(quien.x, quien.alto);
        quien.pintar(ctx);
      }).setOrigin(0.5, 1).setDepth(CAPA.mecanico);
      const pies = { x: x + CENTRO + s * A_LA_PUERTA.x, y: y + CENTRO + A_LA_PUERTA.y };
      decorado.poner(persona, pies.x, pies.y, A_LA_PUERTA.talla);
      this.#bocas.set(id, { x: pies.x, y: pies.y - quien.alto * A_LA_PUERTA.talla });
      this.#respiran.push(persona);
      this.#sitios.push({ nodo, pintar, persona: { imagen: persona, ...pies } });
    }
  }

  /** La casa de un sitio, que se vuelve a pintar cuando cambia: al abrir. */
  #dibujoSitio(id: string, lugar: Lugar, casa: 'E' | 'O'): { readonly dibujo: Imagen; readonly pintar: Sitio['pintar'] } {
    const clave = `sitio-${id}`;
    let pintado = '';
    const dibujo = this.#decorado.dibujo(clave, SITIO.ancho, SITIO.alto, () => {});
    const pintar = (estado: EstadoCasa): void => {
      const firma = `${estado.puerta.toFixed(3)} ${estado.luz.toFixed(3)}`;
      if (firma === pintado) return;
      pintado = firma;
      const textura = this.#decorado.escena.textures.get(clave) as Phaser.Textures.CanvasTexture;
      const ctx = textura.getContext();
      ctx.clearRect(0, 0, SITIO.ancho, SITIO.alto); // ya está a escala
      pintarSitio(ctx, lugar, casa, estado);
      textura.refresh();
    };
    return { dibujo, pintar };
  }

  /** Ya ha abierto del todo. Lo que no es una tienda ni un taller junto al camino está siempre abierto. */
  abierto({ id, casa }: NodoMundo): boolean {
    return !casa || (this.#inaugura?.sitio.nodo.id !== id && this.#visitados().includes(id));
  }

  /** De dónde sale lo que dice quien atiende en ese nodo, en px del mapa. `null` si no atiende nadie. */
  boca(nodo: NodoMundo): Lugar2D | null {
    return (this.abierto(nodo) && this.#bocas.get(nodo.id)) || null;
  }

  /** Está enseñando algo: cómo abre uno, o la obra de la escuela. */
  get ocupado(): boolean {
    return this.#inaugura !== null || this.#obra !== null;
  }

  /** A donde hay que mirar para ver la obra, en px del mapa. `null` si no la hay. */
  get mira(): Lugar2D | null {
    return this.#obra === null ? null : { x: this.#poste!.x + MIRA_OBRA, y: this.#poste!.y };
  }

  /** `parada`: el nodo en el que está parado el carro. La obra espera a que termine de abrirse el camino, y para inaugurar, además, a que se vaya la grúa. */
  avanzar(delta: number, parada: NodoMundo | null, { abreCamino, hayGrua }: { readonly abreCamino: boolean; readonly hayGrua: boolean }): NovedadSitios[] {
    const novedades: NovedadSitios[] = [];
    if (this.#obra !== null && !abreCamino) {
      const antes = this.#obra;
      this.#obra += delta;
      for (const [ms, tipo] of [[OBRA.vaMs, 'taller'], [OBRA.hablaMs, 'hablaTaller']] as const) if (antes < ms && this.#obra >= ms) novedades.push({ tipo });
      if (obra(this.#obra).acaba) this.#obra = null;
    }
    this.#inaugurar(delta, novedades, abreCamino || hayGrua ? null : parada);
    return novedades;
  }

  /** Parado por primera vez ante una tienda o un taller, abre. Si el carro se va antes, termina de abrir igual. */
  #inaugurar(delta: number, novedades: NovedadSitios[], parada: NodoMundo | null): void {
    if (!this.#inaugura && parada && !this.ocupado && !this.abierto(parada)) {
      const sitio = this.#sitios.find((s) => s.nodo === parada);
      if (sitio) this.#inaugura = { sitio, t: -INAUGURACION.esperaMs };
    }
    if (!this.#inaugura) return;
    const antes = this.#inaugura.t;
    this.#inaugura.t += delta;
    const { sitio, t } = this.#inaugura;
    if (antes < 0 && t >= 0) novedades.push({ tipo: 'inaugura', nodo: sitio.nodo.id });
    if (t >= 0 && (this.#quieto() || inauguracion(t, sitio.persona !== null).acaba)) this.#inaugura = null;
  }

  /** `t`: ms desde que se ve el mapa. */
  pintar(e: number, t: number): void {
    this.#dibujarSitios(e);
    if (!this.#quieto()) this.#respiran.forEach((quien, i) => (quien.scaleY *= 1 + 0.018 * Math.sin(t / 520 + 2 * i)));
  }

  /** Las tiendas y los talleres: cerrados y sin nadie hasta la primera visita, y cómo abren en ella. */
  #dibujarSitios(e: number): void {
    const g = this.#brillos.clear();
    for (const { nodo, pintar, persona } of this.#sitios) {
      const abre = this.#inaugura?.sitio.nodo === nodo && this.#inaugura.t >= 0 ? inauguracion(this.#inaugura.t, persona !== null) : null;
      const abierto = this.abierto(nodo);
      pintar(abre?.casa ?? (abierto ? ABIERTA : CERRADA));
      persona?.imagen.setVisible(abierto || abre?.sale != null).setTint(0xffffff);
      if (!abre) continue;
      const s = nodo.casa === 'E' ? 1 : -1;
      const [x, y] = [nodo.x + CENTRO + s * PUERTA_SITIO.x, nodo.y + CENTRO + PUERTA_SITIO.y];
      if (abre.polvo !== null) this.#polvareda(g, x, y, abre.polvo, e);
      if (abre.brillo !== null) this.#resplandor(g, x, nodo.y + CENTRO + LETRERO_SITIO.y, abre.brillo, e);
      if (persona && abre.sale !== null) this.#salir(persona, x, y, abre.sale, e);
    }
    if (this.#obra === null) return;
    const { imagen, x, y } = this.#poste!;
    const { poste, polvo, brillo } = obra(this.#obra);
    imagen.setVisible(poste > 0).setScale(imagen.scaleX, imagen.scaleY * poste);
    if (polvo !== null) this.#polvareda(g, x, y, polvo, e);
    if (brillo !== null) this.#resplandor(g, x, y - POSTE.letrero, brillo, e, POSTE.radio);
  }

  /** Nubes de polvo que se apartan del umbral al subir el portón. */
  #polvareda(g: Phaser.GameObjects.Graphics, x: number, y: number, p: number, e: number): void {
    for (let i = 0; i < 8; i++) {
      const lado = i % 2 ? 1 : -1;
      const lejos = (8 + 5 * i) * (0.5 + 0.9 * (1 - (1 - p) ** 2));
      g.fillStyle(COLOR.polvo, 0.75 * (1 - p) ** 1.3).fillCircle((x + lado * lejos) * e, (y + 2 - (5 + 2 * azar(i + 40)) * p) * e, (3 + 5 * azar(i + 20) + 4 * p) * e);
    }
  }

  /** Un aro y unos rayos que salen de un letrero. */
  #resplandor(g: Phaser.GameObjects.Graphics, x: number, y: number, p: number, e: number, desdeRadio: number = LETRERO_SITIO.radio): void {
    const sale = 1 - (1 - p) ** 2;
    const radio = desdeRadio + 26 * sale;
    g.lineStyle(7 * (1 - p) * e, COLOR.oro, 0.9 * (1 - p)).strokeCircle(x * e, y * e, radio * e);
    for (let i = 0; i < 10; i++) {
      const a = (2 * Math.PI * (i + 0.5)) / 10;
      const [desde, hasta] = [radio + 5, radio + 5 + 15 * Math.sin(Math.PI * p)];
      g.lineStyle(4 * e, COLOR.oro, 1 - p).lineBetween((x + Math.cos(a) * desde) * e, (y + Math.sin(a) * desde) * e, (x + Math.cos(a) * hasta) * e, (y + Math.sin(a) * hasta) * e);
    }
  }

  /** Viene desde el fondo de la casa, `x`, `y`, hasta donde espera. */
  #salir({ imagen, x: hastaX, y: hastaY }: NonNullable<Sitio['persona']>, x: number, y: number, p: number, e: number): void {
    const va = 1 - (1 - p) ** 1.6;
    const brinco = AL_SALIR.brinco * Math.abs(Math.sin(AL_SALIR.pasos * Math.PI * p));
    const claro = Phaser.Display.Color.Interpolate.ColorWithColor(Phaser.Display.Color.ValueToColor(AL_SALIR.sombra), Phaser.Display.Color.ValueToColor(0xffffff), 1, Math.min(1, p / AL_SALIR.aclara));
    imagen
      .setPosition((x + (hastaX - x) * va) * e, (y + (hastaY - y) * va - brinco) * e)
      .setScale(imagen.scale * (AL_SALIR.talla + (1 - AL_SALIR.talla) * va))
      .setTint(Phaser.Display.Color.GetColor(claro.r, claro.g, claro.b));
  }
}
