// Revisa que un texto de código cumpla las reglas de src/nucleo (plan, sección 0, regla 3).
// Separa el texto en piezas para no confundir comentarios, cadenas ni nombres como
// `ventana` o `documentar` con un uso real.

export interface Violacion {
  linea: number;
  motivo: string;
}

interface Pieza {
  tipo: 'nombre' | 'cadena' | 'regex' | 'signo';
  texto: string;
  linea: number;
}

const PATRON = new RegExp(
  [
    String.raw`(?<comentario>\/\/[^\n]*|\/\*[\s\S]*?(?:\*\/|$))`,
    String.raw`(?<cadena>'(?:\\[\s\S]|[^'\\\n])*'|"(?:\\[\s\S]|[^"\\\n])*")`,
    String.raw`(?<nombre>[\p{ID_Continue}$]+)`,
    String.raw`(?<signo>\?\.|\S)`,
  ].join('|'),
  'uy',
);
const REGEX_LITERAL = /\/(?:\\.|\[(?:\\.|[^\]\\\n])*\]|[^/\\[\n])+\/[a-z]*/y;
// Tramo de una plantilla: termina en la comilla invertida o al abrir `${`.
const TRAMO_PLANTILLA = /((?:\\[\s\S]|\$(?!\{)|[^`\\$])*)(`|\$\{|$)/y;
const ANTES_DE_REGEX = new Set(['return', 'typeof', 'case', 'throw', 'yield', 'await', 'in', 'of']);

function empiezaRegex(anterior: Pieza | undefined): boolean {
  if (!anterior) return true;
  if (anterior.tipo === 'nombre') return ANTES_DE_REGEX.has(anterior.texto);
  // `!` se trata como división por la aserción de TypeScript: `x! / 2`.
  return anterior.tipo === 'signo' && !')]!'.includes(anterior.texto);
}

function separar(texto: string): Pieza[] {
  const piezas: Pieza[] = [];
  const llaves: ('bloque' | 'plantilla')[] = [];
  let posicion = 0;
  let linea = 1;

  const probar = (patron: RegExp) => {
    patron.lastIndex = posicion;
    return patron.exec(texto);
  };
  const avanzar = (hasta: number) => {
    linea += texto.slice(posicion, hasta).split('\n').length - 1;
    posicion = hasta;
  };
  const leerPlantilla = () => {
    const tramo = probar(TRAMO_PLANTILLA);
    if (!tramo) return avanzar(texto.length);
    piezas.push({ tipo: 'cadena', texto: tramo[1] ?? '', linea });
    if (tramo[2] === '${') llaves.push('plantilla');
    avanzar(TRAMO_PLANTILLA.lastIndex);
  };

  while (posicion < texto.length) {
    const caracter = texto.charAt(posicion);
    if (/\s/.test(caracter)) {
      avanzar(posicion + 1);
      continue;
    }
    if (caracter === '`') {
      avanzar(posicion + 1);
      leerPlantilla();
      continue;
    }
    if (caracter === '/' && !'/*'.includes(texto.charAt(posicion + 1))) {
      const regex = empiezaRegex(piezas.at(-1)) ? probar(REGEX_LITERAL) : null;
      if (regex) {
        piezas.push({ tipo: 'regex', texto: regex[0], linea });
        avanzar(REGEX_LITERAL.lastIndex);
        continue;
      }
    }

    const grupos = probar(PATRON)?.groups ?? {};
    const fin = PATRON.lastIndex || posicion + 1;
    if (grupos.cadena !== undefined) {
      piezas.push({ tipo: 'cadena', texto: grupos.cadena.slice(1, -1), linea });
    } else if (grupos.nombre !== undefined) {
      piezas.push({ tipo: 'nombre', texto: grupos.nombre, linea });
    } else if (grupos.signo !== undefined) {
      const signo = grupos.signo === '?.' ? '.' : grupos.signo;
      if (signo === '{') llaves.push('bloque');
      if (signo === '}' && llaves.pop() === 'plantilla') {
        avanzar(fin);
        leerPlantilla();
        continue;
      }
      piezas.push({ tipo: 'signo', texto: signo, linea });
    }
    avanzar(fin);
  }
  return piezas;
}

// `Date` y `performance` enteros: cualquier lectura del reloj ata el juego a la velocidad del equipo.
const NOMBRES_PROHIBIDOS = new Set(['setTimeout', 'setInterval', 'window', 'document', 'Date', 'performance']);
const MIEMBROS_PROHIBIDOS: Record<string, string> = { Math: 'random' };

export function revisarTexto(texto: string): Violacion[] {
  const piezas = separar(texto);
  const violaciones: Violacion[] = [];

  piezas.forEach((pieza, i) => {
    const anterior = piezas[i - 1]?.texto;
    const siguiente = piezas[i + 1];

    if (pieza.tipo === 'cadena') {
      const esImport =
        anterior === 'from' ||
        anterior === 'import' ||
        (anterior === '(' && ['import', 'require'].includes(piezas[i - 2]?.texto ?? ''));
      if (esImport && /^phaser(\/|$)/.test(pieza.texto)) {
        violaciones.push({ linea: pieza.linea, motivo: 'importa phaser' });
      }
      return;
    }
    if (pieza.tipo !== 'nombre') return;

    if (NOMBRES_PROHIBIDOS.has(pieza.texto)) {
      violaciones.push({ linea: pieza.linea, motivo: `usa ${pieza.texto}` });
      return;
    }
    // `Math.random`, `Math?.random` y `Math['random']`.
    const miembro = MIEMBROS_PROHIBIDOS[pieza.texto];
    const acceso = siguiente?.texto === '.' || siguiente?.texto === '[';
    if (miembro && acceso) {
      const corchete = piezas[i + 1]?.texto === '[' || piezas[i + 2]?.texto === '[';
      const destino = piezas[i + 2]?.texto === '[' ? piezas[i + 3] : piezas[i + 2];
      if (destino?.texto === miembro && destino.tipo === (corchete ? 'cadena' : 'nombre')) {
        violaciones.push({ linea: pieza.linea, motivo: `usa ${pieza.texto}.${miembro}` });
      }
    }
  });

  return violaciones;
}
