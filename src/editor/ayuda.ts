// Los textos del modo de ayuda del editor (plan, T7.12). Sin DOM: para cambiar lo que se dice basta con este archivo.
// Una o dos frases por cosa, como se lo contarías a alguien que tienes al lado. `tecla`: la que hace lo mismo, si la hay.
import { NOMBRE_LADO, textoCasilla } from '../nucleo/descripcion.ts';
import { ejeTunel, type PistaNivel } from '../nucleo/nivel.ts';
import { ZONA as Z } from '../nucleo/palabras.ts';
import type { FormaPista, Lado } from '../nucleo/pistas.ts';
import { nombreItem } from './catalogo.ts';
import { esDeTunel, type ItemNivel } from './comandos.ts';
import type { Sello } from './sellos.ts';

export interface Ayuda {
  readonly nombre: string;
  readonly texto: string;
  readonly tecla?: string;
}

/** Lo que se dice de una casilla: lo principal, dónde está y lo demás que tenga. */
export interface AyudaCasilla extends Ayuda {
  readonly donde: string;
  readonly ademas: readonly Ayuda[];
}

const a = (nombre: string, texto: string, tecla?: string): Ayuda => ({ nombre, texto, ...(tecla && { tecla }) });

/** La franja que se ve mientras está puesto. */
export const FRANJA = {
  texto: 'Modo de ayuda: pulsa cualquier cosa y te cuento para qué sirve. Nada cambia.',
  tutorial: 'Hacer el tutorial',
  salir: 'Salir · Esc',
} as const;

// ---------- Mandos de la ventana ----------

export const MANDOS = {
  // Barra de arriba
  logo: a('Editor de niveles', 'Aquí inventas tus propios laberintos: traza el camino, llénalo de sorpresas y juégalo cuando quieras.'),
  misNiveles: a('Mis niveles', 'Vuelve a tu lista de niveles, donde se juegan, se importan y se borran. Si te falta guardar algo, te pregunta antes.', 'O'),
  juego: a('Juego', 'Sale del editor y vuelve al juego.'),
  nombre: a('Nombre del nivel', 'Escribe aquí cómo se llama tu nivel. El punto rojo dice que hay cambios sin guardar.'),
  niveles: a('Niveles', 'La lista de los niveles del juego: abrir uno, crear otro, importar o exportar. El punto dice que este tiene cambios sin guardar.', 'O'),
  guardar: a('Guardar', 'Guarda el nivel tal como está. Hazlo cuando quieras: puedes seguir después.', 'Ctrl + S'),
  deshacer: a('Deshacer', 'Vuelve un paso atrás. Prueba sin miedo: casi todo se puede deshacer.', 'Ctrl + Z'),
  rehacer: a('Rehacer', 'Repite lo que acabas de deshacer.', 'Ctrl + Y'),
  seleccionar: a('Seleccionar', 'Con un clic eliges un objeto o una pista, y a la derecha sale lo que puedes cambiar. Arrastra lo elegido para moverlo, o un hueco para mover el mapa.', 'S'),
  zona: a('Selección múltiple', 'Arrastra un rectángulo y eliges de golpe todo lo que hay dentro, para moverlo, copiarlo o borrarlo.', 'Z'),
  borrar: a('Borrar', 'Haz clic o arrastra para borrar. Quita primero el objeto y luego la pista. El botón derecho del ratón también borra, sin elegir esto.', 'E'),
  ayuda: a('Ayuda', 'Pone y quita este modo, en el que cada cosa te cuenta para qué sirve.', '?'),
  probar: a('Probar', 'Juega tu nivel ahora mismo, sin guardarlo. Al volver, todo sigue donde lo dejaste.', 'F5'),

  // Lo que quedó sin guardar
  oferta: a('Quedó algo sin guardar', 'La última vez se cerró el editor con cambios a medias. Se han conservado por si los quieres.'),
  recuperar: a('Recuperar', 'Trae esos cambios al editor. Después falta guardarlos.'),
  descartar: a('Descartar', 'Tira esos cambios para siempre. Pregunta antes.'),
  ahoraNo: a('Ahora no', 'Quita este mensaje. Los cambios te esperan para otra vez.'),

  // Piezas
  piezas: a('Las piezas', 'Con esto se construye. Elige una y haz clic en el tablero, o arrástrala hasta su sitio.'),
  pestanaPistas: a('Pistas', 'El camino: rectas, curvas y cruces. También los límites, que deciden por dónde se puede pasar.'),
  pestanaObjetos: a('Objetos', 'Lo que se encuentra por el camino. Sobre crema, los premios; sobre rosa, lo que estorba.'),
  pestanaEspeciales: a('Especiales', 'El inicio, los túneles, los puentes, las rampas y los sitios donde es mejor no caer.'),
  trazo: a('Trazo libre', 'La forma más rápida de hacer un camino: arrastra por el tablero y las curvas y los cruces salen solos.', 'T'),

  // Zonas
  zonas: a(Z.Varios, `${Z.que} Cada color del tablero es ${Z.un}, y al entrar se cierra la puerta detrás.`),
  zonaNumero: a(`${Z.Uno} de las pistas nuevas`, `Las pistas que pongas irán a ${Z.el} de este número. Puedes escribir otro.`),
  zonaAnterior: a(`${Z.Uno} anterior`, `Pasa ${Z.al} del número de antes.`),
  zonaSiguiente: a(`${Z.Uno} siguiente`, `Pasa ${Z.al} del número que sigue.`),
  nueva: a('Nueva', `Empieza ${Z.otro}: lo próximo que pongas será de otro color.`, 'N'),
  bloque: a('Elegir', `Con un clic en una pista eliges su ${Z.uno} enter${Z.o}. Luego puedes moverla o unirla a otra.`, 'B'),
  pintar: a('Pintar', `Un pincel: las pistas que toques pasan ${Z.al} que tengas elegid${Z.o}. Con Mayús rellena un trozo, y con Ctrl toma el color de una pista.`, 'P'),
  colores: a('Colores', `Pinta cada ${Z.uno} de un color para distinguirlas. Quitándolos, el nivel se ve amarillo, como en el juego.`, 'C'),

  // Alrededor del tablero
  tablero: a('El tablero', 'Aquí se dibuja el nivel. Pulsa una casilla y te digo qué hay en ella.'),
  reglas: a('Letras y números', 'Dan nombre a cada casilla, como en el ajedrez: G20 es la columna G, fila 20. Se resalta dónde está el ratón y lo que tengas elegido.'),
  anadir: a('Agrandar el nivel', 'Añade una fila o una columna vacía por este lado.'),
  quitar: a('Recortar el nivel', 'Quita la fila o la columna de este borde, con lo que tenga dentro. Si te pasas, Ctrl + Z la devuelve.'),
  desplazar: a('Barra para moverse', 'Arrástrala para ver otra parte del nivel. También sirven la rueda del ratón y las flechas.'),
  alejar: a('Alejar', 'Se ve más nivel, más pequeño. También con Ctrl y la rueda.', '−'),
  acercar: a('Acercar', 'Se ve más grande. También con Ctrl y la rueda.', '+'),
  zoom: a('Tamaño', 'Dice a qué tamaño se ve el tablero. Al pulsarlo salen otros para elegir.'),
  tamanoFijo: a('Un tamaño', 'Pone el tablero a ese tamaño. Al 100 % también se vuelve con la tecla 1.'),
  verEntero: a('Ver entero', 'Encaja todo el nivel en la pantalla.', '0'),

  // El nivel, a la derecha
  panel: a('El panel', 'Aquí salen los datos de lo que elijas. Sin nada elegido, los del nivel entero.'),
  cuentas: a('Cuánto hay', `Las pistas, ${Z.los}, los objetos y los secretos que lleva el nivel.`),
  ancho: a('Ancho', 'Cuántas columnas tiene el nivel. Al cambiarlo, crece o se recorta por la derecha.'),
  alto: a('Alto', 'Cuántas filas tiene el nivel. Al cambiarlo, crece o se recorta por abajo.'),
  duplicar: a('Duplicar', 'Guarda una copia en Mis niveles. Tú sigues en este.'),
  exportar: a('Exportar', 'Te llevas el nivel en un archivo, para guardarlo o pasárselo a alguien. Se abre con Importar, en Mis niveles.'),
  copiarAlJuego: a('Copiar al juego', 'Guarda una copia entre los niveles del juego. El tuyo se queda como está.'),
  nivelesDelJuego: a('Niveles del juego', 'Pasa al editor de desarrollo, el de los niveles que trae el juego.'),
  guardarComo: a('Guardar como', 'Guarda el nivel con otro nombre. El de antes se queda como estaba.', 'Ctrl + Mayús + S'),
  copiarAMisNiveles: a('Copiar a Mis niveles', 'Pone una copia en Mis niveles, los que viven en este navegador.'),
  irAMisNiveles: a('Ir a Mis niveles', 'Sale de aquí y abre la lista de los niveles propios.'),
  desarrollo: a('Nivel de desarrollo', 'Para bancos de pruebas: no se avisa si no se puede completar, y no se publica en el juego.'),

  // Lo elegido, a la derecha
  volverNivel: a('‹ Nivel', 'Suelta lo que tienes elegido y vuelve a los datos del nivel.', 'Esc'),
  cambiarZona: a(`Cambiar de ${Z.uno}`, `Escribe otro número y lo elegido pasa a ${Z.el} de ese número. Con ${Z.un} enter${Z.o}, si el número ya existe, se unen.`),
  unirZona: a(`Unir con ${Z.el} vecin${Z.o}`, `Junta l${Z.o === 'a' ? 'as' : 'os'} dos en un${Z.o === 'a' ? 'a' : ''} sol${Z.o}: se descubrirán a la vez y sin puerta en medio.`),
  limites: a('Tu pista, en grande', 'Los botones de cada lado cambian ese lado: abrirlo, cerrarlo o ponerle un límite.'),
  abrirLado: a('Abrir este lado', 'Hace un brazo por aquí, para que se pueda pasar.'),
  cerrarLado: a('Cerrar este lado', 'Quita el brazo de este lado: queda una pared.'),
  soloEntrarLado: a('Solo entrar', 'Por este lado el carro entra, pero ya no puede salir. Otro clic lo quita.'),
  compuertaLado: a('Compuerta', 'Cierra este lado mientras dura la pelea con el jefe. Otro clic la quita.'),
  pistaSecreta: a('Pista secreta', 'Quien entre en ella habrá encontrado un secreto. Al acabar el nivel se dice cuántos encontró.', 'Q'),
  objetoSecreto: a('Objeto secreto', 'Quien lo recoja habrá encontrado un secreto. Solo pueden serlo los premios.', 'Q'),
  textoCartel: a('Qué dice el cartel', 'Lo leerá quien pase por aquí. Cuanto más corto, mejor. Lo que pongas [entre corchetes] se verá como una tecla.'),
  objetoDePista: a('Lo que lleva encima', 'El objeto que hay en esta pista, si hay alguno.'),
  elegirObjeto: a('Elegirlo', 'Pasa a los datos del objeto que hay en esta pista.'),
  verPista: a('Ver su pista', 'Pasa a los datos de la pista que hay debajo.'),
  inicioNivel: a('Inicio del nivel', 'El carro empezará en esta pista. Solo hay un inicio: si estaba en otra, se muda aquí.'),
  probarAqui: a('Probar desde aquí', 'Juega el nivel empezando en esta pista. Ideal para probar solo un trozo.', 'Mayús + F5'),
  elegirSuZona: a(`Elegir su ${Z.uno}`, `Elige todas las pistas de su ${Z.uno} de una vez. También con un doble clic en la pista.`),
  borrarElegido: a('Borrar', 'Borra lo que tienes elegido. Con Ctrl + Z vuelve.', 'Supr'),

  // Cómo va el nivel
  estado: a('Cómo va tu nivel', 'Dice si ya se puede completar o qué le falta. Si hay algo que contar, al pulsarla se abre la lista.', 'V'),
  aviso: a('Un aviso', 'Algo que quizá quieras mirar. Al pulsarlo vas a su casilla. Solo es un consejo: nunca te impide jugar ni guardar.'),

  // Barra de abajo
  casilla: a('Dónde estás', 'El nombre de la casilla que tienes bajo el ratón, y lo que hay en ella.'),
  mensaje: a('Qué puedes hacer', 'Una pista de lo que hará el ratón ahora mismo, según lo que tengas elegido.'),
  guardado: a('Si está a salvo', 'Dice si el nivel está guardado. Si no, el navegador conserva un borrador por si cierras sin querer.'),
  irA: a('Ir a una casilla', 'Escribe su nombre, por ejemplo G20, y el tablero te lleva hasta ella.', 'G'),

  // Tutorial
  tutor: a('El tutorial', 'Te va diciendo lo siguiente que toca. Avanza solo, según lo haces.'),
  saltarTutorial: a('Saltar el tutorial', 'Lo deja y abre un nivel nuevo. Puedes repetirlo cuando quieras desde esta ayuda.'),
} as const satisfies Readonly<Record<string, Ayuda>>;

export type Mando = keyof typeof MANDOS;

/** El mismo mando para otra cosa: cambia cómo se llama. */
export const llamado = (cual: Mando, nombre: string): Ayuda => ({ ...MANDOS[cual], nombre });

// ---------- Objetos ----------

const TUNEL_LLAVE = 'Está cerrado hasta que se usa una llave delante de una de sus bocas. La llave se gasta y el túnel queda abierto.';
const TUNEL_EUREKA = '¡La meta! Todo nivel acaba en uno. Se abre usando una llave delante de su boca, y al entrar se completa el nivel.';

export const OBJETOS: Readonly<Record<ItemNivel, string>> = {
  moneda: 'Da un poco de dinero. En fila, enseñan el camino.',
  diamante: 'Vale por diez monedas: un buen premio para un rincón difícil.',
  salto: 'Va a la bolsa. Al usarlo, el carro pasa por encima de lo que tenga delante; desde una rampa, llega mucho más lejos.',
  escudo: 'Va a la bolsa. Se gasta al encenderlo: aguanta un golpe entero o dura 20 segundos. De una caída no salva.',
  sierra: 'Va a la bolsa. Durante un instante corta un obstáculo, rompe un puente o hiere al jefe.',
  tnt: 'Va a la bolsa. Se deja en el suelo y estalla al rato: hiere al jefe, y también a quien no se aparte.',
  llanta: 'Arregla un pinchazo y devuelve velocidad al carro. Si no le falta ninguna, se queda en la pista.',
  reparacion: 'Devuelve dos unidades de energía en cuanto se toca. Si el carro está entero, se queda en la pista.',
  llaveN: 'Abre un túnel, sea de llave o EUREKA, y se gasta. Pon tantas como túneles haya que abrir.',
  llaveFantasma: 'Se recoge y se guarda en la bolsa. ¿Qué abre? Eso, de momento, es un misterio.',
  permiso: 'Un papel del taller. Deja volver a entrar en un nivel ya completado, que está como se dejó.',
  pieza: 'La pide uno de los coches de la tienda. Solo vale en el nivel que tiene la suya, y se guarda al encontrarla.',
  bomba: 'Estalla al tocarla y quita energía. Se esquiva saltando o se quita con la sierra.',
  muro: 'Chocar con él lo rompe, pero quita energía. Se pasa sin daño con un salto o con la sierra.',
  muroGrande: 'Como el muro, pero duele el doble.',
  clavos: `Pinchan una llanta, y con cada una de menos el carro va más lento. Vuelven a salir cada vez que se entra en su ${Z.uno}.`,
  peaje: `Cobra por pasar, y otra vez al volver a su ${Z.uno}. Si no alcanza el dinero, se lleva lo que haya.`,
  robaObjetos: 'Se lleva todo lo ganado en este nivel, menos la llave normal y las llantas. Mejor dar un rodeo.',
  jefe1: `Aquí duerme el jefe, y su ${Z.uno} es la arena de la pelea. Deja cerca alguna TNT o una sierra: solo así se le vence.`,
  cartel: 'Al pasar por su casilla, el mecánico dice lo que escribas a la derecha. No para el carro ni se gasta.',
  tunel: TUNEL_LLAVE,
  tunelMeta: TUNEL_EUREKA,
  pasarNivel: TUNEL_EUREKA,
  tunelSalida: 'La otra boca de un túnel.',
};

// ---------- Límites, inicio y pistas ----------

export const LIMITES: Readonly<Record<'flechas' | 'compuertas', string>> = {
  flechas: 'Por ese lado se entra, pero no se sale. Haz clic cerca del brazo de una pista para ponerlo, y otra vez para quitarlo.',
  compuertas: 'Se cierra mientras dura la pelea con el jefe y se abre al vencerlo. Haz clic cerca del brazo de una pista para ponerla o quitarla.',
};
/** Se añade a lo que se dice de cualquier túnel. */
const VERTICAL = ' Este va de arriba abajo.';
const INICIO = 'De aquí sale el carro. Se pone solo en la primera pista, y puedes llevarlo a otra.';

const SENTIDO: Readonly<Record<Lado, string>> = { N: 'hacia arriba', S: 'hacia abajo', E: 'hacia la derecha', O: 'hacia la izquierda' };

/** Cómo se llama una forma de camino, y para qué sirve. */
function camino(brazos: readonly Lado[]): Ayuda {
  const seguida = brazos.length === 2 && (brazos.join('') === 'NS' || brazos.join('') === 'EO');
  if (brazos.length === 4) return a('Cruce', 'Se puede ir en las cuatro direcciones. Un buen sitio para perderse.');
  if (brazos.length === 3) return a('Cruce en T', 'Tres caminos que se juntan: hay que elegir.');
  if (seguida) return a('Recta', 'Camino seguido, de un lado al otro.');
  if (brazos.length === 2) return a('Curva', 'El camino gira.');
  if (brazos.length === 1) return a('Final del camino', 'Solo tiene un lado abierto: por donde se entra, se sale.');
  return a('Pista cerrada', 'No tiene ningún lado abierto: aquí no se entra rodando.');
}

const ayudaTunel = (nombre: string, texto: string, brazos: readonly Lado[]): Ayuda => (ejeTunel({ brazos }) === 'V' ? a(`${nombre} vertical`, texto + VERTICAL) : a(nombre, texto));

function ayudaForma({ tipo, brazos, rampa }: Pick<FormaPista, 'tipo' | 'brazos' | 'rampa'>): Ayuda {
  switch (tipo) {
    case 'pista': return camino(brazos);
    case 'rampa': return a('Rampa', `Lanza el carro${rampa ? ` ${SENTIDO[rampa]}` : ''}. Si se usa un salto en ella, vuela por encima de la casilla siguiente: perfecta delante de un abismo.`);
    case 'puente': return a('Puente', 'Dos caminos que se cruzan sin tocarse: uno pasa por arriba y el otro por debajo. Con la sierra, el de arriba se rompe.');
    case 'tunel': return ayudaTunel('Túnel con llave', TUNEL_LLAVE, brazos);
    case 'abismo': return a('Abismo', 'Caer en él cuesta una vida, y el escudo no salva. Hay que volar por encima.');
    case 'agua': return a('Agua', 'El carro se hunde y pierde una vida. Hay que volar por encima.');
  }
}

/** Lo que se dice de una pieza de la paleta, con el nombre que tiene en ella. */
export function ayudaPieza(nombre: string, sello: Sello): Ayuda {
  switch (sello.clase) {
    case 'objeto': return a(nombre, OBJETOS[sello.item]);
    case 'limite': return a(nombre, LIMITES[sello.cual]);
    case 'inicio': return a(nombre, INICIO, 'I');
    case 'recorte': return a(nombre, 'Lo último que copiaste.', 'Ctrl + V');
    case 'pieza': {
      const [primera] = sello.partes;
      const { forma, item } = primera!;
      return a(nombre, item ? OBJETOS[item] + (ejeTunel(forma) === 'V' ? VERTICAL : '') : ayudaForma(forma).texto);
    }
  }
}

/** Lo que hay en una casilla. `tunel`: las pistas del túnel al que pertenece, si es de uno. */
export function ayudaCasilla(casilla: { readonly x: number; readonly y: number }, p: PistaNivel | undefined, { tunel = [], esInicio = false }: { readonly tunel?: readonly PistaNivel[]; readonly esInicio?: boolean } = {}): AyudaCasilla {
  const inicio = esInicio ? [a('Inicio', INICIO)] : [];
  if (!p) return { ...a('Casilla vacía', 'Aquí no hay camino. Traza uno o pon una pieza.'), donde: textoCasilla(casilla), ademas: inicio };
  const eureka = [p, ...tunel].some((t) => t.item === 'tunelMeta' || t.item === 'pasarNivel');
  const forma = p.tipo === 'tunel' && eureka ? ayudaTunel('Túnel EUREKA', TUNEL_EUREKA, p.brazos) : ayudaForma(p);
  const objeto = p.item && p.item !== 'abismo' && !esDeTunel(p.item) ? a(nombreItem(p.item), OBJETOS[p.item]) : null;
  const lados = (cuales: readonly Lado[]): string => cuales.map((l) => NOMBRE_LADO[l]).join(' y ');
  const dice = p.texto ? [a('Aquí pone', `«${p.texto}»`)] : [];
  return {
    ...(objeto ?? forma),
    donde: `${textoCasilla(casilla)} · ${Z.uno} ${p.bloque}`,
    ademas: [
      ...dice,
      ...(objeto ? [forma] : []),
      ...inicio,
      ...(p.flechas.length ? [a(`Solo entrar: ${lados(p.flechas)}`, 'Por ahí se entra, pero no se sale.')] : []),
      ...(p.compuertas?.length ? [a(`Compuerta: ${lados(p.compuertas)}`, 'Se cierra mientras dura la pelea con el jefe.')] : []),
      ...(p.secreto ? [a('Pista secreta', 'Entrar en ella es encontrar un secreto.')] : []),
      ...(p.itemSecreto ? [a('Objeto secreto', 'Recogerlo es encontrar un secreto.')] : []),
    ],
  };
}
