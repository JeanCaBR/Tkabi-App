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
