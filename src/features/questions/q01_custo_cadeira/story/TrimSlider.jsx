import { useState } from 'react';
import {
  amount,
  int,
  money,
  pct,
  share,
  trimChartFrame,
  trimLimit,
  trimMean,
} from './costStory.js';

export default function TrimSlider({ row, top, factor, concentration }) {
  const [removed, setRemoved] = useState(0);
  if (!row.eleitos_com_valor)
    return <p className="cs-note">Nenhum eleito tem despesa conhecida neste recorte.</p>;
  const limit = trimLimit(row, top);
  const average = trimMean(row, top, removed);
  const frame = trimChartFrame(top.length);
  const y = (value) => 110 - 95 * (value / (top[0] || 1));
  const display = (value) => money(amount(value, factor));
  return (
    <div className="cs-trim">
      <dl className="cs-stats" aria-live="polite">
        <div>
          <dt>Média original</dt>
          <dd>{display(row.media_eleitos)}</dd>
        </div>
        {limit > 0 && (
          <div>
            <dt>Média após a retirada</dt>
            <dd>{display(average)}</dd>
          </div>
        )}
        <div>
          <dt>Mediana original</dt>
          <dd>{display(row.mediana)}</dd>
        </div>
      </dl>
      {!!top.length && factor !== null && (
        <>
          <svg
            viewBox={`0 0 ${frame.width} ${frame.height}`}
            style={{ maxWidth: `${frame.maxWidthRem}rem` }}
            role="img"
            aria-label="Maiores despesas conhecidas dos eleitos. Barras atenuadas indicam as exclusões da simulação."
          >
            <line className="cs-trim-axis" x1="0" x2={frame.width} y1="110" y2="110" />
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
            {row.mediana != null && (
              <line
                className="cs-trim-med"
                x1="0"
                x2={frame.width}
                y1={y(row.mediana)}
                y2={y(row.mediana)}
              />
            )}
            <line
              className="cs-trim-mean"
              x1="0"
              x2={frame.width}
              y1={y(average)}
              y2={y(average)}
            />
          </svg>
          <ul className="cs-trim-legend" aria-hidden="true">
            <li>
              <i className="cs-trim-swatch" />
              Maiores despesas dos eleitos
            </li>
            <li>
              <i className="cs-trim-swatch is-mean" />
              {limit > 0 ? 'Média após a retirada' : 'Média original'}
            </li>
            {row.mediana != null && (
              <li>
                <i className="cs-trim-swatch is-med" />
                Mediana original
              </li>
            )}
          </ul>
        </>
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
        {limit > 0 ? (
          <>
            {int(row.eleitos_com_valor - removed)} de {int(row.eleitos_com_valor)} eleitos com
            despesa conhecida no cálculo. {int(removed)} excluídos temporariamente. A simulação
            afeta apenas a média desta cena.
          </>
        ) : (
          <>
            Há apenas {int(row.eleitos_com_valor)} candidatura eleita com despesa conhecida neste
            recorte: a média e a mediana coincidem e não há extremos para retirar.
          </>
        )}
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
