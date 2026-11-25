# Handoff - empleo-it-canarias

Actualizado: 2026-11-23.

## Estado

App funcionando de punta a punta, con **nueve fuentes** (cuatro de empleo público,
dos portales privados de Tenerife, dos de empleo remoto y las ofertas a mano) y
**cuatro pestañas** (Ofertas, Empresas, Verificador, Fuentes).
`npx vitest run` (74 pruebas), `npm run build` y `node scripts/ingest.mjs` pasan.

Datos publicados: ventana **25 ago - 23 nov 2026** (90 días), **4.200
publicaciones** en el corpus de verificación y **353 ofertas TIC** (5 BOE, 4 BOC, 4
Cabildo, 4 BOP, 1 Cabildo Emplea, **309 Tecnoempleo**, 5 Remotive, 21 WWR). El
corpus retiene **180 días**.

**El ámbito por defecto es «Canarias + Tenerife + remoto»**, no «solo Tenerife»:
con Tecnoempleo dentro ya hay cientos de ofertas de la isla, y esconder el remoto
dejaría fuera puestos que se pueden desempeñar desde aquí. «Solo Tenerife» sigue a
un clic.

## Directorio de empresas (2026-11-25)

- **Cuarta pestaña, Empresas:** 29 empresas tecnológicas de Canarias con isla, web,
  página de empleo y redes. Salen de `tech-companies-canarias` (CC0 1.0), que vive
  como clon en `D:\Workspaces\Git-clones\tech-companies-canarias` (no se edita ni
  se commitea allí).
- **`node scripts/sync-companies.mjs [clon]`** lee `src/companies.ts` —el fichero de
  datos, no el README generado—, quita los `utm_*` y escribe `data/companies.json`
  versionado, así que la app compila sin el clon. Comprueba el número y falla en vez
  de escribir una lista a medias.
- **Cruce con las ofertas:** cuenta las que citan la empresa como organismo, con el
  nombre normalizado (acentos, signos y `S.L.`/`Ltd.`/`Inc.` fuera) y por palabras
  completas. Hoy **0 de 29** tienen ofertas indexadas: la tarjeta lo dice y el botón
  «N ofertas en la app» aparecerá solo cuando alguna publique en un portal leído.
- **Verificado:** pestaña, 29 tarjetas, 10 en Gran Canaria, búsqueda por nombre,
  enlaces de empleo y redes correctos, 74 pruebas en verde y build de producción.
  La cifra de la lista (`29`) y su origen se muestran en el pie de la vista.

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
- **Tecnoempleo** (`scripts/lib/tecnoempleo.mjs`) es la fuente que resuelve el
  hueco: 309 ofertas TIC de la provincia de Santa Cruz de Tenerife, muchas
  remotas. El 23/11 por la mañana el portal estaba en mantenimiento (503); por la
  tarde volvió y se pudo adaptar. La tarjeta ya trae empresa, fecha, modalidad,
  extracto y etiquetas, así que **no se piden las 309 fichas**: once páginas de
  listado y nada más.
- **Filtro de ámbito** (`SCOPE_SETS` en `src/App.tsx`): por defecto Canarias +
  Tenerife + remoto; «Solo Tenerife» y «toda España (BOE)» siguen disponibles.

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

- [ ] Valorar un agregador con API de clave (Adzuna, Jooble) para ampliar el
      privado fuera de Tenerife.
- [ ] Las fichas de Tecnoempleo no se descargan: el plazo y los requisitos están
      en el anuncio. Si se quiere enriquecer, pedir solo las de una familia.
- Ojo: `npm test` falla en Git Bash (`reading 'config'` al cargar las suites); desde
      PowerShell pasa 65/65. Es del entorno, no del código.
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
