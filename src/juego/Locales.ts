// Las tiendas y el taller por dentro (etapa 2, secciones 3 y 5): qué enseña cada uno y qué dice quien atiende. Las reglas de qué se puede
// comprar están en `nucleo/tiendas.ts`, y el marco, en `Local.ts`.
import { cocheDe, COCHES, MEJORAS, PRECIO_REPARAR, puntosDeVelocidad, PUESTOS, SIN_MEJORAS, vehiculoCon, type Coche, type Mejora } from '../nucleo/coches.ts';
import { EN_MALETERO, type Mercancia } from '../nucleo/items.ts';
import type { Lugar } from '../nucleo/overworld.ts';
import { usarCoche, vehiculoDe, type Partida } from '../nucleo/partida.ts';
import {
  comprarCoche, comprarItem, entregarPieza, estaDestapado, existenciasDe, mejorar, MERCANCIAS, piezasQueFaltan, porQueNoCoche, porQueNoItem, precioDeMejorar, PRECIO_ITEM, reparar, tieneCoche, tieneDe, tienePieza, verMercancia,
} from '../nucleo/tiendas.ts';
import type { Vehiculo } from '../nucleo/vehiculos.ts';
import { elemento, icono } from './dom.ts';
import { estreno } from './Estreno.ts';
import { deEstas, TALLER, VENDEDOR, VENDEDORA } from './frases.ts';
import { iconoMenu } from './iconosMenu.ts';
import imagenCoraza from './imagenes/coraza.png';
import imagenEnergia from './imagenes/energia.png';
import { perfilCoche, type Exhibido } from './imagenCoche.ts';
import { IMAGENES_ITEMS } from './imagenesItems.ts';
import { botonLocal, Local, precio, type Sonidos, type Vista } from './Local.ts';

export interface AccionesLocales {
  readonly partida: () => Partida;
  readonly cambiar: (partida: Partida) => void;
  readonly sonar: (que: Sonidos) => void;
}

const NOMBRE_ITEM: Readonly<Record<Mercancia, string>> = { salto: 'Salto', escudo: 'Escudo', sierra: 'Sierra', tnt: 'TNT', permiso: 'Permiso de chatarrería' };
type Atributo = Mejora | 'llantas';
const ATRIBUTOS: readonly Atributo[] = ['energia', 'coraza', 'velocidad', 'maletero', 'llantas'];
const NOMBRE_ATRIBUTO: Readonly<Record<Atributo, string>> = { energia: 'Energía', coraza: 'Coraza', velocidad: 'Velocidad', maletero: 'Maletero', llantas: 'Llantas' };
const NOMBRE_RESISTENCIA = { choque: 'los choques', explosion: 'las explosiones', fuego: 'el fuego', hielo: 'el hielo' } as const;

const dibujoDe = (que: Atributo): HTMLElement =>
  que === 'energia' ? icono(imagenEnergia, 'unidad') : que === 'coraza' ? icono(imagenCoraza, 'unidad') : que === 'llantas' ? icono(IMAGENES_ITEMS.llanta) : iconoMenu(que);

/** Lo que se puede comparar de dos coches. */
const numerosDe = (v: Vehiculo): Readonly<Record<Atributo, number>> =>
  ({ energia: v.energiaMax, coraza: v.corazaMax, velocidad: puntosDeVelocidad(v), maletero: v.maletero, llantas: v.llantas });
/** Lo más que se puede llegar a tener en el juego de cada cosa: la barra entera. A un coche mejorado del todo no tiene por qué llenársele. */
const TOPE = Object.fromEntries(ATRIBUTOS.map((a) => [a, Math.max(...COCHES.map((c) => numerosDe(vehiculoCon(c, c.admite))[a]))])) as Readonly<Record<Atributo, number>>;
/** Dónde empieza su barra. Ningún coche baja de 15 de velocidad: contada desde cero, una mejora apenas se vería. */
const SUELO: Readonly<Partial<Record<Atributo, number>>> = { velocidad: 8 };

/**
 * Una barra que se llena y termina en diagonal. Todas las partes empiezan en cero, la más larga al fondo: de cada una se ve lo que asoma bajo las
 * demás, y entre dos colores no queda ningún hueco. `antes`: lo que había hasta ahora de la primera; si hay más, se la ve crecer.
 */
function medidor(partes: readonly (readonly [clase: string, hasta: number])[], tope: number, antes?: number): HTMLElement {
  const m = elemento('span', 'medidor');
  const parte = (n: number): string => `${(100 * n) / tope}%`;
  m.append(elemento('i', 'fondo'));
  for (const [clase, a] of partes.filter(([, n], i) => n > (partes[i - 1]?.[1] ?? 0)).reverse()) {
    const i = elemento('i', clase);
    i.style.width = parte(a);
    if (clase === partes[0]![0] && antes !== undefined && antes < a) {
      i.classList.add('crece');
      i.style.setProperty('--antes', parte(antes));
    }
    m.append(i);
  }
  return m;
}

/** Hasta dónde llega cada color: lo que `hay`, lo que habría si `gana` la mejora siguiente y el `limite`, con todas. */
type Partes = { readonly hay: number; readonly gana?: number; readonly limite: number };

/** Lo que se ve de un atributo: su dibujo, su nombre, su barra y su número. `junto`: lo que va pegado al número. */
function atributo(que: Atributo, { hay, gana = hay, limite }: Partes, { junto, antes }: { readonly junto?: HTMLElement; readonly antes?: number | undefined } = {}): HTMLElement[] {
  const cuanto = elemento('span', 'cuanto');
  cuanto.append(elemento('b', '', String(hay)), ...(junto ? [junto] : []));
  const suelo = SUELO[que] ?? 0;
  const barra = medidor([['hay', hay - suelo], ['gana', gana - suelo], ['limite', limite - suelo]], TOPE[que] - suelo, antes === undefined ? undefined : antes - suelo);
  return [dibujoDe(que), elemento('span', 'que', NOMBRE_ATRIBUTO[que]), barra, cuanto];
}

const BRILLOS = 9;
/** Lo que tarda en irse la lona y en verse después todo lo del coche. */
const DESTAPAR_MS = 2900;

/** Un coche con su nombre y, si aguanta algo mejor que los demás, qué. `seDestapa`: se le está quitando la lona. */
function escaparate(cual: Exhibido, nombre: string, vehiculo: Vehiculo | null, seDestapa = false): HTMLElement {
  const e = elemento('div', 'escaparate');
  const placa = elemento('div', 'placa');
  placa.append(elemento('strong', '', nombre));
  const exhibe = elemento('div', 'exhibe');
  exhibe.append(perfilCoche(cual));
  if (seDestapa) {
    // Encima, su lona, que se va, y los brillos que deja.
    e.classList.add('destapa');
    exhibe.append(perfilCoche('lona', 'lona'), ...Array.from({ length: BRILLOS }, (_, i) => {
      const b = elemento('i', 'brillo');
      b.style.setProperty('--n', String(i));
      // Repartidos por todo el coche, sin dos juntos.
      b.style.left = `${4 + 88 * ((i * 0.618) % 1)}%`;
      b.style.top = `${16 + 60 * ((i * 0.37) % 1)}%`;
      return b;
    }));
  }
  if (vehiculo?.resistencias.length) placa.append(elemento('span', 'resiste', `Resiste ${vehiculo.resistencias.map((r) => NOMBRE_RESISTENCIA[r]).join(' y ')}`));
  e.append(placa, exhibe);
  return e;
}

/** Un coche de la lista de la izquierda. `guarda`: lo que espera en su maletero. */
function enLista(clave: string, cual: Exhibido, nombre: string, accion: () => void, { clase = '', elegido = false, esSuyo = false, guarda = [], voz = nombre }: { clase?: string; elegido?: boolean; esSuyo?: boolean; guarda?: readonly HTMLElement[]; voz?: string }): HTMLElement {
  const texto = elemento('span', 'texto-boton');
  const espera = elemento('span', 'guarda');
  espera.append(...guarda);
  texto.append(elemento('span', 'nombre', nombre), ...(guarda.length ? [espera] : []));
  const b = botonLocal(clave, [perfilCoche(cual), texto, ...(esSuyo ? [iconoMenu('hecho')] : [])], accion, { clase: `de-lista ${clase}`.trim(), nombre: voz });
  if (elegido) b.setAttribute('aria-current', 'true');
  return b;
}

/** Lo que se lleva en el maletero de un item, como una barra que se llena. Un permiso no ocupa sitio: no tiene barra. */
function enMaletero(lleva: number, cabe: number, antes?: number): HTMLElement {
  const m = cabe === Infinity ? elemento('span', 'medidor') : medidor([['hay', lleva]], cabe, antes);
  m.classList.add('maletero');
  m.classList.toggle('lleno-del-todo', lleva >= cabe);
  m.setAttribute('role', 'img');
  m.setAttribute('aria-label', cabe === Infinity ? `Tienes ${lleva}` : `Llevas ${lleva} de ${cabe}`);
  return m;
}

export class Locales {
  readonly #local: Local;
  readonly #acciones: AccionesLocales;
  #frase = '';
  /** El coche que se está viendo en la tienda, por su puesto. */
  #puesto = 2;
  /** Se acaba de entregar su pieza: la próxima vez que se pinte, se le quita la lona. */
  #destapa = false;
  /** El coche que se acaba de comprar, mientras no se diga si se lleva o se queda en el taller. */
  #recien: string | null = null;
  /** Lo que enseñaban las barras la última vez, para ver crecer las que suben. `de`: de qué eran. */
  #barras: { de: string; readonly valores: Map<string, number> } = { de: '', valores: new Map() };

  constructor(donde: HTMLElement, acciones: AccionesLocales) {
    this.#acciones = acciones;
    this.#local = new Local(donde, acciones.sonar);
  }

  get abierto(): boolean {
    return this.#local.abierto;
  }

  cerrar(): void {
    this.#local.cerrar();
  }

  atras(): void {
    this.#local.atras();
  }

  /** `nodo`: el del mapa en el que está. `salir`: se llama al cerrarlo. */
  abrir(lugar: Lugar, nodo: string, salir: () => void = () => {}): void {
    const partida = this.#acciones.partida();
    this.#recien = null;
    this.#barras = { de: '', valores: new Map() };
    if (lugar === 'items') {
      this.#frase = '';
      this.#decir(partida.bolsa.escudo ? VENDEDOR.saluda : VENDEDOR.sinEscudo);
      this.#acciones.cambiar(verMercancia(partida, nodo));
      this.#local.abrir(() => this.#items(nodo), salir);
    } else if (lugar === 'taller') {
      this.#decir(piezasQueFaltan(partida) ? TALLER.abollado : TALLER.saluda);
      this.#local.abrir(() => this.#taller(), salir);
    } else {
      const pendiente = COCHES.find((c) => tienePieza(partida, c) && !estaDestapado(partida, c));
      this.#decir(pendiente ? VENDEDORA.conPieza : VENDEDORA.saluda);
      this.#puesto = pendiente?.puesto ?? this.#primeroQueFalta(partida);
      this.#local.abrir(() => this.#coches(), salir, 'coche');
    }
  }

  /** Lo que valía esa barra la última vez que se pintó, si era de lo mismo. */
  #antes(de: string, cual: string, valor: number): number | undefined {
    if (this.#barras.de !== de) this.#barras = { de, valores: new Map() };
    const antes = this.#barras.valores.get(cual);
    this.#barras.valores.set(cual, valor);
    return antes;
  }

  #decir(frases: readonly string[]): void {
    this.#frase = deEstas(frases, Math.random(), this.#frase);
  }

  /** Hace algo con la partida, o dice por qué no se puede. */
  #hacer(despues: Partida, suena: Sonidos, dice: readonly string[]): void {
    const cambia = despues !== this.#acciones.partida();
    this.#decir(dice);
    this.#acciones.sonar(cambia ? suena : 'vacio');
    if (cambia) this.#acciones.cambiar(despues);
    this.#local.refrescar();
  }

  // ---------- Tienda de items ----------

  #items(tienda: string): Vista {
    const partida = this.#acciones.partida();
    const hay = existenciasDe(partida, tienda);
    const estante = elemento('div', 'estante');
    // De los permisos no se habla hasta que llega alguno.
    estante.append(...MERCANCIAS.filter((m) => m !== 'permiso' || hay.permiso).map((item) => {
      const [quedan, no] = [hay[item] ?? 0, porQueNoItem(partida, tienda, item)];
      const { lleva, cabe } = tieneDe(partida, item);
      const articulo = elemento('div', `articulo${quedan ? '' : ' agotado'}`);
      const vitrina = elemento('div', 'vitrina');
      vitrina.append(icono(IMAGENES_ITEMS[item]), elemento('span', 'quedan', quedan ? `×${quedan}` : 'Agotado'));
      articulo.append(
        vitrina, elemento('strong', '', NOMBRE_ITEM[item]), enMaletero(lleva, cabe, this.#antes('items', item, lleva)),
        botonLocal(item, [precio(PRECIO_ITEM[item])], () =>
          this.#hacer(comprarItem(this.#acciones.partida(), tienda, item), 'comprar', no === null ? VENDEDOR.compra[item] : no === 'agotado' ? VENDEDOR.agotado : no === 'noCabe' ? VENDEDOR.noCabe : VENDEDOR.noAlcanza),
        { clase: 'comprar', apagado: no !== null, nombre: `Comprar ${NOMBRE_ITEM[item]}` }),
      );
      return articulo;
    }));
    return { titulo: 'Tienda de items', clase: 'de-items', quien: 'vendedor', frase: this.#frase, dinero: partida.dinero, contenido: [estante] };
  }

  // ---------- Taller ----------

  #taller(): Vista {
    const partida = this.#acciones.partida();
    const { coche, coches, dinero } = partida;
    const suyo = coches[coche]!;
    const modelo = cocheDe(coche)!;
    const vehiculo = vehiculoDe(partida);
    const contenido: HTMLElement[] = [escaparate({ coche }, modelo.nombre, vehiculo)];
    if (vehiculo.corazaMax) {
      const faltan = piezasQueFaltan(partida);
      const alcanza = Math.min(faltan, Math.floor(dinero / PRECIO_REPARAR));
      // Sus piezas, y el hueco de las que faltan.
      const piezas = elemento('span', 'piezas-coraza');
      piezas.append(...Array.from({ length: vehiculo.corazaMax }, (_, i) => icono(imagenCoraza, `unidad${i < vehiculo.corazaMax - faltan ? '' : ' falta'}`)));
      contenido.push(botonLocal('reparar', [elemento('span', 'texto-boton', 'Reparar'), piezas, ...(faltan ? [precio(faltan * PRECIO_REPARAR)] : [])], () =>
        this.#hacer(reparar(this.#acciones.partida()), 'reparar', !faltan ? TALLER.entero : !alcanza ? TALLER.noAlcanza : alcanza < faltan ? TALLER.reparaAlgo : TALLER.repara),
      { clase: `reparar${faltan && alcanza ? ' hace-falta' : ''}`, apagado: !alcanza, nombre: faltan ? `Reparar la coraza, faltan ${faltan}` : 'La coraza está entera' }));
    }
    const [tiene, limite] = [numerosDe(vehiculo), numerosDe(vehiculoCon(modelo, modelo.admite))];
    const lista = elemento('div', 'atributos');
    lista.append(...ATRIBUTOS.filter((a) => tiene[a] || (a !== 'llantas' && modelo.admite[a])).map((a) => {
      const m = MEJORAS.find((x) => x === a);
      const cuesta = m ? precioDeMejorar(partida, m) : null;
      const antes = this.#antes(coche, a, tiene[a]);
      if (!m || cuesta === null) {
        // No se puede mejorar, o ya no más: está para saberlo, y no llama la atención.
        const quieto = elemento('div', 'atributo quieto');
        quieto.append(...atributo(a, { hay: tiene[a], limite: limite[a] }, { antes }), ...(m && modelo.admite[m] ? [elemento('span', 'al-maximo', 'MÁX')] : []));
        return quieto;
      }
      const mejoras = { ...suyo.mejoras, [m]: suyo.mejoras[m] + 1 };
      const gana = numerosDe(vehiculoCon(modelo, mejoras))[m];
      return botonLocal(m, [...atributo(m, { hay: tiene[m], gana, limite: limite[m] }, { junto: elemento('em', '', `+${gana - tiene[m]}`), antes }), precio(cuesta)], () =>
        this.#hacer(mejorar(this.#acciones.partida(), m), 'mejorar', dinero < cuesta ? TALLER.noAlcanza : mejoras[m] === modelo.admite[m] ? TALLER.tope : TALLER.mejora[m]),
      { clase: 'atributo', apagado: dinero < cuesta });
    }));
    contenido.push(lista);
    return { titulo: 'Taller', clase: 'de-taller', quien: 'mecanico', frase: this.#frase, dinero, contenido, lista: this.#misCoches(partida) };
  }

  /** Los que se tienen. Al elegir uno, sube a la rampa y es el que se lleva. Junto a cada uno, lo que espera en su maletero. */
  #misCoches(partida: Partida): HTMLElement[] {
    return COCHES.filter((c) => tieneCoche(partida, c.deFabrica.id)).map(({ nombre, deFabrica: { id } }) => {
      const elegido = id === partida.coche;
      const { guarda = {} } = partida.coches[id]!;
      return enLista(`coche-${id}`, { coche: id }, nombre, () => this.#hacer(usarCoche(this.#acciones.partida(), id), 'estrenar', elegido ? TALLER.puesto : TALLER.cambia), {
        elegido, voz: elegido ? `${nombre}, el que llevas` : `Cambiar a ${nombre}`,
        guarda: EN_MALETERO.flatMap((item) => Array.from({ length: guarda[item] ?? 0 }, () => icono(IMAGENES_ITEMS[item]))),
      });
    });
  }

  // ---------- Tienda de coches ----------

  /** El primer coche que aún no se tiene, que es el que más interesa. */
  #primeroQueFalta(partida: Partida): number {
    return COCHES.filter((c) => c.precio && !tieneCoche(partida, c.deFabrica.id)).sort((a, b) => a.puesto - b.puesto)[0]?.puesto ?? 2;
  }

  /** Enseña el de ese puesto, y ella dice algo de él. */
  #ver(puesto: number): void {
    this.#recien = null;
    this.#puesto = puesto;
    const modelo = COCHES.find((c) => c.puesto === puesto);
    const partida = this.#acciones.partida();
    this.#decir(!modelo ? VENDEDORA.porVenir : estaDestapado(partida, modelo) ? [VENDEDORA.presenta[modelo.deFabrica.id]!] : tienePieza(partida, modelo) ? VENDEDORA.conPieza : [VENDEDORA.pista[modelo.deFabrica.id]!]);
    this.#acciones.sonar('menuMover');
    // Queda elegido el botón de comprar: la lista se recorre con arriba y abajo sin estar en ella.
    this.#local.refrescar(modelo ? 'coche' : `puesto-${puesto}`);
  }

  #coches(): Vista {
    const partida = this.#acciones.partida();
    // El 1 es el inicial, que no se vende.
    const cuantos = PUESTOS - 1;
    const exhibido = (c: Coche | undefined): Exhibido => (!c ? 'porVenir' : estaDestapado(partida, c) ? { coche: c.deFabrica.id } : 'lona');
    const lista = Array.from({ length: cuantos }, (_, i) => {
      const [puesto, c] = [i + 2, COCHES.find((x) => x.puesto === i + 2)];
      const esSuyo = c !== undefined && tieneCoche(partida, c.deFabrica.id);
      return enLista(`puesto-${puesto}`, exhibido(c), c?.nombre ?? '', () => this.#ver(puesto), {
        elegido: puesto === this.#puesto, clase: c ? '' : 'por-venir', voz: c ? `${c.nombre}${esSuyo ? ', es tuyo' : ''}` : 'Próximamente', esSuyo,
        // Su pieza está en el bolsillo: se puede entregar.
        guarda: c && tienePieza(partida, c) && !estaDestapado(partida, c) ? [icono(IMAGENES_ITEMS.pieza)] : [],
      });
    });
    const modelo = COCHES.find((c) => c.puesto === this.#puesto);
    if (modelo && this.#recien === modelo.deFabrica.id) return this.#preguntar(partida, modelo);
    const seDestapa = this.#destapa;
    this.#destapa = false;
    return {
      ...(seDestapa && { espera: DESTAPAR_MS }),
      titulo: 'Tienda de coches', clase: 'de-coches', quien: 'vendedora', frase: this.#frase, dinero: partida.dinero, lista,
      pasar: (pasos) => this.#ver(2 + ((this.#puesto - 2 + pasos + cuantos) % cuantos)),
      contenido: modelo ? this.#ficha(partida, modelo, exhibido(modelo), seDestapa) : [escaparate('porVenir', 'Próximamente', null)],
    };
  }

  /** Bajo su lona no se sabe ni lo que cuesta. Con su pieza, se cambia por quitársela. */
  #tapado(partida: Partida, modelo: Coche): HTMLElement[] {
    const hay = tienePieza(partida, modelo);
    return [escaparate('lona', modelo.nombre, null), botonLocal('coche', [icono(IMAGENES_ITEMS.pieza), elemento('span', 'texto-boton', hay ? 'Entregar la pieza' : 'Falta su pieza')], () => {
      this.#destapa = hay;
      this.#hacer(entregarPieza(this.#acciones.partida(), modelo), 'destapar', hay ? VENDEDORA.destapa : [VENDEDORA.pista[modelo.deFabrica.id]!]);
    }, { clase: 'llevar', apagado: !hay })];
  }

  #comprar(modelo: Coche): void {
    const partida = this.#acciones.partida();
    const despues = comprarCoche(partida, modelo);
    if (despues !== partida) this.#recien = modelo.deFabrica.id;
    this.#hacer(despues, 'cocheNuevo', despues === partida ? VENDEDORA.noAlcanza : VENDEDORA.pregunta);
    if (despues !== partida) this.#local.celebrar(estreno(modelo.deFabrica.id, modelo.nombre));
  }

  /**
   * Recién comprado solo queda una cosa por decidir: irse en él o dejarlo en el taller. Mientras tanto no hay lista, ni salida, ni nada más que
   * pulsar. El otro coche acaba siempre en el taller.
   */
  #preguntar(partida: Partida, { nombre, deFabrica: { id } }: Coche): Vista {
    const dice = (frases: readonly string[], coche: string): string[] => frases.map((f) => f.replace('{coche}', coche));
    const pregunta = elemento('div', 'pregunta');
    const botones = elemento('div', 'eleccion');
    botones.append(
      botonLocal('llevar', [perfilCoche({ coche: id }), elemento('span', 'texto-boton', 'Sí, me lo llevo')], () => {
        this.#recien = null;
        this.#hacer(usarCoche(this.#acciones.partida(), id), 'estrenar', dice(VENDEDORA.seLoLleva, cocheDe(partida.coche)!.nombre));
      }, { clase: 'llevar' }),
      botonLocal('dejar', [iconoMenu('editor'), elemento('span', 'texto-boton', 'No, déjalo en el taller')], () => {
        this.#recien = null;
        this.#decir(dice(VENDEDORA.loDeja, nombre));
        this.#acciones.sonar('menuAceptar');
        this.#local.refrescar('coche');
      }, { clase: 'llevar dejar' }),
    );
    pregunta.append(perfilCoche({ coche: id }), elemento('strong', '', `¿Te llevas ahora tu ${nombre}?`), botones);
    return { titulo: 'Tienda de coches', clase: 'de-coches', quien: 'vendedora', frase: this.#frase, dinero: partida.dinero, lista: [], obliga: true, contenido: [pregunta] };
  }

  /** Lo que se sabe de un coche, comparado con el que se lleva, y el botón de comprarlo. Aquí no se cambia de coche: para eso está el taller. */
  #ficha(partida: Partida, modelo: Coche, cual: Exhibido, seDestapa: boolean): HTMLElement[] {
    if (cual === 'lona') return this.#tapado(partida, modelo);
    const { id } = modelo.deFabrica;
    const esSuyo = tieneCoche(partida, id);
    const vehiculo = vehiculoCon(modelo, esSuyo ? partida.coches[id]!.mejoras : SIN_MEJORAS);
    const puesto = partida.coche === id;
    const boton = esSuyo
      ? botonLocal('coche', [iconoMenu('hecho'), elemento('span', 'texto-boton', puesto ? 'Es el que llevas' : 'Está en el taller')], () => this.#hacer(partida, 'vacio', puesto ? VENDEDORA.yaLoLleva : VENDEDORA.enElTaller), { clase: 'llevar', apagado: true })
      : botonLocal('coche', [elemento('span', 'texto-boton', 'Comprar'), precio(modelo.precio)], () => this.#comprar(modelo), { clase: 'llevar', apagado: porQueNoCoche(partida, modelo) !== null });
    const [este, mejorado, suyo] = [numerosDe(vehiculo), numerosDe(vehiculoCon(modelo, modelo.admite)), numerosDe(vehiculoDe(partida))];
    const atributos = elemento('div', `atributos${seDestapa ? ' destapa' : ''}`);
    atributos.append(...ATRIBUTOS.filter((a) => mejorado[a] || suyo[a]).map((a, i) => {
      const fila = elemento('div', 'atributo');
      fila.style.setProperty('--n', String(i));
      const mas = este[a] - suyo[a];
      const frente = elemento('span', `frente ${mas > 0 ? 'mejor' : 'peor'}`, mas ? `${mas > 0 ? '▲' : '▼'}${Math.abs(mas)}` : '');
      frente.title = 'Frente al coche que llevas';
      fila.append(...atributo(a, { hay: este[a], limite: mejorado[a] }), frente);
      return fila;
    }));
    return [escaparate(cual, modelo.nombre, vehiculo, seDestapa), atributos, boton];
  }
}
