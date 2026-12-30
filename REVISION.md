# Revisión del código original y registro de la conversión

Este documento resume la revisión del sampler original en **Python/Tkinter** y las decisiones tomadas al reescribirlo en **Node.js + Electron**.

## Resumen

La versión original funcionaba, pero concentraba toda la lógica en el hilo de Tkinter y dependía de `pygame.mixer` para el audio y de `mido` para el MIDI. La conversión mantiene el comportamiento visible y corrige varios problemas que podían provocar pérdida de datos, bloqueos o un comportamiento distinto al esperado.

La aplicación nueva separa responsabilidades:

- **Proceso principal de Electron:** diálogos de archivo, lectura de audio, lectura/escritura de `pads.json` y protocolo de la interfaz.
- **Renderer:** interfaz, estado de los pads, menús, faders y persistencia lógica.
- **Web Audio API:** reproducción, ganancias por pista y análisis FFT.
- **Web MIDI API:** entrada de pads/faders y salida de LEDs.

## Problemas detectados en el código original

### 1. El guardado de configuración podía perder pistas

**Síntoma:** la rutina de guardado reconstruía el contenido de `pads.json` a partir del estado de los pads cargados o de las claves presentes en memoria. Una pista que no se hubiera cargado correctamente, o un guardado disparado en mitad de una operación, podía desaparecer del archivo. Además, la escritura se hacía directamente sobre `pads.json`, sin escritura atómica.

**Impacto:** pérdida silenciosa de la biblioteca de pistas, especialmente si el programa se cerraba durante el guardado.

**Solución en la versión Node.js:**

- `buildConfig()` recorre los 64 pads y guarda **todo pad que tenga ruta y buffer cargado**.
- Las entradas de `pads.json` cuyo archivo no se pudo cargar al arrancar se conservan y se vuelven a escribir en el siguiente guardado, en lugar de desaparecer.
- La escritura se hace en `pads.json.tmp` y después se renombra, de forma atómica.
- Si el JSON está dañado, se conserva una copia en `pads.json.bak` antes de continuar.
- El guardado periódico se aplaza mientras la configuración inicial todavía se está cargando.

### 2. Reemplazar una pista reiniciaba volumen y fader

**Síntoma:** al cargar un archivo nuevo sobre un pad que ya tenía pista, el código reinicializaba el volumen a `1` y el fader a `None`.

**Impacto:** el usuario perdía los ajustes de la pista al corregir o cambiar el archivo.

**Solución:** la carga acepta nombre, volumen y fader como opcionales. En un reemplazo solo se actualizan los campos indicados; el volumen y el fader existentes se conservan. La carga desde configuración sí aplica los valores guardados.

### 3. «Mover» intercambiaba en lugar de mover

**Síntoma:** la operación de mover siempre intercambiaba el contenido de origen y destino, incluso cuando el destino estaba vacío. El pad de origen quedaba ocupado con la pista del destino.

**Impacto:** el resultado no coincidía con lo que el usuario esperaba al elegir «Mover».

**Solución:** el comportamiento ahora es explícito:

- Destino vacío → la pista se mueve.
- Destino ocupado → se intercambian las pistas.
- `Esc` cancela el modo.
- Ambas pistas se detienen antes del traslado para evitar reproducciones huérfanas.
- Los LEDs y el estado visual se actualizan en los dos pads.

### 4. Un `pads.json` corrupto impedía arrancar

**Síntoma:** se llamaba a `json.load()` sin capturar errores. Cualquier edición manual defectuosa o una escritura truncada hacía que la aplicación fallara al iniciar.

**Impacto:** la aplicación quedaba inutilizable hasta borrar el archivo a mano.

**Solución:**

- La lectura y validación se hacen en el proceso principal.
- Si el JSON no es válido, se copia a `pads.json.bak`, se arranca con una configuración vacía y se muestra un aviso persistente en la barra de estado.
- Si el archivo no se puede leer por permisos, se muestra un error y **no se sobrescribe** la configuración existente.

### 5. Mapeo incorrecto de los botones de parada

**Síntoma:** el código original trataba todas las notas `82–89` como «detener todo».

**Impacto:** pulsar un botón de escena o de parada distinto de Stop All detenía todas las pistas, y no era posible distinguir entre «detener todo» y «detener la última».

**Solución inicial:**

- Nota **89** → detener todas las pistas.
- Nota **82** → detener la última pista iniciada.
- Notas **83–88** → sin acción.
- Las constantes están en `renderer/utils.js` (`STOP_ALL_NOTE` y `STOP_LAST_NOTE`) para poder cambiarlas si el controlador envía otro mapa.

**Evolución posterior:** al replicar la distribución física del APC mini, las notas 82–89 pasaron a ser botones de escena y las 64–71 botones de pista. El comportamiento fijo se sustituyó por un registro de acciones configurable (ver más abajo); «Detener todo» y «Detener la última» siguen disponibles como acciones asignables.

### 6. Carga de audio síncrona y sin estado de carga

**Síntoma:** la decodificación y carga de audio se hacían de forma bloqueante en el hilo de la interfaz. Mientras se cargaba un archivo, la ventana no respondía y no había indicador visual. Tampoco se protegía contra clics repetidos sobre el mismo pad.

**Impacto:** sensación de bloqueo y riesgo de cargas duplicadas o fuera de orden.

**Solución:**

- Lectura y decodificación asíncronas.
- Indicador de carga (spinner) en el pad.
- Token de carga por pad: si llega el resultado de una carga antigua, se descarta.
- Los pads conservan su estado anterior mientras se reemplaza una pista.
- Errores por pista con mensaje en la barra de estado.

### 7. Sin reconexión MIDI

**Síntoma:** los puertos MIDI se abrían una sola vez al iniciar. Si el APC mini se desconectaba y volvía a conectarse, la aplicación no recuperaba la entrada ni la salida hasta reiniciarla.

**Impacto:** había que cerrar y abrir la aplicación tras una desconexión USB.

**Solución:**

- Web MIDI `statechange` con actualización con debounce.
- Reasignación de los puertos de entrada y salida.
- Resincronización de todos los LEDs al conectar.
- Aviso en la barra de estado si falta la entrada o la salida.

### 8. Falta de validación de la configuración

**Síntoma:** el JSON se aceptaba sin comprobar tipos ni rangos. Podían entrar notas fuera de `0–63`, volúmenes fuera de `0–1`, faders no numéricos o nombres arbitrariamente largos.

**Impacto:** estados imposibles, LEDs fuera de rango, errores en tiempo de ejecución y archivos difíciles de recuperar.

**Solución:** `sanitizeConfig()` en el proceso principal valida:

- Notas enteras entre 0 y 63.
- `path` como cadena no vacía, limitada a 4096 caracteres.
- `name` como cadena recortada, máximo 200 caracteres.
- `volume` numérico entre 0 y 1.
- `fader` numérico entre 0 y 127, o `null`.

Un fader inválido ahora se convierte en `null`, no en el CC 0 (que asignaría por error el primer fader).

### 9. Los LEDs no se restauraban al arrancar

**Síntoma:** las pistas cargadas desde la configuración no encendían su LED en el APC hasta que el usuario interactuaba con ellas.

**Impacto:** el estado del hardware no reflejaba el estado real de la aplicación.

**Solución:** se sincronizan todos los LEDs después de cargar la configuración y cada vez que el MIDI se conecta o reconecta.

### 10. Errores visibles solo en la consola

**Síntoma:** los fallos de carga, guardado o MIDI se imprimían en la consola y el usuario no recibía información.

**Impacto:** difícil diagnosticar por qué un pad no sonaba o por qué no se guardaba la configuración.

**Solución:**

- Barra de estado con mensajes de éxito, aviso y error.
- Resumen al cargar la configuración: pistas cargadas y pistas que no se pudieron cargar.
- Avisos persistentes para problemas de configuración.
- Modo silencioso durante la carga masiva para no parpadear 64 mensajes.

### 11. Falta de limpieza al cerrar

**Síntoma:** no se garantizaba apagar los LEDs, liberar el audio ni cancelar temporizadores al cerrar.

**Impacto:** LEDs encendidos tras cerrar, recursos retenidos y posibles errores durante el cierre.

**Solución:** en `beforeunload` se cancelan temporizadores, se guarda la configuración de forma síncrona, se apagan los LEDs, se destruye el visualizador y se cierra el `AudioContext`.

### 12. Asignaciones de fader duplicadas

**Síntoma:** nada impedía que el mismo CC quedara asignado al master y a una o varias pistas a la vez.

**Impacto:** un solo fader movía varios volúmenes, con resultados confusos.

**Solución:** antes de asignar un CC se libera de cualquier otro destino (master o pista). Las asignaciones se guardan de forma coherente.

## Rediseño de la interfaz y botones del hardware

La interfaz se reorganizó como una réplica del APC mini MK1 en lugar de una cuadrícula genérica de pads:

- Panel de dispositivo con rejilla de 9 columnas: 8 columnas de pads y una columna de escenas/control.
- Botones de pista sobre los ocho faders de canal, Shift sobre el fader master y master a la derecha.
- Los pads se ordenan como el hardware: la fila superior muestra los pads 56–63 y la inferior los 0–7.
- Inspector lateral con el pad seleccionado, acciones de actuación, reset y master.
- Barra superior con marca, pista en reproducción, espectro, reloj y progreso.
- Diseño responsive para ventanas de 980×660 o más; sin desbordamiento a 1056×856 ni al simular el panel a 980×660.

### Botones que antes no se usaban

El código original solo distinguía las notas 82 y 89; las notas 64–71, 83–88 y 98 no hacían nada. Ahora los 17 botones no-pad tienen una función asignable. Todos empiezan **sin asignar** y el usuario elige qué hace cada uno; estas son las acciones más habituales para cada grupo:

| Botón | Notas | Acción habitual |
| --- | --- | --- |
| Pista | 64–71 | `track_stop`: detener las pistas de su columna |
| Escena | 82–89 | `scene_toggle`: lanzar o parar la fila de pads |
| Shift | 98 | `reset_state`: reiniciar LEDs y estados |

- Las escenas se numeran de abajo arriba: el botón 89 lanza la fila 0 (pads 1–8) y el 82 la fila 7 (pads 57–64).
- El registro `renderer/actions.js` define 18 acciones agrupadas en actuación, escenas y pistas, pad seleccionado, master, navegación y «Sin asignar».
- Cada acción tiene identificador estable, etiqueta, texto corto para el botón e indicación de uso.
- Las asignaciones se editan en **Configurar botones**, se pueden abrir con clic derecho sobre cualquier botón y se restauran con **Restaurar valores**.
- Las acciones inválidas o desconocidas se normalizan a los valores por defecto al cargar la configuración.

### Reinicio de LEDs y estados

El botón **Reiniciar LEDs y estados** (acción `reset_state`, que el usuario puede asignar a cualquier botón del controlador) realiza un reinicio de actuación:

1. Cancela los modos de asignación o movimiento en curso.
2. Detiene todas las fuentes de audio activas y anula sus callbacks.
3. Quita el mute de todas las pistas y del master.
4. Deja cada pad con pista en estado `loaded` (LED 5, amarillo) y cada pad vacío apagado (LED 0).
5. Resincroniza los LEDs de pads y botones y reactiva el master manteniendo su volumen.

Los estados `playing` y `stopped` desaparecen, de modo que el equipo queda en el mismo punto que tras cargar la configuración, antes de empezar a actuar.

### Otras mejoras de interacción

- Pad seleccionado con inspector: reproducir/detener, silenciar, cargar/reemplazar y editar volumen.
- Mute por pista, visible con un patrón rayado y la etiqueta «M».
- Ocho faders de canal interactivos que reflejan y modifican el volumen de la pista asociada a cada CC.
- Los botones de pista y escena muestran un LED fijo cuando tienen una función asignada; los que están sin asignar permanecen apagados. Shift se resalta en la interfaz, pero el APC mini no tiene LED físico en ese botón.
- La configuración pasa a la versión 3 con el bloque `controls`; `sanitizeConfig()` valida notas de control y nombres de acción.

## Qué se conservó del original

- Cuadrícula de 8×8 pads.
- Clic en pad vacío para cargar; clic en pad cargado para reproducir/detener.
- Menú contextual con las operaciones principales.
- Fader master y volumen por pista.
- Asignación de faders físicos.
- Modo de movimiento de pistas y cancelación con `Esc`.
- Persistencia en `pads.json`.
- Mapa de LEDs del APC mini MK1: 0 vacío, 5 cargado, 2 sonando, 3 detenido.
- Uso de notas 0–63 para pads y CC 48–55 / 56 para faders.

## Equivalencias técnicas

| Original (Python) | Versión Node.js |
| --- | --- |
| Tkinter (`Canvas`, botones, diálogos) | HTML + CSS Grid + `<dialog>` + `context-menu.js` |
| `pygame.mixer` | Web Audio API (`AudioContext`, `GainNode`, `AudioBufferSourceNode`) |
| `mido` | Web MIDI API (`requestMIDIAccess`) |
| `json` + `open()` | `fs/promises` en el proceso principal, vía IPC |
| `tkinter.filedialog` | `dialog.showOpenDialog` de Electron |
| Canvas del espectro | Canvas 2D + `AnalyserNode.getFloatFrequencyData` |
| Hilo único de Tk | Renderer asíncrono + proceso principal separado |

## Cambios de comportamiento deliberados

Estos cambios no son solo correcciones: también ajustan el comportamiento para que sea más predecible.

1. **Mover vs. intercambiar:** ahora depende de si el destino está vacío.
2. **Botones de escena, pista y Shift:** empiezan **sin asignar**. El usuario elige su función desde el panel **Asignar funciones**; hay acciones de escena y columna, del pad seleccionado, del master, de navegación y de actuación (reiniciar LEDs, detener todo, parar la última).
3. **Reemplazo de archivo:** conserva volumen y fader de la pista.
4. **Configuración dañada:** se restaura una configuración vacía en lugar de fallar, pero se conserva una copia.
5. **Guardado:** no se escribe nada hasta que la configuración inicial se ha cargado correctamente.
6. **Rutas de audio:** se guardan rutas absolutas devueltas por el diálogo del sistema.
7. **MK2:** se avisa de que se está usando el mapa de LEDs del MK1.

## Mejoras añadidas

- Modo demostración en navegador con pistas sintéticas y configuración en `localStorage`.
- Barra de estado con avisos persistentes y mensajes por tono.
- Indicador de carga por pad y protección contra cargas obsoletas.
- Validación y migración de la configuración.
- Copia de seguridad automática ante JSON corrupto.
- Accesibilidad básica: roles, etiquetas ARIA, navegación por teclado en el menú y el fader.
- Soporte de reconexión MIDI.
- Aviso específico para APC mini MK2.
- Límite de 512 MB por archivo de audio.
- Instancia única: abrir la aplicación de nuevo enfoca la ventana existente.
- El servidor de vista previa rechaza rutas con codificación URI inválida.
- Empaquetado con `electron-builder`: instalador NSIS y ejecutable portable para Windows, y AppImage para Linux.
- Icono propio y flujo de GitHub Actions para compilar ambos sistemas.
- Interfaz rediseñada a pantalla completa: riel de master a la izquierda, pads en el área principal y panel **Asignar funciones** a la derecha.
- Asignación de los 17 botones y de los 8 faders de canal desde el panel derecho, con persistencia en la configuración.
- Pantalla de carga con barra de porcentaje y crédito «Creado por Enrique Bao 2026».
- Botones **Nuevo proyecto**, **Abrir proyecto…** y **Guardar proyecto…**; el guardado usa un contenedor `.cuepad` autocontenido con los audios y el hash de cada pista.
- Manual básico integrado en el diálogo **Ayuda**.
- Botón de reinicio de LEDs y estados, más **Detener todo** y **Parar última** en la barra superior.
- Mute por pista y menú contextual por pad.
- El panel de asignación pasó a ser un cajón lateral oculto por defecto, abierto con el botón **Asignar funciones**, con fondo oscurecido y cierre por ✕, `Esc` o clic fuera; los pads ocupan ahora todo el ancho de la ventana.
- Clic derecho en un botón del hardware abre el cajón y enfoca el selector correspondiente.
- Control remoto por web desde teléfono, tablet u otro PC de la misma red: servidor HTTP/SSE en el proceso principal, página táctil adaptable y órdenes limitadas a pads, mute, master, detener todo y reiniciar LEDs.
- Diálogo **Remoto** con puerto, dirección local y direcciones de cada interfaz de red, con botón de copiar.
- Los 16 botones de pista y escena encienden su LED cuando tienen una función asignada; los que están sin asignar permanecen apagados. Shift solo se resalta en la interfaz porque el controlador no tiene LED en ese botón.
- Botones de pista y escena redondos en la interfaz; Shift mantiene forma rectangular.
- El control remoto ya no usa una clave aleatoria: está pensado para una red cerrada o de confianza y las direcciones son directas.
- `npm run dist:appimage` genera el AppImage en Linux y, en Windows o macOS, lo compila dentro de Docker; `--help` explica las alternativas.

## Verificación

- `npm install` completado. En este equipo el binario de Electron no se descargó en la primera instalación; se resolvió con `node node_modules/electron/install.js`.
- Comprobación de sintaxis con `node --check` de `main.js`, `preload.js`, `renderer/app.js`, `renderer/actions.js`, `renderer/midi.js`, `renderer/master-fader.js`, `renderer/utils.js`, `renderer/demo-bridge.js` y `tools/preview-server.js`.
- Vista previa en navegador con 12 pistas sintéticas: carga inicial, reproducción y parada, fader master con ratón y teclado, menú contextual, renombrar, mover a un pad vacío, intercambiar con un pad ocupado, vaciar, asignar y quitar fader, edición de volumen con cancelar/aceptar, `Esc` para cancelar modos y persistencia en `localStorage`. Sin errores en la consola.
- Prueba de la nueva distribución: 64 pads, 17 botones de control, 8 faders de canal, 1 master y 90 elementos en la rejilla del hardware. Sin desbordamiento a 1056×856.
- Prueba del panel de asignación: 17 selectores de botón y 8 de fader; cambiar el botón 64 a «Detener todo» actualizó su etiqueta, lo marcó como asignado y encendió su LED. El selector de fader reasignó correctamente el CC 48 al pad 2, liberó el fader anterior del pad y actualizó las etiquetas `F1`/`F3`.
- Prueba de **Nuevo proyecto**: tras confirmar, quedaron 0 pistas cargadas, 17 botones sin asignar, los 8 faders vacíos y el master al 100 %.
- Prueba de **Ayuda**: el diálogo abrió con 5 secciones y se cerró con `Esc` sin afectar al estado.
- Prueba de **Guardar proyecto…** (versión anterior): usaba un diálogo nativo y escribía un JSON con el esquema de la configuración. La versión actual lo sustituye por el contenedor `.cuepad` descrito más abajo; el modo demo ya no descarga un JSON.
- Prueba de la pantalla de carga: mostró el avance por etapas y por pista (1/12 … 12/12), llegó al 100 % y se ocultó con el crédito visible; después, 12 pads cargados y 0 errores de consola.
- Prueba de escenas y pistas (versión anterior con botones asignados): el botón de escena 89 lanzó los 4 pads cargados de la fila 0; el botón de pista 64 detuvo solo el pad de su columna.
- Prueba del reinicio: con 3 pistas sonando y 1 parada, Shift (98) dejó 12 pads cargados en amarillo, 0 sonando, 0 parados y sin mutes.
- Prueba de faders: el fader de canal 1 (CC 48) por teclado cambió el volumen del pad 1 al 88 % y actualizó su título y la barra del pad; el fader master pasó del 85 % al 83 %.
- Prueba del menú contextual y renombrado: el menú mostró las 9 opciones esperadas y el nombre editado se guardó y se restauró correctamente.
- El clic derecho en un botón del hardware salta al selector de ese botón en el panel de asignación y resalta su fila.
- Prueba específica de conservación: se sembró una configuración con una pista de demostración válida y otra con una ruta inexistente. Al arrancar se cargó 1 pista y falló 1; después de cambiar el master y esperar al autoguardado, la entrada de la ruta inexistente seguía presente en la configuración guardada.
- Arranque de Electron con depuración remota: 64 pads, configuración leída desde `%APPDATA%\CUE PLAYER PAD\pads.json` y ninguna excepción en el renderer.
- Instancia única comprobada: un segundo proceso de Electron salió inmediatamente mientras la primera instancia seguía abierta.
- Empaquetado de Windows verificado con `electron-builder`: se generaron `CUE PLAYER PAD Setup 2.0.0.exe` (121 MB) y `CUE-Player-Pad-2.0.0-portable.exe` (110 MB) en `dist/` con la nueva interfaz, el panel de asignación, los proyectos, la pantalla de carga y la ayuda. Se eliminaron los artefactos antiguos con el nombre APC.
- El ejecutable portable se arrancó con depuración remota. Migró `%APPDATA%\APC mini Sampler\pads.json` a `%APPDATA%\CUE PLAYER PAD\pads.json` conservando el archivo byte a byte (mismo hash): 2 pistas cargadas, master al 100 %, 17 selectores de botón y 8 de fader. La ventana midió 1184×781 sin desbordamiento, los LEDs de control quedaron apagados porque no había asignaciones guardadas y el modo demo quedó desactivado. El título de la ventana y del documento es `CUE PLAYER PAD`.
- Prueba de tamaño mínimo: la ventana empaquetada se redimensionó a 980×660 (964×621 de área útil). No hubo desbordamiento horizontal ni vertical, los 64 pads quedaron dentro de la ventana con un mínimo de 65×34 px, el panel de asignación mantuvo sus 8 selectores de fader y el riel del master se redujo a 76 px.
- El modo demo quedó desactivado en Electron, la interfaz se sirvió con `apcsampler://` y no aparecieron excepciones en el renderer.
- El AppImage de Linux no se puede generar directamente desde Windows por una limitación de enlaces simbólicos (`EPERM`); se añadió `npm run dist:appimage` con soporte para Linux y Docker, además del flujo de GitHub Actions.
- Prueba funcional en Electron: lectura de un WAV real (38 444 bytes, RIFF), decodificación, reproducción, parada, guardado y recarga de la configuración. El APC mini conectado fue detectado por Web MIDI.

### Verificación del cajón de asignación y del control remoto

- `node --check` de `main.js`, `preload.js`, `remote-server.js`, `renderer/app.js`, `renderer/utils.js`, `renderer/demo-bridge.js`, `remote/remote.js` y `tools/build-appimage.js` sin errores.
- Cajón cerrado al arrancar: `hidden`, `aria-hidden="true"` y `aria-expanded="false"`. La rejilla de pads midió 922 px sobre una ventana de 1056 px (antes 608 px), sin desbordamiento horizontal ni vertical.
- Apertura con **Asignar funciones**: el cajón se deslizó hasta 360 px, el fondo oscurecido apareció, `aria-expanded` pasó a `true` y el foco se colocó en la ✕. `Esc` lo cerró y devolvió el foco al botón.
- Clic derecho en el botón hardware 65: abrió el cajón, resaltó su fila y enfocó su selector.
- En la vista previa del navegador, **Remoto** mostró el aviso de que solo está disponible en la aplicación de escritorio, sin errores de consola.
- Servidor remoto sin clave: la página, `remote.css` y `remote.js` se sirvieron con `200`; `/api/events` y `/api/command` funcionaron sin `?k=` y las peticiones sin código dejaron de recibir `403`.
- Estado inicial por SSE: 64 pads y las pistas de la configuración cargada. Las órdenes `master` cambiaron el master del escritorio de 100 % a 60 % y de vuelta a 100 %; `stop_all` detuvo las pistas reproducidas y el nuevo estado llegó por SSE.
- Las órdenes desconocidas o con parámetros fuera de rango se rechazan con `400` en el servidor y también se validan en el renderer.
- Página remota con viewport emulado de 390×844: `innerWidth` y `scrollWidth` de 390 px, 4 columnas, el botón más ancho termina en 376 px, conexión «Conectado» y solo desplazamiento vertical.
- Diálogo **Remoto** en Electron: puerto 8787 y dos direcciones (equipo local y Wi-Fi `192.168.1.18`), sin código de acceso.
- Botones de pista y escena redondos (56×56 y 44×44 px, `border-radius: 50%`) y Shift rectangular (82×56, 12 px). Al asignar «Detener todo» al botón 64 y «Lanzar o parar escena» al 82, ambos pasaron a `is-assigned`, con `data-led="1"`. Shift también pasó a `is-assigned` con `data-led="1"` al asignarle «Reiniciar LEDs y estados», y volvió a `data-led="0"` al ponerlo en «Sin asignar»; los botones sin asignar mantuvieron `data-led="0"`. Ese `data-led="1"` de Shift es solo un indicador de la interfaz: la nota 98 con velocidad 1 se envía al controlador, pero el LED físico no existe.
- Empaquetado de Windows reconstruido con los LEDs, los botones redondos, el remoto sin clave y el script de AppImage: `CUE PLAYER PAD Setup 2.0.0.exe` (115,7 MB) y `CUE-Player-Pad-2.0.0-portable.exe` (105,3 MB).
- Prueba del paquete `win-unpacked`: 64 pads, 36 pistas cargadas, pantalla de carga terminada en «Listo», cajón oculto, LEDs de los botones de pista y escena asignados (`82:1`, `89:1`) con el resto en `0`, Shift rectangular y resaltado como asignado en la interfaz, sin desbordamiento horizontal ni vertical.
- Cajón dentro del paquete: abrió a 360 px con 25 selectores y el foco en la ✕; al cerrarlo, el foco volvió a **Asignar funciones**, `hidden` y `aria-expanded="false"`.
- Contra el paquete, el servidor remoto respondió `200` a `index.html`, `remote.css`, `remote.js` y `/api/events` sin clave; `master` cambió el volumen a 50 % y de vuelta a 100 % con los estados llegando por SSE; `shutdown`, la nota 99 y el volumen 4 se rechazaron con `400`.
- `npm run dist:appimage -- --help` mostró las instrucciones y, sin Docker en este equipo, el script terminó con un mensaje claro y código 1 en lugar de fallar con `EPERM`.

### Comprobación del LED de Shift

- El controlador conectado en este equipo es un **APC MINI MK1** (`APC MINI`, `mk2=false`), con entrada y salida MIDI conectadas.
- Se envió la nota 98 con velocidad 1 al asignar una función a Shift y no se produjo ningún cambio visible en el botón físico.
- El protocolo de Akai para el APC mini mk2 lista el botón Shift con LED `None`; el APC Key 25 mk2 hace lo mismo con su Shift. La documentación de la comunidad y las fotos del panel MK1 coinciden: los 16 botones redondos tienen ventana de LED y el botón Shift es opaco.
- **Conclusión:** el APC mini no tiene LED direccionable en Shift. La aplicación mantiene el resaltado `is-assigned`/`data-led="1"` en pantalla como indicador y sigue enviando la nota 98 por compatibilidad, pero el hardware no puede encenderlo. El texto de ayuda, el README y los comentarios del código se ajustaron para no prometer un LED que no existe.

### Formato de proyecto `.cuepad`

- Se añadió `project-format.js`, un contenedor binario propio con firma `CUEPAD01`, versión de formato y cabecera JSON.
- La cabecera guarda la configuración completa (pads, nombres, volúmenes, mutes, faders, master y asignaciones) y una lista de audios con tamaño, tipo MIME y SHA-256. Los audios se escriben a continuación, en el mismo orden.
- Las rutas absolutas originales no se incluyen en el proyecto: cada pad apunta a una marca `@audio:<nota>` que se resuelve al extraer.
- **Guardar proyecto…** crea el `.cuepad` con escritura temporal y renombrado atómico. Si un audio no se puede leer, se omite y se devuelve la lista de pads afectados; el proyecto sigue siendo válido.
- **Abrir proyecto…** valida firma, versión, límites (512 MB por audio, 4 GB total), pads 0–63, identificador seguro y SHA-256 de cada audio. Después extrae a `<userData>/proyectos/<id>/` y devuelve la configuración con las rutas extraídas.
- El renderer reemplaza la sesión actual, carga las pistas extraídas y vuelve a programar el autoguardado. Si ya había contenido, el proceso principal pide confirmación antes de abrir el diálogo.
- La UI incorpora **Abrir proyecto…**, la ayuda y el README explican el formato, y el modo demo ya no genera un JSON de descarga.
- Prueba `node tools/test-project-format.js`: 2 audios incrustados, 1 pista inexistente omitida, cabecera sin rutas absolutas, extracción byte a byte idéntica, configuración y controles conservados, y rechazo de un proyecto con un byte alterado o con firma incorrecta.
- Verificación de sintaxis de `project-format.js`, `main.js`, `preload.js` y `renderer/app.js` sin errores.
- Flujo real en Electron con diálogos nativos: **Guardar proyecto…** escribió un `.cuepad` de 75 439 741 bytes y **Abrir proyecto…** lo volvió a cargar con 36 pistas, master al 32 % y las asignaciones `82 stop_last`, `85 master_mute`, `89 stop_all` y `98 reset_state`.
- La lectura de `pads.json` tolera ahora el BOM UTF-8 (`\uFEFF`) heredado de algunas herramientas de edición, en lugar de rechazar la configuración como archivo dañado.
- Empaquetado de Windows 2.1.0: `CUE PLAYER PAD Setup 2.1.0.exe` (115,7 MB) y `CUE-Player-Pad-2.1.0-portable.exe` (105,3 MB); `project-format.js` está incluido en `app.asar`.
- Prueba del paquete 2.1.0 con un perfil nuevo: 64 pads sin desbordamiento, botones **Abrir proyecto…** y **Guardar proyecto…** visibles y ayuda con el formato `.cuepad`. Al abrir el proyecto de prueba se cargaron 36 pistas desde `proyectos\<id>\` del perfil, con master al 32 % y controles conservados; al volver a guardar se generó un `.cuepad` válido de 75 439 747 bytes con firma `CUEPAD01`, versión de aplicación 2.1.0, 36 audios y ningún audio omitido.

### APC mini en el anfitrión o en el equipo remoto (2.2.0)

El APC mini puede conectarse al servidor del rack o al PC remoto, indistintamente. El audio se reproduce siempre en el anfitrión; el navegador remoto solo envía órdenes y, si el APC está en el PC remoto, también recibe el estado para sus LEDs.

- **Doble escucha en `remote-server.js`:** HTTP en 8787 (control táctil) y HTTPS en 8788 (Web MIDI) al mismo tiempo. Cada uno busca un puerto libre entre el suyo y los nueve siguientes; `/api/info` indica `httpPort`, `httpsPort` y si la petición llegó cifrada.
- **Certificado autofirmado:** se genera con `selfsigned@^5.5.0` (RSA 2048, SHA-256) en `<userData>/remote-cert/{key.pem,cert.pem,meta.json}`. Los nombres alternativos cubren `localhost`, `127.0.0.1` y las IP de la red local; se reutiliza mientras no caduque (margen de 30 días) y la lista de IP siga siendo válida, y se regenera si cambia la red. Validez de 365 días.
- **Puente Web MIDI (`remote/midi-remote.js`):** botón **Conectar APC** con permiso explícito del navegador, selección del puerto `APC MINI`, reacción a `statechange`, y desconexión limpia. Las notas 0–63 envían `toggle`; las notas 64–71, 82–89 y 98 envían `control`; los CC envían `fader`. Los note-off se ignoran y los faders se agrupan cada 60 ms.
- **LEDs remotos:** el estado SSE incluye `pads[].led` y el mapa `controls` (0/1). El puente compara con lo último enviado y solo emite los cambios por la salida MIDI, de modo que los LEDs siguen reproducción, parada, mute y asignaciones.
- **Órdenes nuevas:** `control` (solo notas válidas del APC) y `fader` (CC entero 0–127 y valor 0–1), validadas en el servidor y aplicadas en `renderer/app.js` mediante `executeControl(..., { source: 'remote' })` y `applyCC`. `load_selected` se bloquea desde remoto para no abrir un diálogo nativo en el rack. `handleCC` se dividió en `applyCC` para compartir la lógica MIDI local y remota.
- **Interfaz:** el diálogo **Remoto** agrupa las direcciones HTTP y HTTPS con explicaciones; la página remota muestra una tarjeta APC con enlace **Usar HTTPS** cuando se abre por HTTP, y el estado del puerto cuando ya es segura. La ayuda del programa y el README documentan la doble topología, la advertencia del certificado y los navegadores compatibles.
- **Prueba automática `tools/test-remote-server.js`:** HTTP y HTTPS activos, `/api/info` con `secure` correcto en cada protocolo, página y `midi-remote.js` servidos, 10 órdenes válidas aceptadas, 8 inválidas rechazadas con 400 y certificado reutilizado tras reiniciar el servidor. Resultado: `ok: true`.
- **Prueba real con Chrome 155 y Electron:** la página HTTPS carga con `isSecureContext: true`, el puente expone el botón y un APC simulado recibe 81 mensajes de LED al conectar (64 pads y 17 controles). Al inyectar MIDI: nota 0 reproduce el pad en el anfitrión, CC 56 cambia el master al 50 % y el botón 82 detiene la pista; los LEDs del pad pasan a 2 (sonando) y 3 (parado). La misma prueba por HTTP confirma que la página sirve la tarjeta APC y el enlace a HTTPS.
- **Comprobación de seguridad:** el POST desde la página HTTPS falla con `ERR_CERT_AUTHORITY_INVALID` hasta aceptar el certificado, justo el aviso que verá el usuario la primera vez; con la excepción aceptada, todas las órdenes llegan al anfitrión.
- **Limitación real:** en Windows solo un programa puede poseer el APC a la vez. Con Electron abierto, Chrome no enumera el dispositivo en el mismo equipo; la topología prevista usa dos PCs distintos o el APC en uno solo de ellos.
- Verificación de sintaxis de `main.js`, `preload.js`, `project-format.js`, `remote-server.js`, `remote/remote.js`, `remote/midi-remote.js` y `renderer/app.js` sin errores.
- **Empaquetado de Windows 2.2.0:** `CUE PLAYER PAD Setup 2.2.0.exe` (116,1 MB) y `CUE-Player-Pad-2.2.0-portable.exe` (105,6 MB). El `app.asar` contiene `remote-server.js`, `remote/midi-remote.js` y `node_modules/selfsigned` con sus dependencias de `@peculiar`.
- **Paquete 2.2.0 verificado en ejecución:** HTTP 8787 y HTTPS 8788 activos; `/api/info` devuelve `secure: false` por HTTP y `secure: true` por HTTPS. El certificado tiene `CN=CUE PLAYER PAD`, validez hasta noviembre de 2027 y SAN `localhost`, `127.0.0.1` y la IP `192.168.1.18`. La página y `midi-remote.js` (7791 bytes) se sirven por HTTPS, la tarjeta APC aparece y el diálogo **Remoto** muestra los grupos HTTP y HTTPS con las cuatro direcciones. Los botones **Nuevo proyecto**, **Abrir proyecto…** y **Guardar proyecto…** siguen presentes, la pantalla de carga termina y el MIDI local detecta el APC.
- El servidor acepta las seis órdenes válidas probadas (`master`, `control`, `fader`, `toggle`, `mute`, `stop_all`) y rechaza con `400` un CC fuera de rango, una nota negativa y `load_selected`; una orden de más de 4 KB corta la conexión como protección. En `control`, las notas 64–71, 82–89 y 98 son válidas (la 70 es un botón de pista correcto) y el resto se rechaza.

### Arranque sin proyecto (2.3.0)

- El arranque ya no restaura `pads.json`. `config:load` devuelve siempre `DEFAULT_CONFIG`: 64 pads libres, master al 100 %, `master_cc` 56 y los 17 botones sin asignar. El show se carga a mano con **Abrir proyecto…** desde un `.cuepad`.
- Antes de empezar de cero, el proceso principal lee `pads.json` y, si tiene pistas o controles asignados, lo copia a `pads.recuperacion.json`. Una sesión vacía no reemplaza esa copia, de modo que el último show real sigue disponible aunque se abra y cierre la aplicación sin cargar nada. Un archivo dañado también se conserva sin bloquear el arranque.
- La sesión de trabajo se sigue guardando en `pads.json` (autoguardado cada 600 ms y al cerrar) como copia de recuperación, pero no se lee al iniciar.
- La pantalla de carga muestra «Preparando una sesión vacía…» y, al terminar, la barra de estado queda con «Sesión vacía · Abre un proyecto .cuepad para cargar el show». La ayuda integrada y el README explican que el `.cuepad` es la fuente de verdad.
- Verificación en Electron: con un perfil que tenía 36 pistas, master 50,4 % y 17 controles asignados, el arranque mostró 64 pads, **0 cargados**, master 100 %, 17 botones sin asignar y el aviso de sesión vacía. `pads.json` y `pads.recuperacion.json` conservaron las 36 pistas; al cerrar, `pads.json` guardó la sesión vacía y la copia de recuperación siguió intacta.
- Segunda verificación: con `pads.json` vacío y una copia de recuperación con contenido, el arranque no modificó `pads.recuperacion.json` (misma marca de tiempo).
- La apertura de proyectos `.cuepad` no cambia: `tools/test-project-format.js` sigue pasando (2 audios incrustados, 1 omitido, extracción idéntica y rechazo de proyectos alterados).
- **Empaquetado de Windows 2.3.0:** `CUE PLAYER PAD Setup 2.3.0.exe` (116,1 MB) y `CUE-Player-Pad-2.3.0-portable.exe` (105,6 MB).
- **Paquete 2.3.0 verificado en ejecución:** con un perfil de 36 pistas, la ventana arrancó con 64 pads, 0 cargados, master 100 %, 17 botones sin asignar y el aviso de sesión vacía; `pads.recuperacion.json` conservó las 36 pistas. HTTP 8787 y HTTPS 8788 siguen activos, `/api/info` responde, la página y `midi-remote.js` se sirven por HTTPS, el certificado se genera en el perfil y las órdenes válidas responden `200` mientras una nota de control inválida responde `400`. El diálogo **Remoto** mostró los grupos HTTP y HTTPS con las cuatro direcciones. Al cerrar la ventana, `pads.json` guardó la sesión vacía y la copia de recuperación siguió intacta con 36 pistas.

### Carga remota de proyectos y orden de pads (2.4.0)

- El servidor remoto incorpora `POST /api/project`: recibe el `.cuepad` por streaming en un archivo temporal, sin cargarlo entero en memoria. Acepta hasta **4 GB**, exige la extensión `.cuepad`, admite una sola carga simultánea y borra el temporal tanto si la carga termina como si falla. Si la conexión deja de enviar datos durante dos minutos, libera el bloqueo; el límite global de petición se amplió a 30 minutos para proyectos grandes.
- El proceso principal valida y extrae el proyecto con `readProjectFile` **antes** de tocar la ventana. Después envía la configuración al renderer por IPC con un token y espera su confirmación (máximo 10 minutos). El navegador solo recibe un resumen: nombre, tamaño, pistas cargadas, audios y pads ausentes; nunca rutas del servidor.
- El renderer prepara el proyecto en dos fases: primero lee y decodifica **todas** las pistas nuevas mientras la sesión actual sigue sonando; solo cuando no hay fallos detiene el show actual y cambia los pads. Si un audio no se puede decodificar o falta, el proyecto no se aplica y la sesión anterior queda intacta.
- La página remota incluye una tarjeta **Proyecto en el servidor** con selección de archivo, arrastrar y soltar, barra de progreso, confirmación de reemplazo y mensajes de error reintentables. El envío usa `XMLHttpRequest` con un margen de 20 minutos.
- Se corrigió el orden visual de los pads en el navegador: la fila superior es ahora **56–63**, seguida de 48–55, hasta 0–7 abajo, igual que la ventana principal y el APC. Antes el navegador los mostraba de 0–63 y el orden quedaba invertido.
- La sesión actual tampoco se toca durante la validación ni la preparación de un proyecto abierto desde el diálogo nativo: ambos flujos comparten la misma carga previa.
- Pruebas del servidor (`tools/test-remote-server.js`): subida válida `200`, archivo inválido `400`, archivo vacío `400`, tamaño excedido `413`, dos cargas simultáneas `200`/`409`, tres llamadas al manejador y carpeta temporal vacía al terminar.
- Prueba real de extremo a extremo con un `.cuepad` de **75.439.741 bytes y 36 pistas**: la subida HTTP terminó en 21,4 s con `200`, `loaded: 36` y sin pads ausentes. La ventana mostró 36 pads cargados y master 32 %; la página remota mostró el orden `56,57,58,59,60,61,62,63,48,49…`, 36 pads cargados y el nombre `prueba-integracion.cuepad`.
- Pruebas de error en la página remota: un `.cuepad` con audio no decodificable devolvió `400` con «La sesión actual sigue activa» y dejó intactas las 36 pistas; un archivo con formato inválido devolvió `400` sin cambios. Después se subió desde la propia interfaz web un proyecto de 1 pista (812 KB): progreso al 100 %, proyecto activo en el servidor y 1 pad cargado. Un segundo intento con audio roto mostró el error en la tarjeta y mantuvo ese pad.
- **Empaquetado de Windows 2.4.0:** `CUE PLAYER PAD Setup 2.4.0.exe` (116,1 MB) y `CUE-Player-Pad-2.4.0-portable.exe` (105,6 MB); se eliminaron los artefactos 2.3.0 de `dist/`.
- **Paquete 2.4.0 verificado en ejecución:** con un perfil de recuperación de 1 pista, la ventana arrancó con 64 pads, 0 cargados, master 100 %, 17 botones sin asignar, fila superior 56–63 y el aviso de sesión vacía. Se subió por HTTP el proyecto de 75.439.741 bytes: `200` en 21,0 s, 36 pads cargados, master 32 %, orden `56,57,58,59,60,61,62,63,48,49…`, carpeta `remote-uploads` vacía y `pads.json` con 36 pistas mientras `pads.recuperacion.json` conservó la sesión anterior. La página servida por el paquete mostró el mismo orden y el proyecto activo.
- **Cierre de esperas y mensajes de red:** si la ventana se cierra o el renderer se cae durante una carga remota, la espera IPC termina inmediatamente en lugar de agotar los 10 minutos. Si el navegador se desconecta antes de que el servidor empiece a aplicar, la carga se descarta y el temporal se borra; si el archivo ya estaba completo, el servidor termina de aplicarlo de forma transaccional y la página lo refleja al reconectar. Los avisos de error o tiempo de espera ya no afirman que la sesión sigue intacta cuando el servidor pudo haber terminado de aplicarla: piden comprobar el estado al reconectar.

### Actualizaciones automáticas (2.4.0)

- Nuevo servicio `updater.js` basado en `electron-updater` 6.8.11 y GitHub Releases (`Wayform1/Cue-Player-Pad`). En la app instalada comprueba unos segundos después de arrancar y cada 4 horas; descarga en segundo plano y avisa cuando la versión nueva está lista. Al pulsar **Reiniciar e instalar** (o al cerrar la aplicación) se instala y se vuelve a abrir.
- La configuración `build.publish` de `package.json` fija el proveedor GitHub y el nombre de artefacto NSIS `CUE-Player-Pad-Setup-${version}.exe`. La compilación genera `app-update.yml` y `latest.yml`; en Linux se genera `latest-linux.yml` para el AppImage.
- `preload.js` expone estado, comprobación manual, instalación y apertura de la página de descargas por IPC. La barra superior muestra el botón **Actualizaciones**, que pasa a **Actualizando… N %** y luego a **Reiniciar para actualizar**. El diálogo muestra versión actual, estado, progreso, notas de la versión y los botones **Buscar actualizaciones**, **Reiniciar e instalar**, **Abrir descargas** y **Cerrar**. Los errores habituales (sin versiones publicadas, sin conexión, metadatos ausentes) se muestran en español.
- Quedan desactivadas en desarrollo (`npm start`), en la edición portable de Windows y en Linux cuando no se ejecuta desde un AppImage; en esos casos el diálogo explica el motivo y ofrece abrir GitHub Releases. En Windows sin firma de código, `app-update.yml` no incluye `publisherName`, por lo que no se exige firma al instalador descargado.
- El flujo `.github/workflows/build.yml` sube también `.blockmap` y `latest*.yml` como artefactos. Al subir una etiqueta `v*`, el trabajo **Publicar release** descarga los artefactos de Windows y Linux, crea la Release si no existe y sube instaladores, AppImage, blockmaps y metadatos. Una ejecución manual (`workflow_dispatch`) sigue sin publicar Release.
- Prueba unitaria `tools/test-updater.js` con un `autoUpdater` simulado: modos desactivados, flujo disponible → descargando → descargada → instalar, errores y reintento, comprobación programada y parada limpia.
- Prueba de extremo a extremo con el paquete real `win-unpacked`: se sustituyó temporalmente `app-update.yml` por un proveedor genérico local que servía un `latest.yml` de la versión 2.4.1 y una copia del instalador; la ventana mostró la secuencia **Actualización disponible → Actualizando… 11 % … 89 % → Reiniciar para actualizar**, el aviso de la barra de estado y el diálogo «Versión 2.4.1 lista para instalar» con el botón **Reiniciar e instalar** visible. Se comprobó también que el paquete real contacta con GitHub y muestra «Todavía no hay versiones publicadas en GitHub Releases» mientras el repositorio no tenga Releases. Después se restauró `app-update.yml` y se borró la caché de prueba.
- Documentación actualizada en `README.md` (sección **Actualizaciones automáticas** y guía **Publicar una versión nueva**) y en el manual integrado de ayuda. Los artefactos de Windows pasan a llamarse `CUE-Player-Pad-Setup-2.4.0.exe` y `CUE-Player-Pad-2.4.0-portable.exe`.

### Preselección de pista y búsqueda en la reproducción (2.5.0)

- **Preselección sin lanzar:** el estado transitorio `state.preselected` marca un pad cargado y `state.preselecting` activa el modo «toca un pad». El pad preseleccionado parpadea en amarillo en la interfaz (`.pad.is-preselected`, animación `pad-preselect`) y en el APC mini con la velocidad 6 (`LED.preselected`), reservada al LED amarillo parpadeante del mapa MK1.
- **LEDs y prioridad:** `padLed(note)` devuelve 2 (sonando, verde parpadeante) por encima de 6 (preseleccionado, amarillo parpadeante). Si una pista preseleccionada suena, la interfaz muestra un contorno amarillo discontinuo; al detenerla recupera el parpadeo amarillo. El botón asignado a **Preseleccionar tocando un pad** usa también la velocidad 6 mientras está armado, y la clase `is-armed` en la interfaz. Los LEDs de los botones no asignados siguen apagados.
- **Acciones configurables nuevas:** grupo **Preselección de pista** con `preselect_prev`, `preselect_next`, `preselect_pick`, `preselect_launch` y `preselect_clear`; grupo **Búsqueda en la reproducción** con `seek_backward_5` y `seek_forward_5`. Se asignan desde el panel, el clic derecho o el selector de botones y su asignación se normaliza al cargar y se guarda en el proyecto. El menú contextual de un pad añade **Preseleccionar** / **Quitar preselección** y `Shift` + clic preselecciona directamente.
- **Lanzamiento:** `launchPreselected()` reproduce la pista preseleccionada o la detiene si ya suena, sin quitar la preselección, de modo que el pad alterna entre verde sonando y amarillo parpadeante al detenerse. `Esc` cancela el armado; **Nuevo proyecto**, **Abrir proyecto**, **Reiniciar LEDs** y vaciar el pad limpian la preselección. No se persiste en `pads.json`. Al mover o intercambiar pistas, `doMove` traslada la marca al destino correcto.
- **Motor con desplazamiento:** `AudioEngine.play(index, buffer, offset = 0)` recrea el `AudioBufferSourceNode` con `source.start(0, offset)`. El offset se valida con `renderer/seek.js` (`safeDuration`, `clampSeekPosition`, `clampSeekStart`, `seekBy`, `seekFraction`): nunca supera la duración y deja al menos 1 ms para que el búfer suene. El nuevo `seek.js` es puro y se prueba en Node.
- **Seek en la app:** `seekPad(note, seconds)` crea una nueva fuente en el punto pedido, conserva la ganancia de canal (volumen y mute ya aplicados en `trackGains`), actualiza `pad.startedAt = engine.now() - target` y mantiene el estado lógico del pad. La pista activa se elige por `launchSeq` (orden de lanzamiento) y no por `startedAt`, para que buscar no cambie qué pista es la activa ni altere **Parar última**. Si el destino llega al final, la pista se detiene. El `onended` de la fuente recreada actualiza el reloj y el estado remoto.
- **Interfaz de transporte:** la barra `.progress-track` (`role="slider"`, enfocable, `aria-valuenow` / `aria-valuetext`) admite clic, arrastre con captura de puntero y teclado: flechas ±5 s, `Page Up`/`Page Down` ±15 s, `Home`/`End` a los extremos. Botones **−5 s** / **+5 s** junto al reloj y atajos globales `Alt+←` / `Alt+→`. Con la pista activa se muestra tiempo transcurrido y total; sin reproducción, los botones y la barra quedan desactivados (`is-idle`). `Esc` también cancela el modo de preselección con pads.
- **Control remoto:** `buildRemoteState()` publica `preselected`, `preselecting`, `active: { note, position, duration }` y `pads[].preselected`. `remote-server.js` acepta y valida `seek` (nota 0–63 y posición 0–86 400 s) y `seek_active` (posición 0–86 400 s o delta ±3600 s, nunca ambos ni ninguno). La página remota añade la tarjeta de transporte con barra, tiempos y botones **−5 s** / **+5 s**, muestra la preselección parpadeando en amarillo y aplica las órdenes en `applyRemoteCommand`.
- **Pruebas automáticas:** `tools/test-controls.js` comprueba grupos y acciones nuevas, normalización de asignaciones, constantes `LED.preselected = 6` frente a `loaded`/`playing`/`stopped`, funciones de `seek.js` (límites, NaN, duración 0, fracciones) y `AudioEngine.play` con offsets reales y recortados (42,5 s, 99,999 s y búfer de duración 0) mediante un `AudioContext` falso. `tools/test-remote-server.js` amplía las órdenes válidas con `seek` y `seek_active` y rechaza con 400 notas o posiciones fuera de rango, tipos incorrectos, deltas excesivos y órdenes con posición y delta a la vez. Todas las pruebas (`test-controls`, `test-remote-server`, `test-project-format`, `test-discovery`, `test-updater`) pasan y la sintaxis de los módulos modificados es correcta.
- **Comprobación en vista previa:** con el servidor de demostración se asignaron los botones, se armó la preselección (LED 6 en el botón, `is-armed`, parpadeo `pad-preselect` en el pad), se eligió el pad 1 sin reproducirlo, se lanzó con el botón de lanzar (verde sonando, preselección conservada) y se buscó con clic y arrastre en la barra, botones de hardware `seek_backward_5`/`seek_forward_5` y `Alt+←`/`Alt+→`. También se comprobaron los botones anterior/siguiente, `Esc` para desarmar y quitar la preselección; la consola del navegador no registró errores.

- **Publicación en GitHub:** la etiqueta `v2.5.0` ejecutó **Build distributables** (`run 51539145170`): Windows x64 y Linux x64 terminaron en verde y el trabajo **Publicar release** creó la Release no borrador `v2.5.0` con 6 archivos: `CUE-Player-Pad-Setup-2.5.0.exe` (116,4 MB), `CUE-Player-Pad-Setup-2.5.0.exe.blockmap`, `CUE-Player-Pad-2.5.0-portable.exe` (105,9 MB), `CUE-Player-Pad-2.5.0-x86_64.AppImage` (121,1 MB), `latest.yml` y `latest-linux.yml`. Se corrigió el paso de publicación añadiendo `--repo "$GITHUB_REPOSITORY"` a `gh release view/create/upload`, porque el trabajo de release no hace checkout y sin ese parámetro `gh` fallaba con «not a git repository».
- **Empaquetado de Windows 2.5.0:** `CUE-Player-Pad-Setup-2.5.0.exe` (116,4 MB) y `CUE-Player-Pad-2.5.0-portable.exe` (105,9 MB), con `latest.yml` y `.blockmap`; `app.asar` contiene `renderer/seek.js`, la página remota actualizada y `package.json` en versión 2.5.0. El paquete `win-unpacked` se arrancó con un perfil temporal: 64 pads vacíos, 17 botones, selectores con las 7 acciones nuevas, botón armado con LED 6 y clase `is-armed`, `Esc` lo desarma, barra de progreso con `role="slider"` y estilos de preselección cargados. El servidor del paquete respondió 200 en HTTP 8787/HTTPS 8788, sirvió la página remota con transporte y preselección, aceptó `seek` y `seek_active` válidos con 200 y rechazó `seek_active` sin parámetros con 400.

### Faders de canal inactivos hasta asignarlos (2.5.1)

- Solo el **fader master** (CC 56 por defecto) está activo al arrancar. Los ocho faders de canal (CC 48–55) empiezan desactivados y no reaccionan al ratón, la rueda, el teclado ni al CC físico del APC mini hasta que se les asigna una pista desde **FADERS DE CANAL** o el menú contextual de un pad.
- `MasterFader` incorpora `setDisabled(disabled)`: marca `aria-disabled`, saca el fader del orden de tabulación (`tabIndex = -1`), cancela arrastres y bloquea puntero, teclado y rueda. `syncChannelFaders()` lo activa o desactiva según haya una pista cargada asignada a cada CC.
- `onChannelFader()` ya no mueve ni muestra avisos cuando el fader no tiene asignación: restaura el valor sincronizado. Los faders inactivos se ven atenuados y con `pointer-events: none` en `.channel-cell.is-unassigned`.
- **Modo demostración:** las pistas sintéticas ya no traen faders 48–55 asignados de fábrica; todas usan `fader: null`. La clave de `localStorage` pasa a `apcsampler.demo.config.v4` para estrenar la configuración sin asignaciones heredadas.
- **Documentación y ayuda:** `README.md` y el manual integrado explican que solo el master está activo de inicio y que los faders de canal sin pista asignada están desactivados.
- **Pruebas:** `tools/test-controls.js` añade una prueba de `MasterFader` desactivado (teclado y rueda no cambian el valor ni emiten `onChange`), y al reactivarlo sí. En la vista previa con las 12 pistas demo: los 8 faders de canal aparecen `aria-disabled=true`, `tabIndex=-1` y `pointer-events: none`, el master responde (85 % → 87 %), asignar el pad 1 al CC 48 activa el fader y sube el volumen del pad (90 % → 92 %), y quitar la asignación lo desactiva de nuevo sin modificar el estado. Las cinco pruebas automáticas (`test-controls`, `test-remote-server`, `test-project-format`, `test-discovery` y `test-updater`) pasan.
- **Empaquetado de Windows 2.5.1:** `CUE-Player-Pad-Setup-2.5.1.exe` (116,4 MB) y `CUE-Player-Pad-2.5.1-portable.exe` (105,9 MB), con `latest.yml` en versión 2.5.1 y `.blockmap`. `app.asar` contiene `renderer/master-fader.js` y `renderer/demo-bridge.js` actualizados y `package.json` en versión 2.5.1. El paquete `win-unpacked` arrancado con un perfil temporal mostró 64 pads, los 8 faders de canal desactivados (`aria-disabled=true`, `tabIndex=-1`), el master activo (100 % → 98 % con `ArrowDown`) y la ayuda integrada actualizada.
- **Publicación en GitHub:** la etiqueta `v2.5.1` ejecutó **Build distributables** (`run 51543404469`): Windows x64, Linux x64 y **Publicar release** terminaron en verde. La Release no borrador `v2.5.1` (`https://github.com/Wayform1/Cue-Player-Pad/releases/tag/v2.5.1`) contiene `CUE-Player-Pad-Setup-2.5.1.exe` (116,4 MB), su `.blockmap`, `CUE-Player-Pad-2.5.1-portable.exe` (105,9 MB), `CUE-Player-Pad-2.5.1-x86_64.AppImage` (121,1 MB), `latest.yml` y `latest-linux.yml`, ambos con `version: 2.5.1`.
- **Capturas en el README:** se añaden `docs/capturas/interfaz-principal.png`, `docs/capturas/asignar-funciones.png` y `docs/capturas/control-remoto.png`, generadas desde la vista previa y la página remota con pistas de ejemplo, y se enlazan en `README.md` junto a la interfaz, el flujo de asignación de fader y el control remoto. No cambian el código de la aplicación ni requieren nueva versión.

### Preselección siempre visible en el APC mini (2.5.2)

- **LED del APC:** la preselección tiene prioridad sobre la reproducción en el LED del pad (`padLedFor` en `renderer/utils.js`). Un pad preseleccionado usa siempre la velocidad 6 (amarillo parpadeante) aunque otra pista esté sonando o aunque suene la propia pista preseleccionada; el resto de pads conservan el verde parpadeante (2) para sonando, el rojo (3) para detenido y el amarillo fijo (5) para cargado. En la interfaz, una pista preseleccionada que suena mantiene el contorno amarillo discontinuo sobre el estado verde.
- **Anterior/siguiente:** `nextPreselectNote` calcula la pista preseleccionada al pulsar **Preseleccionar la pista anterior/siguiente**. Parte de la pista preseleccionada; si no hay ninguna, parte de la pista activa (la última lanzada, `activePadNote()`) y, si no suena nada, de la primera o la última pista cargada. Así, mientras suena una pista, el botón prepara la siguiente en lugar de volver a marcar la que ya está sonando.
- **Control remoto:** `buildRemoteState()` sigue enviando `led: padLed(note)`, de modo que el APC conectado al equipo remoto también muestra el parpadeo amarillo de la preselección.
- **Pruebas:** `tools/test-controls.js` cubre `padLedFor` (preselección sobre sonando, cargado, detenido y vacío) y `nextPreselectNote` (lista vacía, sin ancla, desde preselección, desde pista activa, recorridos circulares y pista única).
- **Documentación y ayuda:** `README.md`, `renderer/actions.js` y el manual integrado describen la prioridad del LED y el punto de partida de anterior/siguiente.
- **Empaquetado de Windows 2.5.2:** `CUE-Player-Pad-Setup-2.5.2.exe` (116,4 MB) y `CUE-Player-Pad-2.5.2-portable.exe` (105,9 MB), con `latest.yml` en versión 2.5.2 y `.blockmap`. `app.asar` contiene `renderer/utils.js` y `renderer/app.js` actualizados y `package.json` en versión 2.5.2. El paquete `win-unpacked` se arrancó con un perfil temporal y abrió la ventana `CUE PLAYER PAD` en `apcsampler://renderer/index.html`.
- **Publicación en GitHub:** la etiqueta `v2.5.2` ejecutó **Build distributables** (`run 52554439001`): Windows x64, Linux x64 y **Publicar release** terminaron en verde. La Release no borrador `v2.5.2` (`https://github.com/Wayform1/Cue-Player-Pad/releases/tag/v2.5.2`) contiene `CUE-Player-Pad-Setup-2.5.2.exe` (116,4 MB), su `.blockmap`, `CUE-Player-Pad-2.5.2-portable.exe` (105,9 MB), `CUE-Player-Pad-2.5.2-x86_64.AppImage` (121,1 MB), `latest.yml` y `latest-linux.yml`, ambos con `version: 2.5.2`; los tamaños de los instaladores publicados coinciden con los declarados en los metadatos de actualización.

### LED verde al lanzar una pista preseleccionada (2.5.3)

- **LED del APC:** `padLedFor` en `renderer/utils.js` vuelve a dar prioridad a **sonando** (verde parpadeante, 2) sobre **preseleccionado** (amarillo parpadeante, 6). Un pad preseleccionado que no suena sigue parpadeando en amarillo aunque otra pista esté sonando; al lanzarlo con **Lanzar la pista preseleccionada** o pulsando el pad pasa a verde parpadeante, igual que al pulsar directamente un pad sin preselección. Al detenerse vuelve al amarillo parpadeante mientras siga preseleccionado.
- **Interfaz y control remoto:** la ventana mantiene la pista preseleccionada que suena en verde con contorno amarillo discontinuo. `buildRemoteState()` sigue enviando `led: padLed(note)`, de modo que el APC conectado al equipo remoto también pasa a verde al lanzar la pista.
- **Pruebas:** `tools/test-controls.js` comprueba que `padLedFor('playing', { loaded: true, preselected: true })` devuelve 2 (`LED.playing`) y que al detenerse (`stopped`) devuelve 6 (`LED.preselected`).
- **Documentación y ayuda:** `README.md`, `renderer/actions.js` y el manual integrado describen la prioridad sonando sobre preseleccionado y el retorno al amarillo parpadeante al detener la pista.
- **Empaquetado de Windows 2.5.3:** `CUE-Player-Pad-Setup-2.5.3.exe` (122.086.239 bytes, 116,4 MB) y `CUE-Player-Pad-2.5.3-portable.exe` (111.044.581 bytes, 105,9 MB), con `latest.yml` en versión 2.5.3 y `.blockmap`. `app.asar` contiene `package.json` en versión 2.5.3 y `renderer/utils.js`, `renderer/app.js`, `renderer/actions.js` y `renderer/index.html` idénticos al código local.
- **Publicación en GitHub:** la etiqueta `v2.5.3` ejecutó **Build distributables** (`run 52713619923`): Windows x64, Linux x64 y **Publicar release** terminaron en verde. La Release no borrador ni prerelease `v2.5.3` (`https://github.com/Wayform1/Cue-Player-Pad/releases/tag/v2.5.3`, publicada `2026-12-30T08:43:44Z`) contiene `CUE-Player-Pad-Setup-2.5.3.exe` (122.086.057 bytes), su `.blockmap`, `CUE-Player-Pad-2.5.3-portable.exe` (111.047.612 bytes), `CUE-Player-Pad-2.5.3-x86_64.AppImage` (127.016.000 bytes), `latest.yml` y `latest-linux.yml`, ambos con `version: 2.5.3`. El AppImage descargado coincide con el SHA-512 de `latest-linux.yml`; su `app.asar` contiene `package.json` 2.5.3 y los archivos de `renderer` idénticos al código local. El instalador oficial de Windows coincide con el SHA-512 de `latest.yml`, se instaló en silencio en el equipo local y su `app.asar` quedó en versión 2.5.3.

Las pruebas con hardware APC mini real dependen de que el controlador esté conectado al equipo. La detección y la entrada/salida MIDI se comprobaron con el controlador conectado; la revisión visual de todos los estados de LED sigue siendo recomendable antes de usar la aplicación en directo.
