import { useState } from 'react';
import { trajectoryPortraits } from './trajectoryPortrait.js';
import './trajectory-person-card.css';

const count = new Intl.NumberFormat('pt-BR');

export default function TrajectoryPersonCard({ name, ballotName, summary, selected }) {
  const [failed, setFailed] = useState([]);
  const photo = trajectoryPortraits(summary.history, selected).find(
    ({ url }) => !failed.includes(url),
  );
  const initials = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0])
    .join('');

  return (
    <aside className="q10-person-summary" aria-label="Ficha eleitoral da pessoa">
      <div className="q10-person-folio">Ficha eleitoral</div>
      <div className="q10-person-content">
        <figure className="q10-person-portrait">
          <div className="q10-person-photo-frame">
            {photo ? (
              <img
                key={photo.url}
                src={photo.url}
                alt={`Fotografia oficial de ${name}`}
                onError={() => setFailed((urls) => [...urls, photo.url])}
              />
            ) : (
              <span aria-hidden="true">{initials || '—'}</span>
            )}
          </div>
          <figcaption aria-live="polite">
            {photo
              ? `${photo.reference ? 'Retrato de referência' : 'Fotografia eleitoral'} · ${photo.year ?? 'ano não informado'}`
              : 'Fotografia oficial indisponível'}
          </figcaption>
        </figure>
        <h4>{name}</h4>
        {ballotName && <p className="q10-person-ballot">Nome de urna: {ballotName}</p>}
        <dl className="q10-person-indicators">
          {[
            ['Primeiro registro observado', summary.first],
            ['Último registro observado', summary.last],
            ['Eleições observadas', count.format(summary.years.length)],
            ['Vitórias registradas', count.format(summary.wins)],
            ['Cargos distintos', count.format(summary.offices.length)],
            ['Partidos registrados', count.format(summary.parties.length)],
          ].map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value ?? '—'}</dd>
            </div>
          ))}
        </dl>
        <dl className="q10-person-history">
          <div>
            <dt>Cargos disputados</dt>
            <dd>{summary.offices.join(', ') || '—'}</dd>
          </div>
          <div>
            <dt>Siglas partidárias registradas</dt>
            <dd>{summary.parties.join(', ') || '—'}</dd>
          </div>
        </dl>
      </div>
    </aside>
  );
}
