import { useMemo, useState } from 'react';
import type { CorpusItem, Offer, SourcesPayload } from '../lib/types';
import { SOURCE_LABELS, formatDate } from '../lib/format';
import { verifyOfferText, type Match, type Signal, type VerifyResult } from '../lib/verify';
import { IconAlert, IconCheck, IconExternal, IconInfo, IconSearch, IconShield } from './Icons';

interface Props {
  corpus: CorpusItem[] | null;
  loading: boolean;
  error: string | null;
  offers: Offer[];
  sources: SourcesPayload;
  onRetry: () => void;
}

const SEVERITY_ICON = {
  info: IconInfo,
  warn: IconAlert,
  danger: IconAlert,
} as const;

const SAMPLE_SOSPECHOSO = `OFERTA DE EMPLEO — TÉCNICO INFORMÁTICO (3 plazas)
Se necesitan 3 técnicos informáticos para incorporación inmediata en la administración insular.
Requisitos: ciclo superior de informática o experiencia demostrable.
Enviar CV a cabildo.empleo@gmail.com o por WhatsApp al 600 000 000.
Plazo urgente: solo hoy. Inscripción 50 € en concepto de gastos de gestión por transferencia.`;

export function Verifier({ corpus, loading, error, offers, sources, onRetry }: Props) {
  const [text, setText] = useState('');
  const [result, setResult] = useState<VerifyResult | null>(null);

  const samples = useMemo(() => {
    const list: { label: string; text: string }[] = [{ label: 'Anuncio sospechoso', text: SAMPLE_SOSPECHOSO }];
    const cabildo = offers.find((offer) => offer.source === 'cabildo');
    const boc = offers.find((offer) => offer.source === 'boc');
    const boe = offers.find((offer) => offer.source === 'boe');
    if (cabildo) list.push({ label: 'Convocatoria real del Cabildo', text: `${cabildo.title}\n\n${cabildo.url}` });
    if (boc) list.push({ label: 'Convocatoria real del BOC', text: `${boc.title}\n\n${boc.url}\n\n${boc.officialId}` });
    if (boe) list.push({ label: 'Convocatoria real del BOE', text: `${boe.title}\n\n${boe.url}\n\n${boe.officialId}` });
    return list;
  }, [offers]);

  const run = (value: string) => {
    const trimmed = value.trim();
    setText(value);
    if (!trimmed || !corpus) {
      setResult(null);
      return;
    }
    setResult(verifyOfferText(trimmed, corpus, offers));
  };

  const windowLabel = `${formatDate(sources.report.window.from)} — ${formatDate(sources.report.window.to)}`;

  return (
    <section className="view verifier">
      <header className="section-head">
        <div>
          <h2>Verificador de anuncios</h2>
          <p>
            Pega un anuncio de empleo, un enlace o un identificador. La app lo compara con las convocatorias descargadas de los
            boletines oficiales y señala lo que no cuadra.
          </p>
        </div>
      </header>

      <div className="verifier-grid">
        <div className="verifier-input">
          <label htmlFor="pasted-offer">Anuncio o enlace que quieres comprobar</label>
          <textarea
            id="pasted-offer"
            rows={10}
            value={text}
            onChange={(event) => setText(event.target.value)}
            placeholder="Ejemplo: «Se convocan 3 plazas de Técnico/a de Sistemas… bases publicadas en el BOC…» o https://www.boe.es/diario_boe/txt.php?id=BOE-A-2026-…"
            spellCheck={false}
          />
          <div className="verifier-actions">
            <button type="button" className="btn btn-primary" onClick={() => run(text)} disabled={loading || !corpus}>
              <IconSearch width={16} height={16} /> Comprobar
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => {
                setText('');
                setResult(null);
              }}
            >
              Limpiar
            </button>
            {loading && <span className="muted small">Cargando el corpus de verificación…</span>}
            {error && (
              <button type="button" className="btn btn-ghost" onClick={onRetry}>
                Reintentar carga
              </button>
            )}
          </div>
          <p className="verifier-samples">
            <span>Probar con:</span>{' '}
            {samples.map((sample) => (
              <button key={sample.label} type="button" className="chip" onClick={() => run(sample.text)}>
                {sample.label}
              </button>
            ))}
          </p>
          {error && <p className="error-box">No se ha podido cargar el corpus: {error}. Sirve la app desde un servidor (npm run preview), no abriendo el HTML directamente.</p>}
        </div>

        <div className="verifier-result" aria-live="polite">
          {!result && (
            <div className="result-empty">
              <IconShield width={34} height={34} />
              <h3>Qué comprueba</h3>
              <ul>
                <li>Si el identificador (BOE-A-…, BOC-A-…) existe en el boletín indexado.</li>
                <li>Si el texto se parece al título de una convocatoria publicada.</li>
                <li>Señales de alarma: correo personal, pagos, urgencia, enlaces acortados.</li>
              </ul>
              <p className="muted small">
                Corpus: {sources.report.window.days} días ({windowLabel}) · {corpus ? `${corpus.length} publicaciones` : 'cargando…'} de{' '}
                {sources.sources.map((source) => source.label).join(', ')}.
              </p>
            </div>
          )}

          {result && (
            <>
              <div className={`verdict verdict-${result.verdict}`}>
                <span className="verdict-icon">
                  {result.verdict === 'identificador' || result.verdict === 'coincidencia-fuerte' ? (
                    <IconCheck width={22} height={22} />
                  ) : result.verdict === 'sin-constancia' ? (
                    <IconAlert width={22} height={22} />
                  ) : (
                    <IconInfo width={22} height={22} />
                  )}
                </span>
                <div>
                  <h3>{result.headline}</h3>
                  <p>{result.explanation}</p>
                </div>
              </div>

              {result.matches.length > 0 && (
                <div className="result-block">
                  <h4>Coincidencias en los boletines</h4>
                  <ul className="match-list">
                    {result.matches.map((match) => (
                      <MatchRow key={match.item.id} match={match} />
                    ))}
                  </ul>
                </div>
              )}

              {result.signals.length > 0 && (
                <div className="result-block">
                  <h4>Señales del anuncio</h4>
                  <ul className="signal-list">
                    {result.signals.map((signal: Signal) => {
                      const Icon = SEVERITY_ICON[signal.severity];
                      return (
                        <li key={signal.id} className={`signal signal-${signal.severity}`}>
                          <Icon width={17} height={17} />
                          <div>
                            <strong>{signal.label}</strong>
                            <p>{signal.detail}</p>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}

              <p className="disclaimer">
                La app solo puede confirmar lo que ha indexado: convocatorias de empleo publicadas en {sources.sources.map((s) => s.label).join(', ')} entre{' '}
                {windowLabel}. No cubre ofertas privadas, bolsas de empleo internas ni convocatorias anteriores a esa ventana. La
                ausencia de coincidencia no demuestra que un anuncio sea falso.
              </p>
            </>
          )}
        </div>
      </div>
    </section>
  );
}

function MatchRow({ match }: { match: Match }) {
  const percent = Math.round(Math.min(1, match.score) * 100);
  return (
    <li className="match">
      <div className="match-head">
        <span className={`source-pill src-${match.item.source}`}>{SOURCE_LABELS[match.item.source]}</span>
        <span className="match-score" title="Parecido entre el anuncio pegado y el título oficial">
          {percent}% de coincidencia
        </span>
        {match.isOffer && <span className="tag tag-family">En tu lista TIC</span>}
      </div>
      <p className="match-title">{match.item.title}</p>
      <p className="match-meta">
        {match.item.organism} · {match.item.publishedAt ? formatDate(match.item.publishedAt) : `detectada ${formatDate(match.item.firstSeenAt)}`} ·{' '}
        <code>{match.item.officialId}</code>
      </p>
      {match.shared.length > 0 && (
        <p className="match-shared">Términos en común: {match.shared.slice(0, 8).join(', ')}</p>
      )}
      <a className="btn btn-ghost" href={match.item.url} target="_blank" rel="noreferrer noopener">
        Abrir publicación <IconExternal width={14} height={14} />
      </a>
    </li>
  );
}
