# Empleo TIC Canarias

Verificador de convocatorias de empleo del sector de informática y afines en
Canarias, construido sobre lo que publican el **BOE**, el **BOC** (Gobierno de
Canarias), el **Cabildo de Tenerife** y el **BOP de Santa Cruz de Tenerife**.

La app hace dos cosas:

1. **Lista** las convocatorias TIC indexadas, con su publicación oficial, plazo
   (cuando se puede deducir del texto) y el motivo por el que se consideran del
   sector.
2. **Verifica** un anuncio que te llega por cualquier vía: pegas el texto, el
   enlace o el identificador y lo compara con lo publicado en los boletines,
   además de señalar correos personales, pagos, urgencias y enlaces acortados.
   El corpus conserva 180 días, no solo la ventana de la última ingesta.

La lista se puede exportar a CSV o JSON y las fechas de cierre a un calendario
`.ics`; cada ficha tiene enlace propio (`#/oferta/<id>`) para guardarla o
compartirla.

No hay servidor, ni cuentas, ni analítica: los datos se generan con una orden y
viajan dentro de la propia app.

---

## Estado

Datos generados el **19 de noviembre de 2026** para la ventana
**22 ago – 19 nov 2026** (90 días):

| Fuente | Publicaciones leídas | Convocatorias TIC |
| --- | ---: | ---: |
| BOE (sección II.B) | 2.279 | 4 |
| BOC (autoridades y personal) | 1.015 | 4 |
| Cabildo de Tenerife | 32 | 4 |
| BOP Santa Cruz de Tenerife | 1.438 (251 de empleo) | 4 |
| **Total** | **3.577 en el corpus** | **16** |

Los números cambian con cada ingesta; `data/sources.json` guarda los de la
última y la propia app los muestra en la pestaña **Fuentes**.

El corpus de verificación conserva **180 días** (no solo la ventana de la
última ingesta) y se publica como filas con nombres de columna para que el JSON
pese la mitad.

---

## Uso

```bash
npm install

npm run ingest     # descarga BOE, BOC, Cabildo y BOP de los últimos 90 días
npm run dev        # desarrollo con recarga
npm run build      # genera dist/ con los datos dentro
npm run preview    # sirve dist/ (aquí el verificador puede cargar el corpus)
npm test           # pruebas de clasificación, plazos, BOP y exportación (49, sin red)
npm run test:live  # comprueba que las cuatro fuentes siguen respondiendo
npm run task:install  # tarea diaria de Windows que ejecuta npm run refresh
```

`npm run task:install` registra una tarea en el usuario actual (sin
administrador) que corre `npm run refresh` cada día a las 08:00 y, además, al
iniciar sesión (5 minutos después, para que haya red), y deja el registro en
`logs/refresh.log`. El disparador de inicio de sesión cubre los días en que el
equipo está apagado a las 08:00. Opciones del script: `-Hour`/`-Minute`,
`-LogonDelayMinutes` y `-NoLogon` (solo el diario). Se quita con
`npm run task:remove`.

Opciones de ingesta:

```bash
npm run ingest -- --days 30            # ventana más corta (más rápido)
npm run ingest -- --sources boe,boc    # solo esas fuentes (boe,boc,cabildo,bop)
npm run ingest -- --refresh            # ignora la caché y vuelve a descargar
npm run ingest -- --today 2026-11-19   # fecha de referencia (reproducible)
```

`npm run ingest` escribe:

| Archivo | Para qué |
| --- | --- |
| `data/offers.json` | convocatorias TIC que pinta la lista (se empaqueta en el build) |
| `data/sources.json` | registro de fuentes + resultado y tiempos de la última ejecución |
| `public/data/corpus.json` | todas las publicaciones indexadas, para el verificador (se carga solo al abrirlo) |
| `data/state.json` | primera vez que se vio cada trámite del Cabildo |
| `data/cache/` | respuestas descargadas (no se versiona) |

El corpus se sirve como archivo estático, así que el verificador necesita
`npm run preview` o cualquier servidor estático; abrir `dist/index.html` con
doble clic funciona para la lista, pero no para la pestaña de verificación.

---

## Cómo decide que una convocatoria es TIC

La clasificación no es un sí/no opaco: cada nivel lleva sus pruebas y la app las
enseña.

| Nivel | Significado |
| --- | --- |
| **TIC claro** | El título o el nombre de la plaza nombra explícitamente una materia TIC y suma varios indicios. |
| **TIC probable** | El título o el nombre de la plaza contiene un término TIC inequívoco («sistemas de información», «telecomunicaciones», «informática»…). |
| **Posible relación** | No se nombra la plaza; los indicios aparecen en el texto de la convocatoria. Oculto por defecto: puede ser un cuerpo administrativo cuyo temario incluye informática. |

Reglas principales (`scripts/lib/classify.mjs`):

- Cada familia (desarrollo, sistemas, redes, ciberseguridad, datos, soporte,
  gestión TIC, información geográfica, electrónica, docencia TIC) tiene términos
  con un peso de 1 a 5. Un acierto en el título vale el triple que uno en el
  cuerpo.
- En el **cuerpo** solo cuentan términos inequívocos o expresiones compuestas:
  «datos», «redes», «electrónica» o «telemática» aparecen en cualquier
  resolución («sede electrónica», «protección de datos»), así que no bastan.
- Se extrae el **nombre de la plaza** («plazas de Técnico/a de Sistemas de
  Información») y se clasifica ese nombre, que es lo que de verdad identifica el
  puesto. Es la vía que salva las convocatorias con título genérico.
- Si el texto nombra plazas y ninguna es TIC, se descartan los indicios sueltos
  del cuerpo.
- Se excluyen resultados y trámites: nombramientos, listas de admitidos,
  correcciones de errores, subvenciones, ceses, desiertos y modificaciones.

## Cómo calcula el plazo

- Si el texto da la **fecha final** («finaliza el 5 de diciembre de 2026»), se
  usa tal cual y se marca como *texto*.
- Si da un **número de días hábiles** («veinte días hábiles desde el día
  siguiente al de la publicación»), se calcula descontando sábados, domingos y
  **los festivos de Canarias y de Tenerife** publicados en el BOE/BOC, y se
  marca como *calculado*. La lista de festivos está en
  `scripts/lib/holidays.mjs`, año a año y con su fuente; si el año no está
  verificado, el cálculo se queda en fines de semana y se marca como *estimado*.
- No se descuentan los dos festivos locales de cada municipio: la ficha lo
  advierte.
- Una fecha anterior a la publicación o a más de seis meses se descarta: el
  texto está citando otra resolución.
- Si no hay nada, no se inventa: «sin plazo publicado», con enlace al documento.

## Qué no hace (y por qué)

- **No cubre empleo privado** (InfoJobs, portales de empresa, ETT) ni bolsas
  internas: no hay publicación oficial estable que verificar.
- **No lee PDFs**: ni las bases completas del BOC/BOE ni el boletín del BOP. El
  BOP publica cada anuncio solo como texto en el sumario y PDF completo; se
  indexa el título y se enlaza al boletín, así que su plazo queda «sin dato».
- **No entra en la sede electrónica del Cabildo**: es una aplicación Angular sin
  HTML de detalle. Se indexa el título y el enlace oficial; el plazo hay que
  verlo allí.
- **No demuestra que un anuncio sea falso.** La ausencia de coincidencia solo
  significa que no está en lo indexado (por fecha, por administración o porque
  no es una convocatoria pública).
- **No sustituye al boletín.** Los requisitos y el plazo vinculantes son los del
  documento oficial enlazado en cada ficha.

## Fuentes y métodos

| Fuente | Qué se lee | Cómo |
| --- | --- | --- |
| BOE | Sección II.B (oposiciones y concursos) | API de datos abiertos `boe.es/datosabiertos/api/boe/sumario/AAAAMMDD` (JSON, sin clave) + XML oficial de cada disposición |
| BOC | Sección II (autoridades y personal) y anuncios de empleo | Archivo anual `gobiernodecanarias.org/boc/archivo/AAAA` + sumario de cada boletín + versión HTML de cada disposición |
| Cabildo de Tenerife | Convocatorias de empleo público abiertas | Portal `tenerife.es/convocatorias-de-empleo-publico` (listado + enlace a la sede) |
| BOP de Santa Cruz de Tenerife | Anuncios de empleo de la administración local | Sumario diario `bopsantacruzdetenerife.es/bopsc2/sumario.php` (ISO-8859-1) + PDF del boletín |

Las fuentes que se consultan a mano (Función Pública del Gobierno de Canarias,
Oferta de Empleo Público, SCE, sede del Cabildo y buscador del Estado) están en
la pestaña **Fuentes**, con el motivo de no estar indexadas.

---

## Estructura

```
scripts/
  ingest.mjs            orquesta la descarga y escribe data/
  live-check.mjs        comprobación opcional de las cuatro fuentes reales
  install-task.ps1      tarea diaria de Windows (npm run refresh)
  lib/text.mjs          normalización, fechas, días hábiles
  lib/holidays.mjs      festivos de Canarias y Tenerife, por año y con fuente
  lib/classify.mjs      familias TIC, niveles, filtros de oferta/resultado
  lib/parse.mjs         plazas, acceso, grupo, titulación, plazo, nombres de plaza
  lib/boe.mjs           adaptador BOE
  lib/boc.mjs           adaptador BOC
  lib/cabildo.mjs       adaptador Cabildo de Tenerife
  lib/bop.mjs           adaptador BOP de Santa Cruz de Tenerife
  lib/sources.mjs       registro de fuentes y enlaces manuales
  lib/http.mjs          GET con reintentos, charset y caché en disco
src/
  App.tsx               lista, filtros, exportación y navegación
  components/           tarjeta, ficha, verificador, fuentes
  lib/format.ts         fechas, urgencia, etiquetas
  lib/verify.ts         identificadores, coincidencia por título y señales
  lib/export.ts         CSV, JSON y calendario .ics
  lib/types.ts          modelo de datos
public/data/corpus.json corpus para el verificador (generado, 180 días)
data/offers.json        convocatorias TIC (generado)
data/sources.json       fuentes y última ejecución (generado)
test/                   pruebas de ingest, app, BOP, festivos y exportación
docs/                   fuentes verificadas y notas de mantenimiento
```

## Mantenimiento

- **Si una fuente cambia de HTML**, se rompe su adaptador, no la app: la ingesta
  lo reporta en `data/sources.json` y la pestaña Fuentes lo muestra como «con
  avisos». Los tests usan fixtures del HTML real (`test/fixtures/`).
- **Si cambian las palabras clave**, sube `CLASSIFIER_VERSION` en
  `scripts/lib/classify.mjs`: las convocatorias antiguas se vuelven a clasificar
  en vez de arrastrar el criterio viejo.
- **Para añadir otro cabildo** hace falta un adaptador (cada portal publica
  distinto). Ver [`docs/fuentes.md`](docs/fuentes.md).

## Licencia y aviso

Uso personal. Los datos pertenecen a sus administraciones y se enlazan a su
publicación original. Esta app no está afiliada al BOE, al Gobierno de Canarias
ni al Cabildo de Tenerife.
