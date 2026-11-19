import { useEffect, useRef, useState } from 'react';
import type { Offer } from '../lib/types';
import {
  FAMILY_LABELS,
  LEVEL_HELP,
  LEVEL_LABELS,
  SOURCE_LABELS,
  accessLabel,
  daysLeft,
  formatDate,
  plural,
  urgencyOf,
  URGENCY_LABELS,
} from '../lib/format';
import { IconCheck, IconClose, IconCopy, IconExternal, IconShield } from './Icons';

interface Props {
  offer: Offer;
  onClose: () => void;
  today: Date;
}

const WHERE_LABELS: Record<string, string> = {
  titulo: 'en el título',
  plaza: 'en el nombre de la plaza',
  texto: 'en el texto',
};

export function OfferDetail({ offer, onClose, today }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [copied, setCopied] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);
  const left = daysLeft(offer, today);
  const urgency = urgencyOf(offer, today);

  useEffect(() => {
    const el = dialog.current;
    if (!el) return;
    if (!el.open) el.showModal();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  const copyId = async () => {
    try {
      await navigator.clipboard.writeText(offer.officialId);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const copyLink = async () => {
    const url = `${window.location.origin}${window.location.pathname}#/oferta/${encodeURIComponent(offer.id)}`;
    try {
      await navigator.clipboard.writeText(url);
      setLinkCopied(true);
      setTimeout(() => setLinkCopied(false), 1800);
    } catch {
      setLinkCopied(false);
    }
  };

  return (
    <dialog ref={dialog} className="detail" onClose={onClose} onClick={(event) => event.target === dialog.current && onClose()}>
      <div className="detail-inner">
        <header className="detail-head">
          <div className="detail-head-main">
            <div className="detail-badges">
              <span className={`source-pill src-${offer.source}`}>{SOURCE_LABELS[offer.source]}</span>
              <span className={`level-chip level-${offer.it.level}`}>{LEVEL_LABELS[offer.it.level]}</span>
              <span className={`deadline-chip urgency-${urgency}`}>{URGENCY_LABELS[urgency]}</span>
            </div>
            <h2>{offer.title}</h2>
            <p className="detail-organism">{offer.organism}</p>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Cerrar detalle">
            <IconClose />
          </button>
        </header>

        <div className="detail-scroll">
          <section className="detail-section">
            <h3>Publicación oficial</h3>
            <dl className="data-grid">
              <div>
                <dt>Identificador</dt>
                <dd>
                  <code>{offer.officialId}</code>
                  <button type="button" className="mini-btn" onClick={copyId} title="Copiar identificador">
                    {copied ? <IconCheck width={14} height={14} /> : <IconCopy width={14} height={14} />}
                    {copied ? 'copiado' : 'copiar'}
                  </button>
                </dd>
              </div>
              <div>
                <dt>Boletín</dt>
                <dd>{offer.bulletin}</dd>
              </div>
              <div>
                <dt>{offer.publishedAt ? 'Fecha de publicación' : 'Detectada por primera vez'}</dt>
                <dd>{formatDate(offer.publishedAt ?? offer.firstSeenAt)}</dd>
              </div>
              <div>
                <dt>Sección</dt>
                <dd>{offer.section}</dd>
              </div>
              <div>
                <dt>Ámbito</dt>
                <dd>{offer.place ?? 'Canarias'}</dd>
              </div>
              <div>
                <dt>Plazas</dt>
                <dd>{offer.plazas != null ? plural(offer.plazas, 'plaza', 'plazas') : 'No consta en el texto indexado'}</dd>
              </div>
              <div>
                <dt>Acceso</dt>
                <dd>{accessLabel(offer.access) ?? 'No consta'}</dd>
              </div>
              <div>
                <dt>Grupo</dt>
                <dd>{offer.grupo ?? 'No consta'}</dd>
              </div>
            </dl>
            <div className="detail-links">
              <a className="btn btn-primary" href={offer.url} target="_blank" rel="noreferrer noopener">
                Abrir documento oficial <IconExternal width={15} height={15} />
              </a>
              {offer.pdfUrl && (
                <a className="btn btn-ghost" href={offer.pdfUrl} target="_blank" rel="noreferrer noopener">
                  Descargar PDF
                </a>
              )}
              <button type="button" className="btn btn-ghost" onClick={copyLink} title="Enlace directo a esta ficha">
                {linkCopied ? <IconCheck width={15} height={15} /> : <IconCopy width={15} height={15} />}
                {linkCopied ? 'Enlace copiado' : 'Copiar enlace'}
              </button>
            </div>
          </section>

          <section className="detail-section">
            <h3>Plazo de presentación</h3>
            {offer.deadline ? (
              <div className="deadline-box">
                <p className="deadline-date">
                  <strong>{formatDate(offer.deadline)}</strong>
                  {left != null && left >= 0 && <span> · queda{left === 1 ? '' : 'n'} {plural(left, 'día', 'días')}</span>}
                  {left != null && left < 0 && <span> · plazo cerrado</span>}
                </p>
                <p className="deadline-basis">
                  {offer.deadlineBasis === 'texto'
                    ? 'Fecha final citada literalmente en la convocatoria.'
                    : offer.deadlineBasis === 'calculado'
                      ? `Calculado como ${offer.deadlineDays} días hábiles desde el día siguiente a la publicación, descontando fines de semana y festivos de Canarias y Tenerife (festivos locales del municipio no incluidos).`
                      : `Calculado como ${offer.deadlineDays} días hábiles desde el día siguiente a la publicación, descontando solo fines de semana: el año no está verificado en el calendario de festivos.`}
                </p>
                {offer.deadlineQuote && <blockquote>{offer.deadlineQuote}</blockquote>}
              </div>
            ) : offer.openByPortal ? (
              <p className="muted">
                El portal del Cabildo la lista como convocatoria abierta, pero no publica la fecha de inicio ni el plazo. El plazo
                válido está en el trámite de la sede electrónica enlazado arriba.
              </p>
            ) : (
              <p className="muted">
                No consta un plazo en el texto indexado. Abre el documento oficial: la app no inventa una fecha cuando no la
                encuentra.
              </p>
            )}
          </section>

          <section className="detail-section">
            <h3>Por qué la app la considera del sector TIC</h3>
            <p className="muted small">{LEVEL_HELP[offer.it.level]}</p>
            <div className="tag-row">
              {offer.it.families.map((family) => (
                <span key={family} className="tag tag-family">
                  {FAMILY_LABELS[family] ?? family}
                </span>
              ))}
            </div>
            <ul className="evidence-list">
              {offer.it.reasons.map((reason) => (
                <li key={`${reason.family}-${reason.term}-${reason.where}`}>
                  <code>{reason.term}</code> <span>{WHERE_LABELS[reason.where]}</span>
                </li>
              ))}
            </ul>
            {offer.it.plazaNames.length > 0 && (
              <>
                <h4>Plazas identificadas en el texto</h4>
                <ul className="plain-list">
                  {offer.it.plazaNames.map((name) => (
                    <li key={name}>{name}</li>
                  ))}
                </ul>
              </>
            )}
            {offer.titulacion.length > 0 && (
              <>
                <h4>Titulación mencionada</h4>
                <ul className="plain-list">
                  {offer.titulacion.map((title) => (
                    <li key={title}>{title}</li>
                  ))}
                </ul>
              </>
            )}
          </section>

          <section className="detail-section">
            <h3>Extracto del texto oficial</h3>
            {offer.hasFullText ? (
              <p className="excerpt">{offer.excerpt}</p>
            ) : (
              <p className="muted">
                {offer.source === 'cabildo'
                  ? 'La sede del Cabildo no publica el texto de la convocatoria en HTML. El título oficial y el enlace al trámite son lo que la app puede verificar; las bases están en la sede.'
                  : 'No se ha descargado el texto completo de esta disposición. El título es el publicado literalmente en el boletín.'}
              </p>
            )}
          </section>

          <section className="detail-section verification">
            <IconShield width={20} height={20} />
            <div>
              <h3>Cómo se ha verificado</h3>
              <p>
                Este registro se ha leído directamente de {SOURCE_LABELS[offer.source]} ({offer.bulletin}) y su identificador
                oficial es <code>{offer.officialId}</code>. Los datos de plazo, plazas y titulación son extractos del texto
                publicado o cálculos marcados como tales; las bases vinculantes son siempre el documento oficial.
              </p>
            </div>
          </section>
        </div>
      </div>
    </dialog>
  );
}
