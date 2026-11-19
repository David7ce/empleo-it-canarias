# Journal — empleo-it-canarias

Append-only, lo más nuevo primero.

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
