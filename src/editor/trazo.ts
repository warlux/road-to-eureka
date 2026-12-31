// Trazar caminos y tocar brazos (plan, T7.3). Sin DOM.
// Trazar nunca quita nada: crea pistas donde no las hay y añade brazos donde los une el cursor. Solo se une lo que el cursor cruza.
import { esEntrada, interiorDe, type Casilla, type Nivel, type PistaNivel } from '../nucleo/nivel.ts';
import { esHueco, LADOS, OPUESTO, VECINO, type Lado } from '../nucleo/pistas.ts';
import { NOMBRE_LADO } from '../nucleo/descripcion.ts';
import { clave, dentro, type Comando } from './comandos.ts';
import { borrar, type En, type Limite, type QueBorrar } from './sellos.ts';


/** Añade al camino las casillas que pisa el cursor. Volver a la anterior desanda: así se corrige sin soltar. */
export function seguirCamino(camino: readonly Casilla[], casillas: readonly Casilla[]): Casilla[] {
  const nuevo = [...camino];
  for (const c of casillas) {
    const anterior = nuevo.at(-2);
    if (anterior?.x === c.x && anterior.y === c.y) nuevo.pop();
    else nuevo.push(c);
  }
  return nuevo;
}

/** Dos casillas seguidas del camino que no se pueden unir: se marca el borde por el que se tocan. */
export interface Corte {
  readonly casilla: Casilla;
  readonly lado: Lado;
}

export interface Trazo {
  readonly comandos: readonly Comando[];
  readonly cortes: readonly Corte[];
  readonly nuevas: number;
}

/** Solo las pistas normales ganan brazos. Rampas, puentes, túneles, abismos y agua se unen por los que ya tienen. */
const admite = (p: PistaNivel | undefined, lado: Lado): boolean => !p || p.tipo === 'pista' || p.brazos.includes(lado);

/** Lo que hace un camino sobre el nivel tal como estaba al empezarlo. `bloque`: el de las pistas nuevas. */
export function trazar(en: En, nivel: Pick<Nivel, 'ancho' | 'alto'>, camino: readonly Casilla[], bloque: string): Trazo {
  const brazos = new Map<string, { readonly casilla: Casilla; readonly lados: Set<Lado> }>();
  const cortes: Corte[] = [];
  const abrir = (casilla: Casilla, lado: Lado): void => {
    const k = clave(casilla);
    if (!brazos.has(k)) brazos.set(k, { casilla, lados: new Set() });
    brazos.get(k)!.lados.add(lado);
  };
  camino.slice(1).forEach((b, i) => {
    const a = camino[i]!;
    const lado = LADOS.find((l) => a.x + VECINO[l][0] === b.x && a.y + VECINO[l][1] === b.y);
    if (!lado || !dentro(nivel, a) || !dentro(nivel, b)) return;
    if (admite(en(a), lado) && admite(en(b), OPUESTO[lado])) {
      abrir(a, lado);
      abrir(b, OPUESTO[lado]);
    } else cortes.push({ casilla: a, lado });
  });
  let nuevas = 0;
  const comandos = [...brazos.values()].flatMap(({ casilla, lados }): Comando[] => {
    const p = en(casilla);
    if (!p) {
      nuevas++;
      return [{ tipo: 'forma', casilla, forma: { tipo: 'pista', brazos: LADOS.filter((l) => lados.has(l)), flechas: [] }, bloque }];
    }
    if (p.tipo !== 'pista') return [];
    return [{ tipo: 'cambiar', casillas: [casilla], cambios: { brazos: LADOS.filter((l) => lados.has(l) || p.brazos.includes(l)) } }];
  });
  return { comandos, cortes, nuevas };
}

/** Borrar un camino retira también los brazos de las vecinas que daban a él: lo contrario de trazarlo. */
export function borrarCamino(en: En, casilla: Casilla, que: QueBorrar): Comando[] {
  const comandos = borrar(en, casilla, que);
  const quitadas = comandos.flatMap((c) => (c.tipo === 'borrar' ? c.casillas : []));
  const vecinas = quitadas.flatMap((c) =>
    LADOS.flatMap((l): Comando[] => {
      if (!en(c)?.brazos.includes(l)) return [];
      const vecina = { x: c.x + VECINO[l][0], y: c.y + VECINO[l][1] };
      const p = en(vecina);
      if (p?.tipo !== 'pista' || !p.brazos.includes(OPUESTO[l])) return [];
      return [{ tipo: 'cambiar', casillas: [vecina], cambios: { brazos: p.brazos.filter((b) => b !== OPUESTO[l]) } }];
    }),
  );
  return [...comandos, ...vecinas];
}

/** Parte de una casilla en la que cae un punto: el centro (30 a 70 en los dos ejes) o el lado más cercano. */
export function ladoBajo(punto: Casilla): Lado | null {
  const [dx, dy] = [punto.x - Math.floor(punto.x) - 0.5, punto.y - Math.floor(punto.y) - 0.5];
  if (Math.max(Math.abs(dx), Math.abs(dy)) <= 0.2) return null;
  if (Math.abs(dx) > Math.abs(dy)) return dx > 0 ? 'E' : 'O';
  return dy > 0 ? 'S' : 'N';
}

/** Qué se hace en un brazo: con un clic, su flecha; con Control, su compuerta; con Mayúsculas, quitarlo. Donde no hay brazo, un clic lo pone. */
export type ComoToca = 'clic' | 'control' | 'mayusculas';

export interface Toque {
  /** «poner flecha», «quitar el brazo»… */
  readonly texto: string;
  readonly quita: boolean;
  readonly comando: Comando;
}

/** `null` si ahí no se puede tocar nada de esa forma. */
export function tocarBrazo(p: PistaNivel, lado: Lado, como: ComoToca): Toque | null {
  const cambiar = (texto: string, quita: boolean, cambios: Extract<Comando, { tipo: 'cambiar' }>['cambios']): Toque => ({
    texto,
    quita,
    comando: { tipo: 'cambiar', casillas: [{ x: p.x, y: p.y }], cambios },
  });
  const alternar = (lados: readonly Lado[]): Lado[] => LADOS.filter((l) => (l === lado ? !lados.includes(l) : lados.includes(l)));
  if (!p.brazos.includes(lado)) {
    return p.tipo === 'pista' && como === 'clic' ? cambiar('poner un brazo', false, { brazos: [...p.brazos, lado] }) : null;
  }
  if (como === 'mayusculas') return p.tipo === 'pista' ? cambiar('quitar el brazo', true, { brazos: p.brazos.filter((l) => l !== lado) }) : null;
  // Por la salida de una rampa se vuela, y bajo el techo de un túnel no se vería.
  const boca = esEntrada(p.item) || p.item === 'tunelSalida' ? OPUESTO[interiorDe(p)] : null;
  if (esHueco(p) || p.rampa === lado || (p.tipo === 'tunel' && lado !== boca)) return null;
  const [cual, nombre] = como === 'control' ? (['compuertas', 'la compuerta'] as const) : (['flechas', '«solo entrar»'] as const);
  const antes = p[cual] ?? [];
  return cambiar(`${antes.includes(lado) ? 'quitar' : 'poner'} ${nombre}`, antes.includes(lado), { [cual]: alternar(antes) });
}

/** Dónde caería un límite puesto con el cursor en ese punto: en el brazo más cercano que lo admita. `null` si no hay ninguno. */
export function limiteBajo(en: En, punto: Casilla, cual: Limite): { readonly p: PistaNivel; readonly lado: Lado; readonly toque: Toque } | null {
  const casilla = { x: Math.floor(punto.x), y: Math.floor(punto.y) };
  const p = en(casilla);
  if (!p) return null;
  const [dx, dy] = [punto.x - casilla.x - 0.5, punto.y - casilla.y - 0.5];
  const cerca = (l: Lado): number => VECINO[l][0] * dx + VECINO[l][1] * dy;
  return [...p.brazos].sort((a, b) => cerca(b) - cerca(a)).flatMap((lado) => {
    const toque = tocarBrazo(p, lado, cual === 'flechas' ? 'clic' : 'control');
    return toque ? [{ p, lado, toque }] : [];
  })[0] ?? null;
}

/** Lo que se puede hacer donde está el cursor, para la barra: «Brazo norte: clic, poner «solo entrar» · Ctrl+clic, poner la compuerta…». */
export function ayudaBrazo(p: PistaNivel, lado: Lado): string {
  const opciones = ([['clic', 'clic'], ['control', 'Ctrl+clic'], ['mayusculas', 'Mayús+clic']] as const).flatMap(([como, tecla]) => {
    const toque = tocarBrazo(p, lado, como);
    return toque ? [`${tecla}, ${toque.texto}`] : [];
  });
  return opciones.length ? `${p.brazos.includes(lado) ? 'Brazo' : 'Lado'} ${NOMBRE_LADO[lado]}: ${opciones.join(' · ')}` : '';
}
