import { useId, useState } from 'react';
import {
  ballotYears,
  interrupted,
  officeLevel,
  officeLevels,
  trajectoryReading,
  trajectorySummary,
} from './trajectory.js';
import './trajectory.css';

const outcomes = {
  elected: 'Eleito',
  'not-elected': 'Não eleito (inclui suplente)',
  unknown: 'Resultado não informado ou indefinido',
};
function Symbol({ outcome, x = 12, y = 12 }) {
  if (outcome === 'elected')
    return <circle cx={x} cy={y} r="7" fill="#245b4d" stroke="#fffaf0" strokeWidth="2" />;
  if (outcome === 'not-elected')
    return <circle cx={x} cy={y} r="7" fill="#fffaf0" stroke="#245b4d" strokeWidth="2" />;
  return (
    <path d={`M${x},${y - 8}l8,8l-8,8l-8,-8Z`} fill="#fffaf0" stroke="#66717a" strokeWidth="2" />
  );
}
export default function TrajectoryChart({ rows, name, elections = [], onCandidacySelect }) {
  const titleId = useId();
  const [selectedId, setSelectedId] = useState(null);
  const summary = trajectorySummary(rows);
  const { history } = summary;
  if (!history.length)
    return <p>Nenhuma candidatura com ano informado foi encontrada para este candidato.</p>;
  const years = ballotYears(history, elections);
  const tiers = officeLevels
    .map((label, tier) => ({ label, tier }))
    .filter(({ tier }) => tier !== 0 || history.some((row) => officeLevel(row.cargo) === 0));
  const width = 780,
    height = 390,
    left = 185,
    right = width - 27,
    top = 46,
    bottom = height - 65;
  const minYear = years[0],
    maxYear = years.at(-1);
  const xOf = (year) =>
    maxYear === minYear
      ? (left + right) / 2
      : left + ((year - minYear) / (maxYear - minYear)) * (right - left);
  const yOf = (tier) =>
    bottom - (tiers.findIndex((item) => item.tier === tier) * (bottom - top)) / (tiers.length - 1);
  const points = history.map((row, index) => {
    const tier = officeLevel(row.cargo);
    const peers = history.filter(
      (other) => other.ano === row.ano && officeLevel(other.cargo) === tier,
    );
    const peerIndex = peers.findIndex((other) => other === row);
    return {
      ...row,
      key: row.id || String(index),
      x: xOf(row.ano) + (peerIndex - (peers.length - 1) / 2) * 18,
      y: yOf(tier),
    };
  });
  const selected = points.find((row) => row.key === selectedId) || points.at(-1);
  const selectPoint = (point) => {
    setSelectedId(point.key);
    onCandidacySelect?.(point.id);
  };
  return (
    <figure className="candidate-trajectory">
      <figcaption>
        <h4>Trajetória eleitoral de {name}</h4>
        <p>Cargos disputados ao longo dos anos. Selecione um ponto para conferir a candidatura.</p>
      </figcaption>
      <div className="candidate-trajectory-layout">
        <div
          className="candidate-trajectory-scroll"
          tabIndex={0}
          role="region"
          aria-label="Gráfico da trajetória eleitoral; role horizontalmente em telas pequenas"
        >
          <svg
            viewBox={`0 0 ${width} ${height}`}
            style={{ minWidth: width }}
            role="group"
            aria-labelledby={titleId}
          >
            <title id={titleId}>{`Anos e cargos das candidaturas de ${name}`}</title>
            <text x="12" y="22" className="trajectory-axis-title">
              CARGO DISPUTADO
            </text>
            {tiers.map(({ label, tier }) => {
              const y = yOf(tier);
              return (
                <g key={tier}>
                  <line x1={left} x2={right} y1={y} y2={y} stroke="#d8cbb5" />
                  <text x={left - 16} y={y + 4} textAnchor="end">
                    {label}
                  </text>
                </g>
              );
            })}
            {years.map((year) => {
              const x = xOf(year);
              return (
                <g key={year}>
                  <line
                    x1={x}
                    x2={x}
                    y1={top - 15}
                    y2={bottom + 12}
                    stroke="#e2d8c6"
                    strokeDasharray="3 5"
                  />
                  <text x={x} y={bottom + 35} textAnchor="middle">
                    {year}
                  </text>
                </g>
              );
            })}
            <text x={right} y={height - 8} textAnchor="end" className="trajectory-axis-title">
              ANO DA ELEIÇÃO
            </text>
            {points.slice(1).map((point, index) => (
              <line
                key={point.key}
                x1={points[index].x}
                y1={points[index].y}
                x2={point.x}
                y2={point.y}
                stroke="#526f61"
                strokeWidth="2.5"
                strokeDasharray={interrupted(points[index], point, elections) ? '6 5' : undefined}
              />
            ))}
            {points.map((point) => (
              <g
                key={point.key}
                tabIndex={0}
                role="button"
                aria-pressed={selected.key === point.key}
                aria-label={`${point.ano}, ${point.cargo}, ${point.partido || 'partido não informado'}, ${outcomes[point.outcome]}`}
                onClick={() => selectPoint(point)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    selectPoint(point);
                  }
                }}
                className="trajectory-point"
              >
                <title>{`${point.ano} · ${point.cargo} · ${point.partido || 'Partido não informado'} · ${point.resultado || outcomes[point.outcome]}`}</title>
                <circle
                  cx={point.x}
                  cy={point.y}
                  r="15"
                  fill="#fffaf0"
                  stroke={selected.key === point.key ? '#173e78' : 'transparent'}
                  strokeWidth="2"
                />
                <Symbol outcome={point.outcome} x={point.x} y={point.y} />
              </g>
            ))}
          </svg>
        </div>
        <aside className="trajectory-legend" aria-label="Legenda dos símbolos do gráfico">
          <strong>Resultado da candidatura</strong>
          <ul>
            {Object.entries(outcomes).map(([outcome, text]) => (
              <li key={outcome}>
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <Symbol outcome={outcome} />
                </svg>
                <span>{text}</span>
              </li>
            ))}
          </ul>
          <ul className="trajectory-line-legend">
            <li>
              <i aria-hidden="true" />
              Linha contínua: sequência de candidaturas observadas
            </li>
            <li>
              <i aria-hidden="true" />
              Linha tracejada: intervalo sem candidatura observada
            </li>
          </ul>
          <p>
            A posição vertical representa uma ordenação analítica dos cargos para fins de
            visualização da trajetória, e não uma medida definitiva de relevância política.
          </p>
        </aside>
      </div>
      <div className="trajectory-selected" aria-live="polite">
        <strong>
          {selected.ano} · {selected.cargo}
        </strong>
        <p>
          {selected.partido || 'Partido não informado'} ·{' '}
          {selected.municipio || selected.uf || 'Território não informado'} ·{' '}
          {selected.resultado || outcomes[selected.outcome]}
        </p>
      </div>
      <div className="trajectory-changes">
        <strong>Leitura da trajetória</strong>
        <p>{trajectoryReading(summary).join(' ')}</p>
      </div>
      <p className="trajectory-note">
        Histórico disponível nas seis UFs do acervo. Os pontos representam candidaturas; vitória não
        comprova exercício de mandato. Anos sem registro não indicam saída da política.
      </p>
    </figure>
  );
}
