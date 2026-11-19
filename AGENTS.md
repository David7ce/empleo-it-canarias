# AGENTS.md — empleo-it-canarias

Punto de entrada para cualquier agente que toque este repositorio. Lee también
[`README.md`](README.md) y [`docs/agent/HANDOFF.md`](docs/agent/HANDOFF.md).

## Qué es

App web (React + Vite + TypeScript) que indexa convocatorias de empleo TIC
publicadas en el BOE, el BOC y el Cabildo de Tenerife, y verifica anuncios
pegados contra ese corpus. Sin backend: los datos se generan con
`scripts/ingest.mjs` y se empaquetan/sirven como estáticos.

## Órdenes

```bash
npm install
npm run ingest     # red; escribe data/ y public/data/corpus.json (90 días)
npm test           # 49 pruebas; no usa red
npm run test:live  # red; comprueba las cuatro fuentes reales
npm run build      # tsc + vite -> dist/
npm run preview    # sirve dist/ (necesario para el verificador)
npm run task:install  # tarea diaria de Windows (npm run refresh)
```

## Reglas del repositorio

- **Los datos son generados.** No editar a mano `data/offers.json`,
  `data/sources.json`, `public/data/corpus.json` ni `dist/`: se sobrescriben.
  Se regeneran con `npm run ingest` y `npm run build`.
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
| Plazas, acceso, plazo, nombre de la plaza | `scripts/lib/parse.mjs` |
| Festivos y días hábiles | `scripts/lib/holidays.mjs` |
| Estructura del BOE / BOC / Cabildo / BOP | `scripts/lib/boe.mjs`, `boc.mjs`, `cabildo.mjs`, `bop.mjs` |
| Verificación de un anuncio pegado | `src/lib/verify.ts` |
| Exportación CSV/JSON/ICS | `src/lib/export.ts` |
| Corpus compacto (filas) | `scripts/ingest.mjs` + `src/lib/corpus.ts` |
