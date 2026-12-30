// Ayudas para probar el juego. Solo en desarrollo: la compilación final no incluye este archivo.
//
// Parámetros de la URL: ?nivel=prueba&saltos=9&escudos=2&sierras=5&llaves=3
// Sin ellos se empieza como en una partida real, con la bolsa vacía.
import { describirPista } from '../nucleo/descripcion.ts';
import type { ItemContable } from '../nucleo/items.ts';
import { leerNivel, type Nivel } from '../nucleo/nivel.ts';
import { jugadorInicial, type EstadoSim } from '../nucleo/sim/estado.ts';
import type { Simulacion } from '../nucleo/sim/Simulacion.ts';
import { VEHICULO_V1 } from '../nucleo/vehiculos.ts';
import { CASILLAS_VISIBLES } from './ajustes.ts';
import type { EscenaNivel, OpcionesNivel } from './EscenaNivel.ts';

declare global {
  interface Window {
    __juego?: { sim: Simulacion };
  }
}

const archivos = import.meta.glob<unknown>('../datos/niveles/*.json', { eager: true, import: 'default' });
const niveles = new Map(Object.entries(archivos).map(([ruta, json]) => [/([^/]+)\.json$/.exec(ruta)![1]!, json]));

const NOMBRES: Readonly<Record<ItemContable, string>> = {
  salto: 'Salto',
  escudo: 'Escudo',
  sierra: 'Sierra',
  tnt: 'TNT (aún sin efecto)',
  llanta: 'Llanta',
  llaveN: 'Llave',
  llaveFantasma: 'Llave fantasma (aún sin efecto)',
};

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
const DE_FABRICA = { velocidad: VEHICULO_V1.velocidad, casillas: CASILLAS_VISIBLES };
type Ajustes = typeof DE_FABRICA;

function leerAjustes(): Ajustes {
  try {
    const a = JSON.parse(localStorage.getItem(CLAVE_AJUSTES) ?? '{}') as Partial<Ajustes>;
    return { velocidad: Number(a.velocidad) || DE_FABRICA.velocidad, casillas: Number(a.casillas) || DE_FABRICA.casillas };
  } catch {
    return { ...DE_FABRICA };
  }
}

/** Panel para probar velocidad y zoom en vivo (T3.4). Recuerda los valores al recargar. */
function panelAjustes(ajustes: Ajustes, alCambiar: () => void): HTMLElement {
  const panel = cartel({ top: '8px', right: '8px', pointerEvents: 'auto', whiteSpace: 'normal', width: '210px' });
  const aplicar = (): void => {
    localStorage.setItem(CLAVE_AJUSTES, JSON.stringify(ajustes));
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
  const refrescar = [mando('Velocidad (px/s)', 'velocidad', 80, 400, 4), mando('Zoom (casillas a la vista)', 'casillas', 2, 9, 0.25)];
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

export function conAyudas(base: OpcionesNivel): OpcionesNivel {
  const parametros = new URLSearchParams(location.search);
  const cantidad = (nombre: string): number => {
    const n = Number.parseInt(parametros.get(nombre) ?? '', 10);
    return n >= 0 ? n : 0;
  };
  const bolsa = { salto: cantidad('saltos'), escudo: cantidad('escudos'), sierra: cantidad('sierras'), llaveN: cantidad('llaves') };

  let nivel: Nivel = base.nivel;
  const pedido = parametros.get('nivel');
  if (pedido !== null) {
    if (niveles.has(pedido)) nivel = leerNivel(niveles.get(pedido));
    else {
      const aviso = cartel({ top: '8px', left: '50%', transform: 'translateX(-50%)', background: '#a00' });
      escribir(aviso, `No existe el nivel «${pedido}». Hay: ${[...niveles.keys()].join(', ')}. Se abre ${nivel.id}.`);
    }
  }

  const item = cartel({ bottom: '8px', left: '8px' });
  const lugar = cartel({ top: '8px', left: '8px' });
  const fin = cartel({ top: '30%', left: '50%', transform: 'translateX(-50%)', padding: '16px 24px', font: '22px system-ui, sans-serif', textAlign: 'center' });
  let verLugar = false;
  let escena: EscenaNivel | undefined;

  const ajustes = leerAjustes();
  const jugador = jugadorInicial(bolsa, { ...VEHICULO_V1, velocidad: ajustes.velocidad });
  const aplicarAjustes = (): void => {
    jugador.vehiculo = { ...jugador.vehiculo, velocidad: ajustes.velocidad };
    if (!escena) return;
    // Única excepción a «la vista no escribe en el estado»: probar otra velocidad sin reiniciar.
    (escena.sim.estado as EstadoSim).jugador.vehiculo = { ...jugador.vehiculo };
    escena.ajustarZoom(ajustes.casillas);
  };
  const panel = panelAjustes(ajustes, aplicarAjustes);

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
    ...base,
    nivel,
    jugador,
    alDibujar(actual) {
      base.alDibujar?.(actual);
      if (escena !== actual) {
        escena = actual;
        aplicarAjustes();
      }
      const { sim } = actual;
      if (window.__juego?.sim !== sim) window.__juego = { sim };
      const { estado } = sim;
      const { seleccionado } = estado;
      escribir(item, `${NOMBRES[seleccionado]} × ${estado.jugador.bolsa[seleccionado]}`);
      escribir(lugar, verLugar ? describirPista(nivel.pistas[estado.actual]!) : '');
      const titulo = estado.fin === 'gameOver' ? 'GAME OVER' : '¡Nivel completo!';
      escribir(fin, estado.fin ? `${titulo}\nPulsa R para empezar de nuevo` : '');
    },
  };
}
