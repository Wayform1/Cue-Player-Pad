# CUE PLAYER PAD

Reproductor de cues de 64 pads para **Node.js + Electron**, a partir del sampler original en Python/Tkinter.

![Interfaz principal de CUE PLAYER PAD: pads cargados, pistas sonando en verde y una pista preseleccionada en amarillo](docs/capturas/interfaz-principal.png)

*Interfaz principal con pistas de ejemplo: tres pads sonando en verde, el pad 4 preseleccionado en amarillo y los faders de canal desactivados.*

La interfaz ocupa toda la ventana: cuadrícula 8×8 de pads, columna de escenas a la derecha, botones de pista sobre los faders, Shift junto al fader master y ocho faders de canal. El master es un riel vertical a la izquierda y es el único fader activo de inicio; los ocho faders de canal permanecen desactivados hasta que se les asigna una pista. El panel **Asignar funciones** está oculto por defecto y se abre como cajón lateral para elegir qué hace cada botón y cada fader, de modo que los pads aprovechan todo el ancho. Los 17 botones que no son pads empiezan **sin asignar**; los botones de pista y escena encienden su LED cuando tienen una función, mientras que Shift solo se resalta en la interfaz porque el APC mini no tiene LED en ese botón. Los botones de pista y escena se dibujan redondos; Shift mantiene forma rectangular.

También incluye **control remoto por web**: un teléfono, una tablet u otro ordenador de la misma red pueden abrir la página de control, manejar pads, master, la búsqueda dentro de la pista activa y las acciones principales, y **cargar el proyecto `.cuepad` en el equipo anfitrión**. El audio siempre se reproduce en el equipo anfitrión, pero el **APC mini puede conectarse al anfitrión o al PC remoto**, indistintamente: en el segundo caso el navegador usa Web MIDI sobre HTTPS y sincroniza los LEDs por la red.

## Características

- 8×8 pads con estados vacío, cargando, cargado, sonando y detenido.
- Clic en un pad vacío para elegir un archivo de audio.
- Clic en un pad cargado para reproducir o detener la pista.
- **Preselección de pista configurable**: marca una pista sin lanzarla (el pad y su LED parpadean en amarillo) y lánzala o detenla con otro botón. En el APC mini el pad preseleccionado parpadea en amarillo aunque otra pista esté sonando; al lanzarlo pasa a verde parpadeante mientras suena (igual que al pulsar el pad directamente) y, al detenerse, vuelve a parpadear en amarillo mientras siga preseleccionado. Incluye acciones para anterior/siguiente, preseleccionar tocando un pad, lanzar y quitar la preselección.
- **Búsqueda dentro de la pista (seek)**: barra de progreso interactiva, botones **−5 s** / **+5 s**, acciones configurables de 5 s y atajos `Alt+←` / `Alt+→`. Solo afecta a la pista activa y conserva volumen, mute, pad y LEDs.
- Menú contextual por pad: cargar/reemplazar, reproducir/detener, preseleccionar, silenciar, renombrar, editar volumen, asignar/quitar fader, mover y vaciar.
- Panel **Asignar funciones** para botones, faders de canal y fader master, oculto por defecto y abierto como cajón lateral.
- Botón **Asignar funciones** en la barra superior; el panel se cierra con la ✕, con `Esc` o tocando fuera.
- **Actualizaciones automáticas** en la app instalada de Windows y en el AppImage de Linux: comprueba GitHub Releases al arrancar, descarga en segundo plano y permite reiniciar e instalar desde la propia aplicación.
- **Control remoto** desde el navegador de un teléfono, tablet u otro PC de la misma red: 64 pads, master, mute, detener todo, reiniciar LEDs y búsqueda dentro de la pista activa, sin instalar nada ni introducir códigos.
- **Descubrir equipos en la red**: botón en el diálogo **Remoto** que busca otras instancias de CUE PLAYER PAD abiertas en la misma red local y muestra sus direcciones HTTP/HTTPS listas para copiar.
- **Carga remota de proyectos `.cuepad`**: el archivo se sube desde el navegador y se abre en el equipo anfitrión, sin monitor ni teclado en ese equipo.
- **APC mini en el anfitrión o en el equipo remoto**: la página HTTPS permite conectar un APC al PC remoto y enviar pads, botones y faders por la red, con LEDs sincronizados.
- Página remota adaptable, pensada para pantallas táctiles, con el estado actualizado en tiempo real y los pads en el mismo orden visual que la ventana principal (fila superior 56–63).
- Silencio independiente por pista, con indicador visual en el pad.
- Volumen general con fader vertical, teclado y rueda del ratón.
- Ocho faders de canal que empiezan **desactivados** y solo responden cuando se les asigna una pista.
- Asignación de los faders del APC mini (CC 48–55) a pistas concretas y del fader master (CC 56 por defecto, único activo de inicio).
- Botones de pista (64–71) y de escena (82–89) con acciones configurables: lanzar/parar escena, parar o reproducir columna, silenciar columna, etc. Empiezan sin asignar.
- Shift (98) configurable, también sin asignar de inicio.
- Acciones **Reiniciar LEDs y estados**, **Detener todo** y **Parar última** disponibles en la barra superior y asignables a cualquier botón.
- **Nuevo proyecto** para vaciar pads, mutes, faders y asignaciones.
- **Abrir proyecto…** para cargar un archivo `.cuepad` y reemplazar la sesión actual.
- **Guardar proyecto…** para crear un `.cuepad` autocontenido: configuración, asignaciones y una copia de todos los audios en un solo archivo.
- Pantalla de carga con barra de porcentaje.
- **Ayuda** con el manual básico integrado.
- Retroalimentación de LEDs en los pads y en los botones de pista y escena asignados; los que están sin asignar permanecen apagados. Shift se resalta en la interfaz, pero el APC mini no tiene LED físico en ese botón.
- Espectro de frecuencias en tiempo real.
- **Arranque sin proyecto**: cada inicio deja los pads libres y las asignaciones sin definir; el show se carga desde su `.cuepad`.
- Persistencia automática durante la sesión en `pads.json` como copia de recuperación, sin restaurarse al arrancar.
- Migración automática del `pads.json` de versiones anteriores a la copia de recuperación.
- Copia de seguridad automática si la configuración está dañada.
- Modo demostración para probar la interfaz en un navegador normal.
- Créditos: **Creado por Enrique Bao 2026**.

## Requisitos

- **Node.js 20 o superior** (probado con Node 26).
- **Electron** (se instala con `npm install`).
- **APC mini MK1** para la integración MIDI completa. El MK2 también funciona en lo básico, aunque este proyecto usa el mapa de LEDs del MK1.
- Windows, macOS o Linux con soporte de Web MIDI/Web Audio.

## Instalación y uso

```powershell
npm install
npm start
```

En Windows, si `npm` no está en el PATH:

```powershell
& "C:\Program Files\nodejs\npm.cmd" install
& "C:\Program Files\nodejs\npm.cmd" start
```

## Vista previa sin Electron

Para revisar la interfaz en un navegador:

```powershell
npm run preview
```

Abre `http://127.0.0.1:5173/`.

En este modo:

- Se generan pistas sintéticas para probar reproducción, volumen, espectro y menús.
- Los faders de canal empiezan sin asignar; solo el master está activo de inicio.
- La configuración se guarda en `localStorage`.
- La selección de archivos del disco no está disponible; para eso hay que usar `npm start`.
- El control remoto no está disponible en este modo: solo funciona en la aplicación de escritorio.

Para cambiar el puerto:

```powershell
npm run preview -- 5174
```

## Actualizaciones automáticas

La aplicación instalada se actualiza desde **GitHub Releases** (`Wayform1/Cue-Player-Pad`) con `electron-updater`:

- Al arrancar, unos segundos después, y cada **4 horas** comprueba si hay una versión nueva publicada.
- Si existe, la descarga en segundo plano sin interrumpir la sesión. La barra superior muestra el progreso en el botón **Actualizaciones**.
- Cuando termina, el botón pasa a **Reiniciar para actualizar** y aparece un aviso en la barra de estado. Al pulsarlo se cierra la aplicación, se instala la versión nueva y se vuelve a abrir. Si no se pulsa, la actualización se instala sola al cerrar la aplicación.
- El botón **Actualizaciones** abre el estado, la versión actual, las notas de la versión si están disponibles, el botón **Buscar actualizaciones** para comprobarlo a mano y **Abrir descargas** si la instalación no admite actualización automática.

Funciona en:

- El **instalador de Windows** (`CUE-Player-Pad-Setup-X.Y.Z.exe`, instalación normal con NSIS).
- El **AppImage de Linux** (`CUE-Player-Pad-X.Y.Z-x86_64.AppImage`).

No se actualizan solos:

- La versión **portable de Windows** (`CUE-Player-Pad-X.Y.Z-portable.exe`). Descarga la versión nueva desde GitHub Releases y sustitúyela a mano.
- La ejecución en desarrollo con `npm start` ni la vista previa del navegador.

Las actualizaciones no están firmadas digitalmente, igual que los instaladores; Windows puede mostrar un aviso de SmartScreen la primera vez que se ejecuta un instalador descargado. La sesión y el proyecto abierto no se modifican: el reinicio solo cambia los archivos de la aplicación.

### Publicar una versión nueva

El flujo `.github/workflows/build.yml` compila Windows y Linux y publica la Release automáticamente al subir una etiqueta de versión:

1. Sube el número de versión en `package.json` (y ejecuta `npm install` para actualizar `package-lock.json`).
2. Haz commit de los cambios.
3. Crea y sube la etiqueta con el mismo número precedido de `v`, por ejemplo:

   ```powershell
   git tag v2.5.3
   git push origin v2.5.3
   ```

4. En **Actions** se ejecutan **Build distributables** para Windows y Linux y, al terminar, el trabajo **Publicar release** crea la Release `v2.5.3` y sube los instaladores, los `.blockmap` y los archivos `latest.yml` / `latest-linux.yml`.
5. Comprueba en **Releases** que la versión está publicada (no en borrador) y que incluye `latest.yml` y `latest-linux.yml`. Las versiones ya instaladas la detectarán en la siguiente comprobación.

También puedes lanzar **Build distributables** a mano desde **Actions → Run workflow**: en ese caso solo se generan los artefactos de la ejecución, sin publicar ninguna Release. El flujo usa el token interno de GitHub Actions, así que no hace falta configurar ningún secreto.

## Crear ejecutables para otros ordenadores

La aplicación se puede empaquetar para abrirla con doble clic y copiarla a otro equipo. Los ejecutables se generan en la carpeta `dist/`.

### Windows

```powershell
& "C:\Program Files\nodejs\npm.cmd" run dist:win
```

Se generan dos archivos:

- **`CUE-Player-Pad-Setup-2.5.3.exe`** — instalador normal, con accesos directos en el escritorio y el menú Inicio, y actualizaciones automáticas.
- **`CUE-Player-Pad-2.5.3-portable.exe`** — un único archivo que no necesita instalación. Cópialo a otro ordenador Windows y ábrelo con doble clic. No se actualiza solo.

El ejecutable portable guarda la copia de recuperación de la sesión en `%APPDATA%\CUE PLAYER PAD\pads.json`, así que no es portable al 100 %: los archivos de audio y la configuración no viajan dentro del `.exe`. Para llevar una sesión completa a otro equipo, usa **Guardar proyecto…** y el archivo `.cuepad`.

### Linux (AppImage)

El AppImage es un único archivo ejecutable que ya incluye Electron y todas las dependencias de la aplicación. No se instala nada en el sistema y se actualiza solo cuando se abre desde el propio AppImage.

Para usarlo:

1. Copia `CUE-Player-Pad-2.5.3-x86_64.AppImage` al equipo Linux.
2. Dale permiso de ejecución y ábrelo:

```bash
chmod +x CUE-Player-Pad-2.5.3-x86_64.AppImage
./CUE-Player-Pad-2.5.3-x86_64.AppImage
```

También puedes hacer doble clic si el explorador de archivos permite ejecutarlo.

En Ubuntu 22.04 o superior, Debian 12 y derivados suele hacer falta FUSE 2:

```bash
sudo apt install libfuse2
```

En Ubuntu 24.04 el paquete se llama `libfuse2t64`. Si no quieres instalar FUSE, ejecuta el AppImage extrayéndolo en una carpeta temporal:

```bash
./CUE-Player-Pad-2.5.3-x86_64.AppImage --appimage-extract-and-run
```

Para audio y MIDI no hace falta configuración adicional en la mayoría de equipos: funciona con PipeWire o PulseAudio y con ALSA para el APC mini. Si el controlador no aparece, comprueba que tu usuario tenga acceso al audio y vuelve a iniciar sesión:

```bash
sudo usermod -aG audio "$USER"
```

#### Compilar el AppImage en Linux

Requisitos: Node.js 20 o superior, `npm` y FUSE 2 para ejecutar el resultado.

```bash
npm ci
npm run dist:appimage
```

El resultado queda en `dist/CUE-Player-Pad-2.5.3-x86_64.AppImage`.

`npm run dist:linux` sigue disponible y genera el mismo AppImage junto con el resto de objetivos de Linux configurados. En Windows y macOS no se puede generar directamente porque el AppImage necesita enlaces simbólicos; usa Docker o GitHub Actions.

#### Generar el AppImage desde Windows o macOS

Windows no puede crear los enlaces simbólicos que necesita el AppImage, así que se compila dentro de Docker:

1. Instala [Docker Desktop](https://www.docker.com/products/docker-desktop/) y arráncalo.
2. En la carpeta del proyecto ejecuta:

```powershell
npm run dist:appimage
```

El script detecta que no está en Linux y usa la imagen `electronuserland/builder:latest`, monta el proyecto y deja el `.AppImage` en `dist/`. La primera vez descarga la imagen y las dependencias; las siguientes compilaciones reutilizan las cachés de npm y Electron.

Si prefieres forzar Docker también en Linux:

```bash
npm run dist:appimage -- --docker
```

Sin Docker, quedan dos alternativas: compilar en un equipo Linux o usar GitHub Actions.

### Compilar Windows y Linux automáticamente

El proyecto incluye `.github/workflows/build.yml`. Si subes el proyecto a GitHub:

1. Entra en la pestaña **Actions** del repositorio.
2. Abre **Build distributables**.
3. Pulsa **Run workflow**.
4. Al terminar, descarga los artefactos de Windows y Linux desde la misma ejecución.

El flujo también se ejecuta al publicar una etiqueta de versión, por ejemplo `v2.5.3`, y en ese caso además crea la GitHub Release con los instaladores y los metadatos `latest*.yml` que usan las actualizaciones automáticas. Consulta **Publicar una versión nueva** más arriba.

### Aviso de SmartScreen

Los ejecutables no están firmados digitalmente. Windows puede mostrar «Windows protegió su PC»; pulsa **Más información → Ejecutar de todas formas**. Para distribuirlo públicamente sin ese aviso hace falta un certificado de firma de código.

## Controles

### Ratón y teclado

| Acción | Resultado |
| --- | --- |
| Clic en pad vacío | Abre el diálogo para cargar una pista. |
| Clic en pad cargado | Selecciona el pad y reproduce o detiene la pista. |
| `Shift` + clic en pad cargado | Preselecciona la pista (amarillo parpadeante) sin reproducirla; otro `Shift` + clic la quita. |
| Clic derecho en un pad | Selecciona el pad y abre el menú contextual, incluida la preselección. |
| Clic o arrastre en la barra de progreso | Salta a cualquier punto de la pista activa. |
| Botones **−5 s** / **+5 s** | Retroceden o avanzan 5 segundos la pista activa. |
| `Alt+←` / `Alt+→` | Retroceden o avanzan 5 segundos la pista activa. |
| <code>&larr;</code>/<code>&rarr;</code>, <code>Page Up/Down</code>, <code>Home</code>/<code>End</code> con la barra enfocada | Mueven 5 s, 15 s o van al principio/final. |
| Clic en un botón de pista o escena | Ejecuta la acción asignada; si no tiene ninguna, lo indica en la barra de estado. |
| Clic derecho en un botón del hardware | Salta al selector de ese botón en el panel **Asignar funciones**. |
| Selector del panel **BOTONES** | Asigna la función de cualquiera de los 17 botones. |
| Selector del panel **FADERS DE CANAL** | Elige qué pad controla cada CC 48–55. |
| **Asignar** del panel **FADER MASTER** | Pone el master en modo aprendizaje: mueve el fader físico que quieras usar. |
| **Quitar todo** | Deja los 17 botones sin asignar. |
| **Nuevo proyecto** | Pide confirmación y vacía pads, mutes, faders y asignaciones. |
| **Abrir proyecto…** | Abre un `.cuepad` con sus audios y reemplaza la sesión actual. |
| **Guardar proyecto…** | Crea un `.cuepad` autocontenido con la sesión y una copia de los audios. |
| **Asignar funciones** | Abre o cierra el cajón lateral con los selectores de botones y faders. |
| **Remoto** | Muestra las direcciones de acceso desde otros dispositivos de la red. |
| **Actualizaciones** | Muestra el estado de las actualizaciones automáticas, permite buscar una versión nueva o reiniciar para instalarla. |
| **Ayuda** | Abre el manual básico. |
| Botón **Reiniciar LEDs y estados** | Detiene todo y deja las pistas cargadas en amarillo. |
| Clic en un fader de canal asignado | Cambia el volumen de la pista asociada a ese CC. |
| Clic o arrastre en un fader de canal sin asignar | No hace nada: el fader está desactivado hasta asignarle una pista. |
| Arrastrar un fader activo | Cambia el volumen general o el de la pista asignada. |
| Rueda sobre un fader activo | Ajusta el volumen en pasos pequeños. |
| Flechas, Page Up/Down, Home/End sobre un fader activo | Ajuste por teclado. |
| `Esc` | Cierra el cajón de asignación; también cancela el modo de asignación de fader, el movimiento de pista, el modo de preselección con pads y la preselección armada. |

Solo el **fader master** está activo de inicio. Los faders de canal sin ninguna pista asociada aparecen atenuados y desactivados: no responden al ratón, la rueda ni el teclado, y su CC físico (48–55) se ignora hasta que se les asigna una pista.

### Flujo de asignación de fader

![Panel Asignar funciones de CUE PLAYER PAD con botones y faders de canal configurados](docs/capturas/asignar-funciones.png)

*Panel **Asignar funciones** de ejemplo: algunos botones ya tienen función y los dos primeros faders de canal están asignados; el resto sigue sin asignar.*

La forma rápida es usar el cajón **Asignar funciones**:

1. Pulsa **Asignar funciones** en la barra superior.
2. En **FADERS DE CANAL**, elige el pad que quieres controlar con cada CC. Al cambiar una asignación se libera el fader que tuviera ese pad.
3. Para el master, pulsa **Asignar** en el panel o en el riel MASTER y mueve el fader físico; **Quitar** lo libera.

También puedes hacerlo desde el pad:

1. Clic derecho en un pad cargado.
2. **Asignar fader…**
3. Mueve el fader físico que quieras usar.

Si un fader ya estaba asignado al master o a otra pista, se libera automáticamente para evitar duplicados.

### Flujo para mover una pista

1. Clic derecho en el pad de origen.
2. **Mover a otro pad…**
3. Pulsa el pad de destino, en la ventana o en el APC.

Si el destino está vacío, la pista se mueve. Si ya tiene una pista, se intercambian. `Esc` cancela.

### Botones del hardware

La distribución sigue al APC mini MK1:

| Elemento | Notas | Acción por defecto |
| --- | --- | --- |
| Botones de pista, sobre los faders | 64–71 | Sin asignar |
| Botones de escena, columna derecha | 82–89 | Sin asignar |
| Shift, sobre el fader master | 98 | Sin asignar |

- La escena 1 es la fila inferior de pads (pads 1–8). El botón 82 está arriba y lanza la escena 8; el 89 está abajo y lanza la escena 1.
- Los botones de pista 64–71 corresponden a las columnas 1–8, de izquierda a derecha.
- Cada botón se puede asignar desde el panel **Asignar funciones** o con clic derecho sobre él. Hay acciones de escena y columna, del pad seleccionado, del master, de navegación, de **Preselección de pista** y de **Búsqueda en la reproducción** (5 s), además de **Sin asignar**.
- Al empezar, todos los botones están en **Sin asignar**: elige tú qué hace cada uno, por ejemplo reiniciar LEDs y estados o detener todo.
- **Quitar todo** deja de nuevo los 17 botones sin asignar.
- Los botones de pista y escena **encienden su LED** cuando tienen una función asignada; al volver a **Sin asignar** se apagan. El botón asignado a **Preseleccionar tocando un pad** parpadea en amarillo mientras está armado esperando el pad. Shift se resalta en la pantalla, pero el APC mini no tiene LED en ese botón.
- Los botones de pista y escena se dibujan redondos en la interfaz; Shift mantiene forma rectangular.

#### Preseleccionar y lanzar desde el APC mini

1. En **Asignar funciones**, asigna por ejemplo un botón a **Preseleccionar tocando un pad** y otro a **Lanzar la pista preseleccionada**. Puedes añadir **Preseleccionar la pista anterior/siguiente** y **Quitar la preselección**.
2. Pulsa el botón de elegir: su LED parpadea en amarillo y la barra de estado pide tocar un pad.
3. Toca un pad con pista: queda **preseleccionado** con el LED amarillo parpadeante, sin empezar a sonar.
4. Pulsa el botón de lanzar: la pista empieza a sonar y su pad pasa a verde parpadeante en el APC, igual que al pulsar el pad directamente; en la ventana se ve sonando con un contorno amarillo discontinuo. Si vuelves a pulsarlo se detiene y, como sigue preseleccionado, vuelve a parpadear en amarillo. Si quitas la preselección o pasas a otra pista, el LED recupera su estado normal (verde si suena, rojo si está detenido).
5. `Esc` o el botón de quitar cancelan la preselección.

Las acciones **Preseleccionar la pista anterior/siguiente** parten de la pista preseleccionada. Si no hay ninguna, parten de la pista que está sonando (la última lanzada), de modo que puedes preparar la siguiente mientras suena la actual; si no suena nada, empiezan por la primera o la última pista cargada.

La preselección es transitoria: **Nuevo proyecto**, **Abrir proyecto**, **Reiniciar LEDs** y **Vaciar** un pad la eliminan, y no se guarda en `pads.json`.

### Mapa MIDI del APC mini MK1

| Elemento | Mensaje |
| --- | --- |
| Pads 1–64 | Note On 0–63 |
| Faders 1–8 | CC 48–55 (inactivos hasta asignarlos a una pista) |
| Fader master | CC 56 (activo por defecto; configurable con **Asignar fader**) |
| Botones de pista | Note 64–71 |
| Botones de escena | Note 82–89 |
| Shift | Note 98 |

Estados de LED usados en los pads:

| Estado | Velocidad |
| --- | --- |
| Vacío | 0 (apagado) |
| Cargado | 5 (amarillo) |
| Sonando | 2 (verde, parpadeo del propio APC) |
| Detenido | 3 (rojo) |
| Preseleccionado | 6 (amarillo parpadeante) |

La prioridad del LED del APC mini es: **sonando** (verde parpadeante, 2) por encima de **preseleccionado** (amarillo parpadeante, 6). Un pad preseleccionado parpadea en amarillo mientras no suena, aunque otra pista esté sonando; al lanzarlo pasa a verde parpadeante como si se pulsara el pad directamente, y al detenerse vuelve al amarillo parpadeante mientras siga preseleccionado. En la interfaz, una pista preseleccionada que está sonando se ve en verde con un contorno amarillo discontinuo. Al quitar la preselección o preseleccionar otra pista, el LED del APC recupera el verde parpadeante si suena o el rojo si está detenida.

Los botones de pista y escena encienden un LED fijo cuando tienen una función asignada; los que están en **Sin asignar** permanecen apagados. El botón **Preseleccionar tocando un pad** usa el amarillo parpadeante (6) mientras está armado. El LED no distingue la función concreta, solo indica que el botón está configurado o armado.

El botón **Shift** del APC mini no tiene LED físico, así que la aplicación no puede encenderlo. Al asignarle una función, Shift se resalta en la interfaz con el mismo estilo que los botones asignados; el mensaje MIDI de la nota 98 sigue enviándose, pero el controlador no lo muestra.

El botón de reinicio deja los pads cargados en amarillo (5), los vacíos apagados (0), quita la preselección y vuelve a encender solo los LEDs de los botones asignados.

### Búsqueda dentro de la pista (seek)

La barra de progreso de la cabecera representa la pista activa (la que empezó a sonar más recientemente de las que siguen sonando):

- **Clic o arrastre** sobre la barra para saltar a ese punto; también funciona con pantalla táctil.
- Botones **−5 s** y **+5 s** junto al reloj, o `Alt+←` / `Alt+→` desde cualquier punto de la ventana.
- Con la barra enfocada: `←`/`→` ±5 s, `Page Down`/`Page Up` ±15 s, `Home`/`End` al principio o al final.
- Acciones configurables **Retroceder 5 s** y **Avanzar 5 s** en **Asignar funciones** o en un botón del APC.

Al saltar se recrea la fuente de audio en ese punto sin cambiar volumen, mute, ganancia de canal ni el estado del pad. Si saltas al final, la pista se detiene. La búsqueda no se aplica a pads detenidos: primero reproduce la pista.

## Control remoto

![Página de control remoto de CUE PLAYER PAD en el navegador: master, búsqueda, pads y carga de proyectos](docs/capturas/control-remoto.png)

*Página de control remoto abierta en el navegador: master, búsqueda en la pista activa, los 64 pads y carga de proyectos `.cuepad`.*

El equipo anfitrión comparte una página de control con otros dispositivos de la misma red. El **APC mini puede estar conectado al anfitrión o al PC remoto**: las dos opciones funcionan y se eligen sin cambiar nada en la aplicación.

1. Pulsa **Remoto** en la barra superior.
2. El diálogo muestra el estado del servidor, los puertos y las direcciones disponibles (`Este equipo` y cada interfaz de red, normalmente la Wi-Fi), separadas en dos grupos: **HTTP** para el control táctil y **HTTPS** para usar un APC en el equipo remoto.
3. Copia una de las direcciones y ábrela en el navegador del teléfono, la tablet u otro PC. También puedes escribirla a mano si el otro dispositivo no puede copiarla.

Las direcciones son directas, sin contraseña ni código, por ejemplo:

```text
http://192.168.1.18:8787/
https://192.168.1.18:8788/
```

- El servidor HTTP escucha en el puerto **8787** y el HTTPS en el **8788**. Si alguno está ocupado, prueba los siguientes hasta diez puertos y muestra los reales en el diálogo.
- No hay clave de acceso: cualquier dispositivo de la red que abra la dirección puede controlar la reproducción. Está pensado para una **red cerrada o de confianza** (la Wi-Fi del local, una LAN aislada, etc.).
- Los dos dispositivos deben estar en la misma red (misma Wi-Fi o LAN). No se necesita instalar nada en el teléfono ni en la tablet.

### Descubrir otros equipos en la red

El diálogo **Remoto** incluye el bloque **Equipos en la red** con el botón **Descubrir**:

1. Pulsa **Remoto** en la barra superior.
2. Pulsa **Descubrir**.
3. En unos segundos aparece cada equipo de la red local que tenga CUE PLAYER PAD abierto, con su nombre, IP, versión y las direcciones HTTP/HTTPS listas para copiar.

- La búsqueda usa un anuncio UDP en el puerto **8790**: cada instancia responde con sus puertos HTTP/HTTPS reales, aunque no sean los predeterminados.
- Solo detecta equipos con CUE PLAYER PAD abierto; no lista otros dispositivos de la red.
- Si no aparece nada, comprueba que ambos equipos están en la misma red, que la aplicación está abierta en el otro equipo y que el firewall permite a Electron en redes privadas (UDP 8790). La página remota del navegador no incluye esta búsqueda.

### APC mini en el anfitrión o en el equipo remoto

- **APC en el anfitrión (opción de siempre):** abre la dirección HTTP. El navegador solo envía órdenes; el controlador sigue conectado al equipo que reproduce el audio.
- **APC en el equipo remoto:** abre la dirección **HTTPS**, acepta el aviso de certificado del navegador y pulsa **Conectar APC**. El navegador pide permiso MIDI una vez y desde entonces los pads, los botones de pista/escena, Shift y los faders del APC controlan al anfitrión por la red. Los LEDs del APC remoto se sincronizan con el estado real (con un pequeño retardo).
- Elige una u otra: en Windows **solo un programa puede usar el APC a la vez**, así que no lo tengas conectado simultáneamente a las dos máquinas. Sí puedes moverlo de una a otra cuando quieras.
- El navegador remoto necesita **Web MIDI sobre un contexto seguro**. Funciona en Chrome y Edge de escritorio y en Chrome de Android; Firefox, Safari y los navegadores de iOS no lo admiten. La página HTTP muestra un enlace directo **Usar HTTPS** cuando hace falta.
- El certificado HTTPS es **propio y autofirmado**. Se genera en el primer arranque y se guarda en `%APPDATA%\CUE PLAYER PAD\remote-cert\` (Windows) con una validez de un año; se renueva solo si caduca o si cambia la IP de la red local. El navegador mostrará un aviso de seguridad la primera vez: es normal, continúa y, si quieres, instala el certificado como de confianza en ese equipo.
- Si abres la página HTTPS y el navegador no ofrece Web MIDI, prueba con Chrome o Edge actualizados; algunos navegadores exigen que la conexión sea de confianza para conceder el permiso.

### Equipo remoto con Linux

El APC mini es un dispositivo USB estándar (class-compliant): Linux lo reconoce sin instalar controladores. En el PC remoto no hace falta instalar CUE PLAYER PAD; basta con un navegador Chromium y el APC conectado por USB.

1. Comprueba que el sistema ve el controlador:

   ```bash
   amidi -l
   ```

   Debe aparecer una entrada del tipo `hw:2,0,0  APC MINI`. Si no aparece, revisa el cable y `lsusb`.

2. Da permiso al usuario sobre los dispositivos de audio/MIDI. Lo habitual es pertenecer al grupo `audio`:

   ```bash
   sudo usermod -aG audio "$USER"
   ```

   Cierra la sesión y vuelve a entrar. Comprueba con `ls -l /dev/snd/` que los dispositivos `midiC*D*` son accesibles para tu usuario.

3. Abre la dirección **HTTPS** del servidor en **Chrome, Chromium o Edge**. Firefox no admite Web MIDI. Acepta el aviso del certificado la primera vez y pulsa **Conectar APC**.

4. Cierra cualquier programa que esté usando el APC (DAW, Ardour, Qtractor, un puente JACK/MIDI, etc.): el dispositivo raw de ALSA suele admitir un solo programa a la vez. Si usas Chromium instalado como **Snap** o **Flatpak**, concede acceso a ALSA y a `/dev/snd`; sin ese permiso el navegador no verá el controlador.

Notas:

- Chrome/Chromium usa el dispositivo **raw MIDI de ALSA**, no los puertos del secuenciador. Por eso `amidi -l` es la comprobación buena; `aconnect -l` puede no mostrarlo.
- Si el navegador vuelve a mostrar el aviso del certificado tras cambiar la IP del servidor, es normal: el certificado se regenera con la nueva IP. Acepta el aviso otra vez o instala `cert.pem` como de confianza en el equipo Linux.
- Los LEDs, los faders y los botones funcionan igual que en Windows: el navegador envía las órdenes al servidor y el audio sigue sonando en el anfitrión.
- Si por la política del equipo Linux no puedes usar Web MIDI en el navegador, existe la alternativa de un pequeño puente nativo ALSA→HTTP en ese equipo; pídela si la necesitas.

### Cargar un proyecto `.cuepad` desde el navegador

La tarjeta **Proyecto en el servidor** permite cambiar el show sin tocar el equipo anfitrión. Es la vía pensada para un PC de rack sin monitor ni teclado.

1. Abre la página remota (HTTP o HTTPS) y localiza la tarjeta **Proyecto en el servidor**.
2. Pulsa **Elegir .cuepad** o arrastra el archivo sobre la tarjeta.
3. Pulsa **Cargar en el servidor**. Si ya hay un show cargado, la página pide confirmación antes de reemplazarlo.
4. El archivo se sube con barra de progreso. El servidor lo valida, extrae los audios y **prepara todas las pistas nuevas antes de detener la sesión actual**.
5. Solo cuando todo está listo se aplica el proyecto. Si el archivo está dañado, no es un `.cuepad`, supera el límite o un audio no se puede decodificar, el show anterior sigue activo y la página muestra el error para reintentar.

Detalles de seguridad y uso en directo:

- El `.cuepad` se envía por streaming a un archivo temporal y se borra al terminar, tanto si la carga funciona como si falla.
- Límite de **4 GB** por proyecto (el mismo que el formato `.cuepad`). La página y el servidor rechazan archivos mayores o vacíos.
- Solo se admite **una carga a la vez**; un segundo intento recibe un aviso y puede reintentarse cuando termine la primera.
- La sesión actual no se toca durante la subida, la validación ni la preparación de los audios. El cambio final es rápido porque las pistas ya están decodificadas en memoria.
- Si se corta la red, el servidor queda libre tras un tiempo de inactividad y la página permite reintentar con el mismo archivo.
- La carga remota no permite navegar por los archivos del servidor: solo se acepta el `.cuepad` que se envía desde el navegador.
- El **orden de los pads es idéntico al de la ventana principal**: fila superior 56–63, después 48–55, y así hasta 0–7 en la fila inferior.

### Qué se puede hacer desde la página remota

- Ver los 64 pads con su nombre y estado (libre, cargado, sonando, detenido o silenciado), en el mismo orden que la ventana principal.
- Tocar un pad para reproducirlo o detenerlo. Los pads vacíos aparecen desactivados.
- Ver la preselección del anfitrión: el pad preseleccionado parpadea en amarillo en la página.
- Mover la pista activa con la barra de transporte y los botones **−5 s** / **+5 s**.
- Mover el **master**, activar el mute general, **Detener todo** y **Reiniciar LEDs**.
- Cargar un proyecto `.cuepad` en el equipo anfitrión.
- Con un APC conectado al equipo remoto por HTTPS: pulsar los pads, los 16 botones de pista y escena, Shift y los faders, igual que si estuvieran conectados al anfitrión.
- Ver el cambio en el equipo anfitrión al instante: el estado se envía por SSE y el escritorio aplica la orden.

La página remota **no** permite navegar por los archivos del anfitrión, renombrar pads, asignar funciones ni guardar proyectos: esas tareas siguen haciéndose en la ventana de Electron. El audio siempre se reproduce en el equipo anfitrión; solo el APC puede estar en cualquiera de los dos equipos.

### Firewall y redes

- La primera vez, Windows puede preguntar si permites a Electron comunicarse en la red. Marca **Redes privadas**; la regla vale para los puertos 8787 y 8788.
- Si el dispositivo no conecta, comprueba que está en la misma red, que la red está marcada como privada en Windows y que el router no aísla a los clientes entre sí (aislamiento de AP).
- La página HTTP va sin cifrar y sin autenticación dentro de la red local. La página HTTPS usa un certificado autofirmado: cifra el tráfico, pero no sustituye a una autenticación. No publiques ninguna de las dos fuera de tu red ni abras los puertos en el router; si necesitas control desde fuera, usa una VPN.

## Configuración

La aplicación **arranca siempre sin proyecto**: los 64 pads aparecen libres, el master al 100 % y los 17 botones sin asignar. El show se carga a mano desde el archivo `.cuepad` guardado con **Abrir proyecto…**.

Durante la sesión, la configuración se guarda automáticamente en la carpeta de datos de usuario de Electron:

- **Windows:** `%APPDATA%\CUE PLAYER PAD\pads.json`
- **macOS:** `~/Library/Application Support/CUE PLAYER PAD/pads.json`
- **Linux:** `~/.config/CUE PLAYER PAD/pads.json`

Ese `pads.json` es una **copia de recuperación** de la última sesión, no el proyecto que se restaura al arrancar. Al iniciar se conserva como `pads.recuperacion.json` si la sesión anterior tenía pistas o botones asignados; una sesión vacía no sobrescribe esa copia. Para recuperar un show, ábrelo con **Abrir proyecto…** desde su `.cuepad`.

El archivo contiene:

```json
{
  "version": 3,
  "master": 0.85,
  "master_cc": 56,
  "controls": {
    "64": "stop_all",
    "82": "scene_toggle",
    "98": "reset_state"
  },
  "pads": {
    "0": {
      "path": "C:\\Musica\\pista.wav",
      "name": "Mi pista",
      "volume": 0.8,
      "fader": 48
    }
  }
}
```

Los archivos de configuración de versiones anteriores se migran a `pads.json`, que queda como copia de recuperación. Los botones que no tengan una acción válida en `controls` quedan **sin asignar**, sin perder el resto de la configuración.

### Proyectos `.cuepad`

- **Nuevo proyecto** pide confirmación, vacía todos los pads y mutes, deja el master al 100 %, quita los faders y deja los 17 botones sin asignar. Después guarda la sesión vacía en `pads.json`.
- **Guardar proyecto…** abre un diálogo nativo y crea un archivo `.cuepad` autocontenido. Incluye pads, nombres, volúmenes, mutes, faders, master, asignaciones de botones y una copia de cada archivo de audio. Es un formato binario propio, no un JSON legible.
- **Abrir proyecto…** pide confirmación si ya hay pistas cargadas, extrae los audios en la carpeta de datos de la aplicación y reemplaza la sesión actual. La configuración automática (`pads.json`) pasa a apuntar a esos audios extraídos.
- **El `.cuepad` es la fuente de verdad del show.** `pads.json` solo sirve para recuperar la última sesión si algo falla; no se restaura al iniciar.

El contenedor `.cuepad` tiene una firma y un número de versión propios. Cada audio se guarda con su tamaño y su hash SHA-256; al abrir se comprueba el hash y, si un archivo está dañado, el proyecto se rechaza con un aviso en lugar de cargar audio corrupto.

Límites: 512 MB por archivo de audio y 4 GB por proyecto. Si una pista no se puede leer al guardar (archivo movido, borrado o demasiado grande), se omite del `.cuepad` y la barra de estado indica qué pads no se incluyeron. La entrada sigue conservada en `pads.json`.

Los audios extraídos se guardan en:

- **Windows:** `%APPDATA%\CUE PLAYER PAD\proyectos\<id>\`
- **macOS:** `~/Library/Application Support/CUE PLAYER PAD/proyectos/<id>/`
- **Linux:** `~/.config/CUE PLAYER PAD/proyectos/<id>/`

No borres esa carpeta mientras uses el proyecto abierto. Los `.cuepad` originales pueden archivarse o compartirse; el proyecto abierto funciona con la copia extraída.

### Migración desde versiones anteriores

La aplicación ya no restaura `pads.json` al arrancar, pero sigue buscando una copia antigua para conservarla como recuperación en el primer arranque, si todavía no existe `pads.json`:

1. `%APPDATA%\APC mini Sampler\pads.json` (nombre anterior de la aplicación).
2. El `pads.json` junto a `main.js` (versión Python).

La copia encontrada se guarda en `pads.json` y, al iniciar, se conserva como `pads.recuperacion.json`. Para usar ese contenido hay que volver a guardarlo como proyecto `.cuepad` o cargar las pistas de nuevo; no se abre solo.

### Configuración dañada

El arranque no lee `pads.json`, así que un archivo dañado no impide iniciar: la aplicación empieza vacía y conserva el archivo como `pads.recuperacion.json`. Si el archivo te importa, ábrelo y revísalo antes de que la sesión lo reemplace.

### Pistas que no se pueden cargar

Si un archivo de audio se ha movido o eliminado, el pad aparece vacío y la barra de estado indica cuántas pistas no se pudieron cargar. La entrada se conserva en la sesión mientras siga abierta y en `pads.json` como recuperación, pero al reiniciar la aplicación no se restaura: vuelve a abrir el `.cuepad` o carga la pista de nuevo.

## Formatos de audio

Se aceptan los formatos que Chromium puede decodificar con `decodeAudioData`, normalmente:

- WAV
- MP3
- OGG / OGA
- FLAC
- M4A / AAC
- OPUS
- WEBM

El límite de lectura por archivo es de **512 MB**. La decodificación se hace en memoria; archivos muy largos consumen RAM proporcionalmente.

## Estructura del proyecto

```text
main.js                     Proceso principal de Electron, IPC, configuración y protocolo
preload.js                  Puente seguro entre el renderer y Electron
project-format.js           Contenedor .cuepad: cabecera, audios, hash y extracción
remote-server.js            Servidor HTTP y HTTPS con SSE, certificado propio y validación de órdenes
discovery.js                Descubrimiento UDP de otras instancias de CUE PLAYER PAD en la red
remote/
  index.html                Página de control remoto
  remote.css                Estilos adaptados a teléfono, tablet y escritorio
  remote.js                 Cliente SSE, pads remotos y envío de órdenes
  midi-remote.js            Puente Web MIDI del APC mini conectado al equipo remoto
build/
  icon.png                  Icono de la aplicación
  icon.ico                  Icono para Windows
renderer/
  index.html                Estructura de la interfaz
  styles.css                Tema oscuro, panel hardware, pads, faders, cajón y diálogos
  app.js                    Controlador principal: estado, pads, reproducción, cajón y control remoto
  actions.js                Acciones de los botones del hardware (sin asignar al inicio)
  audio-engine.js           Web Audio, ganancias, decodificación y reproducción con offset
  seek.js                   Cálculo puro de posiciones y fracciones de búsqueda
  midi.js                   Web MIDI y LEDs del APC mini
  spectrum.js               Visualizador FFT
  master-fader.js           Fader vertical accesible
  context-menu.js           Menú contextual accesible
  utils.js                  Constantes y utilidades
  demo-bridge.js            Modo demostración para navegador
tools/
  preview-server.js         Servidor estático para la vista previa
  build-appimage.js         Generación del AppImage en Linux o con Docker
  test-project-format.js    Prueba del contenedor .cuepad sin abrir Electron
  test-remote-server.js     Prueba del servidor HTTP/HTTPS remoto
  test-discovery.js         Prueba del descubrimiento UDP entre dos instancias
  test-controls.js          Prueba de acciones, LEDs de preselección, seek y offsets
  test-updater.js           Prueba de las actualizaciones automáticas
.github/workflows/
  build.yml                 Compilación automática para Windows y Linux
docs/capturas/
  interfaz-principal.png    Captura de la ventana principal con pistas de ejemplo
  asignar-funciones.png     Captura del cajón Asignar funciones
  control-remoto.png        Captura de la página de control remoto
```

## Solución de problemas

### Electron no arranca después de `npm install`

Si `npm start` falla con un mensaje como «Electron failed to install correctly» o «Electron binary not found», el binario no se descargó durante la instalación. Fuerza su descarga:

```powershell
node node_modules/electron/install.js
```

Después vuelve a ejecutar `npm start`. En Windows, si `node` no está en el PATH, usa `& "C:\Program Files\nodejs\node.exe" node_modules/electron/install.js`.

### El APC mini no aparece

- Comprueba que esté conectado por USB y que el sistema lo reconozca.
- Cierra otros programas que puedan estar usando el puerto MIDI (Ableton, MPC, etc.).
- Desconecta y vuelve a conectar el APC: la aplicación detecta el cambio mediante `statechange`.
- En macOS puede ser necesario conceder permiso de MIDI a Electron.

### El APC mini MK2 muestra LEDs distintos

Este proyecto usa el mapa de LEDs del MK1. En el MK2 los pads y faders suelen responder, pero algunos colores o modos de parpadeo pueden diferir. La barra de estado avisa cuando detecta un MK2.

### El botón Shift no enciende ningún LED

Es normal: el **APC mini no tiene LED en el botón Shift**, así que ningún programa puede encenderlo. En esta aplicación Shift se resalta en la pantalla cuando tiene una función asignada, igual que los botones de pista y escena, pero el LED físico no existe. Usa otro de los 16 botones redondos si necesitas confirmación luminosa en el controlador.

### El control remoto no abre en el teléfono

- Comprueba que el teléfono y el PC están en la misma red Wi-Fi o LAN.
- Abre exactamente la dirección que muestra **Remoto**, con el puerto correcto.
- Permite a Electron en el firewall de Windows y marca la red como privada.
- Si el puerto 8787 u 8788 estaba ocupado, el diálogo muestra los puertos reales; usa esa dirección.
- Para el APC en el equipo remoto, abre la dirección HTTPS y acepta el aviso del certificado la primera vez.
- Algunos routers aíslan a los clientes Wi-Fi entre sí o separan la red de invitados: en ese caso el teléfono no verá al PC.

### La carga remota de un `.cuepad` falla

- Si la página dice que el archivo no es válido, vuelve a guardarlo desde **Guardar proyecto…**: el `.cuepad` debe estar completo y con la misma versión de formato.
- Si el error habla de una pista que no se puede preparar, el show anterior **sigue activo**. Revisa que el audio original era compatible y vuelve a crear el proyecto.
- Si la carga se corta por red, el servidor libera el bloqueo al cabo de un par de minutos sin datos. Espera y pulsa **Cargar en el servidor** otra vez; no hace falta reiniciar la aplicación.
- El límite es de 4 GB por proyecto. Para shows muy grandes, usa una conexión por cable y evita subir mientras hay otras transferencias en la misma red.
- No cierres la pestaña del navegador durante la subida. Si se corta antes de recibir el archivo, el servidor cancela la carga y la sesión anterior no se modifica. Si el archivo ya se había recibido, el servidor termina de aplicarlo de forma transaccional aunque la pestaña se cierre; al reconectar, la página mostrará el proyecto activo.

### No suena nada

- Haz clic una vez en la ventana: algunos entornos requieren un gesto para habilitar el audio.
- Revisa el volumen general y el volumen de la pista (menú **Editar (volumen)…**).
- Verifica que el archivo no esté corrupto y que su formato sea compatible.

### La configuración no se guarda

- Comprueba permisos de escritura en la carpeta de usuario.
- Revisa `pads.json` y `pads.recuperacion.json` en esa carpeta; son copias de la sesión, no el proyecto del show.
- El proyecto bueno es el `.cuepad`: si algo se pierde, vuelve a abrirlo con **Abrir proyecto…**.

### La barra de búsqueda o el seek no responden

- La búsqueda solo actúa sobre pistas que están sonando; si no hay ninguna activa, la barra y los botones **−5 s** / **+5 s** aparecen desactivados. Pulsa un pad para reproducir una pista.
- El seek mueve la pista activa, es decir, la que empezó a sonar más recientemente. Si quieres mover otra, detén la más reciente o lánzala de nuevo.
- En el APC mini, las acciones de 5 s se asignan desde **Asignar funciones** o con clic derecho sobre el botón.
- Si buscas al final de la pista, la reproducción se detiene y el pad queda en rojo (o amarillo parpadeante si estaba preseleccionado).

### La preselección no parpadea en el APC mini

- Comprueba que la pista está cargada y que el pad o su LED se muestran en amarillo parpadeante en la ventana principal.
- En el APC mini, la preselección usa el LED amarillo parpadeante (velocidad 6) mientras la pista no suena, aunque otra pista esté sonando. Al lanzarla pasa a verde parpadeante (velocidad 2), igual que al pulsar el pad directamente; al detenerla vuelve a parpadear en amarillo mientras siga preseleccionada. Si preseleccionas otra pista o quitas la preselección, el pad anterior recupera su LED normal.
- Los botones **Preseleccionar la pista anterior/siguiente** parten de la pista preseleccionada; si no hay ninguna, parten de la pista que está sonando (la última lanzada) o, si no suena nada, de la primera o la última pista cargada.
- Si el botón de elegir preselección está armado, su LED también parpadea en amarillo.
- El Mk2 puede interpretar la velocidad 6 con otro color; esta app usa el mapa de LEDs del MK1.
- El botón físico debe estar asignado a **Preseleccionar tocando un pad** y, tras pulsarlo, su LED debe parpadear en amarillo mientras espera el pad.

### Ver errores de la interfaz

En modo desarrollo, pulsa `F12` o `Ctrl+Shift+I` para abrir las herramientas de desarrollo.

## Seguridad

- `contextIsolation: true`, `sandbox: true`, `nodeIntegration: false`.
- La interfaz se sirve con un protocolo propio (`apcsampler://`) restringido a la carpeta `renderer`.
- CSP sin scripts inline ni conexiones externas.
- El renderer solo puede usar las operaciones IPC expuestas por `preload.js`: elegir archivo, leer audio, cargar/guardar configuración, consultar la ruta y abrir/guardar proyectos `.cuepad` con diálogo nativo.
- El contenedor `.cuepad` se valida en el proceso principal: firma, versión, límites de tamaño, SHA-256 de cada audio, pads 0–63 e identificador seguro antes de extraer nada. Las rutas absolutas originales no se guardan dentro del proyecto.
- La lectura de audio está limitada a archivos de hasta 512 MB.
- El servidor remoto no pide contraseña y escucha en la red local; está pensado para redes cerradas o de confianza. No lo expongas directamente a Internet.
- Solo se aceptan las órdenes `toggle`, `mute`, `stop_all`, `reset`, `master_mute`, `master`, `control` (notas 64–71, 82–89 y 98), `fader` (CC 0–127), `seek` (pad 0–63 y posición 0–86400 s) y `seek_active` (posición 0–86400 s o desplazamiento ±3600 s); el resto se rechaza con `400`. El servidor también limita el tamaño de las órdenes y el número de clientes conectados.
- Las órdenes que abren diálogos nativos, como **Cargar pista**, se ignoran cuando llegan desde el control remoto. La página remota no puede navegar por el disco ni leer, escribir o borrar archivos del anfitrión: solo puede enviar un `.cuepad` completo, que se valida y extrae en una carpeta temporal antes de tocar la sesión.
- El certificado HTTPS se genera en el propio equipo con `selfsigned` y se guarda en la carpeta de datos de usuario. La clave privada no sale de ese equipo y no se incluye en los proyectos `.cuepad`.
- La página remota se sirve desde la carpeta `remote` con una CSP propia y sin acceso al sistema de archivos ni al puente de Electron.
- El servidor remoto no se inicia en el modo de vista previa del navegador.

## Limitaciones conocidas

- Reproducción de una sola vez; no hay bucles, sincronización por BPM ni time-stretching.
- No hay grabación, recorte ni edición de audio.
- Los faders son de 7 bits (CC 0–127); no se usa MIDI de 14 bits.
- Las escenas y los botones de pista trabajan sobre filas y columnas completas; no hay escenas guardadas con nombre ni cambios de tempo.
- Las rutas de audio son absolutas: si mueves o borras el archivo, el pad aparecerá vacío y se avisará en la barra de estado; la entrada se conserva en `pads.json` hasta que cargues otra pista en ese pad.
- Los proyectos `.cuepad` incluyen una copia de los audios y se extraen en la carpeta de datos de la aplicación. Los antiguos proyectos exportados como `.json` no se abren desde **Abrir proyecto…**; solo se aceptan archivos `.cuepad`.
- El modo demostración no permite elegir archivos del disco.
- El control remoto funciona dentro de la red local, sin contraseña y sin acceso desde Internet. Hay dos puertos: HTTP 8787 (control táctil) y HTTPS 8788 (APC en el equipo remoto, con certificado autofirmado).
- En Windows, el APC mini solo puede estar conectado a un programa a la vez: úsalo en el anfitrión o en el PC remoto, no en los dos simultáneamente.
- El APC en el equipo remoto requiere Web MIDI y un contexto seguro: Chrome o Edge de escritorio y Chrome de Android. Firefox, Safari e iOS no lo admiten.
- Los LEDs del APC remoto llegan por SSE con un pequeño retardo; los faders se agrupan cada 60 ms para no saturar la red. El audio sigue sonando siempre en el anfitrión.
- Desde la página remota se reproducen pads, se ajusta el master, se usan mute, detener todo y reiniciar LEDs, se mueve la pista activa dentro de su duración y se carga un proyecto `.cuepad`; el renombrado, las asignaciones y el guardado de proyectos siguen en la ventana de Electron.
- El AppImage no se puede compilar directamente en Windows: usa Docker, un equipo Linux o GitHub Actions.

## Créditos

**CUE PLAYER PAD — Creado por Enrique Bao 2026.**

Proyecto derivado del sampler original en Python/Tkinter. La revisión del código y el detalle de los cambios están en [REVISION.md](REVISION.md).

