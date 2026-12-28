Esta app se crea con la finalidad de que sea de uso gratuito para todos los combatientes de incendios Forestales de Latam, la idea es que pueda servir de mucha utilidad en la gestión y toma de desiciones ante la atención de incidentes por incendios Forestales.


## Estructura

Cada herramienta vive en su propia carpeta, con un `index.html` independiente. La página de inicio (`index.html`) es el menú.

| Carpeta | Contenido |
|---|---|
| `primer-reporte/` | Primer reporte (primeros 10 minutos) |
| `segundo-reporte/` | Segundo reporte (siguientes 30 minutos) |
| `mapa/` | Mapa del incendio: áreas, líneas, símbolos y grilla de sectores |
| `sci-211/` | Registro y control de recursos |
| `sci-201/` | Resumen del incidente |
| `sci-202/` | Plan de acción del incidente (PAI) |
| `sci-205/` | Plan de comunicaciones |
| `sci-206/` | Plan médico |
| `sci-207/` | Registro de víctimas |
| `informe-situacion/` | Informe de situación (SINAC–MINAE, Formulario N.º 5) |

Todo funciona en el navegador y los datos se guardan solo en el dispositivo de cada persona. Las páginas comparten ese almacenamiento, por eso el SCI-201 puede tomar datos de los reportes, del mapa y del SCI-211.

## Instalar como app (PWA)
Abra la dirección de la app en el celular y use **Instalar** (Android/Chrome) o, en iPhone, **Compartir → Agregar a pantalla de inicio**. Una vez abierta con internet, las herramientas funcionan sin señal. En el Mapa, el panel **Más → Mapa sin internet** guarda el fondo de la zona visible. Instale siempre desde la misma dirección, porque cada dirección guarda sus datos por separado.

## Capas de referencia en el mapa

En el mapa, el botón de carpeta (+) abre archivos **KML, KMZ, GeoPDF, GPX y GeoJSON** como capas de consulta: se pueden mostrar/ocultar, ajustar transparencia (GeoPDF e imágenes), centrar y quitar. Se guardan solo en el dispositivo y no se mezclan con lo dibujado ni salen en las descargas. GeoPDF: formato estándar (ISO/Adobe, `GPTS/LPTS`); el formato antiguo TerraGo no es compatible. Los GeoPDF de QGIS con capas opcionales se dibujan completos (el lector ignora la visibilidad de capas del PDF, por lo que también se ven las capas que venían apagadas). El lector de PDF (pdf.js) se descarga la primera vez que se abre un GeoPDF.

## Herramientas del mapa (botón ＋)

Al lado derecho del mapa quedan el botón de ubicación GPS y el botón **＋**, que abre las demás herramientas: Regla, Buscar coordenadas, Cuadrícula, Ver todo, Satélite / mapa y Abrir archivo.

El visor de mapas compartidos tiene el mismo botón **＋** con: Regla, Buscar coordenadas, Ver todo, Satélite / mapa y **Abrir archivo** (KML, KMZ, GeoPDF, GPX o GeoJSON como capas de consulta; solo duran mientras el visor está abierto).

- **Regla**: toque punto por punto y muestra la distancia acumulada del recorrido. No se guarda; sirve solo para medir.
- **Líneas nuevas**: *defensa planificada* (punteada) y *personalizada* (nombre, color, forma y grosor a elección; se recuerda la última configuración).
- **Símbolos nuevos**: Mis puntos (punto de fuego, punto caliente, árboles peligrosos; con nombre, descripción, foto y color) y Recursos (brigada forestal, motosierristas, bomberos estructurales, paramédicos, vehículo 4x4).

## Cuentas: consulta, editor y administrador

- Toda cuenta nueva es de **consulta**: usa todas las herramientas, ve mapas compartidos y guarda proyectos en su dispositivo, pero **no escribe en la nube** (no sube ni comparte proyectos).
- El **administrador** (`jeancarlobr95@gmail.com`, definido en `firebase/firestore.rules` y en `pwa/nube.js`) abre *Su cuenta → Administrar usuarios* y pasa a «editor» a quien corresponda, fijando para cada persona cuántos proyectos puede tener en la nube (3 por defecto).
- En *Su cuenta* (botón «Hola, nombre») el icono **ⓘ** explica el tipo de cuenta y qué guarda la nube. Allí mismo está **Sugerencias y soporte**: un mensaje corto (máx. 300 caracteres) al administrador para pedir ser editor, informar un problema, pedir ayuda o sugerir algo. Cada persona puede enviar **3 mensajes por día** (día de Costa Rica); las reglas lo hacen cumplir con identificadores `uid_AAAAMMDD_n` (n = 1 a 3) que no se pueden modificar. El administrador los lee en *Mensajes recibidos* (leído, hacer editor, responder por correo, borrar); conviene borrar los ya atendidos para ahorrar espacio.
- El límite lo hacen cumplir las **reglas de Firestore**, no solo la app: el proyecto de un editor se guarda con el nombre `uid_1`, `uid_2`… y las reglas solo aceptan tantas ranuras como su límite. Al quitar un proyecto de la nube se libera su ranura.
- **Publicar las reglas** (cada vez que cambien): Firebase → Firestore Database → pestaña *Reglas* → pegar el contenido de `firebase/firestore.rules` → *Publicar*.

## Resumen y menú Más

- Botón de arriba a la derecha (**Quemada: … ha**, o **Resumen**): resumen por polígono (hectáreas, perímetro y centro aproximado), puntos GPS, tracks y leyenda. Está en el Mapa y en el visor de mapas compartidos.
- Botón **Más** (…): capas de referencia, mapa sin internet y **Descargar y compartir**. *Compartir…* abre el menú del dispositivo (WhatsApp, correo, etc.) con el archivo adjunto; si el dispositivo no lo permite, descarga el archivo y ofrece abrir WhatsApp o el correo para adjuntarlo.

## Tipos de área en el mapa
Cada polígono tiene un tipo con su propia simbología: **Área quemada** (por defecto), **Área potencial a quemar**, **Área de amenaza**, **Área a proteger**, **Zona segura** y **Área de trabajo**. Se elige al dibujar y se puede cambiar tocando el polígono. El indicador de la esquina superior derecha suma solo las hectáreas de las áreas quemadas; el resumen muestra el total por tipo. El tipo viaja en KML (estilos), GeoJSON (`clase`), GeoPackage (columna `tipo`), el croquis del SCI-201 y el visor por QR. Los polígonos antiguos sin tipo se consideran quemados.

## Descargar y compartir desde el visor (QR)
En **Leyenda** del mapa compartido hay una sección «Descargar y compartir»: se baja el mapa compartido, lo que el observador tomó (sus áreas, tracks, notas y puntos GPS) o ambos, en **GeoPackage** (recomendado: áreas, líneas, puntos, tracks y sectores en un solo archivo, para QGIS/ArcGIS), KML, GPX o GeoJSON. Debajo está «Mapa sin internet», igual que en la herramienta Mapa, para guardar la imagen (mapa o satélite) de la región que se ve en pantalla.

## Cuadrícula de referencia
Botón de cuadrícula en el Mapa. Dibuja líneas alineadas a los ejes CRTM05 con la separación elegida (50 m a 5 km, o un valor propio), transparencia y color a gusto. Cada línea vertical lleva una letra (A, B, C… AA) y cada horizontal un número (1, 2, 3…); las etiquetas se quedan pegadas al borde de la pantalla mientras se mueve el mapa. Se puede elegir si las líneas verticales llevan letras o números (las horizontales usan lo contrario). Por defecto las letras van abajo (sur), los números a la izquierda (oeste) y las líneas con 90 % de transparencia; los lados y la transparencia de las etiquetas se pueden cambiar (nacen con 35 %); las etiquetas se pegan al borde de la pantalla. Una casilla se nombra con la letra y el número de su esquina suroeste (C4). El croquis del SCI-201 puede incluir o no la cuadrícula (casilla en el punto 16). Se guarda con el proyecto (y se sincroniza), la ven quienes abren el mapa compartido (pueden ocultarla en Leyenda), el buscador de coordenadas indica la casilla de cualquier punto y el GeoPackage incluye la capa `cuadricula`.

## GeoPackage
El Mapa y el visor exportan `.gpkg` (OGC, WGS 84) con las capas `areas`, `lineas`, `puntos`, `tracks` y `sectores`, cada una con sus atributos. Usa `sql-wasm.js/.wasm` (sql.js), guardados en la app para funcionar sin internet.

## Buscador de coordenadas
Si hay un símbolo o línea con su ventanita abierta al abrir el buscador, muestra la coordenada de ese objeto.
Botón de lupa en el Mapa y en Mapas compartidos. Convierte entre **CRTM05 · CR-SIRGAS** (EPSG:8908, Transversa de Mercator, meridiano central −84°, factor 0,9999, falso este 500 000 m) y **Lat/Lon WGS84**. Se puede pegar el par de coordenadas en cualquier sistema y se detecta solo; ofrece «Ir al punto», «Tocar en el mapa» (se toca cualquier lugar y se obtiene su coordenada), «Centro del mapa», «Mi ubicación» y guardar el punto como punto GPS (Mapa) o nota (Mapas compartidos). La fórmula está en `shared.js` (`TKC`) y se validó contra PROJ (diferencia < 1 mm).

## Track del mapa

Al tocar **Track** la app primero busca la ubicación y muestra la precisión del GPS; el botón **Iniciar** se habilita cuando es ±20 m o mejor. Se puede **Pausar**, **Reanudar** y **Finalizar**. Los puntos se guardan en el dispositivo mientras se graba y, si la página se cierra o se recarga, el track se retoma solo. Limitación: un sitio web no puede garantizar ubicación con la pantalla bloqueada (depende del teléfono y del navegador); por eso la web mantiene la pantalla encendida mientras graba y advierte que no se salga del mapa ni se bloquee el dispositivo. La app de Android sí graba con la pantalla bloqueada.

## Proyectos

Cada incendio es un **proyecto** con su propio mapa, formularios y fotos. En el menú, **Mis proyectos** permite crear, abrir, renombrar, duplicar, eliminar, **exportar** (archivo `.tkabi`) e **importar** proyectos. Lo que ya estaba guardado queda como «Proyecto 1». Todo se guarda solo en el dispositivo. Al exportar se puede omitir el registro de víctimas (SCI-207). Las capas de referencia del mapa (KML, GeoPDF) no van en el archivo exportado.

## Nube (cuentas y proyectos sincronizados)

Opcional. Con una cuenta (Google, o correo y contraseña) cada proyecto se puede **subir a la nube** y **sincronizar** desde otro dispositivo. La app sigue funcionando sin internet y sin cuenta.

- Se sincronizan el mapa y los formularios. **No** se suben las fotos ni las capas de referencia (KML, GeoPDF). El registro de víctimas (SCI-207) **sí** se sincroniza: son datos personales, comparta el proyecto solo con quien corresponda.
- Sincronizar compara versiones: si solo cambió un lado, copia ese; si cambiaron ambos, pregunta cuál conservar.
- Servicio: Firebase (plan gratuito). Autenticación y Firestore. El SDK va incluido en `nube-sdk.js` (se carga solo al usar la nube).
- Reglas de seguridad: `firebase/firestore.rules` (se pegan en la consola de Firebase → Firestore → Reglas).
- Nota: en el plan gratuito de Firebase el ingreso por «enlace al correo» está limitado a 5 correos por día, por eso se usa contraseña o Google.

### Compartir un incendio por QR (visor de solo lectura)

El dueño de un proyecto en la nube toca **Compartir (QR)** y obtiene un código (válido 7 días para nuevas personas). Quien lo escanea abre `ver/`: entra como invitado anónimo, sin cuenta, y ve **solo el mapa** del incendio, en solo lectura. Puede añadir lo suyo: **notas**, un **punto en su ubicación** (botón rojo), **áreas** y un **track** con GPS (iniciar, pausar, finalizar). Todo eso se guarda únicamente en su dispositivo y nadie más lo ve. No ve los formularios ni el registro de víctimas.

- **Revocar código y accesos** desactiva el QR y quita el acceso a todos los visores.
- El visor guarda la última versión vista y la muestra sin internet.
- Requiere activar el método **Anónimo** en Firebase Authentication y publicar `firebase/firestore.rules`.

### Menú principal

- **Mapa General** (`mapa/?g=1`): mapa de la persona, aparte de los proyectos. Funciona sin cuenta.
- **Mis proyectos** (`#proyectos`): lista de incendios; al abrir uno (`#proyecto`) están su mapa y sus informes.
- **Mis informes asignados** (`#asignados`) y **Mis mapas compartidos** (`#compartidos`). Proyectos y asignados piden iniciar sesión.

La sesión queda guardada y el menú abre sin conexión. La protección real de los datos en la nube la dan las reglas de Firestore. Quien usaba el mapa sin cuenta recibe una copia de ese mapa en el Mapa General, una sola vez.

## Mapa General y carpetas

- `carpetas.js` (lo cargan `index.html` y `mapa/`): `M.carp=[{id,nom,pa}]`, y en cada dibujo `id` y `cp` (carpeta; vacío = «Sin carpeta»). Funciona en el Mapa General y en el mapa de cada proyecto.
- Ocultar carpetas o dibujos solo cambia esa pantalla: no afecta informes, mapas compartidos ni descargas.
- Exportar: se eligen carpetas o dibujos. KML y KMZ llevan las carpetas; GeoPackage y GeoJSON, un campo `carpeta` con la ruta.
- Copiar a otro mapa incluye las fotos. Al copiar al Mapa General se crea una carpeta con el nombre del proyecto.
- **Guardado:** el Mapa General queda en el dispositivo; no usa Firebase. Con sesión iniciada (editor o consulta) puede conectarse a su Google Drive (`drive.js`, permiso `drive.file`): carpeta «Tkabi App» con `Mapa General.tkabi` y una imagen por foto. Se sincroniza al abrir el mapa y después de cada cambio; si cambió en dos dispositivos, los cambios se unen. En la web Google pide un toque cada hora; en la app se renueva solo.
- Requisitos en Google Cloud (proyecto de Firebase): Google Drive API activada, permiso `drive.file` en la pantalla de consentimiento y `https://jeancabr.github.io` como origen autorizado del cliente web.
- *Directorio → Copia en un archivo* genera un `.tkabi` (con fotos) para guardarlo en cualquier otro lugar.
- **GeoPDF** (`geopdf.js`): botón *Descargar* del proyecto o *Más* del mapa. Una hoja (carta o doble carta) recortada a la cuadrícula, proyectada en CRTM05 y con georreferencia para Avenza Maps, QGIS o Acrobat.
- **Tamaño de íconos:** botón «+» del mapa. Es una preferencia de cada dispositivo (`tkabi-tam`).

## Mapas y uso sin internet

En el mapa (y en el visor), el botón **Tipo de mapa** abre una lista: Mapa (OpenStreetMap), **Mapa libre (OpenFreeMap)**, Satélite (Esri), **Ortofoto 2017 (SNIT)**, **Hojas topográficas 1:50.000 (SNIT)** y Topográfico (OpenTopoMap, solo con internet).

**Mapa sin internet** (menú *Más*) guarda en el dispositivo la zona elegida (lo que se ve en pantalla, el área de la cuadrícula CRTM05 o la de la grilla de sectores) para las capas marcadas (mapa libre, ortofoto 2017 y hojas 1:50.000; OpenStreetMap, Esri y OpenTopoMap solo funcionan con internet). Límites: 2.500 teselas por descarga; el mapa libre respeta los límites de OpenFreeMap (máx. 3.000 teselas y 50 MB por descarga, 4 solicitudes en paralelo, nivel máximo 14). Conviene probar con el dispositivo en modo avión después de descargar.

El mapa libre usa MapLibre GL JS, que se descarga solo cuando se elige esa capa. Los servicios WMS del SNIT se leen una vez (`GetCapabilities`) para conocer el nombre de la capa y se recuerdan en el dispositivo. Página de comprobación de servicios: `diagnostico-mapas/`.

## Derechos y avisos de terceros

© 2026 Tkabi App. Todos los derechos reservados (código propio). Las librerías y los mapas de terceros conservan sus licencias y atribuciones: ver [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) y la carpeta [`licencias/`](licencias/). La app muestra el aviso en el pie de la página principal y en `avisos/`.

### Formularios asignados

Una cuenta **editor** puede asignar un formulario de un proyecto en la nube a **otra cuenta editor** (nunca de consulta): en *Informes* pulse «Asignar» junto al formulario y escriba el correo, o cree un enlace (vale 7 días; quien lo abra con una cuenta de editor lo recibe tras confirmar). Mientras está asignado, el dueño solo puede **verlo** (la página sale en solo lectura y el registro local ignora las escrituras); puede **revocar** la asignación (se queda con lo último que se sincronizó) o, si ya está terminado, «Recibir en mi proyecto». Quien lo recibe lo ve en *Formularios asignados* (con aviso de pendientes): **Aceptar** o **Rechazar**, abrirlo y llenarlo (en un espacio oculto en su dispositivo con solo ese formulario y la cabecera/contexto de lectura), **Sincronizar** con la nube (con control de conflictos), **Traer de la nube**, **Marcar terminado**. Datos en Firestore: `asignaciones/{pid}__{formulario}` con subcolecciones `datos`, `claves` y `reclamos`, y el directorio `editores/{correo}` que mantiene el administrador (se actualiza al cambiar roles y al abrir *Administrar usuarios*). Los formularios que leen el mapa (SCI-201 e Informe de situación) llevan además el enlace del mapa compartido del proyecto: quien los recibe usa «Actualizar mapa» (o al abrir el formulario) para traer el mapa más reciente. Limitaciones: el resto del contexto (cabecera, SCI-211…) es una copia tomada al asignar; el bloqueo al dueño se hace cumplir en la app, mientras que las reglas garantizan que solo la persona asignada escribe los datos; no hay avisos por correo (la persona los ve al abrir *Formularios asignados*). Hay que volver a publicar `firebase/firestore.rules`.

### Datos de la cuenta, contacto de emergencia y términos

Al crear la cuenta se piden nombre, país, ciudad, teléfono personal opcional (con código de país), profesión y organización, un **contacto de emergencia opcional** (nombre, relación y teléfono con código de país o correo) y la aceptación de los [Términos y condiciones](terminos/index.html) (uso de los datos para estadística y, en una emergencia, para contactar al contacto indicado). Se guardan en `usuarios/{uid}` (`nom, pai, ciu, pro, org, tel, ecn, ecr, ecc, ecm`, y `tv`/`ta` con la versión y la fecha de aceptación). Todo se edita en *Su cuenta → Mis datos*. El administrador ve el perfil en *Administrar usuarios*; el contacto de emergencia solo aparece tras pulsar «Contacto de emergencia» y confirmar. Si cambia el texto de los términos, suba `VERSION` en `terminos_gen.py` y `TV` en `proy_ui.html` para volver a pedir la aceptación. Tras cambiar las reglas hay que volver a publicar `firebase/firestore.rules`.

Los datos se validan igual en la app y en las reglas de Firestore: solo letras, números y signos simples (sin `<`, `>`, comillas dobles ni barras), teléfonos en formato internacional `+código número` y correos con formato válido. Al cambiar estas reglas hay que volver a publicar `firebase/firestore.rules`.

### Seguir la ubicación y girar el mapa

En el mapa y en el visor compartido (`seguir.js`): el botón de ubicación hace que el mapa siga a la persona, y al grabar un track se activa solo. El botón de brújula cambia entre norte fijo, brújula (el mapa gira hacia donde apunta el teléfono) y giro libre (con dos dedos, o arrastrando desde el botón). En computadora no hay modo brújula. Un cono azul en el punto de ubicación muestra, en todos los modos, hacia dónde apunta el teléfono; sin brújula, muestra la dirección del avance.

### Eliminar la cuenta

En *Su cuenta → Eliminar mi cuenta* (o en `eliminar-cuenta/`, la dirección que pide Google Play) cada persona borra su cuenta, tras confirmar su identidad: perfil, mensajes, proyectos en la nube con sus formularios, QR y enlaces, y los formularios que asignó. Lo del dispositivo se conserva salvo que marque la casilla. La cuenta del administrador no se puede eliminar desde la app. Requiere publicar `firebase/firestore.rules`; con las reglas anteriores la app se detiene antes de borrar nada.

### Fotos, notas y áreas propias

En el Mapa del incendio y en el visor de mapas compartidos, cada punto, nota o área propia se puede nombrar, describir, pintar de otro color y acompañar de **hasta 12 fotos** (cámara o galería). Las fotos se guardan solo en el dispositivo (IndexedDB) y nunca se suben a la nube; al descargar en **KMZ** viajan dentro del archivo y aparecen en la descripción de cada elemento. El código está en `fotos.js` (módulo `TKF`). Los puntos antiguos con una sola foto (`foto`) se leen sin cambios; al editarlos pasan a la lista `fotos`.
