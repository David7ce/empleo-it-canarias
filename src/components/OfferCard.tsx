import type { Offer } from '../lib/types';
import {
  ACCESS_LABELS,
  FAMILY_LABELS,
  LEVEL_LABELS,
  SOURCE_LABELS,
  WORK_MODE_LABELS,
  accessLabel,
  daysLeft,
  formatDate,
  plural,
  relativeDay,
  urgencyOf,
  URGENCY_LABELS,
} from '../lib/format';
import { IconCalendar, IconClock, IconExternal, IconUsers } from './Icons';

interface Props {
  offer: Offer;
  onOpen: (offer: Offer) => void;
  today: Date;
}

export function OfferCard({ offer, onOpen, today }: Props) {
  const urgency = urgencyOf(offer, today);
  const left = daysLeft(offer, today);
  const families = offer.it.families.slice(0, 3);
  const evidence = offer.it.reasons.filter((r) => r.where !== 'texto').slice(0, 3);
  const dateLabel = offer.publishedAt ? `Publicada ${relativeDay(offer.publishedAt, today)}` : `Detectada ${relativeDay(offer.firstSeenAt, today)}`;

  return (
    <article className={`offer-card src-${offer.source}`} data-level={offer.it.level}>
      <div className="offer-top">
        <span className={`source-pill src-${offer.source}`}>{SOURCE_LABELS[offer.source]}</span>
        {offer.kind === 'privada' && <span className="tag tag-kind">Privado</span>}
        {offer.workMode && (
          <span className={`tag tag-mode mode-${offer.workMode}`}>{WORK_MODE_LABELS[offer.workMode]}</span>
        )}
        <span className={`level-chip level-${offer.it.level}`} title={LEVEL_LABELS[offer.it.level]}>
          {LEVEL_LABELS[offer.it.level]}
        </span>
        <span className={`deadline-chip urgency-${urgency}`} title={URGENCY_LABELS[urgency]}>
          <IconClock width={14} height={14} />
          {left != null && left >= 0
            ? left === 0
              ? 'cierra hoy'
              : `quedan ${plural(left, 'día', 'días')}`
            : left != null
              ? 'plazo cerrado'
              : offer.openByPortal
                ? 'abierta · consultar plazo'
                : offer.workMode === 'remoto'
                  ? 'plazo en el anuncio'
                  : 'sin plazo publicado'}
        </span>
      </div>

      <h3 className="offer-title">
        <button type="button" onClick={() => onOpen(offer)}>
          {offer.title}
        </button>
      </h3>

      <p className="offer-organism">{offer.organism}</p>

      <div className="offer-meta">
        <span>
          <IconCalendar width={14} height={14} /> {dateLabel}
        </span>
        <span>{offer.bulletin}</span>
        {offer.plazas != null && (
          <span>
            <IconUsers width={14} height={14} /> {plural(offer.plazas, 'plaza', 'plazas')}
          </span>
        )}
        {accessLabel(offer.access) && <span>{accessLabel(offer.access)}</span>}
        {offer.grupo && <span>Grupo {offer.grupo}</span>}
      </div>

      <div className="offer-tags">
        {families.map((family) => (
          <span key={family} className="tag tag-family">
            {FAMILY_LABELS[family] ?? family}
          </span>
        ))}
        {evidence.map((reason) => (
          <span key={`${reason.family}-${reason.term}`} className="tag tag-term" title={`Indicio en ${reason.where}`}>
            «{reason.term}»
          </span>
        ))}
      </div>

      {offer.deadline && offer.deadlineBasis !== 'texto' && (
        <p className="offer-note">
          {offer.deadlineBasis === 'calculado' ? 'Plazo calculado' : 'Plazo estimado'}: {formatDate(offer.deadline)} ({offer.deadlineDays}{' '}
          días hábiles desde la publicación
          {offer.deadlineBasis === 'calculado' ? ', descontando fines de semana y festivos de Canarias y Tenerife' : ', solo fines de semana'}).
        </p>
      )}

      <div className="offer-actions">
        <a className="btn btn-ghost" href={offer.url} target="_blank" rel="noreferrer noopener">
          {offer.kind === 'privada' ? 'Ver oferta original' : 'Documento oficial'} <IconExternal width={15} height={15} />
        </a>
        {offer.pdfUrl && (
          <a className="btn btn-ghost" href={offer.pdfUrl} target="_blank" rel="noreferrer noopener">
            PDF
          </a>
        )}
        <button type="button" className="btn btn-primary" onClick={() => onOpen(offer)}>
          Ver detalle
        </button>
      </div>
    </article>
  );
}

export function AccessChip({ access }: { access: Offer['access'] }) {
  if (!access) return null;
  return <span className="tag">{ACCESS_LABELS[access] ?? access}</span>;
}
