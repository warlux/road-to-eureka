// Prototipo de referencia del nucleo de simulacion (ver docs/PLAN_MIGRACION.md, seccion 5).
// Ejecutar desde la raiz del repo:  node docs/prototipo-nucleo.mjs
// Es codigo desechable: demuestra que las reglas y los umbrales del plan funcionan con los
// niveles reales. La version definitiva se escribe en TypeScript en src/nucleo del repositorio nuevo (fases 1 y 2).
import fs from 'node:fs';

const RAIZ = new URL('../', import.meta.url);
const NIVELES = ['niveles.json', 'referencia/niveles.json'].map((r) => new URL(r, RAIZ)).find((u) => fs.existsSync(u)); // repo Java o repo nuevo
export const LADOS = ['N', 'S', 'E', 'O'];
export const OPUESTO = { N: 'S', S: 'N', E: 'O', O: 'E' };
export const VECINO = { N: [0, -1], S: [0, 1], E: [1, 0], O: [-1, 0] };
const TAM = 100; // lado de una pista
const CARRO = 20; // lado del carro
const EPS = 1e-6;

// ---------------------------------------------------------------------------
// 1. Catalogo: nombre de modelo v1 -> { tipo, brazos, flechas, rampa }
//    Sustituye a las 56 clases P*.java.
// ---------------------------------------------------------------------------
export function descomponerModelo(id) {
  let m;
  if ((m = id.match(/^pCurva(\w)(\w)$/))) return { tipo: 'pista', brazos: [m[1], m[2]], flechas: [] };
  if ((m = id.match(/^pInterseccionT(\w)(?:1Way(\w)(\w)?)?$/))) {
    const brazos = LADOS.filter((a) => a !== OPUESTO[m[1]]);
    // 1WayX: solo se entra por X.  1WayXY: la unica salida es Y (los otros dos son de entrada).
    const flechas = !m[2] ? [] : m[3] ? brazos.filter((a) => a !== m[3]) : [m[2]];
    return { tipo: 'pista', brazos, flechas };
  }
  if ((m = id.match(/^pSalto(\w)$/))) return { tipo: 'rampa', brazos: [OPUESTO[m[1]], m[1]], flechas: [], rampa: m[1] };
  if (id === 'pRectaH') return { tipo: 'pista', brazos: ['E', 'O'], flechas: [] };
  if (id === 'pRectaTunel') return { tipo: 'tunel', brazos: ['E', 'O'], flechas: [] };
  if (id === 'pRectaV') return { tipo: 'pista', brazos: ['N', 'S'], flechas: [] };
  if (id === 'pCruce') return { tipo: 'pista', brazos: [...LADOS], flechas: [] };
  if (id === 'pAbismo') return { tipo: 'abismo', brazos: [...LADOS], flechas: [] };
  if (id === 'pAgua') return { tipo: 'agua', brazos: [...LADOS], flechas: [] };
  if (id === 'pPuenteH' || id === 'pPuenteV') return { tipo: 'puente', brazos: [...LADOS], flechas: [], tablero: id.at(-1) };
  throw new Error('Modelo desconocido: ' + id);
}

// ---------------------------------------------------------------------------
// 2. Geometria local de una pista (0..100). Rectangulos [x, y, ancho, alto].
// ---------------------------------------------------------------------------
const ESQUINAS = [[0, 0, 30, 30], [70, 0, 30, 30], [70, 70, 30, 30], [0, 70, 30, 30]];
const BRAZO_CERRADO = { N: [30, 0, 40, 30], S: [30, 70, 40, 30], E: [70, 30, 30, 40], O: [0, 30, 30, 40] };
const TAPA = { N: [30, 0, 40, 2], S: [30, 98, 40, 2], E: [98, 30, 2, 40], O: [0, 30, 2, 40] }; // puertas y fin de rampa
const PLANO = { N: [30, 30, 40, 0], S: [30, 70, 40, 0], E: [70, 30, 0, 40], O: [30, 30, 0, 40] }; // flechas, barandas, tuneles

export function solidosFijos(p) {
  const r = [...ESQUINAS, ...LADOS.filter((a) => !p.brazos.includes(a)).map((a) => BRAZO_CERRADO[a])];
  if (p.rampa) r.push(TAPA[p.rampa]);
  return r;
}

// ---------------------------------------------------------------------------
// 3. Movimiento: un eje a la vez, recortando contra la CARA FRONTAL de cada muro.
//    - Permite deslizarse por las paredes (el eje libre sigue avanzando).
//    - No atraviesa muros finos a ninguna velocidad.
//    - Si algo quedara encima del carro, puede salir: nunca se queda pegado.
//    - muro.solo = 'N'|'S'|'E'|'O' -> muro direccional: solo frena al que va en ese sentido.
// ---------------------------------------------------------------------------
export function moverEje(caja, eje, delta, muros) {
  if (!delta) return 0;
  const [p, q, tp, tq] = eje === 'x' ? ['x', 'y', 'w', 'h'] : ['y', 'x', 'h', 'w'];
  const sentido = eje === 'x' ? (delta > 0 ? 'E' : 'O') : delta > 0 ? 'S' : 'N';
  for (const m of muros) {
    if (m.solo && m.solo !== sentido) continue;
    if (caja[q] + caja[tq] <= m[q] + EPS || caja[q] >= m[q] + m[tq] - EPS) continue; // no esta enfrente
    if (delta > 0) {
      const d = m[p] - (caja[p] + caja[tp]);
      if (d >= -EPS && d < delta) delta = Math.max(0, d);
    } else {
      const d = m[p] + m[tp] - caja[p];
      if (d <= EPS && d > delta) delta = Math.min(0, d);
    }
  }
  caja[p] += delta;
  return delta;
}

// ---------------------------------------------------------------------------
// 4. Mundo: bloques, puerta que se cierra detras, flechas, puentes y tuneles
// ---------------------------------------------------------------------------
const DA_LLAVE = (item) => item === 'llaveN' || item === 'jefe1'; // el jefe suelta una al morir
/** Casilla de la primera boca del tunel al que pertenece la boca `p`, o null si `p` no es una boca valida (una salida suelta no tiene cierre). */
export function idTunel(rejilla, p) {
  const ex = p.item === 'tunelSalida' ? p.tx - 2 : p.item === 'tunel' || p.item === 'tunelMeta' ? p.tx : null;
  return ex !== null && /^tunel(Meta)?$/.test(rejilla.get(ex + ',' + p.ty)?.item) ? ex + ',' + p.ty : null;
}

export class Mundo {
  constructor(nivelV1) {
    this.rejilla = new Map();
    for (const p of nivelV1.pistas) {
      const tx = p.x / TAM, ty = p.y / TAM;
      this.rejilla.set(tx + ',' + ty, { tx, ty, bloque: p.bloque, item: p.item, ...descomponerModelo(p.modelo) });
    }
    this.carro = { x: nivelV1.startX, y: nivelV1.startY, w: CARRO, h: CARRO };
    this.actual = this.pistaBajo(); // ultima pista en la que el carro entro por completo
    this.bloqueActivo = this.actual.bloque;
    this.fase = 'activo'; // 'entrando' = cruzo una flecha desde otro bloque y aun no llega al centro
    this.puerta = null; // { pista, lado } puerta cerrada tras el carro
    this.descubiertos = new Set([this.bloqueActivo]);
    this.ejePuente = null; // 'H' | 'V' mientras esta en un puente
    this.llaves = 0;
    this.recogidas = new Set();
    this.abiertos = new Set(); // tuneles abiertos: gastan una llave y quedan abiertos el resto del nivel
    this.meta = false;
  }
  pista(tx, ty) { return this.rejilla.get(tx + ',' + ty); }
  pistaBajo() { return this.pista(Math.floor((this.carro.x + CARRO / 2) / TAM), Math.floor((this.carro.y + CARRO / 2) / TAM)); }

  muros() {
    const out = [], c = this.carro, M = 30; // margen > avance maximo por paso
    for (let ty = Math.floor((c.y - M) / TAM); ty <= Math.floor((c.y + CARRO + M) / TAM); ty++)
      for (let tx = Math.floor((c.x - M) / TAM); tx <= Math.floor((c.x + CARRO + M) / TAM); tx++) {
        const p = this.pista(tx, ty);
        const poner = ([x, y, w, h], solo) => out.push({ x: tx * TAM + x, y: ty * TAM + y, w, h, solo });
        if (!p) { poner([0, 0, TAM, TAM]); continue; } // hueco sin pista = solido
        solidosFijos(p).forEach((r) => poner(r));
        p.flechas.forEach((a) => poner(PLANO[a], a)); // no se puede SALIR por un brazo con flecha
        if (this.puerta?.pista === p) poner(TAPA[this.puerta.lado]);
        if (p.tipo === 'puente' && p === this.actual && this.ejePuente)
          for (const a of this.ejePuente === 'H' ? ['N', 'S'] : ['E', 'O']) poner(PLANO[a], a);
        const tunel = idTunel(this.rejilla, p);
        if (tunel && !this.abiertos.has(tunel)) { const a = p.item === 'tunelSalida' ? 'O' : 'E'; poner(PLANO[a], a); }
      }
    return out;
  }

  paso(dx, dy) {
    const muros = this.muros(), c = this.carro;
    moverEje(c, 'x', dx, muros);
    moverEje(c, 'y', dy, muros);
    const t = this.pistaBajo(), lx = c.x - t.tx * TAM, ly = c.y - t.ty * TAM;
    const dentro = (a, b) => lx >= a && ly >= a && lx + CARRO <= b && ly + CARRO <= b;
    if (t !== this.actual && dentro(3, 97)) this.entrar(t); // 3 px: la puerta mide 2
    if (dentro(30, 70)) this.centro(t);
  }
  entrar(t) {
    const a = this.actual;
    const lado = t.tx > a.tx ? 'O' : t.tx < a.tx ? 'E' : t.ty > a.ty ? 'N' : 'S'; // lado por el que entro
    this.actual = t;
    this.ejePuente = t.tipo === 'puente' ? ('EO'.includes(lado) ? 'H' : 'V') : null;
    if (t.bloque === this.bloqueActivo) return;
    this.bloqueActivo = t.bloque;
    this.puerta = { pista: t, lado };
    this.fase = t.flechas.includes(lado) ? 'entrando' : 'activo';
    if (this.fase === 'activo') this.descubiertos.add(t.bloque);
  }
  centro(t) {
    if (this.fase === 'entrando') { this.fase = 'activo'; this.puerta = null; this.descubiertos.add(t.bloque); }
    if (DA_LLAVE(t.item) && !this.recogidas.has(t)) { this.recogidas.add(t); this.llaves++; }
    if (t.item === 'pasarNivel') this.meta = true;
  }
  usarLlave() { // solo con el carro en el centro de una boca cerrada; si no abre nada, no se gasta
    const p = this.actual, tunel = idTunel(this.rejilla, p), lx = this.carro.x - p.tx * TAM, ly = this.carro.y - p.ty * TAM;
    if (!this.llaves || !tunel || this.abiertos.has(tunel) || lx < 30 || ly < 30 || lx + CARRO > 70 || ly + CARRO > 70) return false;
    this.llaves--;
    this.abiertos.add(tunel);
    return true;
  }
}

/** Datos del minimapa: solo casillas de bloques descubiertos y sus salidas por explorar. */
export function resumenMapa(m) {
  const casillas = [...m.rejilla.values()].filter((p) => m.descubiertos.has(p.bloque)), salidas = [];
  for (const p of casillas) for (const a of p.brazos) {
    const q = m.pista(p.tx + VECINO[a][0], p.ty + VECINO[a][1]);
    if (!p.flechas.includes(a) && q && !m.descubiertos.has(q.bloque) && q.brazos.includes(OPUESTO[a]) && q.rampa !== OPUESTO[a]) salidas.push({ x: p.tx, y: p.ty, lado: a });
  }
  return { casillas: casillas.map((p) => ({ x: p.tx, y: p.ty, activo: p.bloque === m.bloqueActivo })), salidas };
}

/** Rectangulo que ocupan las pistas, en casillas. Se calcula una vez al cargar el nivel. */
export function limites(rejilla) {
  const xs = [...rejilla.values()].map((p) => p.tx), ys = [...rejilla.values()].map((p) => p.ty), x = Math.min(...xs), y = Math.min(...ys);
  return { x, y, ancho: Math.max(...xs) - x + 1, alto: Math.max(...ys) - y + 1 };
}
/** Ventana del minimapa (lado fijo en px). Nivel pequeno: entra entero. Grande: sigue al carro y se detiene en los bordes. cx, cy en casillas. */
export function ventanaMapa(lim, cx, cy, PX = 180, VISTA = 15) {
  const mayor = Math.max(lim.ancho, lim.alto), casilla = mayor <= VISTA ? Math.min(24, Math.floor(PX / mayor)) : PX / VISTA, lado = PX / casilla;
  const eje = (ini, dim, c) => (dim <= lado ? ini + (dim - lado) / 2 : Math.min(Math.max(c - lado / 2, ini), ini + dim - lado));
  return { x: eje(lim.x, lim.ancho, cx), y: eje(lim.y, lim.alto, cy), lado, casilla };
}

// ---------------------------------------------------------------------------
// 5. Analisis de nivel: busqueda sobre estados (pista, puerta cerrada, llaves recogidas, tuneles abiertos, entrada al puente)
//    Es la base del validador del editor (T1.4).
// ---------------------------------------------------------------------------
export function analizar(nivelV1, { conSalto = true, conRampas = true } = {}) {
  const g = new Mundo(nivelV1).rejilla;
  const hueco = (p) => p.tipo === 'abismo' || p.tipo === 'agua';
  const id = (p) => p.tx + ',' + p.ty;
  const clave = (s) => [id(s.p), s.puerta, s.recogidas, s.abiertos, s.p.tipo === 'puente' ? s.por : ''].join('|');
  // Llaves y tuneles como mascaras de bits: gastar una llave es una decision, asi que ambas forman parte del estado.
  const bits = (lista) => new Map(lista.map((k, i) => [k, 1 << i])), unos = (n) => { let c = 0; for (; n; n &= n - 1) c++; return c; };
  const bitLlave = bits([...g.values()].filter((p) => DA_LLAVE(p.item)).map(id));
  const bitTunel = bits([...new Set([...g.values()].map((p) => idTunel(g, p)).filter(Boolean))]);
  const sucesores = ({ p, puerta, recogidas, abiertos, por }) => {
    const out = [], boca = bitTunel.get(idTunel(g, p)) ?? 0, cerrada = boca && !(abiertos & boca);
    if (cerrada && unos(recogidas) > unos(abiertos)) out.push({ p, puerta, recogidas, abiertos: abiertos | boca, por, abre: true });
    for (const a of p.brazos) {
      if (p.flechas.includes(a) || puerta === id(p) + a) continue;
      if (p.tipo === 'puente' && por && por !== OPUESTO[a]) continue;
      if (cerrada && a === (p.item === 'tunelSalida' ? 'O' : 'E')) continue;
      const [vx, vy] = VECINO[a], salta = p.rampa === a;
      if (salta && !conRampas) continue;
      // Una rampa lanza a la casilla siguiente; con salto, a la de despues, haya lo que haya en medio (5.6).
      for (const lejos of salta && conSalto ? [1, 2] : [1]) {
        const q = g.get(p.tx + lejos * vx + ',' + (p.ty + lejos * vy));
        if (!q || hueco(q)) continue;
        if (!salta && (!q.brazos.includes(OPUESTO[a]) || q.rampa === OPUESTO[a])) continue;
        const cambia = q.bloque !== p.bloque;
        out.push({
          p: q, por: OPUESTO[a],
          puerta: !cambia ? puerta : salta ? '' : id(q) + OPUESTO[a],
          recogidas: recogidas | (bitLlave.get(id(q)) ?? 0), abiertos,
        });
      }
    }
    return out;
  };
  const ini = { p: g.get(Math.floor(nivelV1.startX / TAM) + ',' + Math.floor(nivelV1.startY / TAM)), puerta: '', recogidas: 0, abiertos: 0, por: '' };
  const vistos = new Map([[clave(ini), ini]]), padre = new Map([[clave(ini), null]]), previos = new Map();
  let ruta = null;
  for (let cola = [ini]; cola.length; ) {
    const sig = [];
    for (const s of cola) {
      if (!ruta && s.p.item === 'pasarNivel') { ruta = []; for (let k = clave(s); k; k = padre.get(k)) ruta.unshift(vistos.get(k)); }
      for (const n of sucesores(s)) {
        const k = clave(n);
        if (!previos.has(k)) previos.set(k, []);
        previos.get(k).push(clave(s));
        if (!vistos.has(k)) { vistos.set(k, n); padre.set(k, clave(s)); sig.push(n); }
      }
    }
    cola = sig;
  }
  const buenos = new Set([...vistos].filter(([, s]) => s.p.item === 'pasarNivel').map(([k]) => k));
  for (let f = [...buenos]; f.length; ) { const h = []; for (const k of f) for (const r of previos.get(k) ?? []) if (!buenos.has(r)) { buenos.add(r); h.push(r); } f = h; }
  // Gastar la llave en un tunel que deja la meta fuera de alcance se avisa aparte, sin contar todo lo que viene despues.
  const malGasto = new Set(), sinSalida = new Set(), hechos = new Set([clave(ini)]);
  for (const pila = [ini]; pila.length; ) {
    const s = pila.pop(), bueno = buenos.has(clave(s));
    if (!bueno) sinSalida.add(`(${id(s.p)}) bloque ${s.p.bloque}`);
    for (const n of sucesores(s)) {
      const k = clave(n);
      if (n.abre && bueno && !buenos.has(k)) malGasto.add(`(${id(n.p)})`);
      else if (!hechos.has(k)) { hechos.add(k); pila.push(n); }
    }
  }
  const alcanzadas = new Set([...vistos.values()].map((s) => id(s.p)));
  const bloquesVistos = new Set([...vistos.values()].map((s) => s.p.bloque));
  const bloquesPerdidos = [...new Set([...g.values()].map((p) => p.bloque))].filter((b) => !bloquesVistos.has(b));
  return { ruta, pistasRuta: ruta && ruta.filter((s) => !s.abre).length, sinSalida: [...sinSalida], malGasto: [...malGasto], estados: vistos.size, bloquesPerdidos, alcanzadas: alcanzadas.size, total: g.size };
}

// ---------------------------------------------------------------------------
// 6. Comprobaciones (solo al ejecutar este archivo)
// ---------------------------------------------------------------------------
function comprobarCatalogo() {
  const dir = new URL('src/main/java/com/warlux/domain/pistas/modelo/', RAIZ);
  if (!fs.existsSync(dir)) return console.log('catalogo: fuentes Java no encontradas, se omite');
  const raster = (rs) => { const g = new Uint8Array(1e4); for (const [x, y, w, h] of rs) for (let j = y; j < y + h; j++) g.fill(1, j * 100 + x, j * 100 + x + w); return g; };
  const L = { Norte: 'N', Sur: 'S', Este: 'E', Oeste: 'O' };
  let bien = 0, total = 0;
  for (const f of fs.readdirSync(dir)) {
    if (f === 'Modelo.java') continue;
    total++;
    const src = fs.readFileSync(new URL(f, dir), 'utf8'), p = descomponerModelo(src.match(/nombre = "(\w+)"/)[1]);
    const rects = [...src.matchAll(/(\w+) = new Rectangle\(([^)]*)\)/g)].map((m) => [m[1], m[2].split(',').map(Number)]);
    const v1 = raster(rects.filter(([n]) => n.startsWith('colision')).map(([, r]) => r)), v2 = raster(solidosFijos(p));
    const flechasV1 = /interseccion = true/.test(src) ? rects.filter(([n]) => /^paseInterseccion|Condicional$/.test(n)).map(([n]) => L[n.match(/Norte|Sur|Este|Oeste/)[0]]).sort().join('') : '';
    if (v1.every((x, i) => x === v2[i]) && flechasV1 === [...p.flechas].sort().join('')) bien++;
    else console.log('  DISTINTO', f);
  }
  console.log(`catalogo: ${bien}/${total} modelos identicos a las clases Java`);
}

/** Una llave y dos tuneles: gastarla en el de la izquierda deja la meta fuera de alcance. */
function comprobarMalGasto() {
  const P = (x, modelo, item = '', y = 1) => ({ x: x * TAM, y: y * TAM, modelo, item, bloque: '1' });
  const nivel = { startX: 340, startY: 140, pistas: [P(0, 'pRectaTunel', 'tunel'), P(1, 'pRectaTunel'), P(2, 'pRectaTunel', 'tunelSalida'), P(3, 'pInterseccionTS'), P(3, 'pRectaV', 'llaveN', 2), P(4, 'pRectaTunel', 'tunelMeta'), P(5, 'pRectaTunel', 'pasarNivel'), P(6, 'pRectaTunel', 'tunelSalida')] };
  const a = analizar(nivel);
  console.log(`llave mal gastada: ${a.ruta && a.malGasto.join() === '(2,1)' && !a.sinSalida.length ? 'detectada' : 'FALLO ' + JSON.stringify([a.malGasto, a.sinSalida])}`);
}

function conducir(nivel, ruta, vel) {
  const m = new Mundo(nivel), v = vel / 60, c = m.carro, avance = (d) => Math.sign(d) * Math.min(Math.abs(d), v);
  let pasos = 0;
  const mapa = new Set([resumenMapa(m).casillas.length]); // casillas del minimapa tras cada bloque nuevo
  for (const { p, abre } of ruta) {
    if (abre) { if (!m.usarLlave()) return `LA LLAVE NO ABRE en (${p.tx},${p.ty})`; continue; }
    const gx = p.tx * TAM + 40, gy = p.ty * TAM + 40;
    for (let n = 0; Math.abs(c.x - gx) > 0.01 || Math.abs(c.y - gy) > 0.01; n++) {
      if (n > 400) return `ATASCADO en (${p.tx},${p.ty})`;
      m.paso(avance(gx - c.x), avance(gy - c.y));
      pasos++;
      mapa.add(resumenMapa(m).casillas.length);
    }
  }
  return `meta=${m.meta}, llaves restantes ${m.llaves}, en ${(pasos / 60).toFixed(1)} s de juego; minimapa: ${[...mapa].join(' ')} casillas`;
}

function aleatorio(nivel, pasos) {
  const m = new Mundo(nivel), c = m.carro;
  for (const p of m.rejilla.values()) if (idTunel(m.rejilla, p)) m.abiertos.add(idTunel(m.rejilla, p));
  let s = 7, dx = 0, dy = 0, mal = 0, fuera = 0;
  const lim = limites(m.rejilla);
  const r = () => (s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  for (let i = 0; i < pasos; i++) {
    if (i % 17 === 0) { dx = Math.floor(r() * 3) - 1; dy = Math.floor(r() * 3) - 1; }
    m.paso((dx * 188) / 60, (dy * 188) / 60);
    const t = m.pistaBajo(), v = ventanaMapa(lim, c.x / TAM, c.y / TAM);
    if (c.x / TAM < v.x || c.y / TAM < v.y || (c.x + CARRO) / TAM > v.x + v.lado || (c.y + CARRO) / TAM > v.y + v.lado) fuera++;
    for (const [x, y, w, h] of solidosFijos(t)) {
      const X = t.tx * TAM + x, Y = t.ty * TAM + y;
      if (c.x < X + w - 1e-3 && c.x + CARRO > X + 1e-3 && c.y < Y + h - 1e-3 && c.y + CARRO > Y + 1e-3) mal++;
    }
  }
  return `${mal} penetraciones de muro, ${fuera} veces fuera del minimapa (nivel ${lim.ancho}x${lim.alto}, casilla ${ventanaMapa(lim, 0, 0).casilla} px)`;
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].replaceAll('\\', '/').split('/').pop())) {
  comprobarCatalogo();
  comprobarMalGasto();
  for (const nivel of JSON.parse(fs.readFileSync(NIVELES, 'utf8')).niveles) {
    const a = analizar(nivel), sin = analizar(nivel, { conSalto: false });
    console.log(`\n[${nivel.idNivel}] ruta a la meta: ${a.ruta ? a.pistasRuta + ' pistas' : 'NO HAY'}; alcanzables ${a.alcanzadas}/${a.total}`);
    console.log('  bloques nunca alcanzados:', a.bloquesPerdidos.join(', ') || 'ninguno');
    console.log('  sin salida (con salto):', a.sinSalida.join('; ') || 'ninguna');
    console.log('  sin salida (sin salto):', sin.sinSalida.join('; ') || 'ninguna');
    console.log('  gastar aqui la llave deja sin meta:', a.malGasto.join('; ') || 'en ninguna boca');
    const { ruta } = analizar(nivel, { conRampas: false });
    if (ruta) for (const vel of [188, 600, 1500]) console.log(`  bot a ${vel} px/s: ${conducir(nivel, ruta, vel)}`);
    else console.log('  bot: todas las rutas usan rampas, que este prototipo no simula');
    console.log(`  60000 pasos aleatorios: ${aleatorio(nivel, 60000)}`);
  }
}
