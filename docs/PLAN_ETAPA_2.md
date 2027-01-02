# Plan de la etapa 2: coches, tiendas y talleres

Sigue a `PLAN_MIGRACION.md`, cuyas reglas de trabajo valen aquí igual. Desarrolla sus secciones 11.1 y 11.2; donde digan otra cosa, vale esto.

**Estado:** escrito y aprobado por el autor el 31 de diciembre de 2026. En marcha, por la fase 10.

- «Decidido» es del autor. «Propuesta» es una sugerencia para arrancar, que se confirma o se cambia jugando.
- Los números son para empezar: están en datos, no repartidos por el código.

## 1. Qué se busca

El dinero ya se recoge, pero no sirve para nada. Con esta etapa sirve para elegir: qué coche llevar, qué guardar en el maletero y cuándo reparar. El juego sigue yendo de resolver niveles, no de velocidad (D44).

**Dos reglas que no se rompen:**

1. **Todo nivel se puede completar con el coche inicial y con lo que hay dentro.** Comprar ayuda, abre atajos y secretos, pero nunca hace falta. Como el dinero es limitado, sin esta regla alguien podría quedarse atascado.
2. **Un nivel es un intento** (6.6 del otro plan). Lo que se gana o se gasta dentro, también la coraza, cuenta solo al completarlo. Las excepciones son las vidas y la grúa (3.7).

## 2. Decidido por el autor

| # | Decisión |
|---|---|
| E1 | Coraza y estabilizador son lo mismo. Queda la **coraza** |
| E2 | La coraza se gasta con los golpes y no vuelve sola: se repara pagando. La energía se llena en cada nivel, como ahora |
| E3 | Reparar es barato y proporcional a las piezas que falten |
| E4 | Una **resistencia** resta 1 a cada daño de su tipo: el de 1 no hace nada y el de 2 hace 1 |
| E5 | El escudo no lleva resistencias |
| E6 | Unos 10 vehículos, de lo cotidiano a lo extravagante. Los primeros solo se distinguen por energía y coraza. El último es un deportivo en llamas; hay otro de hielo |
| E7 | La velocidad cambia de uno a otro lo bastante para que se note: si la del inicial es 1, la del más lento es 0,75 y la del más rápido, 1,2; con todas sus mejoras de velocidad, 0,9 y 1,4. También pueden cambiar las llantas |
| E8 | Precio exponencial |
| E9 | Los de gama alta piden además una **pieza única**, una por coche, escondida como secreto en un nivel |
| E10 | Cada coche tiene sus propias mejoras, independientes entre sí, y **su número máximo de mejoras**. Cuestan más cuanto mejor es el coche |
| E11 | El coche inicial no tiene coraza **ni puede comprarla** |
| E12 | **Maletero:** cada coche lleva un número limitado de items |
| E13 | La tienda de items vende saltos, sierras, TNT y escudos. **Nunca llaves.** Cada tienda trae sus existencias, que no se reponen |
| E14 | Tres clases de sitio: tienda de items, tienda de coches y taller. Están en el mapa, y hay **varios talleres** para no ir y venir |
| E15 | El taller lo lleva el mecánico. La tienda de items, un moreno muy flaco y muy largo, con gorra, despreocupado, de pelo ondulado, buena sonrisa y cara de recién levantado. La de coches, una rubia glamurosa e interesada, joven y coqueta, con el pelo suelto y un vestido rojo ceñido al talle |
| E16 | La primera tienda, después del Nivel 2. La de coches, después del 3 o del 4 |
| E17 | **Los niveles no se repiten,** salvo con un item raro, el **permiso de chatarrería**: deja volver a jugar un nivel ya pasado, donde ya no está lo que se recogió, salvo la llave para EUREKA |
| E18 | Primera entrega: **4 coches nuevos**. Los demás salen como una sombra genérica, «Próximamente» |
| E19 | Los niveles provisionales se ven solo con `?dev` |
| E20 | Más adelante, un item que repara un par de piezas de coraza, sin pasar del máximo del coche |
| E21 | **Reiniciar un nivel o salir de él a medias cuesta una vida** |
| E22 | Cada nivel completado añade uno o varios items al azar a alguna tienda, y un mensaje avisa de que tiene existencias nuevas |
| E23 | **El GAME OVER es el fin de la partida,** salvo que se pague a la grúa del mecánico: el 20 % del oro que se tenga |
| E24 | **Las llaves negras no salen de su nivel:** en cada uno se empieza con cero |
| E25 | Habrá una **puntuación** como la de los juegos clásicos: a la vista pero discreta, y sin que el juego hable de ella. Cada GAME OVER **resta en silencio** lo que valen entre 1 y 2 niveles medianos, sin dejarla en cero de golpe, y al terminar el juego es el resultado final. Se explora más adelante (sección 6, «Después») |

## 3. Reglas

### 3.1 Daño

Un golpe pasa por este orden: **escudo** encendido (anula el golpe entero) → **resistencia** (resta 1) → **coraza** → **energía**. El abismo lo ignora todo, como ahora.

- El escudo se gasta al encenderlo y dura un golpe o 20 s; después hay que esperar 3 s para encender otro (plan de migración, 6.2). Los 20 s son para empezar: se ajustan en T13.1.
- Si a la coraza le falta para cubrir el golpe, lo que sobre va a la energía: 2 de daño con 1 de coraza quitan 1 y 1.
- Al perder una vida la energía vuelve entera. La coraza, no.
- `recibirDanio` ya es la única vía para dañar al jugador: ahí entra todo.
- Un golpe que paga la coraza sacude igual. Uno resistido entero no hace nada: ni sacude ni da la invencibilidad que sigue a un golpe de jefe.
- **Se nota distinto:** si paga la coraza, saltan chispas de metal, suena a chapa y el marcador se pone azul, no rojo. Si la resistencia deja el golpe en nada, sube desde el coche un «Daño evitado» en celeste degradado, como los mensajes de 5.17 (con el escudo no: ya se ve cómo se rompe).

| Tipo | Qué lo causa hoy |
|---|---|
| Choque | Muros y tocar a un jefe |
| Explosión | Bomba, TNT y mortero |
| Fuego | La bola de fuego del jefe |
| Hielo | Nada todavía |
| Láser | El láser del jefe. Propuesta: sin resistencia posible, para que ningún coche haga fácil a un jefe |

### 3.2 Maletero

**Propuesta: el límite es por clase de item, no en total.** Con un maletero de 3 caben 3 saltos, 3 escudos, 3 sierras y 3 TNT.

- Si de algo ya no cabe más, se queda en la pista, igual que las llantas (D48), y se puede volver por ello. Lo dice el marcador: al tope, el número va en dorado con «máx», y al pasar por encima de otro su casilla parpadea en ámbar suave, dos veces, despacio, y no repite hasta pasados 2,5 segundos. Sobre el coche sale un «Ya no cabe» pequeño, como mucho cada 5 segundos (pedido por el autor: con más texto cansaba).
- Las llaves no ocupan sitio. Las negras se quedan en su nivel (E24); la fantasma se conserva de un nivel a otro, como ahora.
- Un límite en total sería peligroso: con el maletero lleno de saltos no se podría recoger la sierra que hace falta para salir.
- El maletero más pequeño es de 3. El analizador avisa si un nivel obliga a llevar más de 3 iguales a la vez.
- Al cambiar a un coche con menos sitio, lo que no quepa **se queda en el de antes** (pedido por el autor; primero iba al taller) y espera ahí hasta que se vuelva a él. En el taller se ve junto a cada coche lo que guarda.

### 3.3 Coches

**Propuesta: se conservan todos los comprados,** cada uno con su coraza y sus mejoras. Solo se cambia de coche en un taller. En la tienda, al comprar uno, la vendedora pregunta si se lo lleva puesto; el otro acaba siempre en el taller.

Primera entrega. `Mejoras` dice cuántas admite cada coche de cada clase; un 0 es que no se ofrece.

| Coche | Precio | Energía | Coraza | Llantas | Velocidad | Maletero | Mejoras (energía · coraza · velocidad · maletero) |
|---|---|---|---|---|---|---|---|
| Carcacha, el inicial | — | 3 | 0 | 4 | 100 % | 3 | 1 · **0** · 2 · 0 |
| Pulga, el utilitario | 100 000 | 3 | 1 | 4 | 110 % | 3 | 1 · 1 · 3 · 0 |
| Trotamundos, el familiar | 160 000 | 4 | 1 | 4 | 100 % | 4 | 1 · 1 · 3 · 1 |
| Mastodonte, el todoterreno | 250 000 | 4 | 2 | 6 | 75 % | 4 | 1 · 2 · 3 · 0 |
| Salamandra, el deportivo en llamas | 4 300 000 y su pieza | 5 | 4 | 4 | 120 % | 3 | 1 · 2 · 4 · 0. Resiste al fuego |

- **Su nombre** es lo que lee quien juega; lo que es cada uno, y su `id` en el código, no cambia.
- **La velocidad se enseña en puntos,** no en porcentaje: 20 los del inicial, 1 por cada 5 %. Así son números enteros, y cada mejora suma uno.
- **Dentro de un nivel todos miden lo mismo** que el inicial, 12 × 15 px, y todos chocan como un cuadro de 20. Por el mapa y en las pantallas, cada uno con su tamaño.
- Los cinco que faltan hasta 10 van entre el todoterreno y el de fuego. El de hielo es el penúltimo.
- **Precio:** cada coche, 1,6 veces el anterior, redondeado.
- **Topes para siempre,** con mejoras incluidas: 6 de energía, 6 de coraza y 140 % de velocidad, casi la de un disparo del jefe.
- **Pinchazos:** hoy cada llanta que falta frena un 10 %, con 4. Con 6 debe frenar menos cada una: perderlas todas frena siempre lo mismo. Pero por pinchado que vaya, ningún coche baja de 104 px/s, un poco más que un jefe: si no, los lentos no podrían escapar de él.
- **Por qué el de fuego en la primera entrega:** es lo que se sueña con comprar y se ve desde el primer día, y ya hay fuego con el que probarlo, el del jefe.

### 3.4 Mejoras y reparación

- Energía o coraza, +1. Velocidad, +5 %. Maletero, +1 de cada.
- Con todas las de velocidad, el todoterreno llega al 90 %, el inicial al 110 %, el familiar al 115 %, el utilitario al 125 % y el deportivo al 140 %.
- **Precio de una mejora** (propuesta)**:** el 20 % de lo que cuesta el coche, y las de velocidad, que son más y suman poco, el 10 %. La segunda de la misma clase cuesta el doble que la primera; la tercera, el triple; la cuarta, el cuádruple. En el inicial, como si costara 100 000.
- **Reparar:** 5000 por pieza, igual en todos los coches. Se puede pagar solo una parte.

### 3.5 Dinero

Los niveles no se repiten, así que **el dinero de todo el juego es una cantidad fija.** Con precios exponenciales no alcanza para todos los coches: hay que elegir. Eso es bueno si se sabe, y frustrante si no, así que la tienda enseña desde el principio todos los precios.

| | Reparte | Acumulado |
|---|---|---|
| Nivel 1, como está hoy | 110 000 | 110 000 |
| Nivel 2 | 150 000 | 260 000 |
| Nivel 3 | 200 000 | 460 000 |
| Nivel 4 | 300 000 | 760 000 |

Los tres coches cotidianos suman 510 000: tras el Nivel 4 se pueden tener los tres, con poco para items y mejoras, o menos coches mejor cuidados.

**Tienda de items, primera del mapa.** Lo que trae al principio:

| Item | Precio | Existencias |
|---|---|---|
| Salto | 10 000 | 3 |
| Escudo | 20 000 | 2 |
| Sierra | 30 000 | 1 |
| TNT | 30 000 | 2 |

**Existencias nuevas (E22).** Al completar un nivel por primera vez llegan 1 o 2 items a una tienda.

- Solo a tiendas a las que ya se puede llegar. Si aún no hay ninguna, no llega nada ni se avisa.
- Propuesta de reparto: salto 40 %, escudo 25 %, TNT 20 %, sierra 15 %. Muy de vez en cuando, en su lugar, un permiso de chatarrería.
- Se decide y se guarda en el mismo instante en que se completa el nivel. Así, cerrar y abrir el juego no cambia lo que ha tocado.
- **El aviso** sale al volver al mapa y lo da el vendedor de la gorra, a su manera, por ejemplo «Me llegó una caja a la tienda. No sé qué es, pero se ve bueno». La tienda lleva una marca en el mapa hasta que se entra en ella.

### 3.6 Piezas únicas

- Son secretos (5.11 del otro plan): se guardan al encontrarlas, aunque el nivel no se complete.
- El coche se ve en la tienda tapado con una lona, sin precio ni atributos, y la vendedora da una pista de dónde está la pieza. Al traerla hay que **entregarla**: la lona se quita a la vista, los atributos salen uno a uno y desde entonces se ve lo que cuesta (pedido por el autor).
- Las sombras de «Próximamente» son otra cosa: iguales todas, sin precio ni pista.
- Quien complete un nivel sin encontrar su pieza puede volver por ella con un permiso de chatarrería (3.8).

### 3.7 Reiniciar, salir y perder

- **Reiniciar o salir a medias** quita una vida y lo demás vuelve a como estaba al entrar. El aviso lo dice antes de confirmar. Es una de las que quedan dentro del nivel: las que se hayan perdido en el intento no vuelven. Las dos veces se ve cómo se pierde, igual que en un choque mortal, antes de empezar de cero o de ir al mapa (pedido por el autor: si no, no se sentía).
- Con la última vida, es un GAME OVER, y lo dicen en rojo los botones de reiniciar y de salir, en la pausa y al confirmar.
- **En el GAME OVER se elige:**
  - **Continuar,** con la grúa. Cobra el 20 % del oro con el que se entró al nivel, porque lo recogido en el intento ya se ha perdido. Se vuelve al punto de partida del mapa, como al empezar una partida, con 3 vidas y todo lo demás como al entrar: niveles completados, coches y bolsa. El botón solo dice «Continuar», con el dibujo de la grúa y, si cobra, lo que cuesta.
  - **En el mapa se ve cómo lo lleva** (pedido por el autor): la grúa del mecánico engancha el coche en el nivel, lo remolca rápido por el camino, lo deja a la puerta de casa y se va a su taller (`juego/remolque.ts`, `pintor/grua.ts`). Con movimiento reducido, ya está en casa.
  - **Terminar la partida.** Se borra y se vuelve a la portada. Pide confirmación, y nunca pasa sin elegirlo.
- Un porcentaje siempre se puede pagar. Sin oro, la grúa sale gratis, y el mecánico lo dice con gracia. Quien se quede sin nada seguramente preferirá empezar otra partida, y al autor le parece bien, pero lo decide quien juega.
- El 20 % se acumula: tres GAME OVER seguidos se llevan casi la mitad del oro, y cinco, dos tercios. Como el oro del juego es limitado, no hace falta más.
- La pantalla enseña cuánto cobra antes de elegir.
- **Gratis:** la Escuela de manejo, Mis niveles y las pruebas del editor, que no tocan la partida.
- **Cerrar la pestaña no quita vidas.** El celular cierra pestañas por su cuenta, y castigaría a quien solo contestó una llamada. Queda como una forma de saltarse la regla, y se acepta.

### 3.8 Permiso de chatarrería

- Es un papel del taller. Se usa **en el mapa**, sobre un nivel completado, y se gasta al entrar. No ocupa maletero ni sale entre los items del nivel.
- **Se encuentra** en muy pocos niveles y, con suerte, en las existencias nuevas de una tienda.
- **Todo está como se dejó** (pedido por el autor): las zonas que ya se habían descubierto, lo que se recogió, los obstáculos que se activaron, lo que se rompió, también los puentes, y los abismos que se vieron. Lo activado no se rearma en esa visita, ni las púas ni el peaje. Si volviera el muro pero no la sierra, el nivel no tendría salida.
- **Lo que vuelve:** las llaves negras, con los túneles cerrados otra vez. La de EUREKA no se distingue de las demás, así que vuelven todas. El carro sale del inicio.
- **Un jefe vencido sigue vencido.** Donde cayó quedan sus restos, y encima, su llave.
- **Lo que se dejó** sigue ahí: monedas, items y secretos. Por eso el dinero de todo el juego no crece (3.5).
- Los secretos y las piezas cuentan al encontrarlos; el dinero y los items, solo al completarlo. No trae existencias nuevas a las tiendas.
- **Salir de un nivel reciclado no quita vida,** y reiniciarlo tampoco. Puede faltar un salto que ya se gastó, y el permiso ya costó lo suyo: salir lo pierde, y el aviso lo dice. Quedarse sin vidas sí es un GAME OVER.
- **Si no queda nada que buscar,** ni items, ni dinero, ni secretos, el mapa lo dice y no gasta el permiso.
- **Un nivel completado antes de que esto se apuntara** no guarda qué se dejó: se da todo por recogido y a los jefes por vencidos, menos los secretos que falten.

## 4. En el mapa

Decidido por el autor al verlo:

- **El mapa conserva la distribución de v1, ampliada.** Se le añaden elementos, no se le quitan.
- **Con aire** entre un sitio y el siguiente.
- **Las bifurcaciones dan a elegir entre niveles,** nunca entre tiendas o talleres, que están junto al camino.

| Sitio | Dónde | Se llega |
|---|---|---|
| Taller 1 | En la Escuela de manejo | Tras el Nivel 1 |
| **Tienda de items** | Junto al camino, antes del primer circuito | Tras el Nivel 2 |
| Niveles 3 y 4 | Primer circuito, uno a cada lado | Tras el Nivel 2 |
| Taller 2 | En el tramo entre los dos circuitos | Tras el Nivel 3 o el 4 |
| **Tienda de coches** | En el mismo tramo, más arriba | Tras el Nivel 3 o el 4 |
| Niveles 5 y 6, por venir | Segundo circuito, igual | Tras el Nivel 3 o el 4 |

- Las tiendas usan la casa de la escuela con otros colores y otro letrero (`pintor/casa.ts` y `pintor/sitios.ts`): azul el taller, con una llave de tuercas; naranja la tienda de items, con un salto; magenta la de coches, con un deportivo. Miden un 80 % de la escuela, con su patio de tierra y el camino hasta la carretera.
- Un nodo del mapa puede llevar un sitio (`lugar`) en vez de un nivel, y `casa` dice a qué lado queda. Su casilla es azul, para no confundirla con un nivel. La escuela lleva los dos, y se elige al entrar.
- Pulsar en la casa es lo mismo que pulsar en su casilla.
- **Cerradas hasta la primera visita** (pedido por el autor): se ven desde el principio, también sin `?dev`, con la puerta abajo, las luces apagadas y sin nadie fuera. La primera vez que se llega, el portón se sacude y sube, se encienden las luces, brilla el letrero y quien atiende sale a su sitio (`juego/inauguracion.ts`, `visitados` en la partida). Hasta que termina no se puede entrar. La escuela no: está abierta siempre.
- **La escuela no es taller desde el principio** (le gustó así al autor). Al volver al mapa tras completar el Nivel 1, la vista va hasta ella, sale del suelo el poste con la llave de tuercas y el mecánico lo cuenta (`lugarTras` en el nodo, `obra` en `juego/inauguracion.ts`). Hasta entonces, entrar en ella es practicar, sin menú.
- En una bifurcación el carro se para y espera a que se elija; las esquinas las toma solo.
- **Basta con uno de los dos niveles para seguir.** La valla de cada rama está a la salida de su nivel. Con uno solo completado, donde se unen las ramas no se para: sigue hacia el taller. El otro nivel queda para cuando se quiera.
- Del segundo circuito en adelante la carretera está dibujada, pero aún no se pasa. Ahí irán los niveles que falten, y las dos plazas quedan libres para algo especial.

## 5. Personajes y pantallas

- **Quien vende habla** con las mismas burbujas y el mismo tono que el mecánico: frases cortas, sin dos puntos, español latinoamericano.
- **El de los items** anda desvelado y nada le corre prisa. **La de los coches** es elegante, con mucho encanto, y le interesa más la cartera que quien la lleva; no se la sexualiza.
- **En el mapa, al parar delante,** quien atiende dice algo desde la puerta, como el mecánico en su escuela. En el taller se le oye, pero no se le ve: está debajo de un coche.
- **Una sola pantalla de tienda** para las tres: quien vende, su frase, lo que ofrece y el dinero. Con teclado, ratón y dedo, y según D46, limpia.
- **La de coches y el taller** llevan a la izquierda la lista de coches, de arriba abajo; en medio, el elegido, pequeño, y cada atributo en su fila, y a la derecha, quien atiende. Cada atributo es una barra que se corta en diagonal, sin contorno, y **entera es lo más que se puede llegar a tener en el juego,** así que a un coche mejorado del todo no tiene por qué llenársele. En amarillo, lo que hay; en celeste pálido, hasta dónde llega con todas las mejoras. En el taller, además, en azul, lo que suma la mejora siguiente; lo que ya no se puede mejorar queda apagado. En la tienda, una flecha dice cuánto gana o pierde frente al que se lleva.
- **Sin leyendas** (pedido por el autor): es un juego, no un tablero de datos. Lo que no se entienda sin explicarlo se dibuja de otra forma.
- **Cuántos se llevan de cada item** se ve sin palabras: una barra que se llena, y en verde cuando no cabe otro.
- **En el mapa,** arriba, la coraza que queda, «2/3», junto a las vidas: no vuelve sola, así que hay que saberlo antes de entrar.
- **Marcador:** la coraza va debajo de la energía, con el cuadro azul que en v1 era el estabilizador. Sin coraza posible no sale. Con un celular de pie, si entre las dos pasan de 4, sale una de cada con su número.

## 6. Tareas

Todo se ve solo con `?dev` hasta T13.2, con su propia partida (`partida:dev`), salvo las casas de las tiendas y del taller del camino: salen en el mapa de todos, cerradas, y no se llega a ellas mientras el Nivel 2 esté por venir. S = Sonnet 5.6, O = Opus 5.6.

### Fase 10 — Reglas

- [x] **T10.1 Coraza, resistencias y tipos de daño.** *(O, high)* 3.1, en el núcleo y en el marcador.
  Aceptación: pruebas de cada orden y de cada tipo; con el coche inicial, todas las partidas grabadas dan lo mismo que antes.
  **Hecho y probado por el autor.** Con el coche inicial, 6003 partidas al azar (14 millones de pasos) van igual que antes, paso a paso. Mientras no haya tiendas, el coche se pide en la dirección, `?dev&coraza=3&resiste=fuego` (`juego/cochePrueba.ts`, que se quita en T13.2).
- [x] **T10.2 Coches y mejoras como datos.** *(O, medium)* 3.3 y 3.4, sin dibujos nuevos. Llantas y freno según el coche.
  Aceptación: ningún coche con todas sus mejoras pasa de los topes; todos los niveles se pueden completar con cualquiera de ellos.
  **Hecho y probado por el autor.** El catálogo y los precios están en `nucleo/coches.ts`. Con cada coche, con mejoras y sin ellas, un piloto completa todos los niveles, también sin ninguna llanta, y gana a los jefes. La primera propuesta, del 94 % al 110 %, no se notaba al conducir; las de ahora son las que eligió el autor tras probarlas. Con el inicial, 7159 partidas al azar (16,7 millones de pasos) van igual que antes. Se prueban en la dirección, `?dev&coche=todoterreno&mejorado`.
- [x] **T10.3 Maletero.** *(O, medium)* 3.2 y el aviso del analizador.
  Aceptación: con el maletero lleno el item se queda en la pista; ningún nivel del juego pide más de 3 iguales.
  **Hecho y probado por el autor.** El editor avisa (`maleteroCorto`) si para llegar a la meta hacen falta más de 3 saltos de rampa sin pasar por otro `salto`: es lo único que un nivel puede obligar a llevar. Hasta que salga la etapa 2, en la web no hay límite (`segunEtapa`, en `juego/modo.ts`, que se quita en T13.2), y así todo va igual que antes: 5746 partidas al azar (13 millones de pasos).
- [x] **T10.4 Partida guardada.** *(O, high)* Coches, coraza, mejoras, piezas, existencias y lo que se deja en el taller.
  Aceptación: una partida de la `0.2` se lee sin perder nada; un golpe solo gasta coraza de verdad al completar el nivel.
  **Hecho y probado por el autor.** El formato no cambia de versión: solo se añaden datos, y lo que falta vale lo de una partida nueva. La prueba usa una partida escrita por la `0.2.2`. Cambiar de coche (`usarCoche`) reparte los items entre el maletero y el taller. El mapa enseña la coraza que queda. Con `?dev&coche=…`, ese coche se regala a la partida de desarrollo y ya es suyo. Comprar, mejorar y reparar llegan con las tiendas (fase 12).
- [x] **T10.5 Reiniciar, salir y GAME OVER.** *(O, medium)* 3.7, con la grúa, y las llaves negras de E24.
  Aceptación: el aviso lo dice antes; la grúa cobra lo que anuncia, y sin oro nada; en cada nivel se empieza sin llaves negras, y todos se pueden completar así; desde cualquier situación sin salida de un nivel se puede seguir jugando; en la escuela y en Mis niveles no cuesta nada.
  **Hecho y probado por el autor.** Va en la misma rama que T10.4. Hasta que salga la etapa 2, en la web todo sigue como antes (`ETAPA_2`, en `juego/modo.ts`): reiniciar no cuesta, las llaves negras se conservan y el GAME OVER ofrece reintentar.
- [x] **T10.6 Permiso de chatarrería.** *(O, high)* 3.8, en el núcleo y en el mapa.
  Aceptación: con dos visitas a un nivel no se consigue más dinero ni más items de los que tiene; todos los niveles se pueden completar también reciclados, llevando un salto donde haga falta.
  **Hecho y probado por el autor.** Falta el papel como objeto de un nivel, que llega con los niveles provisionales (T11.2), y en las tiendas (T12.1.1). Mientras, se piden en la dirección: `?dev&permisos=3`. La Arena del jefe también pide permiso para repetirse, para poder ver sus restos; para practicar sin él, `?nivel=n0`.

### Fase 11 — Mapa

- [x] **T11.1 Sitios en el mapa.** *(O, medium)* Nodos con `lugar`, sus casas y sus letreros.
  Aceptación: se llega y se entra con teclado, ratón y dedo; sin `?dev` el mapa es el de ahora.
  **Hecho y probado por el autor.** Están en `datos/overworld.json` como nodos de desarrollo, con los de los Niveles 3 a 6, que aún no existen. Al entrar, cada sitio dice que todavía no ha abierto, hasta que lleguen sus pantallas (fase 12). Mientras no haya Niveles 2 a 4, se llega con `?dev&abierto`, que abre todos los caminos sin dar nada por completado.
- [ ] **T11.2 Niveles 2, 3 y 4 provisionales.** *(S, medium)* Sencillos, con el dinero de 3.5, una pieza en el 4 y un permiso de chatarrería escondido, que es un objeto nuevo para el núcleo y para el editor.
  Aceptación: el analizador no da avisos importantes, y se completan con el coche inicial.
  **Hecho, a falta de que lo pruebe el autor.** El 2 ya no es de relleno: se hizo de nuevo con lo que recuerda el autor, y está abajo. El 3 tiene peaje, púas, un puente, un túnel con llave y, al fondo, un permiso. El 4, más difícil, tiene un jefe y, debajo de un puente que hay que romper con la sierra, la pieza del deportivo. Se pueden volver a hacer enteros en el editor: el permiso y la pieza salen en Objetos al editar los del juego, no en Mis niveles. El nodo del 2 es `provisional`: en la web sigue por venir hasta T13.2.
  **El Nivel 2, en su segunda versión, a falta de que la pruebe el autor.** Con el estilo del Nivel 1: caminos enrevesados, varias opciones y alguna injusta, objetos que se pueden perder y secretos. Es el doble de grande y crece hacia arriba. Sin jefe, ladrón ni permiso. La primera era el triple, y al autor le pareció muy larga.
  - **EUREKA se ve casi al empezar**, pero por ahí las flechas no dejan pasar. La llave está en lo más al norte, y se vuelve por el otro lado. Si se pudiera entrar desde el inicio, bastaría con perder una vida con la llave en la bolsa para ahorrarse la vuelta.
  - Un diamante, cinco monedas, una sierra, un salto y tres secretos. **El diamante está bajo un puente** de la vuelta, que hay que romper con esa única sierra. El salto vale para una de dos rampas: la de un secreto o el atajo a la llave.
  - Dos llaves inglesas que devuelven 2 de energía en el momento (`reparacion`, plan de migración, 6.2): una a mitad de la subida y otra en la vuelta.

  **Reglas del autor para hacer un nivel.** `pruebas/nivel2.test.ts` comprueba las tres primeras.
  - Solo se cambia de zona donde hay que decidir: en un cruce, nunca en medio de un pasillo ni a los lados de un puente. Tras una bifurcación, cada camino es su propia zona.
  - Un muro o una bomba se ven venir: no van nada más entrar en una zona.
  - Hay un recorrido para quien se lo sabe de memoria que lo recoge todo sin perder energía, llantas ni vidas.
  - Lo que arregla va después de lo que estropea: una llanta, tras unos clavos.
  - Un rincón con premio no obliga a volver sobre los pasos: sale a otro camino por un solo sentido.

### Fase 12 — Tiendas

- [x] **T12.1 Pantalla de tienda y tienda de items.** *(O, high)* Con su vendedor.
  Aceptación: visto bueno del autor; no se puede gastar lo que no se tiene ni pasar del maletero o de las existencias.
  **Hecho y probado por el autor.** Las reglas de los tres locales están en `nucleo/tiendas.ts`; el marco, en `juego/Local.ts`, y lo que enseña cada uno, en `juego/Locales.ts`. Cada cosa tiene su botón con el precio, que compra sin preguntar. Lo que no se puede comprar también se pulsa, y el vendedor dice por qué. Las frases, en `juego/frases.ts`.
- [ ] **T12.1.1 Existencias nuevas.** *(O, medium)* El reparto de 3.5, el aviso y la marca en el mapa.
  Aceptación: la misma partida da siempre lo mismo; no llega nada a una tienda a la que aún no se puede ir.
  **Hecho, a falta de que lo pruebe el autor.** Un permiso cuesta 50 000 y llega el 4 % de las veces. A la tienda que se acaba de abrir no llega nada: ya trae lo suyo.
- [x] **T12.2 Taller.** *(O, high)* Reparar, mejorar y cambiar de coche.
  Aceptación: visto bueno del autor; cada precio se ve antes de pagar.
  **Hecho y probado por el autor.** Se cambia de coche en la lista de la izquierda, y el elegido sube a la rampa. Si el dinero no alcanza para reparar todo, repara lo que puede. Una placa nueva viene puesta.
- [x] **T12.3 Los 4 coches, dibujados.** *(O, high)* En el nivel por los cuatro lados y saltando, en el mapa y en la tienda. Dibujos propios.
  Aceptación: visto bueno del autor; se distinguen a primera vista a su tamaño en el nivel.
  **Hecho y probado por el autor.** Desde arriba en `pintor/coches.ts`, para el mapa y los niveles, y de perfil en `pintor/perfiles.ts`, para las pantallas.
- [x] **T12.4 Tienda de coches.** *(O, high)* Con su vendedora, la lona, las piezas y las sombras.
  Aceptación: visto bueno del autor; sin la pieza no se puede comprar aunque sobre dinero.
  **Hecho y probado por el autor.** Comprar uno se celebra a pantalla completa (`juego/Estreno.ts`): entra rodando, dice su nombre y caen papelitos; se salta al pulsar. Después pregunta si se lo lleva o lo deja en el taller, y hasta que se conteste no hay nada más que pulsar; si se cierra la página sin contestar, está en el taller. Los números se comparan con los del que se lleva. Para probar sin jugarlo todo, `?dev&abierto&dinero=5000000&piezas`.

### Fase 13 — Equilibrio

- [ ] **T13.1 Las cuentas.** *(O, medium)* Una prueba que suma lo que reparten los niveles y lo compara con los precios.
  Aceptación: falla si con todo el dinero posible no se llega al coche que se espera en cada tramo.
  **Empezado:** `pruebas/tiendas.test.ts` comprueba los cuatro primeros niveles. El deportivo, 4 300 000, queda fuera de alcance hasta que haya más.
- [ ] **T13.2 Jugarlo entero y publicarlo.** *(O, medium)* En computadora y en celular. Cuando los Niveles 2 a 4 sean de verdad, se quita `?dev`.
  Aceptación: visto bueno del autor.

### Después

- **Trampas de fuego y de hielo.** Que quiten 2, para que resistir no sea siempre ser inmune. Propuesta: una llamarada que se enciende y se apaga, y una placa de hielo en la que se resbala hasta chocar, que además es un acertijo. Primero en un nivel de prueba.
- **Puntuación (E25).** Del autor: se ganan puntos al recoger objetos en los niveles, pero no al comprarlos, al recoger oro y al descubrir secretos, entre otras cosas. Propuestas para cuando se explore:
  - Cuenta al completar el nivel, como todo (regla 2). Así, reiniciar no sirve para sumar dos veces.
  - Lo que resta un GAME OVER es una cantidad fija, 1,5 veces lo que da completar un nivel mediano. No baja de cero. La pantalla de la grúa habla del oro, pero no de los puntos.
  - No da puntos por ir rápido (D44).
  - Como nada se repite, hay una puntuación máxima posible. No se dice: que la descubra quien quiera.
  - Solo el número, pequeño, con ceros delante y sin nombre. Hay que ver dónde cabe en un celular de pie.
- El item que repara coraza (E20), los cinco coches que faltan y un coche cuyo escudo aguante dos golpes.
- **Detalle del jefe, visto en T10.2.** Si el carro tiembla en el borde de dos casillas a las que se llega por caminos igual de cortos, el jefe se da la vuelta una y otra vez y no avanza ni dispara. Jugando es muy difícil que pase. Se arregla haciendo que, tras dar la vuelta, recorra al menos una casilla.

## 7. Preguntas pendientes

Ninguna. Las cinco que hubo las resolvió el autor el 31 de diciembre de 2026: el item raro (E17), el costo de reiniciar y salir (E21), las existencias (E13 y E22), el GAME OVER (E23) y las llaves (E24).
