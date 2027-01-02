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

/** El de los items: un desvelado al que nada le corre prisa. `afuera`: lo que dice en el mapa a quien para delante. */
export const VENDEDOR = {
  afuera: ['¿Qué onda? Pasa, la puerta está abierta desde ayer.', 'Ey, tengo saltos, escudos y mucho sueño. ¿Entras?', 'Pásale. Creo que hoy sí abrimos.'],
  novedad: ['Ey, llegó algo nuevo. Ven a ver qué es.'],
  saluda: ['¿Qué onda? Mira con calma, aquí nadie tiene prisa.', 'Llegaste justo cuando me iba a despertar.', '¿Ya amaneció? Bueno, tú ve lo que quieras.', 'Agarra lo que te guste. Bueno, y luego lo pagas.'],
  sinEscudo: ['¿Andas sin escudo? Qué valiente. Yo me llevaría uno.', 'Sin escudo, ¿eh? Yo tampoco encuentro el mío.'],
  llegoMercancia: ['Me llegó una caja a la tienda. No sé qué es, pero se ve bueno.', 'Hay cosas nuevas en la tienda. Me las encontré al despertar.'],
  compra: {
    salto: ['Saltas y no miras para abajo. A mí me funciona.', 'Con eso vuelas. Un ratito, pero vuelas.'],
    escudo: ['Enciéndelo antes del golpe, no después. Ya lo comprobé.', 'Te aguanta un golpe o veinte segundos, lo que llegue antes.'],
    sierra: ['Corta hasta un puente. No te pares encima, créeme.', 'Ojo con los dedos. Yo cuento los míos cada mañana.'],
    tnt: ['La dejas y te vas. Rápido, eso sí.', 'Hace un ruidazo. Hasta a mí me despierta.'],
    permiso: ['Ese papel lo busca medio mundo. Yo lo usaba de separador.'],
  },
  noAlcanza: ['Te falta un poco. Tranquilo, de aquí no me muevo.', 'Todavía no te alcanza. Cuando sea, yo sigo aquí.'],
  noCabe: ['Ya no te cabe otro. Viaja ligero, como yo.'],
  agotado: ['De eso ya no queda. O no me acuerdo de dónde lo puse.'],
} as const;

/** La de los coches: elegante, con mucho encanto, y le interesa más la cartera que quien la lleva. */
export const VENDEDORA = {
  afuera: ['¡Hola, corazón! Pasa a ver los coches.', '¿Todavía manejas ese coche? Ven, tengo mejores.', 'Pasa, corazón. Tengo coches para todos los bolsillos.'],
  saluda: ['Hola, corazón. Pasa, que mirar es gratis.', 'Tienes buen gusto. ¿Tienes también con qué pagarlo?', 'Justo pensaba en ti. Bueno, en tu cartera.'],
  /** Recién comprado uno. `{coche}` es, al llevárselo, el que se deja, y al dejarlo, el nuevo. */
  pregunta: ['Es todo tuyo, corazón. ¿Qué hacemos con él?'],
  seLoLleva: ['Qué bien te queda. Tu {coche} te lo dejo en el taller.', 'Vete en él, corazón. Yo llevo tu {coche} al taller.'],
  loDeja: ['Como quieras. Tu {coche} te espera en el taller.', 'Mando tu {coche} al taller. Pasa por él cuando quieras.'],
  enElTaller: ['Ese ya es tuyo. Te espera en el taller.'],
  noAlcanza: ['Regresa cuando tu cartera esté a la altura.', 'Ay, corazón. Con eso te alcanza para el llavero.'],
  yaLoLleva: ['Ese ya lo traes puesto. Y se te ve muy bien.'],
  porVenir: ['Ese todavía viene en el barco.', 'Paciencia, corazón. Lo bueno tarda.'],
  presenta: {
    utilitario: 'Pequeño, rápido y barato. Un buen primer coche, corazón.',
    familiar: 'Para quien viaja cargado. Le cabe hasta lo que no necesitas.',
    todoterreno: 'Lento, sí. Pero a ese no lo asusta ningún muro.',
    llamas: 'Eso no es un coche, corazón. Es una declaración.',
  } as Readonly<Record<string, string>>,
  /** Dónde está la pieza única de cada coche: una pista, no un mapa. */
  pista: { llamas: 'Ese no se vende sin su pieza. Dicen que se cayó debajo de un puente.' } as Readonly<Record<string, string>>,
  conPieza: ['¿Esa es la pieza? Dámela, corazón, y le quito la lona.', 'No me digas de dónde la sacaste. Solo dámela.'],
  destapa: ['Ahí lo tienes. Ya puedes cerrar la boca, corazón.', 'Un trato es un trato. Míralo bien, que mirar sigue siendo gratis.'],
} as const;

/** El mecánico, en su taller. Desde el mapa se le oye, pero no se le ve: está debajo de un coche. */
export const TALLER = {
  /** Al poner su poste en la escuela, tras el primer nivel. */
  estrena: '¡Abrí mi taller en la escuela! Pásate cuando quieras mejorar tu coche.',
  afuera: ['¡Pasa! Estoy aquí abajo, debajo de un coche.', '¡Ya te oí llegar! Ese motor pide cariño.', '¡Entra, entra! Y pásame la llave del doce.'],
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
