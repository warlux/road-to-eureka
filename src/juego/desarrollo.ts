// Ayudas para probar el juego. Solo en desarrollo: la compilación final no incluye este archivo.
//
// Parámetros de la URL: ?nivel=prueba&saltos=9&llaves=3&sierras=5
import { describirPista } from '../nucleo/descripcion.ts';
import type { ItemContable } from '../nucleo/items.ts';
import { leerNivel, type Nivel } from '../nucleo/nivel.ts';
import { jugadorInicial } from '../nucleo/sim/estado.ts';
import type { Simulacion } from '../nucleo/sim/Simulacion.ts';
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
  escudo: 'Escudo (aún sin efecto)',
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

export function conAyudas(base: OpcionesNivel): OpcionesNivel {
  const parametros = new URLSearchParams(location.search);
  const cantidad = (nombre: string, porDefecto: number): number => {
    const n = Number.parseInt(parametros.get(nombre) ?? '', 10);
    return n >= 0 ? n : porDefecto;
  };
  const bolsa = { salto: cantidad('saltos', 9), llaveN: cantidad('llaves', 3), sierra: cantidad('sierras', 5) };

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

  window.addEventListener('keydown', (e) => {
    if (e.code === 'F3') {
      e.preventDefault(); // abriría la búsqueda del navegador
      if (!e.repeat) verLugar = !verLugar;
    } else if (e.code === 'KeyR' && !e.repeat && !e.ctrlKey && !e.altKey && !e.metaKey) {
      escena?.empezar();
    }
  });

  return {
    ...base,
    nivel,
    jugador: jugadorInicial(bolsa),
    alDibujar(actual) {
      base.alDibujar?.(actual);
      escena = actual;
      const { sim } = actual;
      if (window.__juego?.sim !== sim) window.__juego = { sim };
      const { estado } = sim;
      const { seleccionado } = estado;
      escribir(item, `${NOMBRES[seleccionado]} × ${estado.jugador.bolsa[seleccionado]}`);
      escribir(lugar, verLugar ? describirPista(nivel.pistas[estado.actual]!) : '');
      const titulo = estado.fin === 'muerte' ? 'Has muerto' : '¡Nivel completo!';
      escribir(fin, estado.fin ? `${titulo}\nPulsa R para empezar de nuevo` : '');
    },
  };
}
