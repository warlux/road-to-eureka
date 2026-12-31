// Formato de nivel v2 (plan, 6.5): tipos, lectura con validación y escritura canónica.
// La lectura solo rechaza lo que no se puede interpretar. Las inconsistencias de diseño
// (sin inicio, sin meta, brazos sin pareja, túneles a medias) las avisa el analizador.
import { ITEMS, seGana, type ItemId } from './items.ts';
import { limpiarCartel, limpiarNombre } from './nombre.ts';
import { esHueco, LADOS, OPUESTO, VECINO, type FormaPista, type Lado, type Tablero, type TipoPista } from './pistas.ts';

export interface Casilla {
  readonly x: number;
  readonly y: number;
}

/** Pista colocada en un nivel. `x` e `y` son columna y fila. */
export interface PistaNivel extends FormaPista, Casilla {
  readonly bloque: string;
  readonly item?: ItemId;
  /** La pista es un secreto: se encuentra al entrar en ella (5.11). */
  readonly secreto?: true;
  /** Su item es otro secreto: se encuentra al recogerlo. Solo si es uno que se gana. */
  readonly itemSecreto?: true;
  /** Lo que dice su cartel (5.23). Solo si el item es uno, y sin él no dice nada. */
  readonly texto?: string;
  /** Brazos que se cierran durante el modo jefe de su bloque, en orden `NSEO` (5.14). */
  readonly compuertas?: readonly Lado[];
}

export interface Nivel {
  readonly id: string;
  /** El que le da su autor, en los niveles propios (5.22). Dos pueden llamarse igual. */
  readonly nombre?: string;
  readonly ancho: number;
  readonly alto: number;
  /** No está pensado para completarse ni se publica. */
  readonly desarrollo?: boolean;
  readonly inicio?: Casilla;
  readonly pistas: readonly PistaNivel[];
}

/** Pista en la casilla `(x, y)`, como índice de `nivel.pistas`. */
export type Buscar = (x: number, y: number) => number | undefined;

export function indexar(pistas: readonly PistaNivel[]): Buscar {
  const rejilla = new Map(pistas.map((p, i) => [`${p.x},${p.y}`, i]));
  return (x, y) => rejilla.get(`${x},${y}`);
}

/** `true` si el item marca la primera pista de un túnel. */
export const esEntrada = (item: ItemId | undefined): boolean => item === 'tunel' || item === 'tunelMeta';

/** Pistas que ocupa un túnel. */
export const LARGO_TUNEL = 3;

/** Lo que dice hacia dónde corre un túnel: sus brazos. */
type ConBrazos = Pick<FormaPista, 'brazos'>;

/** Un túnel va de norte a sur si sus pistas solo dan a esos lados. De cualquier otra forma, también suelta o mal hecha, va de oeste a este. */
export const ejeTunel = ({ brazos }: ConBrazos): Tablero => (brazos.some((l) => l === 'N' || l === 'S') && !brazos.some((l) => l === 'E' || l === 'O') ? 'V' : 'H');

/** Casilla que está `n` pistas más allá en el sentido del túnel: hacia el este, o hacia el sur si es vertical. */
export const alLargo = (p: Casilla & ConBrazos, n: number): Casilla => (ejeTunel(p) === 'V' ? { x: p.x, y: p.y + n } : { x: p.x + n, y: p.y });

/**
 * Índice de la entrada del túnel al que da la boca `p`. Una salida suelta no es boca de ninguno (5.5), y dos bocas de distinto eje
 * no son del mismo.
 */
export function tunelDe(pistas: readonly PistaNivel[], en: Buscar, p: PistaNivel): number | undefined {
  if (p.item !== 'tunelSalida' && !esEntrada(p.item)) return undefined;
  const { x, y } = alLargo(p, p.item === 'tunelSalida' ? 1 - LARGO_TUNEL : 0);
  const entrada = en(x, y);
  return entrada !== undefined && esEntrada(pistas[entrada]!.item) && ejeTunel(pistas[entrada]!) === ejeTunel(p) ? entrada : undefined;
}

/** Lado por el que una boca lleva al interior de su túnel. La entrada es la del oeste, o la del norte si es vertical. */
export function interiorDe(boca: Pick<PistaNivel, 'item' | 'brazos'>): Lado {
  const salida = boca.item === 'tunelSalida';
  return ejeTunel(boca) === 'V' ? (salida ? 'N' : 'S') : salida ? 'O' : 'E';
}

/** El inicio tiene una pista en la que el carro se sostiene. Sin ella no hay partida que empezar; lo demás son inconsistencias. */
export function sePuedeEmpezar({ inicio, pistas }: Nivel): boolean {
  const p = inicio && pistas.find(({ x, y }) => x === inicio.x && y === inicio.y);
  return p !== undefined && !esHueco(p);
}

/** Hasta dónde se llega volando desde una rampa, en casillas. */
const VUELO_MAX = 2;

/**
 * Pistas a las que solo se llegaría atravesando un túnel de meta: el nivel termina al entrar en él, así que nadie las pisará (5.5).
 * Suelen ser su otra boca y algún resto detrás. Si el nivel sigue al otro lado y se llega por otro camino, no hay ninguna.
 */
export function trasLaMeta(pistas: readonly PistaNivel[], en: Buscar, inicio: number): ReadonlySet<number> {
  const enlaces = pistas.map(() => new Set<number>());
  pistas.forEach((p, i) => {
    for (const lado of p.brazos) {
      const [dx, dy] = VECINO[lado];
      for (let n = 1; n <= (p.rampa === lado ? VUELO_MAX : 1); n++) {
        const j = en(p.x + n * dx, p.y + n * dy);
        if (j === undefined || (p.rampa !== lado && !pistas[j]!.brazos.includes(OPUESTO[lado]))) continue;
        enlaces[i]!.add(j);
        enlaces[j]!.add(i);
      }
    }
  });
  const esMeta = (i: number): boolean => pistas[i]!.item === 'pasarNivel';
  const vistas = new Set([inicio]);
  for (const i of vistas) if (!esMeta(i)) for (const j of enlaces[i]!) vistas.add(j);
  const detras = new Set<number>();
  const agregar = (j: number | undefined): void => {
    if (j !== undefined && !vistas.has(j) && !esMeta(j)) detras.add(j);
  };
  pistas.forEach((p, i) => {
    if (!esMeta(i) || !vistas.has(i)) return;
    for (const n of [-1, 1]) {
      const { x, y } = alLargo(p, n);
      agregar(en(x, y));
    }
  });
  for (const i of detras) for (const j of enlaces[i]!) agregar(j);
  return detras;
}

export const VERSION_NIVEL = 2;

export class ErrorNivel extends Error {
  /** Un mensaje por fallo, con la casilla y el campo. */
  readonly errores: readonly string[];

  constructor(errores: readonly string[]) {
    super(`Nivel no válido:\n${errores.join('\n')}`);
    this.name = 'ErrorNivel';
    this.errores = errores;
  }
}

const TIPOS: readonly TipoPista[] = ['pista', 'rampa', 'puente', 'tunel', 'abismo', 'agua'];
const TABLEROS: readonly Tablero[] = ['H', 'V'];
const ID_VALIDO = /^[a-z0-9_-]+$/;
/** Windows no deja crear archivos que se llamen así, tampoco con extensión. */
const RESERVADO = /^(con|prn|aux|nul|com[0-9]|lpt[0-9])$/;
export const ID_MAX = 40;

/** Vale también como nombre de archivo. Al leer un nivel se pide menos: que solo lleve letras, números, `_` y `-`. */
export const idValido = (id: string): boolean => ID_VALIDO.test(id) && id.length <= ID_MAX && !RESERVADO.test(id);
const CLAVES_NIVEL = ['version', 'id', 'nombre', 'desarrollo', 'ancho', 'alto', 'inicio', 'pistas'];
const CLAVES_CASILLA = ['x', 'y'];
const CLAVES_PISTA = [...CLAVES_CASILLA, 'bloque', 'tipo', 'brazos', 'flechas', 'compuertas', 'rampa', 'tablero', 'item', 'secreto', 'texto'];

/**
 * El campo `secreto` del archivo. `true` es lo que valía antes de haber dos clases: el del item, si lleva uno que se gana, y si
 * no, el de la pista. Se sigue escribiendo así cuando es eso lo que se quiere decir; las palabras son solo para lo demás.
 */
const SECRETOS = ['pista', 'item', 'ambos'];

/** Puede ser un secreto por sí mismo. */
const itemPuedeSerSecreto = (item: unknown): boolean => typeof item === 'string' && Object.hasOwn(ITEMS, item) && seGana(item as ItemId);

type Objeto = Record<string, unknown>;
type Anotar = (campo: string, problema: string) => void;

const esObjeto = (v: unknown): v is Objeto => typeof v === 'object' && v !== null && !Array.isArray(v);
/** Más largo no ayuda a encontrar el fallo, y un archivo malicioso podría repetirlo hasta llenar la memoria. */
const TEXTO_MAX = 100;
const texto = (v: unknown): string => {
  const entero = v === undefined ? 'nada' : JSON.stringify(v);
  return entero.length > TEXTO_MAX ? `${entero.slice(0, TEXTO_MAX)}…` : entero;
};
const esLado = (v: unknown): v is Lado => LADOS.includes(v as Lado);
/** Una clave desconocida (`flecha` por `flechas`) se perdería sin aviso al volver a guardar. */
const clavesDesconocidas = (o: Objeto, conocidas: readonly string[]): string[] =>
  Object.keys(o).filter((clave) => !conocidas.includes(clave));

/** Columna y fila dentro de la rejilla. Sin medidas válidas (`0`) solo se exige que no sean negativas. */
function leerCasilla(o: Objeto, ancho: number, alto: number, anotar: Anotar): Casilla | undefined {
  const coordenada = (campo: 'x' | 'y', medida: number): number | undefined => {
    const v = o[campo];
    if (typeof v !== 'number' || !Number.isInteger(v)) {
      anotar(campo, `se esperaba un número entero y hay ${texto(v)}`);
    } else if (v < 0 || (medida && v >= medida)) {
      anotar(campo, `${v} está fuera de la rejilla${medida ? ` (de 0 a ${medida - 1})` : ''}`);
    } else {
      return v;
    }
    return undefined;
  };
  const x = coordenada('x', ancho);
  const y = coordenada('y', alto);
  return x === undefined || y === undefined ? undefined : { x, y };
}

/** Cadena de lados en cualquier orden; los devuelve en orden `NSEO`. */
function leerLados(v: unknown, campo: string, anotar: Anotar): Lado[] | undefined {
  if (typeof v !== 'string' || v.length > TEXTO_MAX) {
    anotar(campo, `se esperaba una cadena de lados (NSEO) y hay ${texto(v)}`);
    return undefined;
  }
  const letras = [...v];
  const desconocidos = new Set(letras.filter((l) => !esLado(l)));
  const repetidos = new Set(letras.filter((l, i) => esLado(l) && letras.indexOf(l) !== i));
  for (const l of desconocidos) anotar(campo, `lado desconocido "${l}" en "${v}"`);
  for (const l of repetidos) anotar(campo, `lado "${l}" repetido en "${v}"`);
  return desconocidos.size || repetidos.size ? undefined : LADOS.filter((l) => letras.includes(l));
}

/** Devuelve `undefined` si algo falla; los motivos quedan en `errores`. */
function leerPista(
  v: unknown,
  indice: number,
  ancho: number,
  alto: number,
  errores: string[],
): PistaNivel | undefined {
  if (!esObjeto(v)) {
    errores.push(`pistas[${indice}]: se esperaba un objeto y hay ${texto(v)}`);
    return undefined;
  }
  const donde = `pistas[${indice}], casilla (${texto(v.x)}, ${texto(v.y)})`;
  const antes = errores.length;
  const anotar: Anotar = (campo, problema) => errores.push(`${donde}, ${campo}: ${problema}`);

  for (const clave of clavesDesconocidas(v, CLAVES_PISTA)) anotar(clave, 'clave desconocida');
  const casilla = leerCasilla(v, ancho, alto, anotar);

  const { bloque, item, secreto } = v;
  if (typeof bloque !== 'string') anotar('bloque', `se esperaba una cadena y hay ${texto(bloque)}`);

  const tipo = v.tipo === undefined ? 'pista' : TIPOS.find((t) => t === v.tipo);
  if (!tipo) anotar('tipo', `tipo desconocido ${texto(v.tipo)}`);

  const brazos = leerLados(v.brazos, 'brazos', anotar);
  const flechas = v.flechas === undefined ? [] : leerLados(v.flechas, 'flechas', anotar);
  const compuertas = v.compuertas === undefined ? [] : leerLados(v.compuertas, 'compuertas', anotar);
  for (const [campo, lados] of [['flechas', flechas], ['compuertas', compuertas]] as const) {
    for (const l of (brazos && lados) ?? []) if (!brazos!.includes(l)) anotar(campo, `el lado "${l}" no tiene brazo`);
  }

  const rampa = esLado(v.rampa) ? v.rampa : undefined;
  if (v.rampa !== undefined && !rampa) anotar('rampa', `lado desconocido ${texto(v.rampa)}`);
  const tablero = TABLEROS.find((t) => t === v.tablero);
  if (v.tablero !== undefined && !tablero) anotar('tablero', `se esperaba "H" o "V" y hay ${texto(v.tablero)}`);
  if (tipo) {
    const sobraOFalta = (campo: 'rampa' | 'tablero', propio: TipoPista): void => {
      if (tipo === propio && v[campo] === undefined) anotar(campo, `falta en una pista de tipo "${propio}"`);
      if (tipo !== propio && v[campo] !== undefined) anotar(campo, `solo va en pistas de tipo "${propio}"`);
    };
    sobraOFalta('rampa', 'rampa');
    sobraOFalta('tablero', 'puente');
  }

  if (item === 'abismo') {
    anotar('item', '"abismo" no es un item de nivel: ese efecto lo da el tipo de pista');
  } else if (item !== undefined && !(typeof item === 'string' && Object.hasOwn(ITEMS, item))) {
    anotar('item', `item desconocido ${texto(item)}`);
  }

  const seGanaSuItem = itemPuedeSerSecreto(item);
  if (typeof secreto === 'string' && SECRETOS.includes(secreto)) {
    if (secreto !== 'pista' && !seGanaSuItem) anotar('secreto', `${texto(secreto)} pide un item que se gane`);
  } else if (secreto !== undefined && typeof secreto !== 'boolean') {
    anotar('secreto', `se esperaba true, false, ${SECRETOS.map(texto).join(', ')} y hay ${texto(secreto)}`);
  }
  const deItem = secreto === 'item' || secreto === 'ambos' || (secreto === true && seGanaSuItem);
  const dePista = secreto === 'pista' || secreto === 'ambos' || (secreto === true && !seGanaSuItem);

  if (v.texto !== undefined && typeof v.texto !== 'string') anotar('texto', `se esperaba un texto y hay ${texto(v.texto)}`);
  else if (v.texto !== undefined && item !== 'cartel') anotar('texto', 'solo va con un cartel');
  const dice = typeof v.texto === 'string' ? limpiarCartel(v.texto) : undefined;

  if (errores.length > antes || !casilla || !tipo || !brazos || !flechas || !compuertas || typeof bloque !== 'string') return undefined;
  return {
    ...casilla,
    bloque,
    tipo,
    brazos,
    flechas,
    ...(compuertas.length && { compuertas }),
    ...(rampa && { rampa }),
    ...(tablero && { tablero }),
    ...(item !== undefined && { item: item as ItemId }),
    ...(dePista && { secreto: true }),
    ...(deItem && { itemSecreto: true }),
    ...(dice !== undefined && { texto: dice }),
  };
}

/**
 * Lee un nivel v2 a partir del texto del archivo o del objeto ya analizado.
 * Lanza `ErrorNivel` con todos los fallos encontrados.
 */
export function leerNivel(json: unknown): Nivel {
  let datos = json;
  if (typeof json === 'string') {
    try {
      datos = JSON.parse(json);
    } catch (error) {
      throw new ErrorNivel([`el archivo no es JSON válido: ${(error as Error).message}`]);
    }
  }
  if (!esObjeto(datos)) throw new ErrorNivel([`el nivel: se esperaba un objeto y hay ${texto(datos)}`]);

  const errores: string[] = [];
  const { version, id, nombre, desarrollo, inicio, pistas } = datos;

  for (const clave of clavesDesconocidas(datos, CLAVES_NIVEL)) errores.push(`${clave}: clave desconocida`);
  if (version !== VERSION_NIVEL) errores.push(`version: se esperaba ${VERSION_NIVEL} y hay ${texto(version)}`);
  if (typeof id !== 'string' || !ID_VALIDO.test(id)) {
    errores.push(`id: solo admite a-z, 0-9, "_" y "-", y hay ${texto(id)}`);
  }
  if (nombre !== undefined && typeof nombre !== 'string') errores.push(`nombre: se esperaba un texto y hay ${texto(nombre)}`);
  const suNombre = typeof nombre === 'string' ? limpiarNombre(nombre) : undefined;
  const medida = (campo: 'ancho' | 'alto'): number => {
    const v = datos[campo];
    if (typeof v === 'number' && Number.isInteger(v) && v > 0) return v;
    errores.push(`${campo}: se esperaba un entero mayor que 0 y hay ${texto(v)}`);
    return 0;
  };
  const ancho = medida('ancho');
  const alto = medida('alto');
  if (desarrollo !== undefined && typeof desarrollo !== 'boolean') {
    errores.push(`desarrollo: se esperaba true o false y hay ${texto(desarrollo)}`);
  }

  let casillaInicio: Casilla | undefined;
  if (inicio !== undefined) {
    if (esObjeto(inicio)) {
      for (const clave of clavesDesconocidas(inicio, CLAVES_CASILLA)) errores.push(`inicio, ${clave}: clave desconocida`);
      casillaInicio = leerCasilla(inicio, ancho, alto, (campo, problema) =>
        errores.push(`inicio, ${campo}: ${problema}`),
      );
    } else {
      errores.push(`inicio: se esperaba un objeto con x e y, y hay ${texto(inicio)}`);
    }
  }

  const leidas: PistaNivel[] = [];
  if (Array.isArray(pistas)) {
    const ocupadas = new Map<string, number>();
    pistas.forEach((v: unknown, i) => {
      const pista = leerPista(v, i, ancho, alto, errores);
      if (pista) leidas.push(pista);
      // La repetición se comprueba aunque la pista tenga otros fallos.
      if (!esObjeto(v) || !Number.isInteger(v.x) || !Number.isInteger(v.y)) return;
      const clave = `${v.x},${v.y}`;
      const primera = ocupadas.get(clave);
      if (primera === undefined) ocupadas.set(clave, i);
      else errores.push(`pistas[${i}], casilla (${v.x}, ${v.y}), x e y: casilla repetida, ya la usa pistas[${primera}]`);
    });
  } else {
    errores.push(`pistas: se esperaba una lista y hay ${texto(pistas)}`);
  }

  if (errores.length) throw new ErrorNivel(errores);
  return {
    id: id as string,
    ...(suNombre !== undefined && { nombre: suNombre }),
    ancho,
    alto,
    ...(desarrollo === true && { desarrollo }),
    ...(casillaInicio && { inicio: casillaInicio }),
    pistas: leidas,
  };
}

/** `{ "clave": valor, … }` en una línea, sin los campos `undefined`. */
function enLinea(campos: Readonly<Record<string, string | number | boolean | undefined>>): string {
  const partes = Object.entries(campos)
    .filter(([, v]) => v !== undefined)
    .map(([clave, v]) => `"${clave}": ${JSON.stringify(v)}`);
  return `{ ${partes.join(', ')} }`;
}

const cadenaLados = (lados: readonly Lado[]): string => LADOS.filter((l) => lados.includes(l)).join('');

function textoSecreto({ item, secreto, itemSecreto }: PistaNivel): string | true | undefined {
  const deItem = itemSecreto && itemPuedeSerSecreto(item);
  if (secreto && deItem) return 'ambos';
  if (deItem) return true;
  return secreto && (itemPuedeSerSecreto(item) ? 'pista' : true);
}

/** Una pista tal como se guarda, en una línea. */
export function escribirPista(p: PistaNivel): string {
  return enLinea({
    x: p.x,
    y: p.y,
    bloque: p.bloque,
    tipo: p.tipo === 'pista' ? undefined : p.tipo,
    brazos: cadenaLados(p.brazos),
    flechas: cadenaLados(p.flechas) || undefined,
    compuertas: cadenaLados(p.compuertas ?? []) || undefined,
    rampa: p.rampa,
    tablero: p.tablero,
    item: p.item,
    secreto: textoSecreto(p),
    texto: p.item === 'cartel' ? p.texto : undefined,
  });
}

/**
 * Texto del archivo de un nivel. Es canónico: el mismo nivel da siempre los mismos bytes,
 * sea cual sea el orden de sus pistas, lados o propiedades.
 */
export function escribirNivel(nivel: Nivel): string {
  const pistas = [...nivel.pistas].sort((a, b) => a.y - b.y || a.x - b.x).map((p) => `    ${escribirPista(p)}`);
  const lineas = [
    '{',
    `  "version": ${VERSION_NIVEL},`,
    `  "id": ${JSON.stringify(nivel.id)},`,
    ...(nivel.nombre ? [`  "nombre": ${JSON.stringify(nivel.nombre)},`] : []),
    ...(nivel.desarrollo ? ['  "desarrollo": true,'] : []),
    `  "ancho": ${nivel.ancho}, "alto": ${nivel.alto},`,
    ...(nivel.inicio ? [`  "inicio": ${enLinea({ x: nivel.inicio.x, y: nivel.inicio.y })},`] : []),
    ...(pistas.length ? ['  "pistas": [', pistas.join(',\n'), '  ]'] : ['  "pistas": []']),
    '}',
  ];
  return `${lineas.join('\n')}\n`;
}
