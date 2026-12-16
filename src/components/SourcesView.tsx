import type { SourcesPayload } from '../lib/types';
import { formatDate, formatDateTime, plural } from '../lib/format';
import { IconAlert, IconCheck, IconExternal, IconInfo, IconShield } from './Icons';

interface Props {
  sources: SourcesPayload;
}

export function SourcesView({ sources }: Props) {
  const report = sources.report;
  return (
    <section className="view sources">
      <header className="section-head">
        <div>
          <h2>Fuentes</h2>
          <p>
            Qué se descarga, cómo se lee y qué queda fuera. Cada convocatoria enlaza a su publicación original: la app nunca
            sustituye al boletín.
          </p>
        </div>
      </header>

      <div className="source-grid">
        {sources.sources.map((source) => {
          const stats = report.sources[source.id];
          return (
            <article key={source.id} className={`source-card src-${source.id}`}>
              <div className="source-card-head">
                <span className={`source-pill src-${source.id}`}>{source.label}</span>
                {stats?.ok === false ? (
                  <span className="status status-bad">
                    <IconAlert width={14} height={14} /> con avisos
                  </span>
                ) : (
                  <span className="status status-ok">
                    <IconCheck width={14} height={14} /> leída
                  </span>
                )}
              </div>
              <h3>{source.longLabel}</h3>
              <p>{source.what}</p>
              <dl className="source-details">
                <div>
                  <dt>Cobertura</dt>
                  <dd>{source.scope}</dd>
                </div>
                <div>
                  <dt>Método</dt>
                  <dd>{source.method}</dd>
                </div>
                <div>
                  <dt>Dirección</dt>
                  <dd>
                    <a href={source.url} target="_blank" rel="noreferrer noopener">
                      {source.url.replace(/^https?:\/\//, '')} <IconExternal width={12} height={12} />
                    </a>
                  </dd>
                </div>
                {stats && (
                  <div>
                    <dt>Última lectura</dt>
                    <dd>
                      {plural(stats.offers ?? 0, 'convocatoria TIC', 'convocatorias TIC')} · {stats.items ?? 0} publicaciones leídas
                      {stats.bulletins != null && ` · ${stats.bulletins} boletines`}
                      {stats.ms != null && ` · ${(stats.ms / 1000).toFixed(1)} s`}
                      {stats.textFetched != null && ` · ${stats.textFetched} textos`}
                    </dd>
                  </div>
                )}
              </dl>
              <p className="source-caveat">
                <IconInfo width={15} height={15} /> {source.caveat}
              </p>
            </article>
          );
        })}
      </div>

      <section className="manual-sources">
        <h3>Consulta manual (no indexada)</h3>
        <p className="muted">
          Estas fuentes completan la verificación, pero no se pueden leer de forma estable sin navegador, sesión o PDFs sueltos.
          Por eso la app solo te lleva a ellas y no mezcla sus datos con los indexados.
        </p>
        <ul className="manual-list">
          {sources.manualSources.map((source) => (
            <li key={source.url}>
              <a href={source.url} target="_blank" rel="noreferrer noopener">
                {source.label} <IconExternal width={13} height={13} />
              </a>
              <p>{source.what}</p>
              <p className="why">{source.whyNotIndexed}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className="howto">
        <div className="howto-head">
          <IconShield width={20} height={20} />
          <div>
            <h3>Cómo se mantiene al día</h3>
            <p>
              Los datos se generan con una orden y quedan dentro de la app: no hay servidor ni base de datos. Así una convocatoria
              no cambia sola bajo tus pies.
            </p>
          </div>
        </div>
        <pre>
          <code>{`npm run ingest     # descarga BOE, BOC, Cabildo y BOP (últimos ${report.window.days} días)
npm run build      # genera dist/ con los datos dentro
npm run preview    # ábrela en el navegador
# En la web publicada, GitHub Actions lo repite cada día`}</code>
        </pre>
        <dl className="report-grid">
          <div>
            <dt>Última ingesta</dt>
            <dd>{formatDateTime(report.generatedAt)}</dd>
          </div>
          <div>
            <dt>Ventana</dt>
            <dd>
              {formatDate(report.window.from)} — {formatDate(report.window.to)} ({report.window.days} días)
            </dd>
          </div>
          <div>
            <dt>Errores</dt>
            <dd>{report.errors.length === 0 ? 'ninguno' : report.errors.join(' · ')}</dd>
          </div>
        </dl>
        {report.errors.length > 0 && (
          <p className="error-box">
            <IconAlert width={15} height={15} /> Algunas fuentes devolvieron errores en la última ingesta. Los datos que ves son
            los que se pudieron leer.
          </p>
        )}
      </section>

      <p className="legal">
        Esta aplicación es una herramienta personal de consulta. No es un servicio oficial ni sustituye a la publicación en el
        BOE, el BOC o la sede electrónica del Cabildo. Antes de presentar una solicitud, lee las bases en el documento oficial
        enlazado en cada convocatoria.
      </p>
    </section>
  );
}
