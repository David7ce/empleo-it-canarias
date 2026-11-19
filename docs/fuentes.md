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

## Fuentes consultadas a mano

| Fuente | Por qué no se indexa |
| --- | --- |
| Función Pública del Gobierno de Canarias (`/administracionespublicas/funcionpublica/acceso/convocatorias-en-curso/`) | El listado útil está en subpáginas y PDFs; `/funcionpublica/` y las rutas `convocatorias-2026/` dan 404. Lo estable de esos procesos sale en el BOC. |
| Oferta de Empleo Público canaria | Marco anual de plazas, no convocatorias. |
| Servicio Canario de Empleo | Parte del servicio exige demanda registrada; no se accede a cuentas. |
| Sede del Cabildo | SPA Angular sin HTML de detalle (ver arriba). |
| BOP de Santa Cruz de Tenerife (`bopsantacruzdetenerife.es`) | PDFs por número sin listado estable por materia. Pendiente de adaptador. |
| Punto de Acceso General (`administracion.gob.es/empleopublico`) | Buscador con formulario; el BOE ya cubre la publicación oficial. |

## Añadir otro cabildo

No hay un formato común. Pasos:

1. Comprobar si el portal tiene listado HTML estable y enlaces a su sede.
2. Crear `scripts/lib/<cabildo>.mjs` con `SOURCE` (metadatos) y
   `collect<Cabildo>({ cache, seen, log })` que devuelva `{ offers, corpus, stats, seen }`
   como el de Tenerife.
3. Registrarlo en `scripts/lib/sources.mjs` y en `scripts/ingest.mjs`
   (`--sources`).
4. Añadir su fixture y sus pruebas en `test/`.
5. Si no publica plazo, dejarlo a `null` con `openByPortal: true` y enlazar al
   trámite: no inventar una fecha.
