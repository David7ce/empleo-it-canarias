# AGENTS.md — empleo-it-canarias

Se sigue el [estándar de ingeniería](https://github.com/David7ce/AgenticHub/blob/main/STANDARDS.md); las reglas de este archivo se suman.

Punto de entrada para cualquier agente que toque este repositorio. Lee también
[`README.md`](README.md). El trabajo abierto está en el ROADMAP central de
AgenticHub; el HANDOFF del repo es archivo.

## Qué es

App web (React + Vite + TypeScript) que reúne ofertas de empleo del sector TIC en
Canarias: convocatorias públicas del BOE, el BOC, el Cabildo de Tenerife y el BOP;
empleo privado del tablón de Cabildo Emplea; ofertas remotas de Remotive y We Work
Remotely; y las que se añaden a mano. También verifica anuncios pegados contra ese
corpus. Sin backend: los datos se generan con `scripts/ingest.mjs` y se
empaquetan/sirven como estáticos.

## Órdenes

```bash
npm install
npm run ingest     # red; escribe data/ y public/data/corpus.json (90 días)
npm test           # 81 pruebas; no usa red
npm run test:live  # red; comprueba las fuentes reales
npm run build      # tsc + vite -> dist/
npm run preview    # sirve dist/ (necesario para el verificador)
# En producción: .github/workflows/pages.yml ingesta a diario y publica en GitHub Pages
node scripts/add-offer.mjs --title "…" --url "https://…"   # oferta a mano
node scripts/sync-companies.mjs [ruta-al-clon]             # data/companies.json desde el clon
```

## Reglas del repositorio

- **Los datos son generados** y los commitea `npm run refresh` (`scripts/commit-data.mjs`); no hacer commits de datos a mano. No editar a mano `data/offers.json`,
  `data/sources.json`, `data/companies.json`, `public/data/corpus.json` ni
  `dist/`: se sobrescriben. Se regeneran con `npm run ingest`, `npm run build` y
  `node scripts/sync-companies.mjs`.
- **El directorio de empresas es de terceros.** `data/companies.json` sale de
  `tech-companies-canarias` (CC0 1.0), que vive como clon en
  `D:\Workspaces\Git-clones\tech-companies-canarias`: ese clon no se edita, no se
  commitea y no se pushea desde aquí. El JSON sí se versiona, para que la app
  compile sin el clon; se relee solo cuando se quiera.
- **Los nombres se comparan normalizados** (`src/lib/companies.ts`): sin acentos,
  sin signos y sin forma jurídica, y por palabras completas. Un cruce que no
  aparece es un dato, no un fallo: la lista y las ofertas son independientes.
- **Los festivos son datos verificados, no una regla.** Si se añade un año,
  hacerlo en `scripts/lib/holidays.mjs` con su resolución del BOE/BOC. Si un año
  falta, el cálculo debe degradar a «estimado», nunca inventar una fecha.
- **Nada de datos inventados.** Lo que no se puede leer con certeza queda a
  `null` y la UI lo muestra como «no consta». La única fecha calculada es el
  plazo estimado, y siempre va marcada como estimada.
- **La ausencia de coincidencia no es una acusación.** El verificador describe
  señales y límites; no afirma que un anuncio sea falso.
- **Cambios de clasificación suben `CLASSIFIER_VERSION`** en
  `scripts/lib/classify.mjs` para invalidar lo ingestado con el criterio viejo.
- **`data/manual/offers.json` es del dueño, no generado**: se versiona y la
  ingesta solo lo lee. No lo sobrescribas ni lo reordenes.
- **Nada de rastrear portales que lo prohíben** (InfoJobs, LinkedIn): si falta una
  fuente, la respuesta es `scripts/add-offer.mjs` o una API con condiciones
  claras, no un scraper con UA falsificado.
- **Los tests no usan red.** Los adaptadores se prueban con fixtures de HTML
  real en `test/fixtures/`. Si cambias un adaptador, actualiza su fixture.
- **Respeto a las fuentes**: User-Agent identificable, reintentos, caché en
  disco y como máximo una petición por documento y ejecución.
- No commitear credenciales ni `.env`. Este proyecto no usa ninguna.

## Dónde está la lógica importante

| Decisión | Archivo |
| --- | --- |
| ¿Es una oferta o un resultado/subvención? | `scripts/lib/classify.mjs` (`isJobOfferNotice`, `isResultNotice`) |
| ¿Es del sector TIC? | `scripts/lib/classify.mjs` (`classifyIT`, `classifyOffer`) |
| ¿Es privado o público, presencial o remoto? | `scripts/lib/emplea.mjs` (`kindFromType`, `detectWorkMode`) |
| Plazas, acceso, plazo, nombre de la plaza | `scripts/lib/parse.mjs` |
| Festivos y días hábiles | `scripts/lib/holidays.mjs` |
| Estructura del BOE / BOC / Cabildo / BOP | `scripts/lib/boe.mjs`, `boc.mjs`, `cabildo.mjs`, `bop.mjs` |
| Empleo privado (Tenerife) y remoto | `scripts/lib/emplea.mjs`, `remotive.mjs`, `wwr.mjs` |
| Ofertas añadidas a mano | `scripts/lib/manual.mjs` + `scripts/add-offer.mjs` |
| Verificación de un anuncio pegado | `src/lib/verify.ts` |
| Exportación CSV/JSON/ICS | `src/lib/export.ts` |
| Directorio de empresas y cruce con ofertas | `scripts/lib/companies.mjs` (lectura) + `src/lib/companies.ts` (normalización y cruce) |
| Corpus compacto (filas) | `scripts/ingest.mjs` + `src/lib/corpus.ts` |
