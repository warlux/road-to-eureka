// Las tiendas y el taller por dentro (etapa 2, secciones 3 y 5): qué enseña cada uno y qué dice quien atiende. Las reglas de qué se puede
// comprar están en `nucleo/tiendas.ts`, y el marco, en `Local.ts`.
import { cocheDe, COCHES, MEJORAS, PRECIO_REPARAR, PUESTOS, SIN_MEJORAS, vehiculoCon, type Coche, type Mejora } from '../nucleo/coches.ts';
import { VELOCIDAD_CARRO } from '../nucleo/constantes.ts';
import type { Mercancia } from '../nucleo/items.ts';
import type { Lugar } from '../nucleo/overworld.ts';
import { usarCoche, vehiculoDe, type Partida } from '../nucleo/partida.ts';
import {
  comprarCoche, comprarItem, existenciasDe, mejorar, MERCANCIAS, piezasQueFaltan, porQueNoCoche, porQueNoItem, precioDeMejorar, PRECIO_ITEM, reparar, tieneCoche, tieneDe, tienePieza, verMercancia,
} from '../nucleo/tiendas.ts';
import type { Vehiculo } from '../nucleo/vehiculos.ts';
import { elemento, icono } from './dom.ts';
import { deEstas, TALLER, VENDEDOR, VENDEDORA } from './frases.ts';
import { iconoMenu } from './iconosMenu.ts';
import imagenCoraza from './imagenes/coraza.png';
import imagenEnergia from './imagenes/energia.png';
import { perfilCoche } from './imagenCoche.ts';
import { IMAGENES_ITEMS } from './imagenesItems.ts';
import { botonLocal, Local, precio, type Sonidos, type Vista } from './Local.ts';

export interface AccionesLocales {
  readonly partida: () => Partida;
  readonly cambiar: (partida: Partida) => void;
  readonly sonar: (que: Sonidos) => void;
}

const NOMBRE_ITEM: Readonly<Record<Mercancia, string>> = { salto: 'Salto', escudo: 'Escudo', sierra: 'Sierra', tnt: 'TNT', permiso: 'Permiso de chatarrería' };
const NOMBRE_MEJORA: Readonly<Record<Mejora, string>> = { energia: 'Energía', coraza: 'Coraza', velocidad: 'Velocidad', maletero: 'Maletero' };
const NOMBRE_RESISTENCIA = { choque: 'los choques', explosion: 'las explosiones', fuego: 'el fuego', hielo: 'el hielo' } as const;

const dibujoDe = (que: Mejora | 'llantas'): HTMLElement =>
  que === 'energia' ? icono(imagenEnergia, 'unidad') : que === 'coraza' ? icono(imagenCoraza, 'unidad') : que === 'llantas' ? icono(IMAGENES_ITEMS.llanta) : iconoMenu(que);

/** Lo que se puede comparar de dos coches. La velocidad, respecto a la del inicial. */
const numerosDe = (v: Vehiculo): Readonly<Record<Mejora | 'llantas', number>> =>
  ({ energia: v.energiaMax, coraza: v.corazaMax, velocidad: Math.round((100 * v.velocidad) / VELOCIDAD_CARRO), maletero: v.maletero, llantas: v.llantas });
const textoDe = (que: Mejora | 'llantas', n: number): string => (que === 'velocidad' ? `${n} %` : String(n));
const TODOS_LOS_NUMEROS = ['energia', 'coraza', 'velocidad', 'maletero', 'llantas'] as const;

/** Los números de un coche y, si se le compara con otro, en qué gana y en qué pierde. */
function numeros(v: Vehiculo, con: Vehiculo | null = null): HTMLElement {
  const lista = elemento('ul', 'numeros');
  const [suyos, otros] = [numerosDe(v), con && numerosDe(con)];
  for (const que of TODOS_LOS_NUMEROS) {
    const fila = elemento('li');
    const nombre = que === 'llantas' ? 'Llantas' : NOMBRE_MEJORA[que];
    fila.title = nombre;
    fila.append(dibujoDe(que), elemento('b', '', textoDe(que, suyos[que])));
    const mas = otros ? suyos[que] - otros[que] : 0;
    if (mas) fila.append(elemento('em', mas > 0 ? 'gana' : 'pierde', `${mas > 0 ? '+' : '−'}${Math.abs(mas)}`));
    fila.setAttribute('aria-label', `${nombre}: ${textoDe(que, suyos[que])}`);
    lista.append(fila);
  }
  return lista;
}

const resiste = ({ resistencias }: Vehiculo): HTMLElement[] => (resistencias.length ? [elemento('p', 'resiste', `Resiste ${resistencias.map((r) => NOMBRE_RESISTENCIA[r]).join(' y ')}`)] : []);

/** Tantas marcas como caben, con las puestas llenas. */
function marcas(puestas: number, caben: number): HTMLElement {
  const m = elemento('span', 'puntos');
  m.append(...Array.from({ length: caben }, (_, i) => elemento('i', i < puestas ? 'si' : '')));
  return m;
}

export class Locales {
  readonly #local: Local;
  readonly #acciones: AccionesLocales;
  #frase = '';
  /** El coche que se está viendo en la tienda, por su puesto. */
  #puesto = 2;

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

  /** `nodo`: el del mapa en el que está. `salir`: se llama al cerrarlo. */
  abrir(lugar: Lugar, nodo: string, salir: () => void = () => {}): void {
    const partida = this.#acciones.partida();
    if (lugar === 'items') {
      this.#frase = '';
      this.#decir(partida.bolsa.escudo ? VENDEDOR.saluda : VENDEDOR.sinEscudo);
      this.#acciones.cambiar(verMercancia(partida, nodo));
      this.#local.abrir(() => this.#items(nodo), salir);
    } else if (lugar === 'taller') {
      this.#decir(piezasQueFaltan(partida) ? TALLER.abollado : TALLER.saluda);
      this.#local.abrir(() => this.#taller(), salir);
    } else {
      this.#decir(VENDEDORA.saluda);
      this.#puesto = this.#primeroQueFalta(partida);
      this.#local.abrir(() => this.#coches(), salir, 'coche');
    }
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
      vitrina.append(icono(IMAGENES_ITEMS[item]), ...(quedan ? [elemento('span', 'quedan', quedan === 1 ? 'Queda 1' : `Quedan ${quedan}`)] : [elemento('span', 'quedan', 'Agotado')]));
      const tienes = elemento('small', lleva >= cabe ? 'lleno' : '', cabe === Infinity ? `Tienes ${lleva}` : `Llevas ${lleva} de ${cabe}`);
      articulo.append(
        vitrina, elemento('strong', '', NOMBRE_ITEM[item]), tienes,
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
    const rampa = elemento('div', 'rampa');
    const rotulo = elemento('div', 'rotulo-coche');
    rotulo.append(elemento('strong', '', modelo.nombre), numeros(vehiculo), ...resiste(vehiculo));
    rampa.append(perfilCoche({ coche }), rotulo);

    const contenido: HTMLElement[] = [rampa];
    if (vehiculo.corazaMax) {
      const faltan = piezasQueFaltan(partida);
      const alcanza = Math.min(faltan, Math.floor(dinero / PRECIO_REPARAR));
      const estado = elemento('span', 'texto-boton', 'Reparar la coraza');
      estado.append(elemento('em', '', faltan ? (faltan === 1 ? 'Le falta 1 pieza' : `Le faltan ${faltan} piezas`) : 'Está entera'));
      contenido.push(botonLocal('reparar', [dibujoDe('coraza'), estado, ...(faltan ? [precio(faltan * PRECIO_REPARAR)] : [])], () =>
        this.#hacer(reparar(this.#acciones.partida()), 'reparar', !faltan ? TALLER.entero : !alcanza ? TALLER.noAlcanza : alcanza < faltan ? TALLER.reparaAlgo : TALLER.repara),
      { clase: `reparar${faltan && alcanza ? ' hace-falta' : ''}`, apagado: !alcanza }));
    }
    const mejoras = elemento('div', 'mejoras');
    mejoras.append(...MEJORAS.filter((m) => modelo.admite[m]).map((m) => {
      const cuesta = precioDeMejorar(partida, m);
      const despues = cuesta === null ? null : numerosDe(vehiculoCon(modelo, { ...suyo.mejoras, [m]: suyo.mejoras[m] + 1 }))[m];
      const cambio = elemento('em', '', despues === null ? textoDe(m, numerosDe(vehiculo)[m]) : `${textoDe(m, numerosDe(vehiculo)[m])} → ${textoDe(m, despues)}`);
      const texto = elemento('span', 'texto-boton', NOMBRE_MEJORA[m]);
      texto.append(cambio);
      return botonLocal(m, [dibujoDe(m), texto, marcas(suyo.mejoras[m], modelo.admite[m]), cuesta === null ? elemento('span', 'al-maximo', 'Al máximo') : precio(cuesta)], () =>
        this.#hacer(mejorar(this.#acciones.partida(), m), 'mejorar', cuesta === null ? TALLER.tope : dinero < cuesta ? TALLER.noAlcanza : TALLER.mejora[m]),
      { clase: 'mejora', apagado: cuesta === null || dinero < cuesta });
    }));
    contenido.push(mejoras);
    const propios = COCHES.filter((c) => tieneCoche(partida, c.deFabrica.id));
    if (propios.length > 1) {
      const fila = elemento('div', 'mis-coches');
      fila.append(...propios.map(({ nombre, deFabrica: { id } }) => botonLocal(`coche-${id}`, [perfilCoche({ coche: id }), elemento('span', '', nombre)], () =>
        this.#hacer(usarCoche(this.#acciones.partida(), id), 'estrenar', id === coche ? TALLER.puesto : TALLER.cambia), { clase: `mi-coche${id === coche ? ' puesto' : ''}`, nombre: id === coche ? `${nombre}, el que llevas` : `Cambiar a ${nombre}` })));
      contenido.push(fila);
    }
    return { titulo: 'Taller', clase: 'de-taller', quien: 'mecanico', frase: this.#frase, dinero, contenido };
  }

  // ---------- Tienda de coches ----------

  /** El primer coche que aún no se tiene, que es el que más interesa. */
  #primeroQueFalta(partida: Partida): number {
    return COCHES.filter((c) => c.precio && !tieneCoche(partida, c.deFabrica.id)).sort((a, b) => a.puesto - b.puesto)[0]?.puesto ?? 2;
  }

  #pasar(pasos: -1 | 1): void {
    // El 1 es el inicial, que no se vende.
    const cuantos = PUESTOS - 1;
    this.#puesto = 2 + ((this.#puesto - 2 + pasos + cuantos) % cuantos);
    const modelo = COCHES.find((c) => c.puesto === this.#puesto);
    const partida = this.#acciones.partida();
    this.#decir(!modelo ? VENDEDORA.porVenir : !tienePieza(partida, modelo) ? [VENDEDORA.pista[modelo.deFabrica.id]!] : modelo.pieza && !tieneCoche(partida, modelo.deFabrica.id) ? VENDEDORA.conPieza : [VENDEDORA.presenta[modelo.deFabrica.id]!]);
    this.#acciones.sonar('menuMover');
    this.#local.refrescar();
  }

  #coches(): Vista {
    const partida = this.#acciones.partida();
    const modelo = COCHES.find((c) => c.puesto === this.#puesto);
    const pasar = (pasos: -1 | 1): void => this.#pasar(pasos);
    const escaparate = elemento('div', 'escaparate');
    const tapado = modelo !== undefined && !tienePieza(partida, modelo);
    escaparate.append(
      botonLocal('antes', [elemento('span', '', '‹')], () => pasar(-1), { clase: 'flecha', nombre: 'El anterior' }),
      perfilCoche(!modelo ? 'porVenir' : tapado ? 'lona' : { coche: modelo.deFabrica.id }),
      botonLocal('despues', [elemento('span', '', '›')], () => pasar(1), { clase: 'flecha', nombre: 'El siguiente' }),
    );
    const puestos = elemento('div', 'puestos');
    puestos.append(...Array.from({ length: PUESTOS - 1 }, (_, i) => {
      const c = COCHES.find((x) => x.puesto === i + 2);
      return elemento('i', `${i + 2 === this.#puesto ? 'aqui' : ''}${c && tieneCoche(partida, c.deFabrica.id) ? ' mio' : ''}${c ? '' : ' falta'}`.trim());
    }));
    return {
      titulo: 'Tienda de coches', clase: 'de-coches', quien: 'vendedora', frase: this.#frase, dinero: partida.dinero, pasar,
      contenido: [escaparate, puestos, elemento('strong', 'nombre-coche', modelo ? modelo.nombre : 'Próximamente'), ...(modelo ? this.#ficha(partida, modelo, tapado) : [])],
    };
  }

  /** Lo que se sabe de un coche, y el botón de llevárselo. */
  #ficha(partida: Partida, modelo: Coche, tapado: boolean): HTMLElement[] {
    const { id } = modelo.deFabrica;
    const esSuyo = tieneCoche(partida, id);
    const no = porQueNoCoche(partida, modelo);
    const vehiculo = vehiculoCon(modelo, esSuyo ? partida.coches[id]!.mejoras : SIN_MEJORAS);
    const puesto = partida.coche === id;
    const boton = esSuyo
      ? botonLocal('coche', [elemento('span', 'texto-boton', puesto ? 'Es el que llevas' : 'Llevármelo')], () => this.#hacer(usarCoche(this.#acciones.partida(), id), 'estrenar', puesto ? VENDEDORA.yaLoLleva : VENDEDORA.cambia), { clase: 'llevar', apagado: puesto })
      : botonLocal('coche', [elemento('span', 'texto-boton', tapado ? 'Falta su pieza' : 'Comprar'), precio(modelo.precio)], () =>
        this.#hacer(comprarCoche(this.#acciones.partida(), modelo), 'estrenar', no === null ? VENDEDORA.compra : no === 'faltaPieza' ? [VENDEDORA.pista[id]!] : VENDEDORA.noAlcanza), { clase: 'llevar', apagado: no !== null });
    return [...(tapado ? [] : [numeros(vehiculo, puesto ? null : vehiculoDe(partida)), ...resiste(vehiculo)]), boton];
  }
}
