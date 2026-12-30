import { describe, expect, test } from 'vitest';
import { Documento } from '../src/editor/documento.ts';
import { prepararPrueba } from '../src/editor/salida.ts';
import { Validador, type Pedido, type Respuesta } from '../src/editor/Validador.ts';
import { AlmacenEnMemoria } from '../src/juego/prueba.ts';
import { analizar } from '../src/nucleo/analisis.ts';
import type { Nivel } from '../src/nucleo/nivel.ts';
import { desdeModeloV1, LADOS } from '../src/nucleo/pistas.ts';
import { jugadorInicial } from '../src/nucleo/sim/estado.ts';
import { Simulacion } from '../src/nucleo/sim/Simulacion.ts';
import { crearAzar } from './comandosAlAzar.ts';
import { eureka, nivel, original, pista } from './niveles.ts';

describe('Validador', () => {
  class Falso {
    onmessage: ((e: MessageEvent) => unknown) | null = null;
    onerror: ((e: ErrorEvent) => unknown) | null = null;
    readonly pedidos: Pedido[] = [];
    terminado = false;
    postMessage(p: Pedido): void {
      this.pedidos.push(p);
    }
    terminate(): void {
      this.terminado = true;
    }
    responder(numero: number): void {
      this.onmessage?.({ data: { numero, avisos: [], parcial: false } } as MessageEvent);
    }
  }
  const montar = () => {
    const falsos: Falso[] = [];
    const llegadas: [string, Respuesta | null][] = [];
    const validador = new Validador(() => {
      falsos.push(new Falso());
      return falsos.at(-1)! as unknown as Worker;
    });
    const pedir = (nombre: string): void => validador.pedir(nivel([]), (r) => llegadas.push([nombre, r]));
    return { falsos, llegadas, validador, pedir };
  };

  test('una respuesta vieja no pisa a la nueva, llegue cuando llegue', () => {
    const { falsos, llegadas, validador, pedir } = montar();
    pedir('a');
    pedir('b');
    expect(falsos[0]!.terminado).toBe(true); // no se espera a que acabe
    falsos[0]!.responder(1);
    expect([llegadas, validador.ocupado]).toEqual([[], true]);
    falsos[1]!.responder(2);
    falsos[0]!.responder(1);
    falsos[1]!.responder(2);
    expect(llegadas.map(([n]) => n)).toEqual(['b']);
    expect(validador.ocupado).toBe(false);
  });

  test('desocupado, el mismo trabajador vale para el siguiente', () => {
    const { falsos, llegadas, pedir } = montar();
    pedir('a');
    falsos[0]!.responder(1);
    pedir('b');
    falsos[0]!.responder(1); // repetida y vieja
    falsos[0]!.responder(2);
    expect(falsos).toHaveLength(1);
    expect(llegadas.map(([n]) => n)).toEqual(['a', 'b']);
  });

  test('si falla se dice, y se puede volver a pedir; cancelar no avisa', () => {
    const { falsos, llegadas, validador, pedir } = montar();
    pedir('a');
    falsos[0]!.onerror?.({} as ErrorEvent);
    expect(llegadas).toEqual([['a', null]]);
    pedir('b');
    validador.cancelar();
    falsos[1]!.responder(2);
    expect(llegadas).toHaveLength(1);
    pedir('c');
    falsos[2]!.responder(3);
    expect(llegadas.map(([n]) => n)).toEqual(['a', 'c']);
  });
});

describe('secreto al que no se llega', () => {
  const secretos = (n: Nivel) => analizar(n).avisos.filter((a) => a.codigo === 'secretoInalcanzable');

  test('es un aviso leve con sus casillas; los de n1 se alcanzan', () => {
    const base = [pista(0, 0, 'E'), pista(1, 0, 'EO', { secreto: true }), ...eureka(2, 0)];
    expect(secretos(nivel(base))).toEqual([]);
    expect(secretos(nivel([...base, pista(9, 9, 'E', { secreto: true })]))).toMatchObject([{ importancia: 'leve', casillas: [{ x: 9, y: 9 }], mensaje: expect.stringContaining('1 casilla con secreto') }]);
    expect(secretos(original('n1'))).toEqual([]);
  });
});

describe('probar', () => {
  const abismo = { ...desdeModeloV1('pAbismo'), x: 3, y: 0, bloque: '1' };
  const base = nivel([pista(0, 0, 'E'), pista(1, 0, 'O'), abismo], { inicio: { x: 0, y: 0 } });
  const motivo = (n: Nivel, desde = null as { x: number; y: number } | null) => {
    const r = prepararPrueba(n, desde);
    return 'motivo' in r ? r.motivo : null;
  };

  test('desde el inicio o desde la casilla elegida, sin tocar el nivel que se edita', () => {
    expect(prepararPrueba(base, null)).toEqual({ nivel: base });
    expect(prepararPrueba(base, { x: 1, y: 0 })).toEqual({ nivel: { ...base, inicio: { x: 1, y: 0 } } });
    expect(base.inicio).toEqual({ x: 0, y: 0 });
    expect(motivo({ ...base, inicio: undefined }, { x: 1, y: 0 })).toBeNull();
  });

  test('lo que no se puede empezar se explica, con su casilla', () => {
    expect(motivo({ ...base, inicio: undefined })).toContain('no tiene inicio');
    expect(motivo({ ...base, inicio: { x: 5, y: 5 } })).toContain('(5, 5)');
    expect(motivo(base, { x: 7, y: 7 })).toContain('La casilla (7, 7) no tiene pista');
    expect(motivo(base, { x: 3, y: 0 })).toContain('un abismo');
  });

  test('un nivel hecho al azar, con todos sus defectos, se puede jugar sin que falle nada', () => {
    let probados = 0;
    for (let semilla = 1; semilla <= 25; semilla++) {
      const azar = crearAzar(semilla);
      const doc = new Documento(semilla % 2 ? original('n0') : { id: 'x', ancho: 8, alto: 8, pistas: [] });
      for (let i = 0; i < 120; i++) doc.aplicar(azar.comando(doc.nivel));
      analizar(doc.nivel, { limiteEstados: 2000 });
      for (let vez = 0; vez < 4 && doc.nivel.pistas.length; vez++) {
        const lista = prepararPrueba(doc.nivel, doc.nivel.pistas[azar.entre(0, doc.nivel.pistas.length - 1)]!);
        if ('motivo' in lista) continue;
        const sim = new Simulacion(lista.nivel, jugadorInicial({ salto: 9, tnt: 9, sierra: 9, llaveN: 3, escudo: 3 }), semilla);
        let lado = LADOS[0]!;
        for (let paso = 0; paso < 900; paso++) {
          if (paso % 30 === 0) lado = LADOS[azar.entre(0, 3)]!; // da tiempo a cruzar una pista
          const [dx, dy] = { N: [0, -1], S: [0, 1], E: [1, 0], O: [-1, 0] }[lado] as [0, 0];
          sim.paso({ dx, dy, mira: lado, usarItem: !azar.entre(0, 30), siguienteItem: !azar.entre(0, 20), elegir: null });
        }
        probados++;
      }
    }
    expect(probados).toBeGreaterThan(60);
  });

  test('el almacén de la prueba empieza con lo que se le da y no sale de la memoria', () => {
    const copia = { 'opciones:sonido': '{"volumen":30}' };
    const almacen = new AlmacenEnMemoria(copia);
    almacen.setItem('opciones:sonido', '{"volumen":10}');
    almacen.setItem('partida', 'x');
    expect([almacen.getItem('opciones:sonido'), almacen.getItem('nada'), almacen.length, almacen.key(1)]).toEqual(['{"volumen":10}', null, 2, 'partida']);
    expect(copia).toEqual({ 'opciones:sonido': '{"volumen":30}' });
    almacen.removeItem('partida');
    expect(almacen.copia).toEqual({ 'opciones:sonido': '{"volumen":10}' });
  });
});
