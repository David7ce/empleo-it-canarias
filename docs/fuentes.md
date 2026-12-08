# Fuentes: lo comprobado el 2026-11-19

Notas de mantenimiento. Cada endpoint se probó en esa fecha; si algo deja de
funcionar, empieza por aquí.

## BOE — API de datos abiertos

```
GET https://www.boe.es/datosabiertos/api/boe/sumario/AAAAMMDD
Cabecera obligatoria: Accept: application/json
```

- Responde JSON con `data.sumario.diario[]`. Cada `diario` trae `seccion[]`, y
  dentro `departamento[] → epigrafe[] → item[]`.
- La sección de empleo es `codigo: "2B"` («II. Autoridades y personal. -
  B. Oposiciones y concursos»). 2A son nombramientos: no se usa.
- **Trampa**: `item`, `departamento`, `epigrafe` y `seccion` llegan como objeto
  cuando hay uno solo y como array cuando hay varios. El código normaliza con
  `arr()`.
- **Sin clave**; si la fecha no tiene boletín devuelve `404` con XML. No se
  reintenta ese caso.
- Texto completo: `https://www.boe.es/diario_boe/xml.php?id=BOE-A-…` (XML con
  `<metadatos>` y `<texto>`). Más limpio que `txt.php`, que trae toda la web.
- Ámbito: el nombre del departamento es `COMUNIDAD AUTÓNOMA DE CANARIAS` o
  `ADMINISTRACIÓN LOCAL`. En este último caso la provincia va al final del
  título, entre paréntesis: `(Santa Cruz de Tenerife)`, `(Las Palmas)`.

## BOC — Boletín Oficial de Canarias

```
GET https://www.gobiernodecanarias.org/boc/archivo/AAAA
GET https://www.gobiernodecanarias.org/boc/AAAA/NNN
GET https://www.gobiernodecanarias.org/boc/AAAA/NNN/NNNN.html   (versión HTML)
```

- El archivo anual lista todos los boletines con número y fecha; es la forma de
  saber qué números corresponden a la ventana sin adivinar.
- Cada página de boletín es HTML regular y parseable sin DOM:
  `<h4>` sección, `<h3 class="titboc">` subsección, `<h5>` organismo,
  `<li>` con un `div.cve` que contiene el identificador `BOC-A-AAAA-NNN-NNNN`
  y el enlace `Versión HTML` (vista previa no oficial del texto).
- **Trampa**: el `UTF-8` del `<meta>` es correcto; no hay que reinterpretar.
- El listado incluye subvenciones, licitaciones y resultados; el filtro de
  oferta (`isJobOfferNotice`) y de resultado (`isResultNotice`) los descarta.
- Los anuncios de empleo de cabildos y ayuntamientos canarios también salen
  aquí: es la vía más fiable para la administración local.

## Cabildo de Tenerife

```
GET https://tenerife.es/convocatorias-de-empleo-publico
```

- Listado server-rendered (Liferay) con enlaces a
  `https://sede.tenerife.es/es/tramites/<id>-<slug>`.
- El texto del enlace no siempre es el título: a veces es «Grupo A»/«Grupo E».
  Se toma el texto más largo de los enlaces a ese mismo trámite y, si no sirve,
  se reconstruye desde el slug (pierde acentos; se avisa en la ficha).
- **No hay fecha de publicación ni plazo en el listado.**
- La sede (`sede.tenerife.es`) es una SPA Angular: el detalle no está en el
  HTML. Se intentaron `/api/tramites/<id>`, `/rest/tramites/<id>` y
  `?idTipoServicio=RRHH_LD`: los dos primeros dan 404 y el tercero devuelve el
  cascarón de la SPA. Por eso el plazo del Cabildo se consulta siempre en la
  sede, y la app lo dice.

## BOP — Boletín Oficial de la Provincia de Santa Cruz de Tenerife

```
GET https://bopsantacruzdetenerife.es/bopsc2/sumario.php?codigopub=1&fecha_mas_reciente=AAAA-MM-DD
GET https://bopsantacruzdetenerife.es/boletines/AAAA/D-M-AA/D-M-AA.pdf
```

- El parámetro debe ser una **fecha real de publicación**. Si ese día no hubo
  boletín devuelve la plantilla vacía (sin número, sin fecha, sin anuncios); por
  eso se pide día a día dentro de la ventana y se descartan las vacías.
- La página declara `charset=iso-8859-1` y no manda cabecera de charset: hay que
  decodificar como latin-1 o cada acento se rompe.
- Estructura: secciones (`II. ADMINISTRACION DE LA COMUNIDAD AUTONOMA`,
  `III. ADMINISTRACION LOCAL`) y, dentro, organismo en mayúsculas y anuncios en
  líneas que empiezan por `- `.
- **No hay enlace por anuncio ni texto completo**: el detalle está en el PDF del
  boletín. Se indexa el título (que en el BOP sí nombra la plaza) y se enlaza al
  sumario y al PDF; el plazo queda «sin dato».
- 90 días ≈ 40 boletines y ~250 anuncios de empleo; el resto son anuncios
  urbanísticos, de tráfico y de subvenciones, que no entran en el corpus.

## Festivos

`scripts/lib/holidays.mjs` contiene los festivos de Canarias y de Tenerife de
2026 y 2027, con su fuente. Comprobaciones que conviene no olvidar:

- En Canarias **el 6 de diciembre de 2026 no es festivo**: el descanso se
  trasladó al 30 de mayo. La lista se escribe fecha a fecha por esto.
- 2 de febrero es festivo insular en Tenerife (Candelaria).
- 2026: Resolución de 17/10/2025 (BOE-A-2025-21667) y Decreto 61/2025.
- 2027: Resolución de 8/10/2026 (BOE-A-2026-21254) y Decreto 115/2026.
- Los dos festivos locales de cada municipio **no** se descuentan.

## Fuentes consultadas a mano

| Fuente | Por qué no se indexa |
| --- | --- |
| Función Pública del Gobierno de Canarias (`/administracionespublicas/funcionpublica/acceso/convocatorias-en-curso/`) | El listado útil está en subpáginas y PDFs; `/funcionpublica/` y las rutas `convocatorias-2026/` dan 404. Lo estable de esos procesos sale en el BOC. |
| Oferta de Empleo Público canaria | Marco anual de plazas, no convocatorias. |
| Servicio Canario de Empleo | Parte del servicio exige demanda registrada; no se accede a cuentas. |
| Sede del Cabildo | SPA Angular sin HTML de detalle (ver arriba). |
| Punto de Acceso General (`administracion.gob.es/empleopublico`) | Buscador con formulario; el BOE ya cubre la publicación oficial. |

## Añadir otro cabildo

No hay un formato común. Pasos:

1. Comprobar si el portal tiene listado HTML estable y enlaces a su sede.
2. Crear `scripts/lib/<cabildo>.mjs` con `SOURCE` (metadatos) y
   `collect<Cabildo>({ cache, seen, log })` que devuelva `{ offers, corpus, stats, seen }`
   como el de Tenerife.
3. Registrarlo en `scripts/lib/sources.mjs` y en `scripts/ingest.mjs`
   (`--sources`), y añadir su `SourceId` en `src/lib/types.ts` y sus colores en
   `src/styles.css`.
4. Añadir su fixture y sus pruebas en `test/`.
5. Si no publica plazo, dejarlo a `null` con `openByPortal: true` y enlazar al
   trámite: no inventar una fecha.

## Cabildo Emplea (privado, Tenerife) - comprobado el 2026-11-23

```
GET https://cabildoemplea.es/categoria/ofertas-de-empleo?pag=N
GET https://cabildoemplea.es/anuncio/<id>/<slug>
```

- Symfony server-rendered, sin API. **La paginación es ?pag=N**: ?page=N se
  ignora y devuelve la primera página (1..12, unas 144 ofertas).
- Listado: cada tarjeta es `<div class="anuncio">` con `<a href="/anuncio/ID/slug">`,
  `<div class="titulo">` y `<div class="bottom">`. Los ids vienen repetidos en
  la cabecera: se deduplica por id.
- Ficha: `h1.title`, `h1.type` («Empresas»), `div.datos` con el formato
  `Ofertas de empleo - hace 9 horas - Guía de Isora - N veces visto`, la empresa
  en `div.info-empresa .nombre` y el texto en `div.description`.
- La fecha es **relativa** («hace 9 horas», «hace 3 días», «ayer»): se convierte a
  ISO contra la fecha de ejecución y no se inventa si no se entiende.
- No publica plazo ni modalidad. La modalidad se lee del texto solo si la nombra.
- De 144 ofertas, 1 TIC el 23/11: el portal es sobre todo hostelería, comercio y
  transporte.

## Remotive y We Work Remotely (remoto)

```
GET https://remotive.com/api/remote-jobs          (JSON, sin clave)
GET https://weworkremotely.com/categories/remote-programming-jobs.rss
```

- **Remotive devuelve etiquetas, no slugs**: `category` es `"Software Development"`,
  `"Data and Analytics"`, `"Information Technology"`… Un mapa por slug no
  encuentra nada y la fuente se queda vacía.
- `candidate_required_location` puede listar varias regiones: `"LATAM, Europe,
  USA, Canada"` **sí** sirve. Se busca primero una señal positiva (Europa,
  España, mundial) y solo se descarta si no la hay y sí una región ajena.
- WWR trae `<region>` por item y el título como `Empresa: Puesto`.
- El feed de EU Remote Jobs (`euremotejobs.com/feed`) es el **blog**, no ofertas:
  no se usa.

## Tecnoempleo (TIC privado, Canarias) - comprobado el 2026-11-23 y el 2026-12-08

```
GET https://www.tecnoempleo.com/ofertas-trabajo/sta.-cruz-de-tenerife?pagina=N
GET https://www.tecnoempleo.com/ofertas-trabajo/las-palmas?pagina=N
```

- Portal exclusivo de informática y telecomunicaciones; pr=272 es la provincia de
  Santa Cruz de Tenerife. **315 ofertas** el 23/11, 30 por página.
- Desde el 7 dic se lee también la provincia de Las Palmas (Gran Canaria,
  Lanzarote y Fuerteventura) con ámbito `canarias`. Comprobado el 8 dic: **292
  ofertas en 10 páginas** (la 11 da 404: es el final del listado). En la ingesta
  completa una oferta publicada en las dos provincias no se repite: se queda con
  la primera leída (Tenerife).
- **Ojo con el mantenimiento**: el 23/11 por la mañana devolvía 503 con una
  página de mantenimiento (no es un bloqueo). Por la tarde volvió; si un día falla,
  no tocar el adaptador hasta comprobar que no es eso.
- Paginación ?pagina=N (y <link rel="next">). La ruta canónica es
  /ofertas-trabajo/sta.-cruz-de-tenerife.
- Cada oferta va en un bloque precedido de `<a name="rf-<hash>">`. Dentro:
  `h3 > a[title]` (título y URL), `<a title="Ofertas de Empleo X">` (empresa),
  `<b>100% remoto</b> - dd/mm/aaaa` (modalidad y fecha) y
  `span.hidden-md-down` (extracto + etiquetas `badge bg-gray-500`).
- **No hace falta pedir las fichas**: con eso se indexa la oferta entera salvo
  requisitos y plazo, que quedan en el anuncio enlazado.

## Fuentes descartadas por robots.txt

| Fuente | Motivo |
| --- | --- |
| BOP de Las Palmas | `Disallow: /` para todos los agentes. |
| Cabildo de Gran Canaria | Su robots.txt prohíbe a los agentes de Claude. |
| Universidad de La Laguna | Su robots.txt prohíbe a los agentes de Claude. |

## Portales que no se rastrean

| Portal | Motivo |
| --- | --- |
| InfoJobs | Sin API ni RSS públicos; rastrearlo va contra sus condiciones. |
| LinkedIn | Sin API de búsqueda para terceros; sus condiciones lo prohíben. |
| Bolsas internas y ETT | Requieren sesión o no publican listado estable. |

Para esos casos, la vía es `node scripts/add-offer.mjs`: la oferta queda en
`data/manual/offers.json` con su enlace y se muestra como una fuente más.