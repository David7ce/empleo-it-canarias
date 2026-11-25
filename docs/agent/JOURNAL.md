# Journal - empleo-it-canarias

Append-only, lo más nuevo primero.

## 2026-11-25 - Directorio de empresas TIC (cuarta pestaña)

- El dueño quiere integrar `tech-companies-canarias` (clon en `Git-clones`, CC0) en
  la app. Se añade la pestaña **Empresas**: 29 empresas con isla, web, página de
  empleo y redes, búsqueda y filtro por isla.
- La lista entra por **`scripts/sync-companies.mjs`**, que parsea
  `src/companies.ts` (Node no puede importar el TS por sus `const enum`) y escribe
  `data/companies.json` con origen, commit y licencia. Limpia los `utm_*`. En el
  origen hay una entrada con la llave a 4 espacios en vez de 2: se ancla al campo
  `name`, no a la sangría, y hay test de regresión.
- El cruce con las ofertas usa el organism normalizado (`src/lib/companies.ts`):
  `SYSTEM 73, S.L.` encuentra a `System73 Ltd.`, `Lean` no casa con `Clean`.
  Resultado de hoy: **0 de 29** empresas con ofertas indexadas; se dice en la vista
  en vez de disimularlo. El botón de ofertas aparece solo cuando hay.
- 9 pruebas nuevas (74 en total); build en verde; revisado en el navegador con
  Playwright (pestaña, filtros, búsqueda y enlaces).

## 2026-11-23 (tarde) - Tecnoempleo: 309 ofertas TIC de Tenerife

- Por la mañana el portal estaba en mantenimiento (503); por la tarde volvió con
  315 ofertas para `pr=272`. Se adaptó `scripts/lib/tecnoempleo.mjs`: listado
  paginado `?pagina=N` (11 páginas, 30 por página), y **no se piden las 309
  fichas** porque la tarjeta ya trae título, empresa, fecha, modalidad, extracto y
  etiquetas.
- La oferta pasa de 44 a **353 TIC**: Tecnoempleo aporta 309 y es la fuente que
  de verdad cubre el sector en la isla.
- **Fallo de la ingesta parcial, corregido**: `--sources manual` borraba las
  ofertas de los tablones porque `keepPrevious` las descartaba como «cerradas» sin
  haberlas consultado. Ahora una fuente que no se ejecuta no pierde nada
  (`keepPrevious(offer, today, refreshed)`). Probado: ingesta completa 353 y
  después parcial 353.
- **Ámbito por defecto**: pasa a «Canarias + Tenerife + remoto». Con Tecnoempleo
  dentro, solo Tenerife ya enseña cientos de ofertas, pero ocultar el remoto
  dejaba fuera puestos que se pueden hacer desde la isla. «Solo Tenerife» sigue a
  un clic.
- 65 pruebas (3 nuevas de Tecnoempleo con fixture real), build verde, interfaz
  revisada en navegador.

## 2026-11-23 — empleo privado de Tenerife, remoto y ofertas a mano

- Pedido del dueño: cualquier empleo, público o privado, presencial o remoto,
  desde Canarias, primero solo Tenerife, sector TIC.
- **Cabildo Emplea** (`emplea.mjs`): el portal de FIFEDE/Cabildo de Tenerife es
  Symfony server-rendered con paginación real `?pag=N` (`?page=N` se ignora y
  repite la primera). 144 ofertas en 12 páginas; ficha con empresa, lugar y fecha
  relativa. **Solo 1 de 144 es TIC**: el tablón es hostelería, comercio, transporte
  y banca. Se indexa igual, con su límite escrito.
- **Remotive** y **We Work Remotely**: 5 y 21 ofertas TIC remotas. Dos fallos
  propios corregidos al mirar los datos: Remotive devuelve **etiquetas**
  («Software Development»), no slugs, así que el mapa por slug no encontraba nada;
  y el filtro de ámbito rechazaba `"LATAM, Europe, USA, Canada"` por nombrar USA,
  cuando sí incluye Europa.
- **Ofertas a mano** (`add-offer.mjs` + `data/manual/offers.json`): la vía para
  InfoJobs, LinkedIn, un PDF o un correo, sin rastrear portales que lo prohíben.
- **Tecnoempleo** (del CSV del dueño, `pr=272` = Santa Cruz de Tenerife) devuelve
  503 con página de mantenimiento: no se puede adaptar hoy, queda documentado.
- **Filtro de ámbito**: Tenerife por defecto, Canarias añade archipiélago y remoto,
  y toda España añade el BOE. Badges de «Privado» y «Remoto» en cada tarjeta.
- **Clasificador**: `Técnico/a de sistemas` no se reconocía porque el catálogo usa
  «tecnico de sistemas» y el título trae el sufijo `/a`; se quita antes de
  normalizar. `CLASSIFIER_VERSION` a 7.
- 62 pruebas (13 nuevas con fixtures reales), `npm run test:live` 7/7, build verde.

## 2026-11-21 — disparador al iniciar sesión

- La tarea diaria no había corrido nunca sola desde su instalación el 19: el
  equipo estaba apagado a las 08:00 y `StartWhenAvailable` no la recuperó al
  arrancar. Lanzada desde el Programador de tareas funciona (resultado 0).
- `install-task.ps1` registra ahora también un disparador `AtLogOn` del usuario
  actual con 5 min de retraso (`-LogonDelayMinutes`, `-NoLogon`). Reinstalada:
  `Daily 08:00` + `Logon WINSYS\d7 PT5M`, sin administrador. `MultipleInstances
  IgnoreNew` evita solapes.
- El script se guarda en UTF-8 **con BOM**: sin él, Windows PowerShell 5.1 lo leía
  como ANSI y los mensajes salían con tildes rotas.
- Datos: refresco del 2026-11-21 (17 convocatorias TIC, 3.669 publicaciones).

## 2026-11-19 — segunda tanda

- Cuarta fuente: **BOP de Santa Cruz de Tenerife**. Su `sumario.php` da el
  sumario completo en HTML (ISO-8859-1, sin cabecera de charset) y solo enlace
  al PDF; se indexa el título, se enlaza al sumario y al PDF, y el plazo queda
  sin dato. 40 boletines y 251 anuncios de empleo en 90 días.
- **Plazos con festivos**: 2026 y 2027 verificados en BOE-A-2025-21667,
  BOE-A-2026-21254, Decreto 61/2025 y Decreto 115/2026. Nueva base `calculado`;
  si falta el año, degrada a `estimado`. Ojo: el 6/12/2026 no es festivo en
  Canarias (se trasladó al 30/5).
- **Cobertura**: ventana por defecto 90 días y corpus con retención de 180 días.
  Se compactó a filas + `fields`: 2,57 MB → 1,78 MB.
- **UI**: enlaces profundos `#/oferta/<id>` (con «Copiar enlace»), filtro por
  titulación, «solo acceso libre», exportación CSV/JSON y calendario `.ics`.
- **Mantenimiento**: `npm run test:live` (4/4 fuentes) y tarea diaria opcional
  con `scripts/install-task.ps1` (no instalada desde el agente).
- Recall del BOC comprobado contra la caché: de 279 documentos con texto, solo
  uno con plaza TIC queda fuera (una bolsa de enfermería con una plaza de
  informática, que no pasa el filtro de oferta).

## 2026-11-19 — creación

- Ubicación decidida: `D:\Workspaces\David7ce-user\David7ce-code\web-app\empleo-it-canarias`,
  junto a las demás aplicaciones web del workspace. «Dentro de David7ce» se
  interpretó como el árbol del usuario `David7ce-user`; el cabildo se fijó en
  Tenerife por la ubicación declarada en el README del sitio personal.
- Investigación de fuentes antes de escribir código: API del BOE (funciona sin
  clave), estructura del BOC (archivo anual + sumarios parseables) y portal del
  Cabildo (listado Liferay + sede Angular sin detalle).
- Primera ingesta real: 849 disposiciones del BOE, 443 del BOC y 32 del Cabildo.
- Tres iteraciones sobre el clasificador a la vista de los falsos positivos:
  «sede electrónica» y «datos» colándose por el cuerpo, y resultados
  (nombramientos, correcciones, subvenciones) entrando como ofertas. Se separó
  `isJobOfferNotice`/`isResultNotice`, se limitó el cuerpo a términos
  inequívocos y se empezó a clasificar el **nombre de la plaza** extraído del
  texto.
- Se descartaron dos ideas: leer la sede del Cabildo (SPA sin HTML de detalle
  tras probar `/api/` y `/rest/`) y parsear el BOP (PDFs sin listado estable).
  Ambas quedan como consulta manual en la pestaña Fuentes.
- Revisión visual con Playwright: lista, ficha, verificador (anuncio
  sospechoso, coincidencia por título y por identificador) y fuentes.
