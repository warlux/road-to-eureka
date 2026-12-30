// Convierte una receta en audio con Web Audio (plan, 5.12). Vale igual para sonar y para medir en un `OfflineAudioContext`.
import type { Capa, Receta } from './catalogo.ts';

const ruidos = new WeakMap<BaseAudioContext, AudioBuffer>();

function ruido(ctx: BaseAudioContext): AudioBuffer {
  let buffer = ruidos.get(ctx);
  if (!buffer) {
    buffer = ctx.createBuffer(1, 2 * ctx.sampleRate, ctx.sampleRate);
    const datos = buffer.getChannelData(0);
    for (let i = 0; i < datos.length; i++) datos[i] = Math.random() * 2 - 1;
    ruidos.set(ctx, buffer);
  }
  return buffer;
}

function deslizar(parametro: AudioParam, valor: number | readonly [number, number], factor: number, t0: number, t1: number): void {
  const [a, b] = typeof valor === 'number' ? [valor, valor] : valor;
  parametro.setValueAtTime(a * factor, t0);
  if (a !== b) parametro.exponentialRampToValueAtTime(b * factor, t1);
}

/** `tono`: factor sobre el de la receta. `cuando`: en segundos de `ctx`. Devuelve los nodos que hay que parar para cortarlo. */
export function tocar(ctx: BaseAudioContext, destino: AudioNode, { capas }: Receta, cuando: number, tono = 1): AudioScheduledSourceNode[] {
  return capas.flatMap((c) => tocarCapa(ctx, destino, c, cuando, tono));
}

function tocarCapa(ctx: BaseAudioContext, destino: AudioNode, c: Capa, cuando: number, tono: number): AudioScheduledSourceNode[] {
  const t0 = cuando + (c.desde ?? 0) / 1000;
  const t1 = t0 + c.dura / 1000;
  const fuentes: AudioScheduledSourceNode[] = [];
  let fuente: OscillatorNode | AudioBufferSourceNode;
  if (c.onda === 'ruido') {
    fuente = ctx.createBufferSource();
    fuente.buffer = ruido(ctx);
    fuente.loop = true;
    deslizar(fuente.playbackRate, c.tono, tono, t0, t1);
  } else {
    fuente = ctx.createOscillator();
    fuente.type = c.onda;
    deslizar(fuente.frequency, c.tono, tono, t0, t1);
  }
  fuentes.push(fuente);
  if (c.vibrato) {
    const vaiven = ctx.createOscillator();
    const cuanto = ctx.createGain();
    vaiven.frequency.value = c.vibrato.hz;
    cuanto.gain.value = c.vibrato.cents;
    vaiven.connect(cuanto).connect(fuente.detune);
    fuentes.push(vaiven);
  }
  let salida: AudioNode = fuente;
  if (c.filtro) {
    const filtro = ctx.createBiquadFilter();
    filtro.type = c.filtro.tipo;
    filtro.Q.value = c.filtro.q ?? 0.7;
    deslizar(filtro.frequency, c.filtro.hz, 1, t0, t1);
    salida = salida.connect(filtro);
  }
  // Sube, aguanta y cae hasta cero justo al final: ni chasquidos ni colas.
  const envolvente = ctx.createGain();
  const lleno = Math.min(t1, t0 + (c.ataque ?? 3) / 1000);
  const cae = Math.max(lleno, t0 + ((c.aguanta ?? 0) * c.dura) / 1000);
  const g = envolvente.gain;
  g.setValueAtTime(0, t0);
  g.linearRampToValueAtTime(c.vol, lleno);
  g.setValueAtTime(c.vol, cae);
  const FINAL = 0.005;
  g.exponentialRampToValueAtTime(c.vol * 0.01, Math.max(cae, t1 - FINAL));
  g.linearRampToValueAtTime(0, t1);
  salida.connect(envolvente).connect(destino);
  for (const f of fuentes) {
    f.start(t0);
    f.stop(t1);
  }
  fuente.addEventListener('ended', () => envolvente.disconnect());
  return fuentes;
}

/**
 * Última etapa antes del volumen: deja igual lo flojo y aplana los picos, así que nunca satura aunque coincidan muchos.
 * Lo que se conecte a `entrada` sale por `salida`.
 */
export function crearLimitador(ctx: BaseAudioContext): { readonly entrada: AudioNode; readonly salida: AudioNode } {
  const MARGEN = 6; // el nodo solo atiende a valores de −1 a 1: se reduce antes y la curva lo compensa
  const entrada = ctx.createGain();
  entrada.gain.value = 1 / MARGEN;
  const salida = ctx.createWaveShaper();
  const RODILLA = 0.6;
  const PUNTOS = 4097;
  salida.curve = Float32Array.from({ length: PUNTOS }, (_, i) => {
    const x = ((2 * i) / (PUNTOS - 1) - 1) * MARGEN;
    const a = Math.abs(x);
    return Math.sign(x) * (a <= RODILLA ? a : RODILLA + (0.95 - RODILLA) * Math.tanh((a - RODILLA) / (0.95 - RODILLA)));
  });
  entrada.connect(salida);
  return { entrada, salida };
}
