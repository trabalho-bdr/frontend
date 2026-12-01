import { useState } from 'react';
import { int, money, pct, share, trimChartFrame, trimLimit, trimMean } from './costStory.js';

export default function TrimSlider({ row, top, concentration }) {
  const [removed, setRemoved] = useState(0);
  if (!row.eleitos_com_valor)
    return <p className="cs-note">Nenhum eleito informou despesas neste recorte.</p>;
  const limit = trimLimit(row, top);
  const average = trimMean(row, top, removed);
  const frame = trimChartFrame(top.length);
  const y = (value) => 110 - 95 * (value / (top[0] || 1));
  return (
    <div className="cs-trim">
      <dl className="cs-stats" aria-live="polite">
        <div>
          <dt>Média dos eleitos</dt>
          <dd>{money(row.media_eleitos)}</dd>
        </div>
        {limit > 0 && (
          <div>
            <dt>Média sem os maiores gastos</dt>
            <dd>{money(average)}</dd>
          </div>
        )}
        <div>
          <dt>Gasto típico (mediana)</dt>
          <dd>{money(row.mediana)}</dd>
        </div>
      </dl>
      {!!top.length && (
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
              Campanhas eleitas mais caras
            </li>
            <li>
              <i className="cs-trim-swatch is-mean" />
              {limit > 0 ? 'Média sem os maiores gastos' : 'Média dos eleitos'}
            </li>
            {row.mediana != null && (
              <li>
                <i className="cs-trim-swatch is-med" />
                Gasto típico (mediana)
              </li>
            )}
          </ul>
        </>
      )}
      {limit > 0 && (
        <label className="cs-range">
          Faça o teste: retire da conta as campanhas mais caras (<b>{int(removed)}</b> fora do
          cálculo)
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
            Média calculada com {int(row.eleitos_com_valor - removed)} de{' '}
            {int(row.eleitos_com_valor)} eleitos ({int(removed)} de maior gasto retirados da
            simulação). Repare como a média cai e se aproxima do gasto típico quando tiramos os
            extremos do topo.
          </>
        ) : (
          <>
            Neste recorte há apenas {int(row.eleitos_com_valor)} pessoa eleita com gasto informado:
            por isso, a média e o gasto típico são iguais e não há extremos para tirar da conta.
          </>
        )}
      </p>
      {concentration?.total > 0 && (
        <p className="cs-note">
          Peso do topo na disputa inteira: entre todas as {int(concentration.candidaturas)}{' '}
          candidaturas com gasto informado, apenas as {int(concentration.selecionadas)} mais caras (
          {pct(share(concentration.selecionadas, concentration.candidaturas))}) concentram sozinhas{' '}
          {pct(share(concentration.topo, concentration.total))} de todo o dinheiro.
        </p>
      )}
    </div>
  );
}
