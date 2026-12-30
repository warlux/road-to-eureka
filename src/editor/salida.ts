// Si un nivel se puede empezar a probar, y desde dónde (plan, T7.5). Sin DOM.
import { textoCasilla } from '../nucleo/descripcion.ts';
import { sePuedeEmpezar, type Casilla, type Nivel } from '../nucleo/nivel.ts';

/** El nivel que hay que abrir, o por qué no se puede. `desde`: casilla elegida; sin ella, el inicio del nivel. Los demás defectos no lo impiden. */
export function prepararPrueba(nivel: Nivel, desde: Casilla | null): { readonly nivel: Nivel } | { readonly motivo: string } {
  const inicio = desde ?? nivel.inicio;
  if (!inicio) return { motivo: 'El nivel no tiene inicio. Ponlo con la herramienta Inicio, o elige una pista y prueba desde aquí.' };
  const p = nivel.pistas.find(({ x, y }) => x === inicio.x && y === inicio.y);
  const donde = `${desde ? 'La casilla' : 'El inicio,'} ${textoCasilla(inicio)}${desde ? '' : ','}`;
  if (!p) return { motivo: `${donde} no tiene pista: el carro no puede empezar ahí.` };
  const lista = { ...nivel, inicio: { x: inicio.x, y: inicio.y } };
  if (!sePuedeEmpezar(lista)) return { motivo: `${donde} es ${p.tipo === 'agua' ? 'agua' : 'un abismo'}: el carro caería una y otra vez.` };
  return { nivel: lista };
}
