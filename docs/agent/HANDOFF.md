# Handoff - empleo-it-canarias

Actualizado: 2026-11-22.

## Estado

App funcionando de punta a punta, con cuatro fuentes. `npm test` (49 pruebas),
`npm run test:live` (4/4 fuentes) y `npm run build` pasan. Interfaz revisada en
Chromium: lista, filtros, ficha con enlace propio, verificador, fuentes, claro y
oscuro.

Datos publicados: ventana **24 ago - 21 nov 2026** (90 días), **3.669
publicaciones** en el corpus de verificación y **17 convocatorias TIC** (5 BOE,
4 BOC, 4 Cabildo, 4 BOP). El corpus retiene **180 días**.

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

- [ ] Comprobar que la ejecución de las 22:53 del 2026-11-21 (resultado 0, entrada
      nueva en el log) salió del disparador de inicio de sesión y no de una
      ejecución manual; si se confirma, borrar esta línea.
- Ojo: `npm test` falla en Git Bash (`reading 'config'` al cargar las suites); desde
      PowerShell pasa 49/49. Es del entorno, no del código.
- [ ] Extraer texto del PDF del BOP para tener plazo de la administración local.
- [ ] Valorar `cabildoemplea.es` (ofertas privadas de Tenerife); su `wp-json`
      respondió 404 y hay que ver qué stack usa.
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
