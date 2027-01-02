// Catálogo de sonidos (plan, 5.12). Solo datos: cada sonido es una receta de capas que `sintetizador.ts` convierte en audio.
//
// Para cambiar uno, basta con tocar su receta y escucharla en http://localhost:5173/sonidos.html. Para añadir uno: su
// receta aquí y su evento en `eventos.ts`.

export interface Capa {
  /** `ruido`: áspero; con `tono` bajo, más grave y granulado. */
  readonly onda: 'square' | 'triangle' | 'sine' | 'sawtooth' | 'ruido';
  /** Hz, o de cuánto a cuánto se desliza. En el ruido, velocidad de lectura: 1 es ruido blanco. */
  readonly tono: number | readonly [number, number];
  /** De 0 a 1. */
  readonly vol: number;
  /** En ms, desde que empieza el sonido. */
  readonly desde?: number;
  /** En ms, con su caída incluida. */
  readonly dura: number;
  /** Ms hasta llegar a su volumen. */
  readonly ataque?: number;
  /** Parte de su duración que aguanta antes de empezar a caer, de 0 a 1. */
  readonly aguanta?: number;
  readonly vibrato?: { readonly hz: number; readonly cents: number };
  readonly filtro?: { readonly tipo: 'lowpass' | 'highpass' | 'bandpass'; readonly hz: number | readonly [number, number]; readonly q?: number };
}

export interface Receta {
  /** Qué es, para la página de prueba. */
  readonly que: string;
  readonly capas: readonly Capa[];
  /** Cuánto cambia de tono al azar cada vez, de 0 a 1: así cansan menos los que se repiten. */
  readonly varia?: number;
  /** Repetido antes de `ventanaMs`, sube un semitono cada vez, hasta `max`. */
  readonly cadena?: { readonly ventanaMs: number; readonly max: number };
  /** No vuelve a sonar antes de estos ms. */
  readonly cadaMs?: number;
}

/** Notas MIDI, una cada `cada` ms. La última puede durar más. */
function notas(midis: readonly number[], cada: number, dura: number, capa: Pick<Capa, 'onda' | 'vol' | 'vibrato' | 'aguanta'>, { desde = 0, ultima = dura } = {}): Capa[] {
  return midis.map((m, i) => ({
    ...capa, tono: 440 * 2 ** ((m - 69) / 12), desde: desde + i * cada, dura: i === midis.length - 1 ? ultima : dura,
  }));
}

/** Ruido grave que se apaga: la base de todo lo que estalla o se derrumba. */
const estruendo = (vol: number, dura: number, hz: number, desde = 0): Capa => ({
  onda: 'ruido', tono: [0.6, 0.12], vol, dura, desde, filtro: { tipo: 'lowpass', hz: [hz, 120] },
});

const RECETAS = {
  // ---------- Conseguir: sube y brilla ----------
  moneda: { que: 'Moneda. Seguidas, cada una más aguda', cadena: { ventanaMs: 1200, max: 12 }, capas: notas([83, 88], 65, 90, { onda: 'square', vol: 0.12 }, { ultima: 240 }) },
  diamante: {
    que: 'Diamante',
    capas: [...notas([84, 88, 91, 96, 100, 103], 60, 150, { onda: 'square', vol: 0.12 }, { ultima: 420 }), ...notas([72, 79], 180, 260, { onda: 'triangle', vol: 0.18 }, { ultima: 480 })],
  },
  item: { que: 'Item para la bolsa: salto, escudo, sierra, TNT o llanta', varia: 0.02, capas: notas([72, 76, 79, 84], 50, 90, { onda: 'square', vol: 0.13 }, { ultima: 190 }) },
  energia: {
    que: 'El carro recupera energía: redondo y cálido, sin nada de metal',
    capas: [...notas([60, 64, 67, 72], 95, 170, { onda: 'triangle', vol: 0.24 }, { ultima: 420 }), ...notas([84], 0, 260, { onda: 'sine', vol: 0.08 }, { desde: 300 })],
  },
  llave: {
    que: 'Llave',
    capas: [...notas([79, 83, 86, 91], 85, 130, { onda: 'square', vol: 0.13 }, { ultima: 420 }), ...notas([67, 74], 170, 240, { onda: 'triangle', vol: 0.2 }, { ultima: 420 })],
  },
  llaveFantasma: {
    que: 'Llave fantasma: como de otro mundo',
    capas: [
      ...notas([64, 71, 76, 79, 83], 105, 420, { onda: 'triangle', vol: 0.17, vibrato: { hz: 6, cents: 28 } }, { ultima: 760 }),
      { onda: 'ruido', tono: 1, vol: 0.05, desde: 0, dura: 900, ataque: 400, filtro: { tipo: 'bandpass', hz: [1200, 5200], q: 4 } },
    ],
  },
  secreto: {
    que: 'Secreto encontrado. Si coincide con un item, entra un poco después que él',
    capas: [
      ...notas([62, 67, 72, 77, 82, 87], 75, 150, { onda: 'square', vol: 0.11 }, { ultima: 200 }),
      ...notas([86, 91], 130, 200, { onda: 'square', vol: 0.12, vibrato: { hz: 7, cents: 20 } }, { desde: 520, ultima: 620 }),
      ...notas([74], 0, 700, { onda: 'triangle', vol: 0.18 }, { desde: 520 }),
    ],
  },

  // ---------- Chocar: grave, seco y áspero ----------
  bomba: { que: 'Bomba', varia: 0.05, capas: [estruendo(0.55, 620, 3200, 60), { onda: 'sine', tono: [150, 34], vol: 0.45, desde: 60, dura: 480 }, { onda: 'square', tono: [900, 1500], vol: 0.07, dura: 60 }] },
  muro: {
    que: 'Muro',
    varia: 0.05,
    capas: [{ onda: 'square', tono: [130, 55], vol: 0.22, dura: 120 }, estruendo(0.45, 170, 2400), estruendo(0.2, 120, 1800, 210), estruendo(0.14, 140, 1500, 330)],
  },
  muroGrande: {
    que: 'Muro grande',
    varia: 0.05,
    capas: [{ onda: 'square', tono: [95, 36], vol: 0.26, dura: 220 }, estruendo(0.55, 300, 1900), estruendo(0.28, 180, 1500, 250), estruendo(0.22, 180, 1300, 400), estruendo(0.14, 220, 1000, 560)],
  },
  clavos: {
    que: 'Clavos: pincha y se escapa el aire',
    capas: [
      { onda: 'square', tono: [1500, 260], vol: 0.18, dura: 70 },
      { onda: 'ruido', tono: 1, vol: 0.2, desde: 60, dura: 380, filtro: { tipo: 'highpass', hz: [5200, 2200] } },
    ],
  },
  puas: {
    que: 'Las púas recogidas salen otra vez al volver a su zona',
    varia: 0.05,
    capas: [
      { onda: 'ruido', tono: 1, vol: 0.13, dura: 90, desde: 40, filtro: { tipo: 'highpass', hz: [3000, 6500] } },
      { onda: 'square', tono: [620, 2100], vol: 0.07, dura: 75, desde: 60 },
      { onda: 'triangle', tono: [2600, 2450], vol: 0.09, dura: 190, desde: 120 },
    ],
  },
  cartel: {
    que: 'Un cartel: la tabla de madera cae y se queda colgando',
    varia: 0.06,
    cadaMs: 250,
    capas: [
      { onda: 'triangle', tono: [310, 190], vol: 0.16, dura: 75 },
      { onda: 'ruido', tono: 0.5, vol: 0.1, dura: 45, filtro: { tipo: 'bandpass', hz: 1300, q: 1.5 } },
      { onda: 'triangle', tono: [250, 165], vol: 0.08, desde: 120, dura: 70 },
    ],
  },
  tope: { que: 'Topar con una pared: apenas se nota', varia: 0.08, cadaMs: 300, capas: [{ onda: 'sine', tono: [130, 75], vol: 0.13, dura: 65 }] },

  // ---------- Perder ----------
  pocaEnergia: {
    que: 'Queda la última unidad de energía: dos notas redondas que se repiten mientras dure',
    cadaMs: 1400,
    // Senos, que no llevan armónicos, y entrando poco a poco: nada de filo ni de metal.
    capas: [
      { onda: 'sine', tono: 523, vol: 0.1, dura: 210, ataque: 25, aguanta: 0.2 },
      { onda: 'sine', tono: 392, vol: 0.1, desde: 170, dura: 290, ataque: 25, aguanta: 0.2 },
      { onda: 'sine', tono: 196, vol: 0.05, desde: 170, dura: 290, ataque: 30, aguanta: 0.2 },
    ],
  },
  peaje: {
    que: 'Peaje: la caja cobra',
    capas: [{ onda: 'ruido', tono: 1, vol: 0.12, dura: 40, filtro: { tipo: 'highpass', hz: 4000 } }, ...notas([76, 72, 64], 90, 110, { onda: 'square', vol: 0.12 }, { desde: 40, ultima: 220 })],
  },
  ladronAcecha: {
    que: 'El ladrón despierta al tenerte cerca: una risita por lo bajo',
    varia: 0.05,
    cadaMs: 1500,
    capas: [
      ...notas([52, 55, 51], 95, 85, { onda: 'sawtooth', vol: 0.15, vibrato: { hz: 26, cents: 70 } }, { ultima: 170 }),
      { onda: 'ruido', tono: 0.7, vol: 0.09, dura: 330, ataque: 150, filtro: { tipo: 'bandpass', hz: [500, 1500], q: 2 } },
    ],
  },
  ladron: {
    que: 'Ladrón: se abalanza, se lo traga todo y se va riendo',
    capas: [
      // El susto.
      { onda: 'sawtooth', tono: [170, 880], vol: 0.17, dura: 170 },
      { onda: 'square', tono: [110, 46], vol: 0.24, desde: 130, dura: 240 },
      estruendo(0.3, 260, 1700, 130),
      // Un trago por cada cosa, cada vez más hondo.
      ...notas([74, 70, 67, 63, 60, 56], 72, 80, { onda: 'sawtooth', vol: 0.12 }, { desde: 560, ultima: 130 }),
      // La risa, alejándose.
      ...notas([64, 60, 64, 60, 57], 98, 75, { onda: 'square', vol: 0.085, vibrato: { hz: 30, cents: 60 } }, { desde: 1130, ultima: 150 }),
      { onda: 'ruido', tono: 1, vol: 0.11, desde: 1450, dura: 400, ataque: 60, filtro: { tipo: 'bandpass', hz: [700, 3600], q: 1.2 } },
    ],
  },
  ladronNada: {
    que: 'Ladrón: no llevabas nada, y se queda con las ganas',
    capas: [
      { onda: 'sawtooth', tono: [170, 620], vol: 0.13, dura: 150 },
      { onda: 'square', tono: [120, 60], vol: 0.17, desde: 120, dura: 150 },
      { onda: 'triangle', tono: [330, 262], vol: 0.2, desde: 460, dura: 230, aguanta: 0.4 },
      { onda: 'triangle', tono: [262, 150], vol: 0.2, desde: 720, dura: 520, aguanta: 0.3, vibrato: { hz: 6, cents: 40 } },
    ],
  },
  escudoGolpe: {
    que: 'El escudo absorbe el golpe',
    capas: [
      { onda: 'triangle', tono: [1240, 1180], vol: 0.26, dura: 340 },
      { onda: 'square', tono: [830, 790], vol: 0.08, dura: 240 },
      { onda: 'ruido', tono: 1, vol: 0.12, dura: 60, filtro: { tipo: 'bandpass', hz: 3000 } },
    ],
  },
  caer: {
    que: 'Caer al abismo',
    capas: [{ onda: 'triangle', tono: [820, 70], vol: 0.2, dura: 1000, aguanta: 0.6, vibrato: { hz: 9, cents: 35 } }, { onda: 'sine', tono: [90, 38], vol: 0.26, desde: 1000, dura: 220 }],
  },
  hundirse: {
    que: 'Caer al agua: el chapuzón, las burbujas y el último glu',
    capas: [
      { onda: 'triangle', tono: [700, 260], vol: 0.13, dura: 210, aguanta: 0.5 },
      { onda: 'ruido', tono: [1, 0.35], vol: 0.42, desde: 200, dura: 430, ataque: 12, filtro: { tipo: 'bandpass', hz: [2600, 500], q: 0.6 } },
      { onda: 'sine', tono: [210, 55], vol: 0.34, desde: 200, dura: 260 },
      { onda: 'ruido', tono: 1, vol: 0.09, desde: 430, dura: 520, ataque: 90, filtro: { tipo: 'highpass', hz: [3800, 6500] } },
      // Burbujas: cada una, un silbido corto que sube.
      ...[[700, 300], [840, 380], [950, 270], [1080, 420], [1180, 330], [1310, 250], [1420, 390]].map(([desde, hz]): Capa => ({ onda: 'sine', tono: [hz!, hz! * 2.1], vol: 0.13, desde: desde!, dura: 85 })),
      { onda: 'sine', tono: [170, 62], vol: 0.24, desde: 1480, dura: 300, ataque: 30 },
    ],
  },
  estallar: {
    que: 'El carro estalla, sin energía',
    capas: [estruendo(0.65, 1000, 4200), { onda: 'sine', tono: [170, 28], vol: 0.5, dura: 700 }, { onda: 'sawtooth', tono: [420, 40], vol: 0.12, dura: 320 }, estruendo(0.18, 300, 2200, 380)],
  },
  gameOver: {
    que: 'GAME OVER',
    capas: [
      ...notas([67, 63, 60, 55], 230, 230, { onda: 'square', vol: 0.12, aguanta: 0.4 }, { ultima: 800 }),
      ...notas([48, 44, 41, 43], 230, 230, { onda: 'triangle', vol: 0.26, aguanta: 0.4 }, { ultima: 800 }),
    ],
  },

  // ---------- Final del nivel ----------
  hallado: {
    que: 'Final del nivel: aparece un tipo de objeto encontrado. Seguidos, cada uno más agudo',
    cadena: { ventanaMs: 600, max: 9 },
    capas: notas([72, 79], 45, 80, { onda: 'square', vol: 0.085 }, { ultima: 170 }),
  },
  contar: { que: 'Final del nivel: el dinero sube contando', varia: 0.05, cadaMs: 45, capas: [{ onda: 'square', tono: 1180, vol: 0.03, dura: 28 }] },
  sello: { que: 'Final del nivel: los secretos encontrados', capas: [...notas([74, 81, 86], 70, 130, { onda: 'triangle', vol: 0.17 }, { ultima: 380 }), { onda: 'sine', tono: [150, 80], vol: 0.12, dura: 90 }] },

  // ---------- Usar ----------
  salto: { que: 'Salto', varia: 0.03, capas: [{ onda: 'square', tono: [240, 720], vol: 0.14, dura: 190 }] },
  rampa: { que: 'Rampa', varia: 0.03, capas: [{ onda: 'square', tono: [190, 520], vol: 0.12, dura: 220 }, { onda: 'ruido', tono: 1, vol: 0.09, dura: 280, ataque: 60, filtro: { tipo: 'bandpass', hz: [700, 2600] } }] },
  galones: {
    que: 'Mientras se está en una rampa: sus flechas empujan, cada vez más agudas',
    capas: [
      ...Array.from({ length: 8 }, (_, i): Capa => {
        const hz = 250 * 2 ** (i / 7);
        return { onda: 'triangle', tono: [hz, hz * 1.4], vol: 0.19, desde: i * 160, dura: 120 };
      }),
      { onda: 'ruido', tono: 1, vol: 0.045, dura: 1280, ataque: 80, aguanta: 0.9, filtro: { tipo: 'bandpass', hz: [500, 1500] } },
    ],
  },
  saltoLargo: {
    que: 'Salto largo desde una rampa',
    capas: [{ onda: 'square', tono: [200, 1050], vol: 0.14, dura: 520, aguanta: 0.3 }, { onda: 'ruido', tono: 1, vol: 0.14, dura: 720, ataque: 180, filtro: { tipo: 'bandpass', hz: [600, 3400] } }],
  },
  aterrizar: { que: 'Aterrizar', varia: 0.06, capas: [{ onda: 'sine', tono: [170, 62], vol: 0.26, dura: 110 }, { onda: 'ruido', tono: 0.4, vol: 0.09, dura: 70, filtro: { tipo: 'lowpass', hz: 1400 } }] },
  sierra: {
    que: 'Sierra mientras corta',
    capas: [
      { onda: 'sawtooth', tono: [70, 118], vol: 0.13, dura: 1500, ataque: 60, aguanta: 0.92, vibrato: { hz: 31, cents: 90 } },
      { onda: 'ruido', tono: 1, vol: 0.06, dura: 1500, ataque: 60, aguanta: 0.92, filtro: { tipo: 'bandpass', hz: [1800, 2600], q: 3 } },
    ],
  },
  romper: {
    que: 'La sierra rompe algo',
    varia: 0.05,
    capas: [{ onda: 'ruido', tono: [1, 0.3], vol: 0.36, dura: 240, filtro: { tipo: 'bandpass', hz: [2800, 700] } }, { onda: 'sawtooth', tono: [340, 80], vol: 0.13, dura: 160 }],
  },
  escudoSi: { que: 'Encender el escudo', capas: [{ onda: 'triangle', tono: [380, 1020], vol: 0.24, dura: 260, aguanta: 0.4 }, { onda: 'sine', tono: 1530, vol: 0.07, desde: 150, dura: 260 }] },
  escudoNo: { que: 'El escudo se vence', capas: [{ onda: 'triangle', tono: [820, 330], vol: 0.2, dura: 220 }] },
  tunel: {
    que: 'Abrir un túnel con la llave',
    capas: [
      { onda: 'square', tono: [1900, 1400], vol: 0.09, dura: 40 },
      { onda: 'square', tono: [1300, 900], vol: 0.1, desde: 90, dura: 50 },
      { onda: 'ruido', tono: 0.3, vol: 0.34, desde: 170, dura: 520, ataque: 80, aguanta: 0.6, filtro: { tipo: 'lowpass', hz: [500, 900] } },
      ...notas([67, 74, 79], 90, 130, { onda: 'square', vol: 0.11 }, { desde: 480, ultima: 380 }),
    ],
  },
  cambiar: { que: 'Cambiar de item', varia: 0.02, capas: [{ onda: 'square', tono: 940, vol: 0.055, dura: 32 }] },
  vacio: { que: 'Usar algo sin tenerlo', capas: [{ onda: 'square', tono: 150, vol: 0.11, dura: 70 }, { onda: 'square', tono: 125, vol: 0.11, desde: 95, dura: 95 }] },

  // ---------- Combate: lo del jefe avisa antes de doler; lo que más se repite, más flojo ----------
  laser: {
    que: 'El jefe dispara un láser',
    varia: 0.05,
    capas: [{ onda: 'sawtooth', tono: [1250, 260], vol: 0.07, dura: 190 }, { onda: 'sine', tono: [880, 190], vol: 0.12, dura: 210 }],
  },
  bolaFuego: {
    que: 'El jefe lanza una bola de fuego',
    varia: 0.05,
    capas: [
      { onda: 'ruido', tono: 0.8, vol: 0.24, dura: 520, ataque: 50, filtro: { tipo: 'bandpass', hz: [1500, 380], q: 0.8 } },
      { onda: 'sine', tono: [210, 80], vol: 0.18, dura: 320 },
    ],
  },
  morteroAviso: {
    que: 'Va a caer una ráfaga de mortero: silba mientras baja',
    varia: 0.03,
    capas: [
      { onda: 'sine', tono: [240, 90], vol: 0.17, dura: 130 },
      { onda: 'sine', tono: [1500, 480], vol: 0.06, desde: 260, dura: 1200, ataque: 260, aguanta: 0.75, vibrato: { hz: 7, cents: 18 } },
    ],
  },
  mortero: {
    que: 'Estalla el mortero. Los cinco a la vez cuentan como uno',
    varia: 0.06,
    cadaMs: 80,
    capas: [estruendo(0.26, 480, 2200), { onda: 'sine', tono: [120, 40], vol: 0.2, dura: 360 }, estruendo(0.09, 260, 1400, 170)],
  },
  tntPoner: { que: 'Dejar una TNT', capas: [{ onda: 'sine', tono: [190, 85], vol: 0.24, dura: 100 }, { onda: 'square', tono: [720, 520], vol: 0.06, desde: 70, dura: 45 }] },
  mecha: {
    que: 'La mecha de la TNT, mientras arde',
    capas: [
      { onda: 'ruido', tono: 1, vol: 0.05, dura: 1800, ataque: 40, aguanta: 0.97, filtro: { tipo: 'highpass', hz: 4200 } },
      { onda: 'ruido', tono: 0.05, vol: 0.09, dura: 1800, ataque: 40, aguanta: 0.97, filtro: { tipo: 'bandpass', hz: 2600, q: 1.5 } },
    ],
  },
  tntExplota: {
    que: 'Estalla la TNT',
    varia: 0.04,
    capas: [estruendo(0.58, 950, 3600), { onda: 'sine', tono: [150, 30], vol: 0.46, dura: 650 }, estruendo(0.16, 420, 1500, 380)],
  },
  impacto: {
    que: 'Un proyectil le da al carro',
    varia: 0.05,
    capas: [{ onda: 'square', tono: [420, 95], vol: 0.13, dura: 150 }, { onda: 'ruido', tono: [0.9, 0.3], vol: 0.26, dura: 170, filtro: { tipo: 'bandpass', hz: [2400, 700] } }],
  },
  contacto: {
    que: 'Chocar contra el jefe: chapa contra chapa',
    varia: 0.05,
    capas: [
      { onda: 'square', tono: [120, 48], vol: 0.24, dura: 190 },
      estruendo(0.42, 210, 2000),
      { onda: 'triangle', tono: [610, 540], vol: 0.13, desde: 20, dura: 300 },
      { onda: 'triangle', tono: [905, 860], vol: 0.07, desde: 20, dura: 220 },
    ],
  },
  chapa: {
    que: 'La coraza se lleva el golpe y pierde una pieza',
    varia: 0.06,
    capas: [
      { onda: 'triangle', tono: [980, 930], vol: 0.2, dura: 260 },
      { onda: 'square', tono: [1470, 1400], vol: 0.05, dura: 150 },
      { onda: 'square', tono: [190, 80], vol: 0.14, dura: 110 },
      { onda: 'ruido', tono: 1, vol: 0.16, dura: 55, filtro: { tipo: 'bandpass', hz: 3600 } },
    ],
  },
  jefeHerido: {
    que: 'El jefe pierde una vida',
    capas: [
      { onda: 'triangle', tono: [980, 930], vol: 0.18, desde: 60, dura: 380 },
      { onda: 'square', tono: [660, 220], vol: 0.12, desde: 60, dura: 240 },
      ...notas([64, 71], 90, 110, { onda: 'square', vol: 0.09 }, { desde: 260, ultima: 240 }),
    ],
  },
  modoJefe: {
    que: 'Empieza el modo jefe: el motor arranca y suena la alarma',
    capas: [
      { onda: 'sawtooth', tono: [42, 96], vol: 0.15, dura: 1250, ataque: 120, aguanta: 0.7, vibrato: { hz: 24, cents: 130 } },
      estruendo(0.3, 520, 900),
      ...notas([58, 57, 58, 57], 270, 240, { onda: 'square', vol: 0.09, aguanta: 0.5 }, { desde: 120, ultima: 380 }),
      ...notas([46, 45, 46, 45], 270, 240, { onda: 'triangle', vol: 0.2, aguanta: 0.5 }, { desde: 120, ultima: 380 }),
    ],
  },
  compuertaCierra: {
    que: 'Las compuertas de la arena caen. Varias a la vez cuentan como una',
    cadaMs: 120,
    capas: [
      { onda: 'ruido', tono: 0.35, vol: 0.22, dura: 260, ataque: 40, aguanta: 0.7, filtro: { tipo: 'bandpass', hz: [500, 1100], q: 2 } },
      { onda: 'square', tono: [170, 62], vol: 0.14, desde: 240, dura: 170 },
      estruendo(0.32, 200, 1500, 240),
      { onda: 'triangle', tono: [430, 405], vol: 0.11, desde: 245, dura: 260 },
    ],
  },
  compuertaAbre: {
    que: 'Las compuertas se abren: ya se puede salir',
    capas: [
      { onda: 'triangle', tono: [405, 430], vol: 0.1, dura: 130 },
      { onda: 'ruido', tono: 0.35, vol: 0.2, desde: 60, dura: 420, ataque: 60, aguanta: 0.6, filtro: { tipo: 'bandpass', hz: [1100, 450], q: 2 } },
      ...notas([60, 67], 120, 140, { onda: 'triangle', vol: 0.16 }, { desde: 260, ultima: 260 }),
    ],
  },
  jefeVuelve: {
    que: 'Vuelve el modo jefe: solo el motor',
    capas: [{ onda: 'sawtooth', tono: [45, 92], vol: 0.14, dura: 480, ataque: 60, aguanta: 0.6, vibrato: { hz: 24, cents: 120 } }, estruendo(0.18, 260, 800)],
  },
  jefeFase: {
    que: 'El jefe se enfurece y ataca más deprisa',
    capas: [
      { onda: 'sawtooth', tono: [70, 210], vol: 0.15, desde: 140, dura: 560, ataque: 60, aguanta: 0.6, vibrato: { hz: 28, cents: 160 } },
      ...notas([53, 59, 65], 120, 150, { onda: 'square', vol: 0.09, aguanta: 0.4 }, { desde: 160, ultima: 320 }),
    ],
  },
  cuenta: { que: 'No quedan armas: empieza la cuenta de otra', capas: notas([67, 71], 110, 120, { onda: 'triangle', vol: 0.17 }, { ultima: 220 }) },
  armaAparece: {
    que: 'Aparece un arma en la arena',
    capas: [
      ...notas([71, 76, 83], 60, 110, { onda: 'square', vol: 0.11 }, { ultima: 340 }),
      { onda: 'ruido', tono: 1, vol: 0.06, dura: 480, ataque: 160, filtro: { tipo: 'bandpass', hz: [1600, 6000], q: 3 } },
    ],
  },
  corte: {
    que: 'La sierra corta al jefe: metal que chirría y cede',
    varia: 0.03,
    capas: [
      { onda: 'sawtooth', tono: [1050, 1500], vol: 0.09, dura: 230, aguanta: 0.6, vibrato: { hz: 38, cents: 120 } },
      { onda: 'ruido', tono: 1, vol: 0.2, dura: 260, aguanta: 0.4, filtro: { tipo: 'bandpass', hz: [3800, 2200], q: 2.5 } },
      { onda: 'triangle', tono: [1180, 1120], vol: 0.17, desde: 200, dura: 360 },
      { onda: 'square', tono: [300, 110], vol: 0.12, desde: 200, dura: 170 },
    ],
  },
  chispas: {
    que: 'La sierra no puede con el jefe, que acaba de ser herido: solo chispas',
    varia: 0.08,
    cadaMs: 150,
    capas: [{ onda: 'ruido', tono: 1, vol: 0.13, dura: 90, filtro: { tipo: 'highpass', hz: 4500 } }, { onda: 'triangle', tono: [2100, 1900], vol: 0.07, dura: 80 }],
  },
  jefeDerrotado: {
    que: 'El jefe cae: estallidos, el grande, y la victoria',
    capas: [
      ...[0, 180, 360, 540].map((t) => estruendo(0.24, 200, 2400, t)),
      { onda: 'sawtooth', tono: [330, 60], vol: 0.1, dura: 720 },
      estruendo(0.55, 850, 3800, 720),
      { onda: 'sine', tono: [160, 28], vol: 0.44, desde: 720, dura: 650 },
      ...notas([67, 72, 76, 84], 95, 130, { onda: 'square', vol: 0.12, aguanta: 0.3 }, { desde: 1080, ultima: 520 }),
      ...notas([48, 60], 190, 220, { onda: 'triangle', vol: 0.2, aguanta: 0.4 }, { desde: 1080, ultima: 600 }),
    ],
  },

  seApaga: {
    que: 'Lo que quedaba en el aire se apaga al caer el jefe: un soplo que se ahoga',
    capas: [{ onda: 'ruido', tono: [0.9, 0.3], vol: 0.13, desde: 60, dura: 620, ataque: 40, filtro: { tipo: 'bandpass', hz: [3200, 380], q: 0.9 } }],
  },

  // ---------- Camino ----------
  bloque: { que: 'Descubrir un bloque: un soplo, sin notas', varia: 0.06, capas: [{ onda: 'ruido', tono: 0.8, vol: 0.19, dura: 340, ataque: 130, filtro: { tipo: 'bandpass', hz: [420, 1300], q: 0.8 } }] },
  puerta: {
    que: 'La puerta se cierra detrás',
    varia: 0.04,
    capas: [{ onda: 'square', tono: [210, 85], vol: 0.09, dura: 90 }, { onda: 'ruido', tono: 0.6, vol: 0.11, dura: 80, filtro: { tipo: 'bandpass', hz: 1100, q: 2 } }],
  },
  romperPuente: {
    que: 'Romper un puente',
    capas: [estruendo(0.4, 200, 3000), estruendo(0.34, 160, 2400, 130), estruendo(0.3, 180, 1900, 260), { onda: 'square', tono: [240, 45], vol: 0.18, desde: 60, dura: 460 }],
  },
  reaparecer: { que: 'Reaparecer en el inicio', capas: notas([60, 67, 72], 85, 130, { onda: 'triangle', vol: 0.24 }, { ultima: 300 }) },
  tunelViaje: {
    que: 'Recorrer el túnel de meta: el nivel se levanta y el motor va subiendo',
    capas: [
      { onda: 'ruido', tono: [0.35, 0.8], vol: 0.13, dura: 1500, ataque: 700, aguanta: 0.6, filtro: { tipo: 'bandpass', hz: [260, 900], q: 0.8 } },
      { onda: 'sawtooth', tono: [48, 92], vol: 0.07, desde: 1000, dura: 1300, ataque: 300, aguanta: 0.8, filtro: { tipo: 'lowpass', hz: [260, 700] } },
      { onda: 'sawtooth', tono: [92, 250], vol: 0.08, desde: 2200, dura: 3800, ataque: 120, aguanta: 0.88, filtro: { tipo: 'lowpass', hz: [600, 2400] } },
      { onda: 'ruido', tono: [0.5, 1], vol: 0.12, desde: 2300, dura: 3700, ataque: 2000, aguanta: 0.9, filtro: { tipo: 'bandpass', hz: [500, 3200], q: 0.7 } },
    ],
  },
  letra: {
    que: 'Se enciende una letra de EUREKA: cada una más aguda',
    capas: [
      { onda: 'square', tono: 392, vol: 0.09, dura: 260, aguanta: 0.2 },
      { onda: 'triangle', tono: 784, vol: 0.17, dura: 420, aguanta: 0.1 },
      { onda: 'ruido', tono: 1, vol: 0.05, dura: 60, filtro: { tipo: 'highpass', hz: 5000 } },
    ],
  },
  tunelLuz: {
    que: 'La luz del final del túnel lo llena todo',
    capas: [
      { onda: 'sine', tono: [420, 1680], vol: 0.12, dura: 620, ataque: 380 },
      { onda: 'triangle', tono: [630, 2520], vol: 0.07, dura: 620, ataque: 400 },
      { onda: 'ruido', tono: 1, vol: 0.12, dura: 620, ataque: 420, filtro: { tipo: 'highpass', hz: [2500, 7000] } },
    ],
  },
  nivelCompleto: {
    que: 'Nivel completo',
    capas: [
      ...notas([67, 72, 76, 79], 110, 120, { onda: 'square', vol: 0.12, aguanta: 0.4 }),
      ...notas([76, 79, 84], 150, 160, { onda: 'square', vol: 0.12, aguanta: 0.5 }, { desde: 480, ultima: 900 }),
      ...notas([48, 55], 220, 230, { onda: 'triangle', vol: 0.26, aguanta: 0.4 }),
      ...notas([53, 55, 60], 150, 160, { onda: 'triangle', vol: 0.26, aguanta: 0.5 }, { desde: 480, ultima: 900 }),
      ...notas([91, 96, 100, 103], 70, 160, { onda: 'square', vol: 0.05 }, { desde: 800, ultima: 420 }),
    ],
  },

  // ---------- Menús ----------
  menuMover: { que: 'Moverse por un menú', cadaMs: 40, capas: [{ onda: 'square', tono: 660, vol: 0.06, dura: 35 }] },
  menuAceptar: { que: 'Aceptar', capas: notas([72, 79], 55, 70, { onda: 'square', vol: 0.09 }, { ultima: 130 }) },
  abrir: { que: 'Abrir el mapa o la pausa', capas: [{ onda: 'triangle', tono: [330, 560], vol: 0.17, dura: 130 }] },
  menuVolver: { que: 'Volver un paso atrás en un menú', capas: notas([76, 69], 50, 60, { onda: 'square', vol: 0.07 }, { ultima: 100 }) },
  cerrar: { que: 'Cerrar el mapa o la pausa', capas: [{ onda: 'triangle', tono: [560, 330], vol: 0.17, dura: 130 }] },

  // ---------- Mapa del mundo: más suave y redondo que los niveles ----------
  viajar: {
    que: 'El carro grande arranca hacia otro nodo',
    varia: 0.04,
    capas: [
      { onda: 'triangle', tono: [92, 168], vol: 0.15, dura: 420, ataque: 50, aguanta: 0.4, vibrato: { hz: 26, cents: 60 } },
      { onda: 'ruido', tono: 0.7, vol: 0.06, dura: 460, ataque: 120, filtro: { tipo: 'bandpass', hz: [380, 1100], q: 0.8 } },
    ],
  },
  comprar: {
    que: 'Comprar en una tienda: dos monedas que caen en la caja',
    capas: [...notas([79, 84], 70, 110, { onda: 'triangle', vol: 0.2 }, { ultima: 260 }), ...notas([91], 0, 160, { onda: 'sine', vol: 0.1 }, { desde: 150 })],
  },
  reparar: {
    que: 'El mecánico repara: tres golpes de martillo, suaves',
    capas: [0, 150, 300].flatMap((desde): Capa[] => [
      { onda: 'triangle', tono: [420, 300], vol: 0.2, dura: 90, desde },
      { onda: 'ruido', tono: 1, vol: 0.08, dura: 60, desde, filtro: { tipo: 'bandpass', hz: [1800, 900], q: 1.2 } },
    ]),
  },
  mejorar: {
    que: 'Una mejora puesta: un tornillo que aprieta y un acorde que sube',
    capas: [
      { onda: 'ruido', tono: [0.8, 1.3], vol: 0.07, dura: 240, filtro: { tipo: 'bandpass', hz: [900, 2200], q: 3 } },
      ...notas([67, 72, 76, 79], 75, 150, { onda: 'triangle', vol: 0.18 }, { desde: 220, ultima: 420 }),
    ],
  },
  estrenar: {
    que: 'Un coche nuevo: arranca y toca la bocina',
    capas: [
      { onda: 'sawtooth', tono: [55, 120], vol: 0.1, dura: 520, filtro: { tipo: 'lowpass', hz: [300, 900] } },
      ...notas([69, 73, 76, 81], 90, 160, { onda: 'triangle', vol: 0.18 }, { desde: 380, ultima: 520 }),
    ],
  },
  cocheNuevo: {
    que: 'Un coche recién comprado: llega, toca la bocina y suena una fanfarria corta',
    capas: [
      { onda: 'sawtooth', tono: [130, 62], vol: 0.1, dura: 950, ataque: 60, filtro: { tipo: 'lowpass', hz: [900, 320] } },
      ...notas([69, 69], 150, 110, { onda: 'triangle', vol: 0.17 }, { desde: 820, ultima: 180 }),
      ...notas([72, 76, 79, 84], 95, 190, { onda: 'triangle', vol: 0.16 }, { desde: 1080, ultima: 520 }),
    ],
  },
  destapar: {
    que: 'Se quita la lona de un coche: la tela que corre y un brillo que sube',
    capas: [
      { onda: 'ruido', tono: [0.5, 1.5], vol: 0.13, desde: 150, dura: 700, ataque: 260, filtro: { tipo: 'bandpass', hz: [420, 2600], q: 0.8 } },
      ...notas([76, 81, 85, 88, 93], 100, 220, { onda: 'sine', vol: 0.13 }, { desde: 850, ultima: 600 }),
    ],
  },
  grua: {
    que: 'La grúa arranca con el carro a cuestas: dos toques de bocina y un motor con sus años',
    capas: [
      ...notas([62, 62], 130, 95, { onda: 'square', vol: 0.05, aguanta: 0.6 }, { ultima: 190 }),
      ...notas([66, 66], 130, 95, { onda: 'square', vol: 0.045, aguanta: 0.6 }, { ultima: 190 }),
      { onda: 'sawtooth', tono: [48, 88], vol: 0.12, desde: 120, dura: 1500, ataque: 160, aguanta: 0.6, vibrato: { hz: 19, cents: 140 }, filtro: { tipo: 'lowpass', hz: [700, 1300] } },
      { onda: 'ruido', tono: 0.3, vol: 0.05, desde: 120, dura: 1400, ataque: 200, aguanta: 0.5, filtro: { tipo: 'bandpass', hz: [300, 800], q: 0.8 } },
    ],
  },
  nodo: { que: 'Llega a un nodo', capas: notas([67, 74], 60, 90, { onda: 'triangle', vol: 0.17 }, { ultima: 180 }) },
  entrarNivel: {
    que: 'Entrar a un nivel: se cierra el círculo',
    capas: [
      ...notas([60, 64, 67, 72], 85, 130, { onda: 'triangle', vol: 0.19 }, { ultima: 380 }),
      { onda: 'ruido', tono: 0.8, vol: 0.09, dura: 520, ataque: 260, filtro: { tipo: 'bandpass', hz: [400, 2200], q: 0.9 } },
    ],
  },
  salirNivel: {
    que: 'Volver del nivel al mapa',
    capas: [
      ...notas([72, 67, 64], 85, 130, { onda: 'triangle', vol: 0.18 }, { ultima: 340 }),
      { onda: 'ruido', tono: 0.8, vol: 0.08, dura: 460, ataque: 60, filtro: { tipo: 'bandpass', hz: [1800, 380], q: 0.9 } },
    ],
  },
  tablas: {
    que: 'Las tablas de un puente, al subirse encima',
    varia: 0.08,
    capas: [
      ...[[0, 205], [62, 176], [131, 214], [190, 168]].map(([desde, hz]): Capa => ({ onda: 'triangle', tono: [hz!, hz! * 0.62], vol: 0.13, desde: desde!, dura: 52 })),
      { onda: 'ruido', tono: [0.34, 0.2], vol: 0.07, dura: 250, ataque: 30, aguanta: 0.4, filtro: { tipo: 'bandpass', hz: [620, 330], q: 3 } },
    ],
  },
  ponTaller: {
    que: 'El mecánico clava el poste de su taller en la escuela de manejo',
    capas: [
      { onda: 'triangle', tono: [170, 80], vol: 0.2, dura: 130 },
      { onda: 'ruido', tono: [0.3, 0.15], vol: 0.14, dura: 260, filtro: { tipo: 'lowpass', hz: [700, 200] } },
      { onda: 'triangle', tono: [200, 95], vol: 0.18, desde: 190, dura: 130 },
      ...notas([67, 72, 76, 79], 95, 190, { onda: 'triangle', vol: 0.16 }, { desde: 340, ultima: 420 }),
    ],
  },
  abreTienda: {
    que: 'Una tienda abre por primera vez: se sacude el portón, sube y se encienden las luces',
    capas: [
      ...[0, 90, 175].map((desde): Capa => ({ onda: 'triangle', tono: [190, 120], vol: 0.13, desde, dura: 70 })),
      { onda: 'ruido', tono: [0.22, 0.42], vol: 0.2, desde: 250, dura: 580, ataque: 70, aguanta: 0.6, filtro: { tipo: 'bandpass', hz: [320, 760], q: 1.2 } },
      { onda: 'triangle', tono: [150, 96], vol: 0.16, desde: 790, dura: 150 },
      ...notas([72, 76, 79, 84], 95, 190, { onda: 'triangle', vol: 0.16 }, { desde: 830, ultima: 380 }),
    ],
  },
  caminoAbierto: {
    que: 'Se abre un camino nuevo en el mapa: la valla se aparta y la luz lo recorre',
    capas: [
      { onda: 'ruido', tono: 0.4, vol: 0.13, dura: 380, ataque: 60, aguanta: 0.5, filtro: { tipo: 'bandpass', hz: [480, 900], q: 1.6 } },
      ...notas([67, 71, 74, 79, 83, 86], 95, 170, { onda: 'triangle', vol: 0.17 }, { desde: 380, ultima: 620 }),
      ...notas([91, 98], 190, 260, { onda: 'sine', vol: 0.05 }, { desde: 760, ultima: 420 }),
    ],
  },
} satisfies Record<string, Receta>;

export type Sonido = keyof typeof RECETAS;
export const CATALOGO: Readonly<Record<Sonido, Receta>> = RECETAS;

/** Lo que dura, en ms. */
export const duracion = ({ capas }: Receta): number => Math.max(...capas.map((c) => (c.desde ?? 0) + c.dura));
