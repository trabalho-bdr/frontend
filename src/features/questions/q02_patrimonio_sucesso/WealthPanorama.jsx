import { displayMoney as money } from '../../../catalog/logic.js';
import { fmt, oneIn, rate, jumpTo } from './wealthInsights.js';

// 100 bolinhas: as douradas são as candidaturas eleitas a cada 100.
function Waffle({ value, label }) {
  const full = Math.floor(value);
  const partial = Math.round((value - full) * 100);
  return (
    <div
      className="vj-waffle"
      role="img"
      aria-label={`${label}: ${fmt(value)} em cada 100 se elegem`}
    >
      {Array.from({ length: 100 }, (_, i) => {
        const state = i < full ? 'is-full' : i === full && partial >= 20 ? 'is-part' : '';
        return (
          <i
            key={i}
            className={state}
            style={state === 'is-part' ? { '--part': partial + '%' } : undefined}
          />
        );
      })}
    </div>
  );
}

export default function WealthPanorama({ ins }) {
  const middle = ins.middle || ins.positives[Math.floor(ins.positives.length / 2)];
  const base = rate(ins.poorest);
  const cards = [
    { key: 'poorest', title: 'Mais pobres', row: ins.poorest },
    { key: 'middle', title: 'Meio da escala', row: middle },
    { key: 'richest', title: 'Mais ricos', row: ins.richest },
  ];
  return (
    <section className="vj-panorama" aria-label="Resumo em três pontos da escala de patrimônio">
      <div className="vj-pano-grid">
        {cards.map(({ key, title, row }) => {
          const value = rate(row);
          const times = base ? value / base : null;
          const ratio = oneIn(row);
          return (
            <article className="vj-pano-card" key={key}>
              <div className="vj-pano-card-top">
                <strong className="vj-office-pill">{title}</strong>
                {key === 'poorest' ? (
                  <span className="vj-trend-pill is-down">ponto de partida</span>
                ) : times != null ? (
                  <span className="vj-trend-pill is-up">↑ {fmt(times)}× o mais pobre</span>
                ) : null}
              </div>
              <div className="vj-pano-rates">
                <div className="vj-rate-col is-old">
                  <small>patrimônio mediano</small>
                  <strong className="wj-money">{money(Math.round(row.mediana)).replace(/,00$/, '')}</strong>
                </div>
                <span className="vj-rate-arrow" aria-hidden="true">
                  →
                </span>
                <div className="vj-rate-col is-new">
                  <small>se elegem</small>
                  <strong>{fmt(value)}%</strong>
                </div>
              </div>
              <p className="vj-human-ratio">
                {ratio ? (
                  <>
                    Cerca de <b>1 em cada {ratio}</b> candidaturas
                  </>
                ) : (
                  'Sem eleitos neste grupo'
                )}
              </p>
              <div className="vj-waffle-box">
                <Waffle value={value} label={title} />
                <small>De cada 100 candidaturas, as amarelas se elegeram</small>
              </div>
              <a className="vj-card-link" href="#wj-decis" onClick={jumpTo('wj-decis')}>
                Ver no gráfico →
              </a>
            </article>
          );
        })}
      </div>
    </section>
  );
}
