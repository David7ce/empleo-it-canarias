import { useMemo, useState } from 'react';
import type { Offer } from '../lib/types';
import type { CompaniesPayload } from '../lib/companies';
import { countOffersByCompany, islandsOf } from '../lib/companies';
import { plural } from '../lib/format';
import { IconExternal, IconSearch, IconUsers } from './Icons';

interface Props {
  payload: CompaniesPayload;
  offers: Offer[];
  onSeeOffers: (companyName: string) => void;
}

/**
 * Directorio de empresas TIC de Canarias. La lista viene de
 * `tech-companies-canarias` (CC0) y aquí se cruza con las ofertas: si una empresa
 * publica en un portal que ya se lee, el número aparece y lleva a sus ofertas.
 */
export function CompaniesView({ payload, offers, onSeeOffers }: Props) {
  const [query, setQuery] = useState('');
  const [island, setIsland] = useState('todas');

  const counts = useMemo(() => countOffersByCompany(offers, payload.companies), [offers, payload.companies]);
  const islands = useMemo(() => islandsOf(payload.companies), [payload.companies]);

  const shown = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return payload.companies.filter((company) => {
      if (island !== 'todas' && !company.hiringFrom.includes(island)) return false;
      if (!needle) return true;
      return `${company.name} ${company.hiringFrom.join(' ')}`.toLowerCase().includes(needle);
    });
  }, [payload.companies, query, island]);

  const withOffers = payload.companies.filter((company) => (counts.get(company.name) ?? 0) > 0).length;

  return (
    <main className="view companies">
      <section className="stats">
        <div className="stat">
          <span className="stat-value">{payload.count}</span>
          <span className="stat-label">empresas TIC en la lista</span>
        </div>
        <div className="stat">
          <span className="stat-value">{shown.length}</span>
          <span className="stat-label">tras filtrar</span>
        </div>
        <div className="stat stat-accent">
          <span className="stat-value">{withOffers}</span>
          <span className="stat-label">con ofertas ahora mismo</span>
        </div>
      </section>

      <section className="filters" aria-label="Filtros de empresas">
        <div className="search-field">
          <IconSearch width={17} height={17} />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Buscar empresa o isla («sngular», «tenerife»…)"
            aria-label="Buscar empresas"
          />
        </div>
        <div className="chip-group" role="group" aria-label="Isla">
          <button
            type="button"
            className={`chip ${island === 'todas' ? 'on' : ''}`}
            onClick={() => setIsland('todas')}
            aria-pressed={island === 'todas'}
          >
            Todas
          </button>
          {islands.map((name) => (
            <button
              key={name}
              type="button"
              className={`chip ${island === name ? 'on' : ''}`}
              onClick={() => setIsland(name)}
              aria-pressed={island === name}
            >
              {name}
            </button>
          ))}
        </div>
      </section>

      {withOffers === 0 && (
        <p className="company-note">
          Hoy ninguna de estas empresas tiene ofertas indexadas en la app. El directorio sirve igual: cada tarjeta enlaza a su
          página de empleo y a sus redes.
        </p>
      )}

      {shown.length === 0 ? (
        <p className="empty-state">
          <IconUsers width={18} height={18} /> Ninguna empresa coincide con «{query}».
        </p>
      ) : (
        <div className="company-grid">
          {shown.map((company) => {
            const count = counts.get(company.name) ?? 0;
            const [primary, ...rest] = company.socials;
            return (
              <article key={company.name} className="company-card">
                <header>
                  <h3>
                    <a href={company.website} target="_blank" rel="noreferrer noopener">
                      {company.name} <IconExternal width={13} height={13} />
                    </a>
                  </h3>
                  <div className="company-islands">
                    {company.hiringFrom.map((name) => (
                      <span key={name} className="company-island">
                        {name}
                      </span>
                    ))}
                  </div>
                </header>

                <div className="company-actions">
                  <a className="company-link primary" href={company.jobPage} target="_blank" rel="noreferrer noopener">
                    Empleos <IconExternal width={13} height={13} />
                  </a>
                  {count > 0 ? (
                    <button type="button" className="company-link count-link" onClick={() => onSeeOffers(company.name)}>
                      {plural(count, 'oferta en la app', 'ofertas en la app')}
                    </button>
                  ) : (
                    <span className="company-link muted">sin ofertas indexadas</span>
                  )}
                </div>

                {company.socials.length > 0 && (
                  <p className="company-socials">
                    {[primary, ...rest].map((social) => (
                      <a key={social.url} href={social.url} target="_blank" rel="noreferrer noopener" title={social.type}>
                        {social.type}
                      </a>
                    ))}
                  </p>
                )}
              </article>
            );
          })}
        </div>
      )}

      <p className="legal">
        Lista de <a href={payload.source.repo} target="_blank" rel="noreferrer noopener">tech-companies-canarias</a> ({payload.source.license},
        {payload.source.commit ? ` commit ${payload.source.commit}` : ' sin commit'}), sincronizada con{' '}
        <code>node scripts/sync-companies.mjs</code>. Que una empresa no esté en la lista no significa que no contrate: significa
        que no la ha añadido nadie.
      </p>
    </main>
  );
}
