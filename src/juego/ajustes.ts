// Valores de la vista que no afectan a las reglas.

/** Trozo de nivel que ven todos los jugadores, en casillas (5.10). Es la ventana con la que el autor lo dio por bueno. */
export const VISTA = { ancho: 5.5, alto: 5 } as const;
/** Ancho del marco, en px de la página a escala 1, a partir del cual los marcadores van en él. Es lo que ocupan sus columnas en `interfaz.css`. */
export const MARCO_PARA_MARCADORES = 220;
/** Ancho del área de juego con el que la interfaz se ve a su tamaño: la ventana del autor. `min`: por debajo no se leería. */
export const INTERFAZ = { ancho: 979, min: 0.62, max: 1.15 } as const;
/** Tamaño de todo lo que va encima del juego, según el ancho del área de juego en px de la página (5.19). */
export const escalaInterfaz = (ancho: number): number => Math.min(INTERFAZ.max, Math.max(INTERFAZ.min, ancho / INTERFAZ.ancho));
/** Ya no puede encoger más: los marcadores se quedan en icono y número. */
export const esCompacta = (ancho: number): boolean => ancho / INTERFAZ.ancho < INTERFAZ.min;

/** Con el dedo y el teléfono de pie, lo que se deja sobre el juego para los marcadores, en px de la página. */
export const FRANJA_DE_PIE = 52;

/** Césped alrededor del nivel, en casillas. */
export const MARGEN_CESPED = 12;

/** Giro del carro al cambiar de dirección, solo visual, en rad/s. */
export const GIRO_CARRO = 25;
/** Cuánto crece el carro en lo más alto de un vuelo de 750 ms. Los más cortos crecen en proporción. */
export const VUELO_ESCALA = 0.6;
export const VUELO_REFERENCIA_PASOS = 45;
/** Cruzando un puente por encima: lo que sube, respecto a lo más alto de un salto, y dónde sube, en px desde el centro del puente. */
export const SOBRE_PUENTE = { alza: 0.17, desde: 37, hasta: 27 } as const;
/** Desplazamiento de la sombra en lo más alto, en px de mundo. */
export const VUELO_SOMBRA = 14;
/** Borde que separa cualquier item del pasillo, en px de mundo (9.2). */
export const CONTORNO_ITEM = { color: '#1a1208', grosor: 1.5 } as const;
/** Items de un bloque que no es el activo: más oscuros, pero sin perderse en el amarillo. */
export const ITEM_APAGADO = { opacidad: 0.8, tinte: 0xa8a8a8 } as const;
/**
 * Bola de energía del escudo, de `radio` px de mundo. `rueda`: lo que giran sus placas respecto a rodar de verdad, que marearía;
 * `reposo`: lo que giran con el carro parado, en rad/s. En los últimos `finMs` late `latidos` veces: `calma`
 * es lo despacio que empieza, respecto a ir siempre igual, y `prisa`, cuánto se acelera. `cierraMs`: lo que tarda en deshacerse al vencerse.
 */
export const ESCUDO = { finMs: 5000, latidos: 10, calma: 0.4, prisa: 2.4, color: 0x3fc8ff, radio: 19, rueda: 0.45, reposo: 0.5, abreMs: 260, cierraMs: 320, reflejoMs: 2100, placas: 14 } as const;
/** Vaivén de la sierra activa: fracción de su distancia al carro y rad por paso. */
export const SIERRA = { vaiven: 0.12, ritmo: 1.9, avisoPasos: 30 } as const;
export const DESCUBRIR_MS = 200;

// Señales del camino (5.9).
/**
 * «Start» en el suelo. `tamano`: el del aro, en casillas; el pasillo mide 0,4. `desgaste`: parte de la pintura del aro que
 * falta. La palabra va sin desgaste: `ampliacion` respecto al dibujo original y `cuerpo`, px del dibujo que engorda.
 */
export const INICIO = {
  tamano: 0.35, opacidad: 0.5, desgaste: 0.2,
  palabra: { color: '#5a0000', opacidad: 0.92, ampliacion: 1.14, cuerpo: 0.75 },
} as const;
/**
 * Valores que el autor aún está decidiendo jugando. Solo los cambia el panel de `F4`; en el juego publicado son fijos.
 * Medidas en px de mundo; el carro mide 20.
 */
export const EN_PRUEBA = {
  /** Largo del degradado donde el camino acaba en un bloque sin descubrir. */
  degradado: 10,
  /** Opacidad del humo al atravesar ese borde, de 0 a 1. */
  humo: 0.45,
  /** Ancho del tope. Su grosor va en proporción. */
  topeTamano: 16,
  /** Opacidad del tope al empujar de frente, de 0 a 1. */
  topeFuerza: 0.7,
};
/**
 * Límite que frena al carro, realzado con su propio color en el trozo que toca. `deslizando`: parte de su fuerza al
 * deslizarse por él. Se desvanece hacia el otro lado del límite (`fuera`) y hacia el carro (`dentro`): partes de su ancho.
 */
export const TOPE = { deslizando: 0.17, entradaMs: 80, salidaMs: 150, fuera: 0.19, dentro: 0.25 } as const;
/** Flechas del brazo que se está cruzando. `atenuacion`: cuánto se funden con el pasillo, de 0 a 1. */
export const FLECHA_CRUZADA = { atenuacion: 0.5, cambioMs: 120 } as const;
/**
 * Humo al atravesar el borde hacia un bloque sin descubrir. Aparece cuando al morro del carro le faltan `antes` px de
 * mundo para llegar. `vaiven`: lo que se mueve cada nube, en un ciclo de `cicloMs`.
 */
export const NIEBLA = {
  antes: 14, entradaMs: 110, salidaMs: 260, disiparMs: 450,
  color: 0xdfe9ee, vaiven: 4, cicloMs: 5200,
} as const;
/** Con el carro en una rampa, sus galones avanzan un puesto cada `cicloMs`; `brilloMs`: lo que tardan en encenderse. */
export const RAMPA_VIVA = { cicloMs: 320, brilloMs: 120 } as const;

// Choques (5.9). El aturdimiento y el rebote son reglas: están en `constantes.ts` del núcleo.
/** El obstáculo se ve entero durante `verMs` y después se deshace. */
export const OBSTACULO = { verMs: 160, caerMs: 520, explosionMs: 520, romperMs: 450, humoMs: 1300 } as const;
/** Sacudida de la cámara. `golpe`: desplazamiento máximo, en casillas; `fuerte` y `muerte` lo multiplican, con más de 1 de daño y al estallar el carro. */
export const SACUDIDA = { ms: 260, golpe: 0.035, fuerte: 1.6, muerte: 2.6 } as const;
/** El carro parpadea en blanco y se tambalea. `tambaleo` en radianes. */
export const DESTELLO = { ms: 320, parpadeoMs: 80, tambaleo: 0.3 } as const;

// Lo que queda tras el golpe (T5.7).
/** Las púas usadas se recogen y, al rearmarse su zona, salen otra vez, primero las cercanas: `porCasilla` ms más por cada una. También la cadena del peaje. */
export const PUAS = { pinchanMs: 230, entra: 260, sale: 240, porCasilla: 45, esperaMax: 260, tamanos: 8 } as const;

// Combate (T5.3). Las cajas, los tiempos y los daños son reglas: están en `constantes.ts` del núcleo. Medidas en px de mundo.
/**
 * Sombra donde va a estallar algo: su opacidad al principio y al final, y cuántas veces mayor es la que se cierra sobre ella.
 * `brasa`: lo encendido que está su centro al empezar, de 0 a 1. La TNT la ha puesto uno mismo y es más discreta. El proyectil del mortero se ve caer en los últimos `caidaMs`.
 */
export const SOMBRA = { tnt: { desde: 0.12, hasta: 0.55, ancha: 1.4, brasa: 0 }, mortero: { desde: 0.42, hasta: 0.88, ancha: 2.3, brasa: 0.24 }, color: 0x0b0705, caidaMs: 330, alturaPx: 170 } as const;
/** Opacidad de un disparo que ya ha dado. */
export const DISPARO_GASTADO = 0.35;
/** Compuertas. Las luces dicen si está abierta, cerrada o vencida, cuando ya no se cerrará más. */
export const COMPUERTA_VISTA = {
  cierraMs: 260, abreMs: 520, hoja: 0x4b555c, raya: 0xff9a1f, canto: 0x12100d, poste: 0x39434a,
  luz: { abierta: 0xffc93a, cerrada: 0xff2a18, vencida: 0x4dff86 },
} as const;
/** Parpadeo de quien no puede recibir daño, carro o jefe: opacidad de la mitad apagada y lo que dura cada mitad. */
export const PARPADEO = { opacidad: 0.22, ms: 85 } as const;
/** El jefe en su última fase va quemado: cada cuántos pasos deja una nube de humo y cuántos dura. */
export const QUEMADO = { cada: 9, dura: 62 } as const;
/** Giro del jefe, solo visual, en rad/s. Pesa más que el carro, y le da tiempo a dar media vuelta en `MEDIA_VUELTA_JEFE_MS`. */
export const GIRO_JEFE = 11;
/** Brillo en el cañón antes de disparar. */
export const AVISO_ATAQUE = { ms: 420, radio: 9 } as const;
/** Dormido, se ve apagado. Despierto, su color se calienta en cada fase. */
export const COLOR_JEFE = { dormido: 0x8f979c, fases: [0xffffff, 0xffcfa6, 0xff9c86] } as const;
/** Círculo del borde que dice dónde está, en px de la página. `flecha`: lo que sobresale. */
export const GUIA_JEFE = { radio: 24, flecha: 17 } as const;
/** Tiembla con estallidos pequeños, vuela a los `estallaMs` y entonces aparece su llave. */
export const DERROTA = { estallidos: 4, estallaMs: 720, llaveMs: 420 } as const;
/** Radio de los estallidos, en casillas. */
export const ESTALLIDO = { tnt: 0.34, mortero: 0.27, derrota: 0.75 } as const;
/** Lo que tarda en borrarse la mancha que deja una explosión. */
export const MANCHA_MS = 2200;
/** Un disparo se ve entero hasta esta distancia de lo descubierto, en casillas, y desaparece en `fundido` más. */
export const A_LA_VISTA = { hasta: 1, fundido: 0.5, cercaDelCarro: 0.2 } as const;

/**
 * Muerte, en ms desde que ocurre; dura `MUERTE_MS`, que es una regla y está en el núcleo. Al caer, gira `vueltas` y
 * encoge durante `caidaMs`; sin energía, estalla en `estallaMs`, y la vista se acerca `acerca` veces al coche averiado. El círculo se cierra desde
 * `cierraDesde`, se detiene con `foco` casillas de radio entre `focoDesde` y `focoHasta`, y acaba de cerrarse al final. En el inicio se abre en
 * `abreMs`.
 */
export const MUERTE = {
  caidaMs: 1050, vueltas: 2.5, estallaMs: 130, acerca: 4.4, acercaDesde: 420, acercaHasta: 1250,
  oscureceDesde: 100, oscureceHasta: 700, oscuridad: 0.62,
  cierraDesde: 850, focoDesde: 1400, focoHasta: 1950, foco: 0.55, abreMs: 480,
} as const;

// Lo que se consigue (5.9).
/** El item sube, espera sobre el carro y vuela a su casilla. `separacion` entre el carro y el texto, en casillas. */
export const AVISO = { subeMs: 200, vuelaMs: 380, boteMs: 180, separacion: 0.13 } as const;
/** Lo que espera y su tamaño respecto al de la pista. Las monedas, que son muchas, estorban menos. */
export const AVISO_DE = {
  moneda: { esperaMs: 700, ampliacion: 1 },
  normal: { esperaMs: 900, ampliacion: 1.3 },
  especial: { esperaMs: 1000, ampliacion: 1.6 },
} as const;
/** Lo que se detiene el juego con una llave, un diamante o la primera llave fantasma. */
export const MOMENTO_MS = 350;
/** Aviso de un secreto (5.11). */
export const HALLAZGO = { ms: 3000 } as const;

/** Área de juego dentro de la ventana. Todo en px reales de la pantalla. */
export interface AreaJuego {
  /** Tamaño de una casilla. */
  readonly lado: number;
  readonly ancho: number;
  readonly alto: number;
  /** Esquina superior izquierda. */
  readonly x: number;
  readonly y: number;
}

/**
 * La mayor área de `VISTA` casillas que cabe en una ventana de `ancho` × `alto`, centrada. La casilla mide px enteros,
 * para que las pistas encajen sin líneas entre ellas, y pares, para que media casilla también los mida. `arriba`: con un teléfono de
 * pie va a esa altura, y lo que sobra queda debajo, para los pulgares.
 */
export function areaDeJuego(ancho: number, alto: number, arriba?: number): AreaJuego {
  const lado = 2 * Math.max(1, Math.floor(Math.min(ancho / VISTA.ancho, alto / VISTA.alto) / 2));
  const [w, h] = [VISTA.ancho * lado, VISTA.alto * lado];
  const sobra = Math.max(0, alto - h);
  return { lado, ancho: w, alto: h, x: Math.max(0, Math.floor((ancho - w) / 2)), y: Math.floor(Math.min(sobra / 2, arriba ?? Infinity)) };
}

// Mapa del mundo (T6.1).
/**
 * `alto`: px del mapa que se ven a lo alto; a lo ancho, 1,1 veces más (5.10). Desde n1 se ven los tres niveles. `camaraMs`: lo
 * que tarda la cámara en alcanzar al carro. Un camino nuevo se abre `abreTrasMs` después de verse el mapa.
 */
export const MUNDO_VISTA = { alto: 910, paneo: 900, giro: 14, camaraMs: 130, abreTrasMs: 350, barreraMs: 700, estelaMs: 1500 } as const;
/** Paso entre la portada, el mapa y un nivel. */
export const TRANSICION = { cierraMs: 420, abreMs: 480, cartelMs: 380, cartelSaleMs: 220 } as const;
/** Nivel que se juega solo detrás de la portada: dónde se ve su carro, y cómo pasa de una vuelta a la siguiente. */
export const PORTADA = { encuadre: { x: 0.27, y: 0.68, casillas: 6 }, fundidoMs: 800, esperaMs: 400 } as const;
/** Lo que se ve el aviso de que no se puede guardar. */
export const AVISO_GUARDADO_MS = 7000;
/** Mensaje sobre el carro (5.17). `sube` y `separacion`, en casillas. `noCabeCadaMs`: lo que tarda en repetirse el de que algo no cabe. */
export const MENSAJE = { ms: 1500, entraMs: 130, saleMs: 550, sube: 0.32, separacion: 0.16, noCabeCadaMs: 5000 } as const;
/** Lo que tarda una casilla en volver a parpadear porque no cabe otro: dura 1,2 s, y cruzar varias veces seguidas no la enciende sin parar. */
export const REBOSA_CADA_MS = 2500;
/**
 * Viaje por el túnel de meta (5.20), en px de mundo y ms. El nivel se levanta en `alzaMs`, el carro entra en `entraMs`, recorre
 * `largo` en `tunelMs` y todo queda blanco `luzMs`; ese blanco tarda `cegadorMs` en llenarse y `saleMs` en irse. Los `campo` son lo
 * que se ve de alto, en grados: dentro, lo bastante para que siempre asome el capó. `cuesta`: inclinación del suelo a cada distancia de
 * la boca, y entre una y otra cambia con suavidad. Lo que se siente es el cambio, no la pendiente: por eso son dos caídas con un respiro,
 * y no una recta. `letras`: la `primera` cuelga a esa distancia, y cada una se enciende `antes` de pasar bajo ella.
 */
export const VIAJE = {
  fundeMs: 160, alzaMs: 1250, entraMs: 700, tunelMs: 4000, cegadorMs: 380, luzMs: 180, saleMs: 650,
  cuesta: [[0, 0], [520, -0.5], [900, -0.16], [1640, -0.68], [2180, 0], [2500, 0.2]],
  largo: 2500, alto: 46, ojoZ: 14, campoDentro: 76, campoTurbo: 94, lamparas: 85, letras: { cuantas: 6, primera: 400, cada: 310, antes: 220 },
} as const;
/** Final del nivel (5.18). Lo encontrado empieza a salir cuando el carro ya ha cruzado el rótulo. */
export const FINAL = { empiezaMs: 1150, cadaMs: 190, pausaMs: 220, cuentaMs: 850, ticMs: 55, confeti: 46 } as const;
/**
 * El ladrón (T5.7), en casillas y ms. `acecha`: a esa distancia despierta. Al robar, el juego se detiene `momentoMs` mientras se
 * abalanza en `saltaMs` y se traga el botín: cada pieza sale de su marcador desde `botinMs`, una cada `cadaMs` y todas antes de
 * `botinMaxMs`, y tarda `vuelaMs`. A los `huyeMs` sale corriendo. Sin nada que robar, el momento es más corto y a los `vacioMs` se hunde.
 */
/**
 * Talla del ladrón respecto a su dibujo. Con el manto agitado, que es como más ocupa, cabe en el pasillo hasta cuando crece `acecha` con el
 * carro cerca; al robar se hincha hasta `robando`. `centro`: el del dibujo respecto al de su imagen, en px de mundo.
 */
export const LADRON = { ancho: 0.46, alto: 0.55, acecha: 0.06, robando: 0.8, centro: { x: 3.25, y: -1.4 } } as const;
export const ROBO = {
  acecha: 1.55, despiertaMs: 170, saltaMs: 150, momentoMs: 640, momentoVacioMs: 420,
  botinMs: 170, cadaMs: 60, botinMaxMs: 400, vuelaMs: 430, huyeMs: 1420, huidaMs: 420, vacioMs: 980, hundeMs: 520,
} as const;
/** Caer al agua (T5.7), en ms desde la muerte: cae, flota y se hunde. El círculo de `MUERTE` se cierra a la vez que en el abismo. */
export const AGUA = { caeMs: 210, flotaMs: 760, hundeMs: 1500 } as const;
/**
 * Carteles (T6.7). El texto baja en `entraMs` y se queda mientras el carro siga en su casilla y, como poco, lo que se tarda en leerlo
 * sin prisa: `baseMs` y `porLetraMs` más por cada letra. `ancho`: lo que ocupa como mucho, en partes del área de juego; `margen`, en `rem`.
 */
export const CARTEL = { entraMs: 320, saleMs: 260, baseMs: 1300, porLetraMs: 52, ancho: 0.7, margen: 0.75 } as const;
