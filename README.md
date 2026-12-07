# Empleo TIC Canarias

Verificador de convocatorias de empleo del sector de informática y afines en
Canarias. Reúne lo que publican el **BOE**, el **BOC** (Gobierno de Canarias), el
**Cabildo de Tenerife** y el **BOP de Santa Cruz de Tenerife**, el empleo privado
que publica **Cabildo Emplea** (FIFEDE, Tenerife), las ofertas **remotas** de
Remotive y We Work Remotely que admiten trabajar desde aquí, y las que **añadas a
mano**.

La app hace cuatro cosas:

1. **Lista** las ofertas TIC indexadas, con su publicación de origen, plazo
   (cuando se puede deducir del texto) y el motivo por el que se consideran del
   sector. Por defecto enseña Canarias + Tenerife + remoto; el selector reduce a
   solo Tenerife o abre a toda España.
2. **Verifica** un anuncio que te llega por cualquier vía: pegas el texto, el
   enlace o el identificador y lo compara con lo publicado en los boletines y en
   el tablón, además de señalar correos personales, pagos, urgencias y enlaces
   acortados. El corpus conserva 180 días, no solo la ventana de la última
   ingesta.
3. **Acepta** cualquier oferta que encuentres en otro sitio con
   `node scripts/add-offer.mjs`: se guarda en el repositorio y pasa a ser una más
   de la lista, sin depender de que su portal publique un listado legible.
4. **Orienta** con un directorio de 29 empresas tecnológicas de Canarias (isla,
   web, página de empleo y redes) y marca cuáles tienen ofertas en la app ahora
   mismo.

La lista se puede exportar a CSV o JSON y las fechas de cierre a un calendario
`.ics`; cada ficha tiene enlace propio (`#/oferta/<id>`) para guardarla o
compartirla.

No hay servidor, ni cuentas, ni analítica: los datos se generan con una orden y
viajan dentro de la propia app.

---

## Estado

Datos generados el **23 de noviembre de 2026** para la ventana
**25 ago – 23 nov 2026** (90 días):

| Fuente | Publicaciones leídas | Ofertas TIC |
| --- | ---: | ---: |
| BOE (sección II.B) | 2.341 | 5 |
| BOC (autoridades y personal) | 1.004 | 4 |
| Cabildo de Tenerife | 32 | 4 |
| BOP Santa Cruz de Tenerife | 255 (de empleo) | 4 |
| Cabildo Emplea (privado, Tenerife) | 144 | 1 |
| Tecnoempleo (privado, TIC, S.C. de Tenerife) | 309 | 309 |
| Remotive (remoto) | 15 | 5 |
| We Work Remotely (remoto) | 25 | 21 |
| Añadidas a mano | 0 | 0 |
| **Total** | **4.200 en el corpus** | **353** |

Tecnoempleo es la fuente que de verdad cubre el sector en la isla: 309 ofertas TIC
para la provincia de Santa Cruz de Tenerife, muchas de ellas remotas. El tablón
generalista del Cabildo, en cambio, es hostelería, comercio y transporte: de 144
ofertas solo una es del sector.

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
npm test           # pruebas de clasificación, plazos, BOP, exportación y empresas (74, sin red)
npm run test:live  # comprueba que las cuatro fuentes siguen respondiendo
npm run task:install  # tarea diaria de Windows que ejecuta npm run refresh

# Directorio de empresas TIC (lista externa, CC0): relee el clon y escribe data/companies.json
node scripts/sync-companies.mjs [ruta-al-clon]
```

`npm run task:install` registra una tarea en el usuario actual (sin
administrador) que corre `npm run refresh` cada día a las 08:00 y, además, al
iniciar sesión (5 minutos después, para que haya red), y deja el registro en
`logs/refresh.log`. El disparador de inicio de sesión cubre los días en que el
equipo está apagado a las 08:00. Opciones del script: `-Hour`/`-Minute`,
`-LogonDelayMinutes` y `-NoLogon` (solo el diario). Se quita con
`npm run task:remove`.

`npm run refresh` termina con `scripts/commit-data.mjs --push`: hace commit solo
de los tres ficheros generados (`data/offers.json`, `data/sources.json`,
`public/data/corpus.json`) y lo publica. Los datos se versionan a propósito: la
ingesta parte de la ejecución anterior (`firstSeenAt`, ofertas que ya salieron de
su fuente), así que git es su historial y su copia. No hace nada fuera de `main` ni
durante un merge o rebase, no toca lo que haya preparado el dueño, y solo hace push
si todos los commits sin publicar son de datos; si hay trabajo propio sin publicar,
el commit queda en local y el push es del dueño.

Opciones de ingesta:

```bash
npm run ingest -- --days 30            # ventana más corta (más rápido)
npm run ingest -- --sources boe,boc    # solo esas (boe,boc,cabildo,bop,emplea,remotive,wwr,manual)
npm run ingest -- --refresh            # ignora la caché y vuelve a descargar
npm run ingest -- --today 2026-11-19   # fecha de referencia (reproducible)

# Añadir una oferta que solo existe en un portal cerrado, un PDF o un correo:
node scripts/add-offer.mjs --title "Técnico/a de sistemas" --url https://… \
  --company "ACME" --place "Santa Cruz de Tenerife" --mode presencial \
  --text "La descripción que quieras pegar"
```

`add-offer.mjs` escribe en `data/manual/offers.json` (versionado, sin red) y dice
si la oferta se clasifica como TIC; después hay que ingerir y construir para
verla. Si no se clasifica, se guarda igual: puede que falte pegar la descripción.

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

- **No entra en portales que lo prohíben.** InfoJobs y LinkedIn no publican
  listado ni API para esto, y rastrearlos va contra sus condiciones. Para esas
  ofertas está `add-offer.mjs`. Tecnoempleo sí se indexa: su listado es HTML
  público y su paginación es explícita, y su robots.txt lo permite a agentes
  genéricos (`*`). Fuera, porque su robots.txt lo prohíbe: el BOP de Las Palmas
  (`Disallow: /` para todos) y el Cabildo de Gran Canaria.
- **No inventa cobertura.** Remotive y We Work Remotely no son empleo publicado en
  Canarias: son puestos remotos cuyo ámbito declarado permite trabajar desde aquí.
  La ficha muestra ese ámbito tal cual.
- **El portal privado no publica plazo ni modalidad.** Cabildo Emplea da empresa,
  lugar y una fecha relativa («hace 3 días»); la modalidad solo se rellena si el
  anuncio la nombra, y nunca se deduce. El plazo del portal público del Cabildo y
  del BOP también queda «sin dato»: se enlaza y se dice.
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
| Cabildo Emplea | Ofertas de empresa en Tenerife (y alguna administración) | Listado paginado `cabildoemplea.es/categoria/ofertas-de-empleo?pag=N` + ficha de cada anuncio |
| Tecnoempleo | Empleo TIC de las provincias de Santa Cruz de Tenerife y Las Palmas (esta con ámbito «Canarias») | Listado paginado `tecnoempleo.com/ofertas-trabajo/{sta.-cruz-de-tenerife,las-palmas}?pagina=N` (la tarjeta trae empresa, fecha, modalidad y extracto) |
| Remotive | Empleo remoto TIC | API pública `remotive.com/api/remote-jobs` (JSON, sin clave), filtrada por categoría y ámbito |
| We Work Remotely | Empleo remoto de programación | RSS `weworkremotely.com/categories/remote-programming-jobs.rss`, filtrado por `<region>` |
| A mano | Lo que añade el dueño | `data/manual/offers.json`, escrito por `scripts/add-offer.mjs` |

Las fuentes que se consultan a mano (Función Pública del Gobierno de Canarias,
Oferta de Empleo Público, SCE, sede del Cabildo y buscador del Estado) están en
la pestaña **Fuentes**, con el motivo de no estar indexadas.

## Empresas

La pestaña **Empresas** es el otro lado del mostrador: las convocatorias dicen qué
se publica, el directorio dice **a quién se le puede escribir** aunque no publique
nada en un boletín. Son 29 empresas tecnológicas de Canarias con su isla, su página
de empleo, su web y sus redes.

- **Origen:** el proyecto [tech-companies-canarias](https://github.com/DanielRamosAcosta/tech-companies-canarias)
  (licencia **CC0 1.0**), que se mantiene a mano en
  `D:\Workspaces\Git-clones\tech-companies-canarias`. Ese clon es de terceros: no se
  edita ni se commitea desde aquí.
- **Cómo entra:** `node scripts/sync-companies.mjs` lee `src/companies.ts` (el
  fichero de datos, no el README generado), limpia los `utm_*` de los enlaces y
  escribe **`data/companies.json`**, que sí se versiona: la app compila y despliega
  sin el clon. Se relee solo cuando interese; no entra en la ingesta diaria.
- **Cruce con las ofertas:** cada tarjeta cuenta cuántas ofertas de la app citan esa
  empresa como organismo. La comparación normaliza acentos, signos y forma jurídica
  (`S.L.`, `Ltd.`, `Inc.`…), así que `SYSTEM 73, S.L.` encuentra a `System73 Ltd.`,
  y exige palabras completas: `Lean` no casa con `Clean`. Hoy ninguna de las 29
  tiene ofertas indexadas; el botón aparecerá solo cuando alguna publique en un
  portal que ya se lee.
- **Fallos visibles, no silenciosos:** si el formato de origen cambia, el script
  falla y no escribe nada (mejor un error que un directorio a medias). Una empresa
  con la llave mal indentada llegó a colarse en el origen; hay un test que lo cubre.

---

## Estructura

```
scripts/
  ingest.mjs            orquesta la descarga y escribe data/
  live-check.mjs        comprobación opcional de las cuatro fuentes reales
  install-task.ps1      tarea diaria de Windows (npm run refresh)
  sync-companies.mjs    lee el clon de tech-companies-canarias y escribe data/companies.json
  lib/text.mjs          normalización, fechas, días hábiles
  lib/holidays.mjs      festivos de Canarias y Tenerife, por año y con fuente
  lib/classify.mjs      familias TIC, niveles, filtros de oferta/resultado
  lib/parse.mjs         plazas, acceso, grupo, titulación, plazo, nombres de plaza
  lib/companies.mjs     lee src/companies.ts del clon, limpia utm y valida la lista
  lib/boe.mjs           adaptador BOE
  lib/boc.mjs           adaptador BOC
  lib/cabildo.mjs       adaptador Cabildo de Tenerife
  lib/bop.mjs           adaptador BOP de Santa Cruz de Tenerife
  lib/emplea.mjs        adaptador Cabildo Emplea (privado, Tenerife)
  lib/tecnoempleo.mjs   adaptador Tecnoempleo (TIC privado, las dos provincias)
  lib/remotive.mjs      adaptador de la API de Remotive (remoto)
  lib/wwr.mjs           adaptador del RSS de We Work Remotely (remoto)
  lib/manual.mjs        ofertas añadidas a mano
  add-offer.mjs         añade una oferta a mano y dice si es TIC
  lib/sources.mjs       registro de fuentes y enlaces manuales
  lib/http.mjs          GET con reintentos, charset y caché en disco
src/
  App.tsx               lista, filtros, exportación y navegación
  components/           tarjeta, ficha, verificador, fuentes, empresas
  lib/format.ts         fechas, urgencia, etiquetas
  lib/verify.ts         identificadores, coincidencia por título y señales
  lib/export.ts         CSV, JSON y calendario .ics
  lib/companies.ts      normaliza nombres y cruza empresas con ofertas
  lib/types.ts          modelo de datos
public/data/corpus.json corpus para el verificador (generado, 180 días)
data/offers.json        convocatorias TIC (generado)
data/sources.json       fuentes y última ejecución (generado)
data/companies.json     directorio TIC externo (generado por sync-companies, CC0)
test/                   pruebas de ingest, app, BOP, festivos, empresas y exportación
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
