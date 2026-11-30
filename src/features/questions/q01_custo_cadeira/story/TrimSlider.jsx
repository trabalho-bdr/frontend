import { useState } from 'react';
import { amount, int, money, pct, share, trimLimit, trimMean } from './costStory.js';

export default function TrimSlider({ row, top, factor, concentration }) {
  const [removed, setRemoved] = useState(0);
  if (!row.eleitos_com_valor)
    return <p className="cs-note">Nenhum eleito tem despesa conhecida neste recorte.</p>;
  const limit = trimLimit(row, top);
  const average = trimMean(row, top, removed);
  const y = (value) => 110 - 95 * (value / (top[0] || 1));
  const display = (value) => money(amount(value, factor));
  return (
    <div className="cs-trim">
      <dl className="cs-stats" aria-live="polite">
        <div>
          <dt>Média original</dt>
          <dd>{display(row.media_eleitos)}</dd>
        </div>
        <div>
          <dt>Média após a retirada</dt>
          <dd>{display(average)}</dd>
        </div>
        <div>
          <dt>Mediana original</dt>
          <dd>{display(row.mediana)}</dd>
        </div>
      </dl>
      {!!top.length && factor !== null && (
        <svg
          viewBox={`0 0 ${top.length * 18 + 8} 116`}
          role="img"
          aria-label="Maiores despesas conhecidas dos eleitos. Barras atenuadas indicam as exclusões da simulação."
        >
          {top.map((value, index) => (
            <rect
              key={index}
              className={`cs-trim-bar ${index < removed ? 'is-out' : ''}`}
              x={4 + index * 18}
              y={y(value)}
              width="13"
              height={Math.max(1, 110 - y(value))}
              rx="2"
            />
          ))}
          <line className="cs-trim-mean" x1="0" x2="100%" y1={y(average)} y2={y(average)} />
          {row.mediana != null && (
            <line
              className="cs-trim-med"
              x1="0"
              x2="100%"
              y1={y(row.mediana)}
              y2={y(row.mediana)}
            />
          )}
        </svg>
      )}
      {limit > 0 && factor !== null && (
        <label className="cs-range">
          Retirar as maiores despesas <b>{int(removed)}</b>
          <input
            type="range"
            min="0"
            max={limit}
            value={removed}
            onChange={(event) => setRemoved(Number(event.target.value))}
          />
        </label>
      )}
      <p className="cs-note" aria-live="polite">
        {int(row.eleitos_com_valor - removed)} de {int(row.eleitos_com_valor)} eleitos com despesa
        conhecida no cálculo. {int(removed)} excluídos temporariamente. A simulação afeta apenas a
        média desta cena.
      </p>
      {concentration?.total > 0 && (
        <p className="cs-note">
          Entre {int(concentration.candidaturas)} candidaturas com despesa conhecida, as{' '}
          {int(concentration.selecionadas)} maiores (
          {pct(share(concentration.selecionadas, concentration.candidaturas))}) concentram{' '}
          {pct(share(concentration.topo, concentration.total))} do total.
        </p>
      )}
    </div>
  );
}
