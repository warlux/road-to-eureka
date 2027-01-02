# Road to Eureka

Juego de laberintos para navegador: un auto descubre el mapa zona a zona hasta llegar al túnel EUREKA.

**Jugar:** https://warlux.github.io/road-to-eureka/, con teclado o, en un celular, con el dedo. Los niveles se crean mejor en una computadora.

Lo que cambia en cada versión está en [CHANGELOG.md](CHANGELOG.md).

La primera versión, en Java Swing, está en [JuegoJava](https://github.com/warlux/JuegoJava).

## Cómo arrancarlo

Requiere Node 26 (sirven también 24 y 22.12+).

| Comando | Qué hace |
|---|---|
| `npm install` | Descarga las dependencias (una vez, y cuando cambien) |
| `npm run dev` | Servidor local en http://localhost:5173 (juego). Con `?dev`, `http://localhost:5173/?dev`, el editor de los niveles del juego |
| `npm test` | Ejecuta las pruebas |
| `npm run tipos` | Revisa los tipos sin generar archivos |
| `npm run pantalla` | Abre el juego en un navegador sin ventana y comprueba lo que se ve. Necesita Chrome o Edge |
| `npm run verificar` | Tipos, pruebas, compilación y pruebas en pantalla |

## Controles

| Tecla | Qué hace |
|---|---|
| Flechas o WASD | Mover |
| Espacio | Usar el item elegido. Tras perder una vida, pasado un segundo, seguir sin esperar |
| 1 a 5 | Elegir directamente una casilla de items |
| Q o Control | Pasar al siguiente item que se tenga. Con WASD, mejor Q: Control+W cierra la pestaña del navegador |
| N | Silenciar y volver a oír. El volumen está en Opciones, en la portada y en la pausa |
| M | Abrir y cerrar el mapa del nivel, con el juego en pausa. En el mapa del mundo, explorarlo con las flechas; también se arrastra con el ratón |
| Escape | Pausa, en un nivel y en el mapa del mundo. En los menús, volver un paso atrás |
| Enter | Aceptar, y entrar en un nivel desde el mapa del mundo. También se puede con el ratón |

**Con el dedo.** Apoya el pulgar izquierdo en cualquier sitio de la mitad izquierda y empuja hacia donde quieras ir. A la derecha, el botón verde usa el objeto elegido, y tocar un objeto lo elige. Vale con el teléfono de pie o tumbado. Con una tecla o con el ratón se vuelve al modo de siempre.

**¿Primera vez?** Ve a la derecha: en la **Escuela de manejo** se aprende a jugar en unos dos minutos. No es obligatoria (hacia arriba está el Nivel 1), se puede repetir, y no da ni quita nada de la partida.

Las teclas no se recuerdan en pantalla. Están en **Opciones → Controles**, y ahí mismo se puede encender **Teclas en pantalla**. En la Escuela de manejo se ven siempre.

## Editor de niveles

El editor tiene dos modos. Se maneja igual en los dos:

| Modo | Cómo se entra | Qué edita | Dónde se guarda |
|---|---|---|---|
| **Normal**, para cualquier jugador | Portada → **Mis niveles** | Los que hace el jugador | En su navegador |
| **Desarrollo** | http://localhost:5173 → **Editor**, o directamente http://localhost:5173/editor.html?dev&nivel=n1 | Los del juego | En `src/datos/niveles` |

Sin `?dev` no se ve ningún nivel del juego. Quien entró con `?dev` pasa de un modo a otro, y copia niveles entre ellos, con los botones del panel **Nivel**, a la derecha, cuando no hay nada elegido.

**La primera vez** se ofrece un tutorial de dos minutos: se construye un nivel, y se puede jugar cuando se quiera. Se repite desde **Ayuda**.

**Para saber qué hace algo:** pulsa **Ayuda**, arriba, o la tecla `?`, y luego cualquier botón, pieza o casilla: el editor cuenta para qué sirve en vez de hacerlo. Nada cambia mientras está puesta. Se quita con `Escape`, con `?` o con su botón. Con el teclado, el tabulador pasa de una cosa a otra y las flechas, de casilla en casilla. Los textos están en `src/editor/ayuda.ts`.

### Mis niveles

1. **Crear nivel**, y arrastra para trazar. El inicio se pone solo en la primera pista.
2. Pon el **Túnel EUREKA**, en Especiales, junto al final del camino: se une solo. Lo hay tumbado y de pie, para caminos que van de arriba abajo. Pon también una **Llave**, en Objetos.
3. `F5` lo prueba. El nombre se cambia arriba, y `Ctrl + S` guarda.
4. **Mis niveles**, arriba a la izquierda, vuelve a la lista. Ahí cada nivel se puede jugar, editar, exportar y borrar. **Duplicar** está en el editor, a la derecha. Un borrado se puede deshacer durante un día.

Se juegan con 3 vidas y la bolsa vacía, y no tocan la partida. **Completado** vale para el nivel tal como estaba: si se cambia, hay que volver a llegar a EUREKA.

Los niveles son de **ese navegador y esa dirección**: en `localhost` y en `[::1]` son listas distintas, y borrar los datos del sitio los borra. **Exportar** los guarda en un archivo, que se puede importar en cualquier otro.

### Hacer un nivel del juego y ponerlo en el mapa

Con `?dev`:

1. **Crear.** Pulsa el nombre del nivel, arriba (o `O`), y elige **Nuevo**. Si vas a hacer el del siguiente nodo del mapa, elige su tarjeta, por ejemplo **n2, Crearlo**.
2. **Dibujar.** Elige **Trazo libre**, la primera pieza, y arrastra. El inicio se pone solo en la primera pista. Añade el **Túnel EUREKA**, que está en Especiales, y una **Llave** para abrirlo.
3. **Probar.** `F5` lo juega sin guardarlo, y `F5` otra vez vuelve. La línea de abajo a la derecha dice siempre qué falta.
4. **Guardar.** `Ctrl + S`. La primera vez pide el nombre, que puede ser cualquiera: de él sale el de su archivo («Nivel prueba» → `nivel-prueba.json`), y se enseña. Queda en `src/datos/niveles`.
5. **Jugarlo desde el mapa.** Basta con que su archivo se llame como su nodo: guardado como `n2`, es el Nivel 2, y se llega a él tras completar el 1. Recarga el juego si ya lo tenías abierto. Con otro nombre se juega en `http://localhost:5173/?nivel=nombre-del-archivo`.

Si el nodo sigue en «Próximamente», el nivel no tiene inicio, está marcado como de desarrollo o no se puede leer: la consola del navegador (`F12`) dice cuál. Los nodos del mapa están en `src/datos/overworld.json`.

**Si se cierra sin guardar**, al volver al editor sale una barra para recuperarlo. Para guardarlo en Git hay que hacer un commit, como con cualquier archivo.

### Zonas y casillas

- Una **zona** es un trozo del nivel que se descubre entero al entrar en él, y la puerta se cierra detrás. Cada color es una. Lo suyo está abajo a la izquierda: su número, **Nueva**, **Elegir**, **Pintar** y **Colores**. En los archivos se llama `bloque`.
- Las casillas se nombran como en el ajedrez: `G20` es la columna G y la fila 20. En los archivos, columnas y filas empiezan en 0: `G20` es `"x": 6, "y": 19`.

### Moverse y cambiar cosas

| Con Seleccionar | Qué hace |
|---|---|
| Arrastrar desde un hueco o una pista | Mover el mapa. También con las barras, la rueda y las flechas |
| Los botones de abajo a la derecha | Zoom: acercar, alejar, elegir el tamaño o **Ver entero** |
| Clic en un objeto | Elegirlo. Arrastrándolo se lleva a otra pista; si ya hay otro, se cambian el sitio |
| Clic en una pista, fuera de su objeto | Elegirla. Se marca cuál es su zona, y al lado salen sus avisos |
| Doble clic en una pista | Elegir su zona entera |
| Arrastrar lo elegido | Moverlo |
| Mayús y arrastrar, o **Selección múltiple** | Elegir un rectángulo |

El panel de la derecha enseña lo elegido y deja cambiarlo. **‹ Nivel** lo suelta y vuelve a los datos del nivel.

- **Límites, con un clic:** elige **Solo entrar** o **Compuerta**, bajo las pistas, y pulsa el brazo de una pista. O elige la pista y usa los botones que rodean su dibujo, en el panel. Otro clic lo quita.
- **Unir dos zonas:** doble clic en una y, en el panel, clic en el color de la otra.
- **Carteles:** pon un **Cartel**, en Objetos, y escribe lo que dirá el mecánico, hasta 80 caracteres. Se lee al pasar, sin parar. Entre corchetes sale como una tecla: `[Espacio]`. Los de la Escuela de manejo se retocan en http://localhost:5173/editor.html?dev&nivel=autoescuela.
- **Secretos:** hay uno de la pista, que se encuentra al entrar, y otro del objeto, al recogerlo. Una casilla puede tener los dos, y cuentan dos.

### Teclas

| Ratón o tecla | Qué hace |
|---|---|
| Arrastrar una pieza de la paleta, o elegirla y hacer clic | Ponerla. Elegida, también se pinta arrastrando; `Escape` la suelta |
| Clic derecho | Borrar el objeto y, si no hay, la pista. También arrastrando |
| T, o **Trazo libre**, y arrastrar | Trazar un camino. Se une a las pistas por las que pasa; volver atrás lo corrige |
| Con T: clic, Ctrl + clic, Mayús + clic en un brazo | Poner o quitar «solo entrar», la compuerta, o el propio brazo. Un clic donde no hay brazo lo pone |
| B | Elegir zonas enteras con un clic |
| P | Pintar zonas: clic o arrastrar pone el elegido. Mayús + clic rellena un trozo y Ctrl + clic coge el de esa pista |
| N, C | Zona nueva, y quitar o poner los colores |
| Q | El objeto o la pista elegidos son, o dejan de ser, un secreto |
| S, Z, E, I | Seleccionar, selección múltiple, borrar, inicio |
| Ctrl + C, X, V, A y Supr | Copiar, cortar, pegar, seleccionar todo y borrar lo seleccionado |
| Ctrl + Z, Ctrl + Y | Deshacer y rehacer |
| Rueda, Ctrl + rueda | Desplazarse, zoom |
| Botón central, o Espacio y arrastrar | Mover la vista. También las flechas |
| V | Abrir y cerrar la lista de avisos. Al pulsar uno se va a su casilla. Nunca impiden nada |
| F5, Mayús + F5 | Probar el nivel desde el inicio, o desde la pista seleccionada. F5 otra vez vuelve |
| O | Volver a Mis niveles. En desarrollo, la lista de niveles: abrir, crear, importar, exportar y recuperar |
| Ctrl + S, Ctrl + Mayús + S | Guardar, y guardar con otro nombre |
| 0, 1, +, − | Ver el nivel entero, al 100 %, acercar, alejar |
| ? | Poner y quitar la ayuda |
| G | Ir a una casilla, por ejemplo `G20`. También entiende `6,19` |

## Para probar, solo con `npm run dev`

- `F3` muestra la casilla y la zona del carro; `F4` muestra el panel para probar velocidad, zoom, degradado, humo y tope; `R` empieza el nivel de nuevo.
- La URL admite `?nivel=n0&saltos=9&escudos=2&sierras=5&tnts=8&llaves=3`, y también `llantas`, `fantasmas` y `vidas`. Con `?dev&abierto`, en el mapa están abiertos todos los caminos; `dinero=500000` da al menos ese dinero a la partida de desarrollo, y `piezas`, las piezas únicas de los coches. Con `coche=utilitario`, `familiar`, `todoterreno` o `llamas` se entra con ese coche, y con `&mejorado`, con todas sus mejoras; `coraza=3` y `resiste=fuego` cambian lo que tenga. Estas cuatro valen además con `?dev` en la versión compilada, y allí el `coche` se queda en la partida de desarrollo, con la coraza que le quede. También con `?dev`, `permisos=3` da permisos de chatarrería para volver a un nivel completado. El jefe está en `n0`, y en `prueba-jefe` se llega a él después de otras zonas. Con cualquiera de ellos se entra directamente, sin portada y sin tocar la partida guardada; si falta `nivel`, es `n1`, y sin cantidades la bolsa está vacía.
- `?dev` enseña en el mapa del mundo los nodos de desarrollo, como la arena del jefe (`n0`), con una partida aparte. Funciona también en la versión compilada.
- http://localhost:5173/sonidos.html tiene un botón por cada sonido del juego.
- http://localhost:5173/muestra.html enseña todas las pistas; `?lado=100` cambia su tamaño.

## Ramas

| Rama | Qué es |
|---|---|
| `main` | La versión buena, con lo último que se ha dado por terminado |
| `paridad-java` | Congelada: el juego tal como quedó al igualar la versión Java. No cambia |
| Las demás | Un cambio en marcha cada una. Al terminar se fusiona con `main` y se borra |

Para jugar a la congelada: `git switch paridad-java`, y `git switch main` para volver.

## Publicación

Cada cambio que llega a `main` se publica solo en GitHub Pages, con `.github/workflows/publicar.yml`. Antes revisa los tipos, pasa todas las pruebas y compila: si algo falla, no se publica y sigue en línea la versión anterior. Se ve en la pestaña **Actions** del repositorio.

La partida y Mis niveles se guardan en el navegador de cada persona y en cada dirección: los de `localhost` no aparecen en la web. Un nivel propio se lleva de un sitio a otro con **Exportar** e **Importar**.

## Derechos

© 2026 Warlux. Todos los derechos reservados sobre el código y los niveles. Están a la vista para que se puedan leer; no se da permiso para copiarlos, modificarlos ni publicarlos.

Usa [Phaser](https://phaser.io) y EventEmitter3, con licencia MIT: sus avisos van con el juego, en `public/licencias.txt`.

El plan de trabajo está en [docs/PLAN_MIGRACION.md](docs/PLAN_MIGRACION.md).
