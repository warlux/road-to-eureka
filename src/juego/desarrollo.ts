// Ayudas para probar el juego. Solo en desarrollo: la compilación final no incluye este archivo.
//
// Parámetros de la URL: ?nivel=n0&saltos=9&escudos=2&sierras=5&tnts=8&llaves=3&llantas=9&fantasmas=1&vidas=9
// Con cualquiera de ellos se abre ese nivel, o n1, directamente: sin portada ni mapa, y sin tocar la partida guardada.
import textos from 'virtual:niveles/todos';
import { describirPista } from '../nucleo/descripcion.ts';
import { leerNivel, sePuedeEmpezar, type Nivel } from '../nucleo/nivel.ts';
import { jugadorInicial, type EstadoSim, type Jugador } from '../nucleo/sim/estado.ts';
import type { Simulacion } from '../nucleo/sim/Simulacion.ts';
import { VEHICULO_V1 } from '../nucleo/vehiculos.ts';
import { EN_PRUEBA, VISTA } from './ajustes.ts';
import { FINALES } from './finEscudo.ts';
import type { EscenaNivel } from './EscenaNivel.ts';

declare global {
  interface Window {
    __juego?: { sim: Simulacion };
  }
}

/** `null` si no existe, está estropeado o no tiene dónde empezar. */
function abrir(id: string): Nivel | null {
  try {
    const nivel = Object.hasOwn(textos, id) ? leerNivel(textos[id]) : null;
    return nivel && sePuedeEmpezar(nivel) ? nivel : null;
  } catch {
    return null;
  }
}

function cartel(estilo: Partial<CSSStyleDeclaration>): HTMLElement {
  const div = document.createElement('div');
  Object.assign(div.style, {
    position: 'fixed',
    padding: '4px 8px',
    borderRadius: '4px',
    background: 'rgba(0, 0, 0, 0.6)',
    color: '#fff',
    font: '14px system-ui, sans-serif',
    pointerEvents: 'none',
    whiteSpace: 'pre-line',
    ...estilo,
  });
  document.body.append(div);
  return div;
}

/** Solo toca la página si el texto cambia. Vacío, oculta el cartel. */
function escribir(div: HTMLElement, texto: string): void {
  if (div.textContent !== texto) div.textContent = texto;
  div.hidden = !texto;
}

const CLAVE_AJUSTES = 'desarrollo:ajustes';
const DE_FABRICA = { velocidad: VEHICULO_V1.velocidad, casillas: VISTA.alto as number, ...EN_PRUEBA };
type Ajustes = typeof DE_FABRICA;
const CLAVES = Object.keys(DE_FABRICA) as (keyof Ajustes)[];

/** Lo que no esté guardado, o no sea un número, vale lo de fábrica. */
function leerAjustes(): Ajustes {
  const ajustes = { ...DE_FABRICA };
  try {
    const guardados = JSON.parse(localStorage.getItem(CLAVE_AJUSTES) ?? '{}') as Partial<Record<keyof Ajustes, unknown>>;
    for (const clave of CLAVES) {
      const v = guardados[clave];
      if (typeof v === 'number' && Number.isFinite(v)) ajustes[clave] = v;
    }
  } catch {
    // Datos estropeados: los de fábrica.
  }
  return ajustes;
}

/** Solo lo que se ha cambiado: así, si un valor de fábrica cambia, se nota. */
const guardarAjustes = (ajustes: Ajustes): void =>
  localStorage.setItem(CLAVE_AJUSTES, JSON.stringify(Object.fromEntries(CLAVES.filter((c) => ajustes[c] !== DE_FABRICA[c]).map((c) => [c, ajustes[c]]))));

/** Panel para probar valores en vivo. Recuerda los valores al recargar. */
function panelAjustes(ajustes: Ajustes, alCambiar: () => void, ensayar: () => void): HTMLElement {
  const panel = cartel({ bottom: '8px', right: '8px', pointerEvents: 'auto', whiteSpace: 'normal', width: '210px' });
  const aplicar = (): void => {
    guardarAjustes(ajustes);
    alCambiar();
  };
  const mando = (nombre: string, clave: keyof Ajustes, min: number, max: number, step: number) => {
    const etiqueta = document.createElement('label');
    const texto = document.createElement('span');
    const barra = document.createElement('input');
    Object.assign(barra, { type: 'range', min: String(min), max: String(max), step: String(step) });
    Object.assign(barra.style, { width: '100%', display: 'block' });
    const mostrar = (): void => {
      texto.textContent = `${nombre}: ${ajustes[clave]}`;
      barra.value = String(ajustes[clave]);
    };
    barra.addEventListener('input', () => {
      ajustes[clave] = Number(barra.value);
      mostrar();
      aplicar();
    });
    // Sin foco: si no, las flechas moverían la barra en vez del carro.
    barra.addEventListener('change', () => barra.blur());
    barra.addEventListener('pointerup', () => barra.blur());
    etiqueta.append(texto, barra);
    panel.append(etiqueta);
    mostrar();
    return mostrar;
  };
  const refrescar = [
    mando('Velocidad (px/s)', 'velocidad', 80, 400, 4), mando('Zoom (casillas a la vista)', 'casillas', 2, 9, 0.25),
    mando('Degradado del borde (px)', 'degradado', 0, 30, 1),
    mando('Fuerza del humo', 'humo', 0, 1, 0.05),
    mando('Tamaño del tope (px)', 'topeTamano', 4, 40, 1),
    mando('Fuerza del tope', 'topeFuerza', 0, 1, 0.05),
  ];
  const finales = document.createElement('div');
  finales.style.margin = '4px 0 8px';
  finales.append('Final del escudo');
  const opciones = FINALES.map((nombre, i) => {
    const opcion = document.createElement('button');
    opcion.textContent = `${i + 1}. ${nombre}`;
    Object.assign(opcion.style, { display: 'block', width: '100%', marginTop: '3px' });
    opcion.addEventListener('click', () => {
      ajustes.finEscudo = i + 1;
      marcar();
      aplicar();
      ensayar();
      opcion.blur();
    });
    finales.append(opcion);
    return opcion;
  });
  const marcar = (): void => opciones.forEach((opcion, i) => (opcion.style.outline = ajustes.finEscudo === i + 1 ? '2px solid #ffe14d' : ''));
  marcar();
  refrescar.push(marcar);
  panel.append(finales);
  const boton = document.createElement('button');
  boton.textContent = 'Valores originales';
  boton.addEventListener('click', () => {
    Object.assign(ajustes, DE_FABRICA);
    for (const mostrar of refrescar) mostrar();
    aplicar();
    boton.blur();
  });
  const ayuda = document.createElement('div');
  ayuda.textContent = 'F4 oculta este panel';
  Object.assign(ayuda.style, { fontSize: '12px', opacity: '0.7', marginTop: '4px' });
  panel.append(boton, ayuda);
  return panel;
}

const PARAMETROS = ['nivel', 'saltos', 'escudos', 'sierras', 'tnts', 'llaves', 'fantasmas', 'llantas', 'vidas'];

export interface Ayudas {
  /** Nivel pedido en la URL y cómo se entra en él. */
  readonly directo: { readonly nivel: Nivel; readonly jugador: () => Jugador } | null;
  /** Aplica lo elegido en el panel a quien entra en un nivel. */
  readonly ajustar: (jugador: Jugador) => Jugador;
  /** Tras cada fotograma de un nivel. */
  readonly alDibujar: (escena: EscenaNivel) => void;
  /** Se ha salido del nivel. */
  readonly alCerrar: () => void;
}

export function crearAyudas(): Ayudas {
  const parametros = new URLSearchParams(location.search);
  const cantidad = (nombre: string): number => {
    const n = Number.parseInt(parametros.get(nombre) ?? '', 10);
    return n >= 0 ? n : 0;
  };
  const bolsa = {
    salto: cantidad('saltos'), escudo: cantidad('escudos'), sierra: cantidad('sierras'), tnt: cantidad('tnts'), llaveN: cantidad('llaves'),
    llaveFantasma: cantidad('fantasmas'), ...(parametros.has('llantas') && { llanta: cantidad('llantas') }),
  };

  const directo = PARAMETROS.some((p) => parametros.has(p));
  const pedido = parametros.get('nivel') ?? 'n1';
  let nivel: Nivel | null = null;
  if (directo) {
    nivel = abrir(pedido);
    if (!nivel) {
      nivel = Object.keys(textos).map(abrir).find((n) => n !== null) ?? null;
      const aviso = cartel({ top: '8px', left: '50%', transform: 'translateX(-50%)', background: '#a00' });
      escribir(aviso, `El nivel «${pedido}» no existe o no se puede jugar. Hay: ${Object.keys(textos).join(', ')}.${nivel ? ` Se abre ${nivel.id}.` : ''}`);
    }
  }

  const lugar = cartel({ top: '8px', left: '50%', transform: 'translateX(-50%)' });
  lugar.hidden = true;
  let verLugar = false;
  let escena: EscenaNivel | undefined;

  const ajustes = leerAjustes();
  /** La del coche con el que se ha entrado. El panel dice la del inicial, y las demás cambian en proporción. */
  let suya = DE_FABRICA.velocidad;
  const conVelocidad = (jugador: Jugador): Jugador => ({ ...jugador, vehiculo: { ...jugador.vehiculo, velocidad: (suya * ajustes.velocidad) / DE_FABRICA.velocidad } });
  const aplicarAjustes = (): void => {
    for (const clave of Object.keys(EN_PRUEBA) as (keyof typeof EN_PRUEBA)[]) EN_PRUEBA[clave] = ajustes[clave];
    if (!escena) return;
    // Única excepción a «la vista no escribe en el estado»: probar otra velocidad sin reiniciar.
    const { jugador } = escena.sim.estado as EstadoSim;
    jugador.vehiculo = conVelocidad(jugador).vehiculo;
    escena.ajustarZoom(ajustes.casillas);
  };
  const panel = panelAjustes(ajustes, aplicarAjustes, () => escena?.ensayarEscudo());
  panel.hidden = true;

  window.addEventListener('keydown', (e) => {
    if (e.code === 'F3') {
      e.preventDefault(); // abriría la búsqueda del navegador
      if (!e.repeat) verLugar = !verLugar;
    } else if (e.code === 'F4' && !e.altKey) {
      e.preventDefault();
      if (!e.repeat) panel.hidden = !panel.hidden;
    } else if (e.code === 'KeyR' && !e.repeat && !e.ctrlKey && !e.altKey && !e.metaKey) {
      escena?.empezar();
    }
  });

  return {
    directo: nivel
      ? { nivel, jugador: () => ({ ...jugadorInicial(bolsa), ...(parametros.has('vidas') && { vidas: cantidad('vidas') }) }) }
      : null,
    ajustar(jugador) {
      suya = jugador.vehiculo.velocidad;
      return conVelocidad(jugador);
    },
    alCerrar() {
      escena = undefined;
      delete window.__juego;
      escribir(lugar, '');
    },
    alDibujar(actual) {
      if (escena !== actual) {
        escena = actual;
        aplicarAjustes();
      }
      const { sim } = actual;
      if (window.__juego?.sim !== sim) window.__juego = { sim };
      const { estado } = sim;
      escribir(lugar, verLugar ? describirPista(actual.nivel.pistas[estado.actual]!) : '');
    },
  };
}
