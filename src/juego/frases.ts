// Todo lo que dicen el mecánico, menos los carteles, que están en cada nivel (plan, 5.25), y quienes atienden las tiendas (etapa 2, sección 5).
// Sin DOM: para cambiar lo que dicen basta con este archivo. Hablan como personas: frases cortas y enteras, sin dos puntos. El mecánico nunca
// reprocha nada.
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

// ---------- Tiendas y taller ----------

/** El de los items: se preocupa por quien compra y no quiere que salga sin escudo. */
export const VENDEDOR = {
  saluda: ['Pasa, pasa. ¿Ya comiste?', 'Qué bueno que viniste. Ya me tenías con pendiente.', 'Revisa bien qué te falta antes de irte, por favor.', 'Con calma. Yo te espero.'],
  sinEscudo: ['¿Andas sin escudo? Ay, no. Llévate uno.', 'Sin escudo no te dejo ir tranquilo.'],
  llegoMercancia: ['Me acaba de llegar mercancía. Te aparté lo mejor, por si acaso.', 'Llegó algo nuevo a la tienda. Date una vuelta antes de arriesgarte.'],
  compra: {
    salto: ['Guárdalo para cuando de verdad haga falta.', 'En las rampas llega más lejos. Con cuidado, eh.'],
    escudo: ['Así me quedo más tranquilo. Enciéndelo antes, no después.', 'Ese sí. Con ese ya puedo dormir.'],
    sierra: ['Ojo con los dedos.', 'Corta hasta un puente. Ni se te ocurra estar encima.'],
    tnt: ['La dejas y te alejas. No te quedes a mirar.', 'Trátala con cariño, que es muy sensible.'],
    permiso: ['Ese papel vale oro. No lo vayas a perder.'],
  },
  noAlcanza: ['Todavía no te alcanza. Aquí te lo guardo.', 'Te falta un poco. Junta con calma, sin arriesgarte.'],
  noCabe: ['Ya no te cabe otro. No vayas tan cargado, que pesa.'],
  agotado: ['De eso ya no me queda. Perdón.'],
} as const;

/** La de los coches: elegante, con mucho encanto, y le interesa más la cartera que quien la lleva. */
export const VENDEDORA = {
  saluda: ['Hola, corazón. Pasa, que mirar es gratis.', 'Tienes buen gusto. ¿Tienes también con qué pagarlo?', 'Justo pensaba en ti. Bueno, en tu cartera.'],
  compra: ['Qué bien te queda. Se nota hasta en el aire.', 'Un placer hacer negocios contigo, corazón.'],
  cambia: ['Buena elección. Ese color te favorece.', 'Estrénalo otra vez. Nadie se va a enterar.'],
  noAlcanza: ['Regresa cuando tu cartera esté a la altura.', 'Ay, corazón. Con eso te alcanza para el llavero.'],
  yaLoLleva: ['Ese ya lo traes puesto. Y se te ve muy bien.'],
  porVenir: ['Ese todavía viene en el barco.', 'Paciencia, corazón. Lo bueno tarda.'],
  presenta: {
    utilitario: 'Chiquito y ágil. Cabe en cualquier parte, como mi bolso.',
    familiar: 'Para quien viaja cargado. Le cabe hasta lo que no necesitas.',
    todoterreno: 'Lento, sí. Pero a ese no lo asusta ningún muro.',
    llamas: 'Eso no es un coche, corazón. Es una declaración.',
  } as Readonly<Record<string, string>>,
  /** Dónde está la pieza única de cada coche: una pista, no un mapa. */
  pista: { llamas: 'Ese no se vende sin su pieza. Dicen que se cayó debajo de un puente.' } as Readonly<Record<string, string>>,
  conPieza: ['¿De dónde la sacaste? No me digas. Quítale la lona.'],
} as const;

/** El mecánico, en su taller. */
export const TALLER = {
  saluda: ['A ver, cuéntame qué le hiciste.', 'Súbelo a la rampa, que lo reviso.', 'Este coche todavía tiene mucho camino.'],
  abollado: ['Uy, a esa coraza le faltan pedazos. Te la dejo lista.', 'Alguien anduvo chocando. Ven, lo arreglamos.'],
  repara: ['Listo. Como nuevo, o casi.', 'Ya quedó. Ahora sí, a la carretera.'],
  reparaAlgo: ['Hasta donde alcanzó. Algo es algo.'],
  entero: ['Esa coraza está perfecta. No le muevas.'],
  mejora: {
    energia: ['Ahora aguanta un golpe más. No lo tomes como reto.'],
    coraza: ['Una placa más. A ver quién la abolla.'],
    velocidad: ['Ahora sí corre. Acuérdate de frenar.'],
    maletero: ['Cabe más. Hasta yo cabría.'],
  },
  cambia: ['Buen coche. Trátalo bien.', 'Este ya te extrañaba.'],
  puesto: ['Ese es el que traes. Aquí te espera la rampa.'],
  tope: ['A este ya no le cabe ni un tornillo más.'],
  noAlcanza: ['Con eso no me alcanza ni para los tornillos.', 'Junta un poco más y lo hacemos bien.'],
} as const;

/** Una de esas frases, que no sea la de la vez anterior. `suerte`, de 0 a 1. */
export const deEstas = (lista: readonly string[], suerte: number, anterior = ''): string => (lista.length > 1 ? una(lista, suerte, anterior) : lista[0]!);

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
