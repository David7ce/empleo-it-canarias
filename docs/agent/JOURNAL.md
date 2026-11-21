# Journal — empleo-it-canarias

Append-only, lo más nuevo primero.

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
