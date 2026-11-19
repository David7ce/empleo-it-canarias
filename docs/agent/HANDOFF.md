# Handoff — empleo-it-canarias

Actualizado: 2026-11-19.

## Estado

App funcionando de punta a punta. `npm test` (39 pruebas) y `npm run build`
pasan. Ingesta real verificada contra las tres fuentes, y la interfaz revisada en
navegador (Chromium vía Playwright) en las tres pestañas.

Datos publicados con la copia actual: ventana **21 oct – 19 nov 2026**,
**1.324 publicaciones** en el corpus de verificación y **8 convocatorias TIC**
(1 BOE, 3 BOC, 4 Cabildo).

## Qué está comprobado

- **BOE**: la API de sumario devuelve JSON con `Accept: application/json`; 404
  en días sin boletín. El XML oficial se parsea a texto plano.
- **BOC**: el archivo anual lista número y fecha de cada boletín; cada sumario
  se parsea con encabezados `h4/h3/h5` y el `div.cve`.
- **Cabildo**: 32 convocatorias abiertas en el portal, 4 TIC, todas con enlace
  a su trámite en la sede.
- **Verificador**: coincidencia por identificador (BOE/BOC/TFE), por título
  (similitud ponderada por rareza de términos) y señales de riesgo.

## Decisiones que no conviene deshacer sin pensarlo

- **Sin backend**. El corpus se sirve estático y se carga solo al abrir el
  verificador. Si se convierte en API, se pierde el «abrir y ya» y la app pasa a
  depender de un servidor.
- **Los niveles TIC existen por algo**: «posible» está oculto por defecto porque
  incluye cuerpos administrativos con informática en el temario. No fusionar
  niveles para «llenar» la lista.
- **El plazo del Cabildo no se estima**: el portal no publica fechas y la sede
  es una SPA. Se muestra «abierta · consultar plazo» y se enlaza al trámite.
- **`CLASSIFIER_VERSION`** invalida las convocatorias ya ingestadas cuando
  cambia el criterio. Subirla al tocar `classify.mjs`.

## Pendiente

- [ ] Publicar en GitHub bajo `David7ce` (repo local creado; sin remoto todavía).
- [ ] Adaptador del BOP de Santa Cruz de Tenerife (PDFs; requiere descarga y
      extracción de texto).
- [ ] Valorar un adaptador para `cabildoemplea.es` (ofertas privadas de
      Tenerife). Su `wp-json` respondió 404: hay que mirar qué stack usa.
- [ ] Revisar recall de convocatorias con plaza solo en anexo (el BOC las
      resuelve por nombre de plaza; el BOE estatal a veces no).
- [ ] Programar la ingesta (tarea del sistema) para que `freshness` no avise de
      datos viejos.

## Cómo retomar

```bash
cd D:\Workspaces\David7ce-user\David7ce-code\web-app\empleo-it-canarias
npm test
npm run ingest -- --days 30
npm run build && npm run preview
```

La app avisa sola si los datos tienen 3 días o más.
