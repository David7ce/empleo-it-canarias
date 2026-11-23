# Handoff - empleo-it-canarias

Actualizado: 2026-11-23.

## Estado

App funcionando de punta a punta, con **ocho fuentes** (cuatro de empleo público,
el portal privado de Tenerife, dos de empleo remoto y las ofertas a mano).
`npx vitest run` (62 pruebas), `npm run build` y `node scripts/ingest.mjs` pasan.

Datos publicados: ventana **25 ago - 23 nov 2026** (90 días), **3.891
publicaciones** en el corpus de verificación y **44 ofertas TIC** (5 BOE, 4 BOC, 4
Cabildo, 4 BOP, 1 Cabildo Emplea, 5 Remotive, 21 WWR). El corpus retiene **180
días**.

## Empleo privado y remoto (2026-11-23)

Lo que pedía el dueño: cualquier empleo, público o privado, presencial o remoto,
desde Canarias, mirando primero Tenerife.

- **Cabildo Emplea** (`scripts/lib/emplea.mjs`): tablón de FIFEDE/Cabildo de
  Tenerife, 144 ofertas, paginación real `?pag=N` (no `page=N`). Aporta el empleo
  privado de la isla, pero **solo 1 de 144 es TIC**: es hostelería, comercio y
  transporte. Se indexa igual porque el día que haya una plaza TIC aparece sola.
- **Remotive** (API) y **We Work Remotely** (RSS): empleo remoto TIC que admite
  trabajar desde España o Europa. Son 26 de las 44 ofertas: hoy es la vía real de
  volumen para el sector.
- **Ofertas a mano** (`scripts/add-offer.mjs` + `data/manual/offers.json`): para
  lo que solo está en InfoJobs, LinkedIn, un PDF o un correo. Se guarda
  versionado, se clasifica y aparece como una fuente más.
- **Tecnoempleo** sería la fuente TIC natural de Tenerife, pero el 23/11 devolvía
  503 con página de mantenimiento. Queda documentado en `docs/fuentes.md`.
- **Filtro de ámbito** con Tenerife por defecto (`SCOPE_SETS` en `src/App.tsx`);
  «Canarias» añade el archipiélago y el remoto; «toda España» añade el BOE.

## Qué está comprobado

- **BOE**: API de sumario con `Accept: application/json`; 404 en días sin
  boletín. Se leen 76 boletines y 2.279 disposiciones de la sección II.B.
- **BOC**: archivo anual + sumarios; 65 boletines y 1.015 anuncios de empleo.
  El texto se descarga para los candidatos y se clasifica por nombre de plaza.
- **Cabildo**: 32 convocatorias abiertas, 4 TIC, con enlace a su trámite.
- **BOP**: sumario diario en ISO-8859-1; 40 boletines y 251 anuncios de empleo.
  Sin enlace por anuncio ni texto completo: el plazo queda «sin dato».
- **Festivos**: 2026 y 2027 verificados en BOE/BOC. El cálculo descuenta fines
  de semana, festivos de Canarias y de Tenerife; base `calculado`. Si el año no
  está verificado, cae a `estimado`.
- **Verificador**: identificador (BOE/BOC/TFE), título y señales de riesgo.
- **Exportación**: CSV (`;` + BOM), JSON y calendario `.ics` con los plazos.
- **Refresco**: tarea `EmpleoITCanarias-Refresh` instalada, con dos disparadores:
  diario a las 08:00 y al iniciar sesión (+5 min). El de inicio de sesión se añadió
  el 2026-11-21 porque la tarea nunca había corrido sola: el equipo estaba apagado
  a las 08:00 y la recuperación de `StartWhenAvailable` no se disparó al arrancar.
  Lanzada desde el Programador de tareas el 2026-11-21 a las 21:48: resultado 0 y
  `logs/refresh.log` al día. El 2026-11-21 a las 22:53:10 la tarea volvió a correr
  sola (resultado 0, entrada `===` nueva en el log); la reingesta salió idéntica a
  la de las 21:48 (17 convocatorias, 3.669 publicaciones, sin altas ni bajas).

## Decisiones que no conviene deshacer sin pensarlo

- **Nada de portales que lo prohíben.** InfoJobs y LinkedIn no tienen API ni feed
  para esto; rastrearlos es contra sus condiciones y además se rompe solo. Para
  esos casos existe la vía manual, que es honesta y no depende de nadie.
- **El remoto no se disfraza de local.** Una oferta de Remotive o WWR va con
  `scope: 'remoto'` y su ámbito tal cual; no se presenta como empleo de Canarias.
  Del mismo modo, Cabildo Emplea va con `kind: 'privada'` y su empresa como
  organismo.
- **La modalidad solo se afirma si el anuncio la nombra** (`detectWorkMode`). Si
  no, `null` y la ficha no lo inventa.
- **La fecha relativa se calcula contra la ejecución** («hace 3 días»); no hay
  fecha absoluta en el portal privado y no se fabrica una.
- **Las ofertas a mano son datos del dueño, no generados**: `data/manual/offers.json`
  se versiona y no lo sobrescribe la ingesta.

- **Sin backend**. El corpus se sirve estático (1,8 MB, filas con `fields`) y se
  carga solo al abrir el verificador. Si se convierte en API se pierde el
  «abrir y ya».
- **Los niveles TIC existen por algo**: «posible» está oculto por defecto porque
  incluye cuerpos administrativos con informática en el temario.
- **El plazo del Cabildo y del BOP no se estima**: no hay texto del que sacarlo.
  Se enlaza a la sede/boletín y se dice.
- **`CLASSIFIER_VERSION`** invalida lo ya ingestado cuando cambia el criterio.
- **El corpus se sirve compacto** (filas + `fields`); si se vuelve a objetos,
  duplica el peso.

## Pendiente

- [ ] **Tecnoempleo** (`pr=272` = Santa Cruz de Tenerife): el 2026-11-23 estaba en
      mantenimiento (503). Reintentar y, si sigue con HTML, escribir su adaptador.
- [ ] Valorar un agregador con API de pago o clave (Adzuna, Jooble) si el volumen
      privado de Tenerife sigue siendo insuficiente: hoy 1 de 144.
- [ ] El filtro de ámbito por defecto es Tenerife: revisar si al dueño le sirve o
      prefiere Canarias+remoto por defecto.
- Ojo: `npm test` falla en Git Bash (`reading 'config'` al cargar las suites); desde
      PowerShell pasa 62/62. Es del entorno, no del código.
- [ ] Extraer texto del PDF del BOP para tener plazo de la administración local.
- [ ] Revisar recall de convocatorias con la plaza solo en anexo (el BOE estatal
      a veces no la nombra en el título).

## Cómo retomar

```bash
cd D:\Workspaces\David7ce-user\David7ce-code\web-app\empleo-it-canarias
npm test && npm run test:live
npm run refresh          # ingest 90 días + build
npm run preview
```

La app avisa sola si los datos tienen 3 días o más.
