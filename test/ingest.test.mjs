import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArchive, parseBulletin } from '../scripts/lib/boc.mjs';
import { parseCabildoPage, titleFromSlug } from '../scripts/lib/cabildo.mjs';
import { scopeFromBoe, parseBoeXml } from '../scripts/lib/boe.mjs';
import { classifyIT, classifyOffer, isJobOfferNotice, isResultNotice } from '../scripts/lib/classify.mjs';
import { extractDeadline, extractPlazaNames, extractPlazas, extractAccess } from '../scripts/lib/parse.mjs';
import { addBusinessDays, normalize, parseCount } from '../scripts/lib/text.mjs';
import { holidaySet } from '../scripts/lib/holidays.mjs';
import { archiveFixture, cabildoFixture } from './fixtures/fixtures.mjs';

const bocHtml = readFileSync(join(__dirname, 'fixtures', 'boc-233.html'), 'utf8');

describe('texto', () => {
  it('normaliza acentos y signos', () => {
    expect(normalize('Técnico/a de Información — ¡Urgente!')).toBe('tecnico a de informacion urgente');
  });

  it('entiende números escritos con letra', () => {
    expect(parseCount('siete')).toBe(7);
    expect(parseCount('veintitrés')).toBe(23);
    expect(parseCount('treinta y dos')).toBe(32);
    expect(parseCount('14')).toBe(14);
  });

  it('suma días hábiles sin contar fines de semana', () => {
    // viernes 13 -> 1 día hábil -> lunes 16
    expect(addBusinessDays('2026-11-13', 1)).toBe('2026-11-16');
    expect(addBusinessDays('2026-11-13', 5)).toBe('2026-11-20');
  });
});

describe('BOC', () => {
  it('lee el archivo anual y deduplica el mismo boletín', () => {
    const bulletin = parseArchive(archiveFixture, 2026);
    expect(bulletin).toHaveLength(3);
    expect(bulletin[2]).toMatchObject({ number: '233', date: '2026-11-19' });
  });

  it('extrae cada disposición con su CVE, organismo y sección', () => {
    const items = parseBulletin(bocHtml, { year: 2026, number: '233', date: '2026-11-19' });
    expect(items).toHaveLength(5);

    const first = items[0];
    expect(first.cve).toBe('BOC-A-2026-233-4030');
    expect(first.organism).toBe('Consejería de Presidencia, Administraciones Públicas, Justicia y Seguridad');
    expect(first.section).toBe('II. Autoridades y personal');
    expect(first.subsection).toBe('Oposiciones y concursos');
    expect(first.url).toBe('https://www.gobiernodecanarias.org/boc/2026/233/4030.html');
    expect(first.title).toContain('Cuerpo Superior de Sistemas y Tecnologías de la Información');

    const solicitud = items.find((item) => item.cve === 'BOC-A-2026-233-4032');
    expect(solicitud?.title).toContain('subvenciones');
  });
});

describe('Cabildo de Tenerife', () => {
  it('usa el texto del enlace más largo como título, con acentos', () => {
    const items = parseCabildoPage(cabildoFixture);
    expect(items).toHaveLength(2);
    expect(items[0].id).toBe('3247286');
    expect(items[0].title).toContain('Técnico/a de Grado Superior de Sistemas de Información');
    // Algunos trámites solo publican la etiqueta «Grupo E»: el título se
    // reconstruye del enlace y puede perder acentos. El enlace sigue siendo el
    // oficial, y la app lo advierte en la ficha.
    expect(items[1].title).toContain('Albanil');
    expect(items[1].url).toContain('tramites/3250254-');
  });

  it('reconstruye un título legible desde el slug si no hay texto', () => {
    expect(titleFromSlug('Convocatoria-publica-para-la-cobertura-de-una-plaza')).toBe(
      'Convocatoria publica para la cobertura de una plaza',
    );
  });
});

describe('BOE', () => {
  it('sitúa la Comunidad de Canarias y distingue la administración local canaria', () => {
    expect(scopeFromBoe('COMUNIDAD AUTÓNOMA DE CANARIAS', 'Resolución')).toMatchObject({ scope: 'canarias' });
    expect(scopeFromBoe('ADMINISTRACIÓN LOCAL', 'Resolución del Ayuntamiento de Teror (Las Palmas).').scope).toBe(
      'local-canarias',
    );
    expect(scopeFromBoe('ADMINISTRACIÓN LOCAL', 'Resolución del Ayuntamiento de Oviedo (Asturias).').scope).toBe('otra');
    expect(scopeFromBoe('MINISTERIO DE HACIENDA', 'Resolución').scope).toBe('estado');
  });

  it('lee el XML oficial y separa metadatos de texto', () => {
    const xml = `<?xml version="1.0"?><documento><metadatos>
      <departamento>Ministerio de Hacienda</departamento>
      <titulo>Resolución de pruebas</titulo>
      <fecha_publicacion>20261118</fecha_publicacion>
      <diario_numero>287</diario_numero>
    </metadatos><texto><p>Se convocan <b>dos</b> plazas.</p><p>Plazo de presentación de solicitudes: veinte días hábiles.</p></texto></documento>`;
    const parsed = parseBoeXml(xml);
    expect(parsed.departamento).toBe('Ministerio de Hacienda');
    expect(parsed.fechaPublicacion).toBe('2026-11-18');
    expect(parsed.texto).toContain('Se convocan dos plazas.');
  });
});

describe('clasificación TIC', () => {
  it('detecta un título TIC inequívoco', () => {
    const result = classifyIT('Resolución por la que se convoca plaza de Técnico/a de Sistemas de Información');
    expect(result.isIT).toBe(true);
    expect(result.level).toBe('probable');
    expect(result.families).toContain('sistemas');
  });

  it('no confunde un puesto administrativo con uno TIC', () => {
    expect(classifyIT('Resolución por la que se convoca plaza de Auxiliar Administrativo').isIT).toBe(false);
    expect(classifyIT('Convocatoria para cubrir una plaza de Profesor de Lengua Castellana').isIT).toBe(false);
    expect(classifyIT('Anuncio de licitación del contrato de limpieza').isIT).toBe(false);
  });

  it('no toma "sede electrónica" ni "protección de datos" por una plaza TIC', () => {
    const body =
      'Las solicitudes se presentarán por la sede electrónica. Los datos personales se tratarán conforme a la normativa. ' +
      'El plazo de presentación de solicitudes será de veinte días hábiles.';
    const result = classifyIT('Resolución por la que se convoca plaza de Enfermero/a', body);
    expect(result.isIT).toBe(false);
  });

  it('usa el nombre de la plaza del texto cuando el título es genérico', () => {
    const body =
      'Se convocan pruebas selectivas para cubrir plazas de Técnico/a de Grado Superior en Informática y de Auxiliar Administrativo. ' +
      'El plazo de presentación de solicitudes será de veinte días hábiles.';
    const result = classifyOffer('Resolución de 4 de noviembre de 2026, de la Consejería.', body);
    expect(result.isIT).toBe(true);
    expect(result.plazaNames.join(' ')).toContain('Informática');
  });

  it('reconoce la categoría TIC en una convocatoria sanitaria con decenas de categorías', () => {
    const title =
      'Servicio Canario de la Salud.- Resolución por la que se convocan pruebas selectivas para personal sanitario y de gestión y servicios';
    const others = 'plazas de Enfermera/o, plazas de Celador/a, plazas de Pinche, plazas de Matrona, plazas de Fisioterapeuta. ';
    for (const name of [
      'Técnica/o Especialista de Sistemas y Tecnología de la Información',
      'Técnica/o Titulada/o Medio en Informática',
      'Técnica/o Titulada/o Superior en Informática',
    ]) {
      const result = classifyOffer(title, `${others}Anexo I. Cocinera/o C1GES ${name} C1GES`);
      expect(result.isIT).toBe(true);
      expect(result.plazaNames).toContain(name);
    }
    expect(classifyOffer(title, others).isIT).toBe(false);
  });

  it('descarta indicios sueltos si las plazas nombradas no son TIC', () => {
    const body =
      'Se convocan plazas de Auxiliar Administrativo. El temario incluye seguridad informática y administración electrónica. ' +
      'Plazo de presentación de solicitudes: veinte días hábiles.';
    const result = classifyOffer('Resolución de la Consejería.', body);
    expect(result.isIT).toBe(false);
  });

  it('separa ofertas de resultados, correcciones y subvenciones', () => {
    expect(isJobOfferNotice('Resolución por la que se convoca proceso selectivo para ingreso en la Escala de Informática')).toBe(
      true,
    );
    expect(isJobOfferNotice('Corrección de errores de la Resolución de 3 de noviembre')).toBe(false);
    expect(isJobOfferNotice('Orden por la que se convocan subvenciones para salas de cine')).toBe(false);
    expect(isResultNotice('Resolución por la que se publica la relación definitiva de personas admitidas')).toBe(true);
    expect(isResultNotice('Resolución por la que se convoca proceso selectivo')).toBe(false);
  });
});

describe('extracción de datos de la convocatoria', () => {
  it('lee plazas y forma de acceso del título', () => {
    const title =
      'Convocatoria pública para la cobertura por funcionarios/as de carrera, de quince plazas de Técnico/a de Grado Superior de Sistemas de Información (Acceso Libre)';
    expect(extractPlazas(title)).toBe(15);
    expect(extractAccess(title)).toBe('libre');
    expect(extractAccess('... (Promoción Interna)')).toBe('promocion-interna');
  });

  it('extrae el nombre de la plaza aunque la frase sea larga', () => {
    const names = extractPlazaNames(
      'Se convocan dos plazas de Técnico/a de Sistemas de Información, adscritas a la Consejería de Hacienda.',
    );
    expect(names[0]).toContain('Técnico/a de Sistemas de Información');
  });

  it('usa la fecha final cuando el texto la cita', () => {
    const result = extractDeadline(
      'El plazo de presentación de solicitudes finaliza el 5 de diciembre de 2026.',
      '2026-11-18',
    );
    expect(result).toMatchObject({ date: '2026-12-05', basis: 'texto' });
  });

  it('calcula el plazo hábil descontando festivos', () => {
    const result = extractDeadline(
      'El plazo de presentación de solicitudes será de veinte días hábiles contados a partir del día siguiente al de la publicación.',
      '2026-11-18',
    );
    expect(result.basis).toBe('calculado');
    expect(result.days).toBe(20);
    expect(result.date).toBe(addBusinessDays('2026-11-19', 20, holidaySet(2026)));
  });

  it('rechaza una fecha anterior a la publicación (es de otra resolución)', () => {
    const result = extractDeadline(
      'Vista la Resolución de 4 de noviembre de 2026, el plazo finaliza el 21 de febrero de 2024.',
      '2026-11-18',
    );
    expect(result.date).not.toBe('2024-02-21');
    expect(result.basis).toBe('desconocido');
  });

  it('no inventa plazo cuando el texto no lo dice', () => {
    expect(extractDeadline('Resolución por la que se aprueban las bases.', '2026-11-18').basis).toBe('desconocido');
  });
});


