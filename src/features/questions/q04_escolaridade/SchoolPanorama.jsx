import { jumpTo } from './sharedInsights.js';
import { fmt, oneIn } from './schoolInsights.js';

// 100 bolinhas por grupo: as coloridas são a parcela daquele grupo (amarelas = eleitores,
// azuis = candidatos). A parcela de cada grupo aparece inteira, sem comparar uma com a outra.
function Dots({ value, kind, label }) {
  const filled = Math.round(value);
  return (
    <div className="sj-dots">
      <small>{label}</small>
      <div className="vj-waffle" role="img" aria-label={`${label}: ${fmt(value)} em cada 100`}>
        {Array.from({ length: 100 }, (_, i) => (
          <i key={i} className={i < filled ? kind : ''} />
        ))}
      </div>
    </div>
  );
}

const CARDS = [
  { key: 'superior', title: 'Superior completo' },
  { key: 'medio', title: 'Médio completo' },
  { key: 'baixa', title: 'Até fundamental incompleto' },
];

export default function SchoolPanorama({ ins }) {
  return (
    <section className="vj-panorama" aria-label="Três grupos de escolaridade">
      <div className="vj-pano-grid">
        {CARDS.map(({ key, title }) => {
          const g = ins[key];
          const more = g.razao >= 1;
          return (
            <article className="vj-pano-card" key={key}>
              <div className="vj-pano-card-top">
                <strong className="vj-office-pill">{title}</strong>
                {g.razao != null && (
                  <span className={'vj-trend-pill ' + (more ? 'is-up' : 'is-down')}>
                    {more ? '↑' : '↓'} {fmt(g.razao)}× a presença no eleitorado
                  </span>
                )}
              </div>
              <div className="vj-pano-rates">
                <div className="vj-rate-col is-old">
                  <small>eleitores</small>
                  <strong>{fmt(g.pct_eleitores)}%</strong>
                </div>
                <span className="vj-rate-arrow" aria-hidden="true">
                  →
                </span>
                <div className="vj-rate-col is-new">
                  <small>candidatos</small>
                  <strong>{fmt(g.pct_candidatos)}%</strong>
                </div>
              </div>
              <p className="vj-human-ratio">
                1 em cada <b>{oneIn(g.pct_eleitores) ?? '—'}</b> eleitores, 1 em cada{' '}
                <b>{oneIn(g.pct_candidatos) ?? '—'}</b> candidatos
              </p>
              <div className="vj-waffle-box">
                <Dots value={g.pct_eleitores} kind="is-full" label="Eleitores: a cada 100" />
                <Dots value={g.pct_candidatos} kind="is-extra" label="Candidatos: a cada 100" />
              </div>
              <a className="vj-card-link" href="#sj-retrato" onClick={jumpTo('sj-retrato')}>
                Ver o retrato completo →
              </a>
            </article>
          );
        })}
      </div>
    </section>
  );
}
