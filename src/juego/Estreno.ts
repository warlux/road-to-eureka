// Un coche recién comprado (etapa 2, T12.4): entra rodando entre haces de luz, dice su nombre y caen papelitos. Todo el movimiento está en la hoja
// de estilo; cuándo se va lo decide `Local`.
import { LUCE_COCHE } from '../pintor/coches.ts';
import { elemento } from './dom.ts';
import { perfilCoche } from './imagenCoche.ts';

const PAPELITOS = 44;
const COLORES = ['#ffc21a', '#ff5a45', '#2f95f5', '#ffffff', '#3fbf5f'] as const;

const entre = (a: number, b: number): number => a + Math.random() * (b - a);

export function estreno(id: string, nombre: string): HTMLElement {
  const caja = elemento('div', 'estreno');
  caja.setAttribute('role', 'status');
  caja.style.setProperty('--vivo', LUCE_COCHE[id] ?? LUCE_COCHE.inicial!);

  const anuncio = elemento('div', 'anuncio');
  anuncio.append(elemento('span', '', '¡Es tuyo!'), elemento('strong', '', nombre));
  const trae = elemento('div', 'trae');
  trae.append(elemento('i', 'luz'), perfilCoche({ coche: id }));

  // Saltan desde detrás del coche y caen despacio, cada uno a su manera.
  const papelitos = elemento('div', 'papelitos');
  papelitos.append(...Array.from({ length: PAPELITOS }, (_, i) => {
    const p = elemento('i');
    for (const [que, v] of Object.entries({
      '--x': `${entre(-46, 46).toFixed(1)}cqw`, '--y': `${entre(-62, -22).toFixed(1)}cqh`, '--giro': `${entre(-900, 900).toFixed(0)}deg`, '--tras': `${entre(0, 320).toFixed(0)}ms`,
      '--dura': `${entre(2300, 3300).toFixed(0)}ms`, '--color': COLORES[i % COLORES.length]!,
    })) p.style.setProperty(que, v);
    return p;
  }));
  caja.append(elemento('div', 'haces'), papelitos, anuncio, trae);
  return caja;
}
