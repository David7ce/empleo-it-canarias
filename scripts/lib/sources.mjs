import { BOE_SOURCE } from './boe.mjs';
import { BOC_SOURCE } from './boc.mjs';
import { CABILDO_SOURCE } from './cabildo.mjs';
import { BOP_SOURCE } from './bop.mjs';
import { EMPLEA_SOURCE } from './emplea.mjs';
import { REMOTIVE_SOURCE } from './remotive.mjs';
import { WWR_SOURCE } from './wwr.mjs';
import { TECNOEMPLEO_SOURCE } from './tecnoempleo.mjs';
import { MANUAL_SOURCE } from './manual.mjs';

export const SOURCES = [
  BOE_SOURCE,
  BOC_SOURCE,
  CABILDO_SOURCE,
  BOP_SOURCE,
  EMPLEA_SOURCE,
  TECNOEMPLEO_SOURCE,
  REMOTIVE_SOURCE,
  WWR_SOURCE,
  MANUAL_SOURCE,
];

/**
 * Fuentes que la app NO indexa, pero enlaza a propósito: son las que completan
 * una verificación (bases, plazos, bolsas de empleo y ofertas privadas) y
 * ninguna de ellas publica hoy un listado estable que se pueda leer sin
 * navegador, sesión o captcha. Se muestran como "consulta manual" y nunca
 * como si sus datos estuvieran dentro de la app.
 */
export const MANUAL_SOURCES = [
  {
    label: 'Gobierno de Canarias · Función Pública',
    url: 'https://www.gobiernodecanarias.org/administracionespublicas/funcionpublica/acceso/convocatorias-en-curso/',
    what: 'Índice de convocatorias en curso de la Administración General canaria y de sus organismos.',
    whyNotIndexed: 'El listado real vive en subpáginas y PDFs variables; lo que se publica de forma estable está en el BOC, que sí se indexa.',
  },
  {
    label: 'Gobierno de Canarias · Ofertas de Empleo Público',
    url: 'https://www.gobiernodecanarias.org/administracionespublicas/funcionpublica/acceso/ofertas-empleo-publico/',
    what: 'Oferta de Empleo Público aprobada cada año: el marco de plazas, no las convocatorias concretas.',
    whyNotIndexed: 'Cambia una vez al año y las plazas se convocan después; la convocatoria es la que se indexa vía BOC.',
  },
  {
    label: 'Servicio Canario de la Salud (SCS) · listas de empleo',
    url: 'https://www3.gobiernodecanarias.org/sanidad/scs/contenidoGenerico.jsp?idDocument=b66c1847-b3d7-11eb-9269-832e239ed123&idCarpeta=61e907e3-d473-11e9-9a19-e5198e027117',
    what: 'Listas de empleo y supletorias por categoría, incluidas las de informática y sistemas, de cada gerencia sanitaria.',
    whyNotIndexed: 'Cada lista se publica como PDFs en la página de su categoría, sin fecha de fin de plazo; las oposiciones salen en el BOC, que sí se indexa.',
  },
  {
    label: 'Servicio Canario de Empleo (SCE)',
    url: 'https://www.gobiernodecanarias.org/empleo/sce/',
    what: 'Ofertas de empleo privado y programas de intermediación laboral en Canarias.',
    whyNotIndexed: 'Buena parte del servicio exige demanda de empleo registrada; la app no accede a cuentas personales.',
  },
  {
    label: 'Sede electrónica del Cabildo de Tenerife',
    url: 'https://sede.tenerife.es/es/tramites?idTipoServicio=RRHH_LD',
    what: 'Trámites de convocatorias y bases de cada plaza del Cabildo: la única fuente válida para presentarse.',
    whyNotIndexed: 'La sede es una aplicación Angular sin HTML de detalle; se enlaza cada convocatoria a su trámite.',
  },
  {
    label: 'Punto de Acceso General · empleo público',
    url: 'https://administracion.gob.es/empleopublico/resultados-empleo',
    what: 'Buscador del Estado que reúne convocatorias de todas las administraciones.',
    whyNotIndexed: 'Buscador con sesión y formulario; el BOE ya cubre la publicación oficial de esas plazas.',
  },
];

export function sourceById(id) {
  return SOURCES.find((s) => s.id === id) ?? null;
}
