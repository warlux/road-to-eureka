// Todo lo que dice el mecánico, menos los carteles, que están en cada nivel (plan, 5.25). Sin DOM: para cambiar lo que dice basta con
// este archivo. Habla como una persona: frases cortas y enteras, sin dos puntos. Nunca reprocha nada.
import type { DatosFinal } from './final.ts';

/** En el mapa, al llegar a su escuela, y al volver después de haberla terminado. */
export const BIENVENIDA = '¡Bienvenido!\n¿Estás listo para aprender lo básico para tu aventura?';
export const REPASO = '¿Vienes a repasar? Adelante.';
/** Al terminar la escuela. */
export const DESPEDIDA = 'Lo que agarraste se queda aquí. Lo que aprendiste te lo llevas.';

/** Al completar un nivel, según cómo haya ido. No dice qué ha faltado. */
export const ELOGIOS = {
  bien: [
    '¡Bien hecho! Sabía que podías.',
    '¡Lo has hecho excelente!',
    '¡Eso es manejar! Sigue así.',
    'Así se hace. Vas por muy buen camino.',
    'Ese laberinto no pudo contigo.',
    'Cada vez manejas mejor.',
  ],
  porPoco: ['¡Uf, por poquito! Pero lo lograste.', 'Llegaste con el coche en las últimas. ¡Qué valiente!'],
  todosLosSecretos: ['¡Excelente! No se te escapó ni un secreto.', '¡Impresionante! Encontraste hasta lo que estaba escondido.'],
} as const;

/** Al quedarse sin vidas. */
export const ANIMOS = {
  otraVez: [
    '¡No te rindas! Te dejé el coche como nuevo.',
    'Hasta los mejores chocan. Vuelve a intentarlo.',
    'Cada intento te enseña un poco más del camino.',
    'Yo también choqué mucho antes de aprender.',
    'Respira hondo y dale otra vez.',
    '¡Ánimo! La próxima es la buena.',
  ],
  jefe: ['Ese jefe es duro, pero ya le conoces las mañas.', 'Ese jefe no sabe con quién se metió. ¡Otra vez!', 'Obsérvalo bien antes de acercarte. Tú puedes con él.'],
} as const;

/** En el GAME OVER, al ofrecer su grúa. Sin dinero no cobra (etapa 2, 3.7). */
export const GRUA = {
  cobra: [
    'Te saco de ahí con la grúa, pero la gasolina no es gratis.',
    'Hay días así. Engancho el coche y vamos por otra.',
    'Calma, de peores zanjas he sacado coches.',
  ],
  gratis: ['¿Ni una moneda? Bueno, esta va por la casa.', 'Esa cartera está más vacía que mi cafetera. Hoy te llevo gratis.', 'Ya me pagarás con una buena historia. ¡Sube!'],
} as const;

/** `suerte`, de 0 a 1, elige una frase. No repite la de la vez anterior. */
function una(lista: readonly string[], suerte: number, anterior: string): string {
  const quedan = lista.filter((t) => t !== anterior);
  return quedan[Math.min(quedan.length - 1, Math.floor(suerte * quedan.length))]!;
}

export const elogio = ({ secretos: { encontrados, total }, porPoco, nota }: DatosFinal, suerte: number, anterior = ''): string =>
  nota ?? una(ELOGIOS[total > 0 && encontrados === total ? 'todosLosSecretos' : porPoco ? 'porPoco' : 'bien'], suerte, anterior);

/** `conJefe`: ha caído peleando con un jefe. */
export const animo = (conJefe: boolean, suerte: number, anterior = ''): string => una(ANIMOS[conJefe ? 'jefe' : 'otraVez'], suerte, anterior);

export const ofreceGrua = (cobra: number, suerte: number, anterior = ''): string => una(GRUA[cobra ? 'cobra' : 'gratis'], suerte, anterior);
