// Página para escuchar los sonidos uno a uno: http://localhost:5173/sonidos.html
// Solo existe en desarrollo: no es una entrada de la compilación (vite.config.ts).
import { elemento } from '../juego/dom.ts';
import { CATALOGO, duracion, type Sonido } from '../sonido/catalogo.ts';
import { Reproductor, VOCES_MAX } from '../sonido/Reproductor.ts';
import { crearLimitador, tocar } from '../sonido/sintetizador.ts';

const reproductor = new Reproductor();
const nombres = Object.keys(CATALOGO) as Sonido[];
const pagina = document.querySelector('#sonidos')!;
const espera = (ms: number) => new Promise<void>((listo) => setTimeout(listo, ms));

pagina.append(
  elemento('h1', '', 'Sonidos de Road to Eureka'),
  elemento('p', '', 'Pulsa cada uno para oírlo. Di cuáles cambiar y cómo: más grave, más corto, más suave… Las recetas están en src/sonido/catalogo.ts.'),
);

const mandos = elemento('div', 'mandos');
const boton = (texto: string, accion: () => void): HTMLButtonElement => {
  const b = elemento('button', '', texto);
  b.type = 'button';
  b.addEventListener('click', accion);
  return b;
};
const volumen = elemento('span');
const mostrar = (): void => {
  const { volumen: v, silencio } = reproductor.opciones;
  volumen.textContent = silencio ? 'En silencio' : `Volumen ${v} %`;
};
const mover = (pasos: number) => (): void => {
  reproductor.moverVolumen(pasos);
  mostrar();
};
mostrar();
mandos.append(
  boton('−', mover(-1)), volumen, boton('+', mover(1)),
  boton('Oírlos todos seguidos', () => void todos()),
  boton('5 monedas en cadena', () => void seguidas()),
  boton('Muchos a la vez', () => {
    for (const s of ['bomba', 'muroGrande', 'estallar', 'moneda', 'llave', 'secreto', 'puerta', 'romperPuente'] as const) reproductor.sonar(s);
  }),
);
pagina.append(mandos);

const tabla = elemento('table');
const cabecera = elemento('tr');
for (const t of ['Sonido', 'Cuándo', 'Duración', 'Pico', 'Nivel medio']) cabecera.append(elemento('th', '', t));
tabla.append(cabecera);
pagina.append(tabla);
const botones = new Map<Sonido, HTMLButtonElement>();

for (const nombre of nombres) {
  const fila = elemento('tr');
  const b = boton(`▶ ${nombre}`, () => reproductor.sonar(nombre));
  botones.set(nombre, b);
  const celda = elemento('td');
  celda.append(b);
  fila.append(celda, elemento('td', '', CATALOGO[nombre].que), elemento('td', '', `${duracion(CATALOGO[nombre])} ms`));
  tabla.append(fila);
  void medir([nombre]).then(({ pico, rms, duraMs }) => {
    const mal = pico >= 0.95 || duraMs > duracion(CATALOGO[nombre]) + 1;
    fila.append(elemento('td', mal ? 'mal' : '', pico.toFixed(2)), elemento('td', '', `${(20 * Math.log10(rms)).toFixed(0)} dB`));
  });
}

async function todos(): Promise<void> {
  for (const nombre of nombres) {
    const b = botones.get(nombre)!;
    b.classList.add('suena');
    b.scrollIntoView({ block: 'nearest' });
    reproductor.sonar(nombre);
    await espera(duracion(CATALOGO[nombre]) + 350);
    b.classList.remove('suena');
  }
}

async function seguidas(): Promise<void> {
  for (let i = 0; i < 5; i++) {
    reproductor.sonar('moneda');
    await espera(300);
  }
}

/** Mide sonidos que empiezan a la vez, tras el limitador y con el volumen al máximo. `duraMs`: hasta la última muestra que no es silencio. */
async function medir(sonidos: readonly Sonido[]): Promise<{ pico: number; rms: number; duraMs: number }> {
  const HZ = 48_000;
  const total = Math.max(...sonidos.map((s) => duracion(CATALOGO[s]))) + 500;
  const ctx = new OfflineAudioContext(1, Math.ceil((total * HZ) / 1000), HZ);
  const { entrada, salida } = crearLimitador(ctx);
  salida.connect(ctx.destination);
  for (const s of sonidos) tocar(ctx, entrada, CATALOGO[s], 0);
  const datos = (await ctx.startRendering()).getChannelData(0);
  let [pico, suma, ultima] = [0, 0, 0];
  datos.forEach((v, i) => {
    pico = Math.max(pico, Math.abs(v));
    suma += v * v;
    if (Math.abs(v) > 1e-4) ultima = i;
  });
  return { pico, rms: Math.sqrt(suma / Math.max(1, ultima)), duraMs: (ultima * 1000) / HZ };
}

/** Para comprobar los niveles desde la consola: `await medirTodos()`. */
Object.assign(window, {
  medirTodos: async () => ({
    cada: Object.fromEntries(await Promise.all(nombres.map(async (n) => [n, { ...(await medir([n])), prevista: duracion(CATALOGO[n]) }]))),
    // El peor caso: tantas voces como caben, todas del más fuerte.
    aLaVez: await medir(Array.from({ length: VOCES_MAX }, () => 'estallar' as const)),
  }),
});
