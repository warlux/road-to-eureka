// Une el HUD, los menús y las teclas de pausa con la escena del nivel (plan, T4.3 y T4.4).
import type { Fin } from '../nucleo/sim/estado.ts';
import { elemento } from './dom.ts';
import type { EscenaNivel } from './EscenaNivel.ts';
import { Hud } from './Hud.ts';
import './interfaz.css';
import { Menu, type DatosMenu, type Opcion } from './Menu.ts';
import { pantallaSegun, siguientePantalla, type Aviso, type Pantalla } from './pantallas.ts';
import { textoDinero } from './resumenHud.ts';
import type { Teclas } from './teclas.ts';

// El overworld (T6.1) y el menú principal (T6.2) aún no existen.
const AUN_NO = 'más adelante';
const SALIR_AL_MAPA: Opcion = { texto: 'Salir al mapa', nota: AUN_NO };

export class Interfaz {
  readonly #teclas: Teclas;
  readonly #hud: Hud;
  readonly #menu: Menu;
  #pantalla: Pantalla = 'juego';
  #escena: EscenaNivel | null = null;

  constructor(contenedor: HTMLElement, teclas: Teclas) {
    this.#teclas = teclas;
    const capa = elemento('div', 'interfaz');
    contenedor.append(capa);
    this.#hud = new Hud(capa);
    this.#menu = new Menu(capa);
    const sinFoco = (): void => this.#avisar('sinFoco');
    window.addEventListener('blur', sinFoco);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) sinFoco();
    });
  }

  /** La simulación no avanza. */
  get enPausa(): boolean {
    return this.#pantalla !== 'juego';
  }

  /** Tras cada fotograma, también en pausa. */
  mostrar(escena: EscenaNivel): void {
    this.#escena = escena;
    const { estado } = escena.sim;
    this.#ir(pantallaSegun(this.#pantalla, estado.fin));
    for (const orden of this.#teclas.leerOrdenes()) this.#avisar(orden);
    this.#hud.mostrar(estado);
  }

  #avisar(aviso: Aviso): void {
    if (this.#escena) this.#ir(siguientePantalla(this.#pantalla, aviso));
  }

  #ir(pantalla: Pantalla): void {
    if (pantalla === this.#pantalla) return;
    this.#pantalla = pantalla;
    if (pantalla !== 'juego') {
      this.#menu.abrir(this.#datosMenu(pantalla));
      return;
    }
    this.#menu.cerrar();
    this.#teclas.leer(); // lo pulsado en el menú no llega al juego; lo que siga pulsado, sí
  }

  #reiniciar = (): void => {
    this.#escena?.empezar();
    this.#ir('juego');
  };

  #datosMenu(pantalla: 'pausa' | Fin): DatosMenu {
    const { jugador, descubiertos } = this.#escena!.sim.estado;
    switch (pantalla) {
      case 'pausa':
        return {
          titulo: 'Pausa',
          clase: 'pausa',
          opciones: [
            { texto: 'Continuar', nota: 'Esc', accion: () => this.#ir('juego') },
            { texto: 'Reiniciar nivel', accion: this.#reiniciar },
            SALIR_AL_MAPA,
          ],
        };
      case 'gameOver':
        return {
          titulo: 'GAME OVER',
          clase: 'game-over',
          lineas: ['No quedan vidas'],
          opciones: [{ texto: 'Reintentar', accion: this.#reiniciar }, { texto: 'Volver al menú', nota: AUN_NO }],
        };
      case 'nivelCompleto':
        return {
          titulo: '¡Nivel completo!',
          clase: 'completo',
          lineas: [`Dinero: ${textoDinero(jugador.dinero)}`, `Bloques descubiertos: ${descubiertos.length}`],
          opciones: [{ texto: 'Jugar otra vez', accion: this.#reiniciar }, SALIR_AL_MAPA],
        };
    }
  }
}
