import { useEffect, useMemo, useState } from 'react';
import offersRaw from '../data/offers.json';
import sourcesRaw from '../data/sources.json';
import companiesRaw from '../data/companies.json';
import type { CorpusItem, Offer, OffersPayload, Scope, SourceId, SourcesPayload } from './lib/types';
import { downloadFile, exportFilename, toCsv, toIcs, toJson } from './lib/export';
import { decodeCorpus, type CorpusPayload } from './lib/corpus';
import {
  FAMILY_LABELS,
  LEVEL_LABELS,
  SCOPE_LABELS,
  SOURCE_LABELS,
  dataFreshness,
  daysLeft,
  formatDate,
  plural,
  urgencyOf,
} from './lib/format';
import { OfferCard } from './components/OfferCard';
import { OfferDetail } from './components/OfferDetail';
import { Verifier } from './components/Verifier';
import { SourcesView } from './components/SourcesView';
import { CompaniesView } from './components/CompaniesView';
import { ThemeToggle } from './components/ThemeToggle';
import { IconAlert, IconCalendar, IconExternal, IconList, IconSearch, IconShield, IconUsers } from './components/Icons';
import type { CompaniesPayload } from './lib/companies';

const payload = offersRaw as unknown as OffersPayload;
const sources = sourcesRaw as unknown as SourcesPayload;
const companies = companiesRaw as unknown as CompaniesPayload;

type View = 'ofertas' | 'empresas' | 'verificador' | 'fuentes';
type StatusFilter = 'vigentes' | 'todas' | 'pronto';
type LevelFilter = 'todas' | 'claras';
type ScopeFilter = 'tenerife' | 'canarias' | 'todas';

/**
 * Qué entra en cada ámbito. El defecto es «canarias»: con Tecnoempleo dentro,
 * solo Tenerife ya enseña cientos de ofertas, pero esconder el remoto dejaría
 * fuera puestos que se pueden desempeñar desde la isla. `tenerife` queda a un
 * clic para quien quiera solo lo presencial/local.
 */
const SCOPE_SETS: Record<ScopeFilter, Scope[] | null> = {
  tenerife: ['tenerife'],
  canarias: ['canarias', 'local-canarias', 'tenerife', 'remoto'],
  todas: null,
};

function inScope(value: Scope, filter: ScopeFilter) {
  const allowed = SCOPE_SETS[filter];
  return !allowed || allowed.includes(value);
}
type SortMode = 'recientes' | 'plazo' | 'plazas';

/** Tarjetas por tanda en la lista de ofertas. */
const LIST_PAGE = 40;

const ALL_SOURCES: SourceId[] = ['boe', 'boc', 'cabildo', 'bop', 'emplea', 'tecnoempleo', 'remotive', 'wwr', 'manual'];

export function App() {
  const [view, setView] = useState<View>('ofertas');
  const [query, setQuery] = useState('');
  const [sourceFilter, setSourceFilter] = useState<Set<SourceId>>(new Set(ALL_SOURCES));
  const [familyFilter, setFamilyFilter] = useState<Set<string>>(new Set());
  const [status, setStatus] = useState<StatusFilter>('vigentes');
  const [level, setLevel] = useState<LevelFilter>('claras');
  const [scope, setScope] = useState<ScopeFilter>('canarias');
  const [sort, setSort] = useState<SortMode>('plazo');
  const [titulacion, setTitulacion] = useState('');
  const [onlyFree, setOnlyFree] = useState(false);
  const [selected, setSelected] = useState<Offer | null>(null);

  const [corpus, setCorpus] = useState<CorpusItem[] | null>(null);
  const [corpusError, setCorpusError] = useState<string | null>(null);
  const [corpusLoading, setCorpusLoading] = useState(false);

  const today = useMemo(() => new Date(), []);
  const freshness = dataFreshness(payload.generatedAt);

  // Enlaces profundos: #/oferta/<id> abre la ficha directamente y permite
  // guardarla o compartirla. Al cerrar se limpia el hash sin recargar.
  useEffect(() => {
    const apply = () => {
      const match = window.location.hash.match(/^#\/oferta\/(.+)$/);
      if (!match) return;
      const id = decodeURIComponent(match[1]);
      const found = payload.offers.find((offer) => offer.id === id);
      if (found) setSelected(found);
    };
    apply();
    window.addEventListener('hashchange', apply);
    return () => window.removeEventListener('hashchange', apply);
  }, []);

  const openOffer = (offer: Offer) => {
    setSelected(offer);
    history.replaceState(null, '', `#/oferta/${encodeURIComponent(offer.id)}`);
  };

  const closeOffer = () => {
    setSelected(null);
    history.replaceState(null, '', `${window.location.pathname}${window.location.search}`);
  };

  /**
   * "Ver ofertas" desde el directorio de empresas: se limpian los filtros que
   * podrían esconder lo que la tarjeta acaba de contar (ámbito, estado, nivel,
   * fuente y familia) y se busca el nombre. Así el número y la lista coinciden.
   */
  const seeCompanyOffers = (companyName: string) => {
    setQuery(companyName);
    setSourceFilter(new Set(ALL_SOURCES));
    setFamilyFilter(new Set());
    setStatus('todas');
    setLevel('todas');
    setScope('todas');
    setView('ofertas');
  };

  const exportAs = (kind: 'csv' | 'json' | 'ics') => {
    if (!filtered.length) return;
    if (kind === 'csv') downloadFile(exportFilename('csv'), toCsv(filtered), 'text/csv');
    if (kind === 'json') downloadFile(exportFilename('json'), toJson(filtered, payload.generatedAt), 'application/json');
    if (kind === 'ics') downloadFile(exportFilename('ics'), toIcs(filtered), 'text/calendar');
  };

  const loadCorpus = () => {
    if (corpus || corpusLoading) return;
    setCorpusLoading(true);
    setCorpusError(null);
    fetch(`${import.meta.env.BASE_URL}data/corpus.json`)
      .then((response) => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return response.json();
      })
      .then((data: CorpusPayload) => setCorpus(decodeCorpus(data)))
      .catch((error: Error) => setCorpusError(error.message))
      .finally(() => setCorpusLoading(false));
  };

  useEffect(() => {
    if (view === 'verificador') loadCorpus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view]);

  // Conjunto base para las cifras: respeta fuente, ámbito y clasificación, que
  // son los filtros que cambian qué se considera "una convocatoria tuya".
  const baseSet = useMemo(
    () =>
      payload.offers.filter((offer) => {
        if (!sourceFilter.has(offer.source)) return false;
        if (scope !== 'todas' && !inScope(offer.scope, scope)) return false;
        if (level === 'claras' && offer.it.level === 'posible') return false;
        if (onlyFree && offer.access !== 'libre') return false;
        if (titulacion && !offer.titulacion.includes(titulacion)) return false;
        return true;
      }),
    [sourceFilter, scope, level, onlyFree, titulacion],
  );

  // Titulaciones realmente presentes, para no ofrecer una lista inventada.
  const titulaciones = useMemo(() => {
    const counts = new Map<string, number>();
    for (const offer of payload.offers) {
      for (const title of offer.titulacion) counts.set(title, (counts.get(title) ?? 0) + 1);
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1]);
  }, []);

  const families = useMemo(() => {
    const counts = new Map<string, number>();
    for (const offer of baseSet) {
      for (const family of offer.it.families) counts.set(family, (counts.get(family) ?? 0) + 1);
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1]);
  }, [baseSet]);

  const stats = useMemo(() => {
    const open = baseSet.filter((offer) => {
      const urgency = urgencyOf(offer, today);
      return urgency === 'abierta' || urgency === 'pronto' || urgency === 'urgente' || urgency === 'abierta-portal';
    });
    const soon = baseSet.filter((offer) => {
      const left = daysLeft(offer, today);
      return left != null && left >= 0 && left <= 7;
    });
    const plazas = baseSet.reduce((sum, offer) => sum + (offer.plazas ?? 0), 0);
    return { total: baseSet.length, open: open.length, soon: soon.length, plazas };
  }, [baseSet, today]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const result = baseSet.filter((offer) => {
      if (familyFilter.size && !offer.it.families.some((family) => familyFilter.has(family))) return false;

      const urgency = urgencyOf(offer, today);
      if (status === 'vigentes' && urgency === 'cerrada') return false;
      if (status === 'pronto') {
        const left = daysLeft(offer, today);
        if (left == null || left < 0 || left > 7) return false;
      }

      if (q) {
        const haystack = `${offer.title} ${offer.organism} ${offer.place ?? ''} ${offer.it.families.join(' ')} ${offer.it.reasons
          .map((reason) => reason.term)
          .join(' ')}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });

    return result.sort((a, b) => {
      if (sort === 'plazas') return (b.plazas ?? 0) - (a.plazas ?? 0);
      if (sort === 'recientes') {
        return String(b.publishedAt ?? b.firstSeenAt).localeCompare(String(a.publishedAt ?? a.firstSeenAt));
      }
      const leftA = daysLeft(a, today) ?? 999;
      const leftB = daysLeft(b, today) ?? 999;
      if (leftA !== leftB) return leftA - leftB;
      return String(b.publishedAt ?? b.firstSeenAt).localeCompare(String(a.publishedAt ?? a.firstSeenAt));
    });
  }, [baseSet, query, familyFilter, status, sort, today]);

  // La lista se pinta por tandas: 350 tarjetas de golpe eran ~10 000 nodos y
  // 100 000 px de página en móvil. Cada cambio de filtros vuelve a la primera.
  const [shown, setShown] = useState(LIST_PAGE);
  // En móvil los filtros secundarios se pliegan tras la búsqueda; en escritorio
  // el CSS los muestra siempre y el botón no se ve.
  const [filtersOpen, setFiltersOpen] = useState(false);
  useEffect(() => setShown(LIST_PAGE), [filtered]);

  const hiddenByScope = useMemo(() => {
    if (scope === 'todas') return 0;
    return payload.offers.filter(
      (offer) => !inScope(offer.scope, scope) && urgencyOf(offer, today) !== 'cerrada',
    ).length;
  }, [scope, today]);

  const hiddenByLevel = useMemo(() => {
    if (level === 'todas') return 0;
    return payload.offers.filter((offer) => {
      if (offer.it.level !== 'posible') return false;
      if (!sourceFilter.has(offer.source)) return false;
      if (scope !== 'todas' && !inScope(offer.scope, scope)) return false;
      if (urgencyOf(offer, today) === 'cerrada') return false;
      return true;
    }).length;
  }, [level, sourceFilter, scope, today]);

  const toggleSource = (id: SourceId) => {
    setSourceFilter((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next.size === 0 ? new Set(ALL_SOURCES) : next;
    });
  };

  const toggleFamily = (family: string) => {
    setFamilyFilter((current) => {
      const next = new Set(current);
      if (next.has(family)) next.delete(family);
      else next.add(family);
      return next;
    });
  };

  const resetFilters = () => {
    setQuery('');
    setSourceFilter(new Set(ALL_SOURCES));
    setFamilyFilter(new Set());
    setStatus('vigentes');
    setLevel('claras');
    setScope('canarias');
    setSort('plazo');
    setTitulacion('');
    setOnlyFree(false);
  };

  return (
    <div className="app">
      <header className="app-header">
        <div className="brand">
          <span className="brand-mark" aria-hidden>
            <svg viewBox="0 0 32 32" width="28" height="28">
              <rect width="32" height="32" rx="8" fill="currentColor" />
              <path
                d="M8 21.5 13 10l3 6.5L19 12l5 9.5"
                fill="none"
                stroke="#fff"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </span>
          <div>
            <h1>Empleo TIC Canarias</h1>
            <p>Convocatorias públicas del BOE, BOC, Cabildo y BOP · empleo privado TIC en Canarias y remoto</p>
          </div>
        </div>
        <div className="header-tools">
          <span className={`freshness ${freshness.stale ? 'stale' : ''}`} title={`Datos generados el ${formatDate(payload.generatedAt.slice(0, 10))}`}>
            <span className="dot" /> {freshness.label}
          </span>
          <ThemeToggle />
        </div>
      </header>

      <nav className="tabs" aria-label="Secciones">
        <button type="button" className={view === 'ofertas' ? 'active' : ''} onClick={() => setView('ofertas')}>
          <IconList width={16} height={16} /> Ofertas
          <span className="count">{payload.offers.length}</span>
        </button>
        <button type="button" className={view === 'empresas' ? 'active' : ''} onClick={() => setView('empresas')}>
          <IconUsers width={16} height={16} /> Empresas
          <span className="count">{companies.count}</span>
        </button>
        <button type="button" className={view === 'verificador' ? 'active' : ''} onClick={() => setView('verificador')}>
          <IconSearch width={16} height={16} /> Verificador
        </button>
        <button type="button" className={view === 'fuentes' ? 'active' : ''} onClick={() => setView('fuentes')}>
          <IconShield width={16} height={16} /> Fuentes
        </button>
      </nav>

      {freshness.stale && (
        <div className="banner">
          <IconAlert width={16} height={16} />
          Los datos tienen {plural(freshness.days, 'día', 'días')}. Ejecuta <code>npm run ingest</code> y vuelve a construir la app
          para ver las convocatorias de esta semana.
        </div>
      )}

      {view === 'ofertas' && (
        <main className="view">
          <section className="stats">
            <div className="stat">
              <span className="stat-value">{stats.total}</span>
              <span className="stat-label">ofertas TIC en el ámbito elegido</span>
            </div>
            <div className="stat">
              <span className="stat-value">{stats.open}</span>
              <span className="stat-label">con plazo abierto o portal activo</span>
            </div>
            <div className="stat stat-accent">
              <span className="stat-value">{stats.soon}</span>
              <span className="stat-label">cierran en 7 días o menos</span>
            </div>
            <div className="stat">
              <span className="stat-value">{stats.plazas}</span>
              <span className="stat-label">plazas cuando el boletín las cita</span>
            </div>
          </section>

          <section className="filters" aria-label="Filtros">
            <div className="search-field">
              <IconSearch width={17} height={17} />
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Buscar por plaza, organismo o término («sistemas», «ciber», «cabildo»…)"
                aria-label="Buscar convocatorias"
              />
            </div>

            <button
              type="button"
              className="btn btn-ghost filters-toggle"
              onClick={() => setFiltersOpen((open) => !open)}
              aria-expanded={filtersOpen}
              aria-controls="filters-more"
            >
              {filtersOpen ? 'Ocultar filtros' : 'Más filtros'}
            </button>

            <div id="filters-more" className={`filters-more ${filtersOpen ? 'open' : ''}`}>
            <div className="filter-row">
              <div className="chip-group" role="group" aria-label="Fuente">
                {ALL_SOURCES.map((id) => (
                  <button
                    key={id}
                    type="button"
                    className={`chip src-${id} ${sourceFilter.has(id) ? 'on' : ''}`}
                    onClick={() => toggleSource(id)}
                    aria-pressed={sourceFilter.has(id)}
                  >
                    {SOURCE_LABELS[id]}
                  </button>
                ))}
              </div>

              <label className="select-field">
                <span>Ámbito</span>
                <select value={scope} onChange={(event) => setScope(event.target.value as ScopeFilter)}>
                  <option value="tenerife">Solo Tenerife</option>
                  <option value="canarias">Canarias + Tenerife + remoto</option>
                  <option value="todas">Toda España (BOE) y remoto</option>
                </select>
              </label>

              <label className="select-field">
                <span>Estado</span>
                <select value={status} onChange={(event) => setStatus(event.target.value as StatusFilter)}>
                  <option value="vigentes">Vigentes</option>
                  <option value="pronto">Cierran esta semana</option>
                  <option value="todas">Todas</option>
                </select>
              </label>

              <label className="select-field">
                <span>Clasificación</span>
                <select value={level} onChange={(event) => setLevel(event.target.value as LevelFilter)}>
                  <option value="todas">Todas</option>
                  <option value="claras">Claras y probables (recomendado)</option>
                </select>
              </label>

              {titulaciones.length > 0 && (
                <label className="select-field">
                  <span>Mi titulación</span>
                  <select value={titulacion} onChange={(event) => setTitulacion(event.target.value)}>
                    <option value="">Cualquiera</option>
                    {titulaciones.map(([title, count]) => (
                      <option key={title} value={title}>
                        {title} ({count})
                      </option>
                    ))}
                  </select>
                </label>
              )}

              <button
                type="button"
                className={`chip ${onlyFree ? 'on' : ''}`}
                onClick={() => setOnlyFree((value) => !value)}
                aria-pressed={onlyFree}
                title="Oculta las convocatorias de promoción interna y libre designación"
              >
                Solo acceso libre
              </button>
            </div>

            {families.length > 1 && (
              <div className="filter-row families">
                <span className="filter-caption">Familia:</span>
                <div className="chip-group wrap">
                  {families.map(([family, count]) => (
                    <button
                      key={family}
                      type="button"
                      className={`chip ${familyFilter.has(family) ? 'on' : ''}`}
                      onClick={() => toggleFamily(family)}
                      aria-pressed={familyFilter.has(family)}
                    >
                      {FAMILY_LABELS[family] ?? family} <span className="chip-count">{count}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
            </div>
          </section>

          <div className="result-bar">
            <p>
              {plural(filtered.length, 'convocatoria', 'convocatorias')}
              {familyFilter.size > 0 && ` en ${familyFilter.size} familia${familyFilter.size === 1 ? '' : 's'}`}
              {query && ` para «${query}»`}
            </p>
            <div className="result-actions">
              {hiddenByScope > 0 && (
                <button type="button" className="link-btn" onClick={() => setScope(scope === 'tenerife' ? 'canarias' : 'todas')}>
                  Ver también {plural(hiddenByScope, 'oferta', 'ofertas')} fuera de {scope === 'tenerife' ? 'Tenerife' : 'Canarias'}
                </button>
              )}
              {hiddenByLevel > 0 && (
                <button type="button" className="link-btn" onClick={() => setLevel('todas')}>
                  {plural(hiddenByLevel, 'posible oculta', 'posibles ocultas')}
                </button>
              )}
              <div className="export-group" role="group" aria-label="Exportar resultados">
                <button type="button" className="btn btn-ghost" onClick={() => exportAs('csv')} disabled={!filtered.length}>
                  CSV
                </button>
                <button type="button" className="btn btn-ghost" onClick={() => exportAs('json')} disabled={!filtered.length}>
                  JSON
                </button>
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => exportAs('ics')}
                  disabled={!filtered.some((offer) => offer.deadline)}
                  title="Calendario con el día de cierre de las convocatorias visibles"
                >
                  Calendario .ics
                </button>
              </div>
              <select value={sort} onChange={(event) => setSort(event.target.value as SortMode)} aria-label="Ordenar por">
                <option value="plazo">Ordenar: por plazo</option>
                <option value="recientes">Ordenar: más recientes</option>
                <option value="plazas">Ordenar: más plazas</option>
              </select>
              <button type="button" className="link-btn" onClick={resetFilters}>
                Quitar filtros
              </button>
            </div>
          </div>

          <div className="offer-list">
            {filtered.slice(0, shown).map((offer) => (
              <OfferCard key={offer.id} offer={offer} onOpen={openOffer} today={today} />
            ))}
            {filtered.length > shown && (
              <div className="list-more">
                <button type="button" className="btn btn-ghost" onClick={() => setShown((n) => n + LIST_PAGE)}>
                  Mostrar {Math.min(LIST_PAGE, filtered.length - shown)} más · quedan {filtered.length - shown}
                </button>
              </div>
            )}
            {filtered.length === 0 && (
              <div className="empty">
                <IconCalendar width={28} height={28} />
                <h3>Ninguna convocatoria con estos filtros</h3>
                <p>
                  Prueba a ampliar la ventana de ingesta (<code>npm run ingest -- --days 45</code>), a quitar el filtro de estado o
                  a buscar solo por familia.
                </p>
                <button type="button" className="btn btn-primary" onClick={resetFilters}>
                  Quitar filtros
                </button>
              </div>
            )}
          </div>

          <section className="explain">
            <h2>Cómo leer cada tarjeta</h2>
            <div className="explain-grid">
              <div>
                <IconShield width={20} height={20} />
                <h3>Publicación oficial</h3>
                <p>
                  Cada convocatoria lleva el identificador del boletín (BOE-A-…, BOC-A-…) y enlace al documento. Eso es lo que la
                  app puede afirmar.
                </p>
              </div>
              <div>
                <IconUsers width={20} height={20} />
                <h3>Plazas y acceso</h3>
                <p>
                  Se extraen del título o del texto publicado. Si el boletín no lo dice, la tarjeta muestra «no consta» en vez de
                  rellenarlo.
                </p>
              </div>
              <div>
                <IconCalendar width={20} height={20} />
                <h3>Plazo</h3>
                <p>
                  La fecha literal manda. Cuando solo se publican «20 días hábiles», se calcula y se marca como estimado: no
                  descuenta festivos.
                </p>
              </div>
              <div>
                <IconSearch width={20} height={20} />
                <h3>Por qué es TIC</h3>
                <p>
                  Las etiquetas de familia y los términos entre comillas son la prueba usada. Si no te convencen, abre el documento
                  y juzga tú.
                </p>
              </div>
            </div>
          </section>

          <p className="legal">
            Herramienta personal de consulta, sin relación con las administraciones citadas. Verifica siempre en{' '}
            <a href="https://www.boe.es" target="_blank" rel="noreferrer noopener">
              boe.es <IconExternal width={12} height={12} />
            </a>{' '}
            y en{' '}
            <a href="https://www.gobiernodecanarias.org/boc/" target="_blank" rel="noreferrer noopener">
              el BOC <IconExternal width={12} height={12} />
            </a>
            .
          </p>
        </main>
      )}

      {view === 'empresas' && (
        <CompaniesView payload={companies} offers={payload.offers} onSeeOffers={seeCompanyOffers} />
      )}

      {view === 'verificador' && (
        <main className="view">
          <Verifier
            corpus={corpus}
            loading={corpusLoading}
            error={corpusError}
            offers={payload.offers}
            sources={sources}
            onRetry={() => {
              setCorpus(null);
              setCorpusError(null);
              loadCorpus();
            }}
          />
        </main>
      )}

      {view === 'fuentes' && (
        <main className="view">
          <SourcesView sources={sources} />
        </main>
      )}

      <footer className="app-footer">
        <span>
          Datos de {formatDate(payload.window.from)} a {formatDate(payload.window.to)} · {SCOPE_LABELS.canarias} y Estado
        </span>
        <span className="footer-levels">
          {(['confirmado', 'probable', 'posible'] as const).map((value) => (
            <span key={value} className={`level-chip level-${value}`}>
              {LEVEL_LABELS[value]}
            </span>
          ))}
        </span>
      </footer>

      {selected && <OfferDetail offer={selected} onClose={closeOffer} today={today} />}
    </div>
  );
}
