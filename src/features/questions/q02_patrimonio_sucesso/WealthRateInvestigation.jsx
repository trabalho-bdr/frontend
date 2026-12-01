import {
  ResponsiveContainer,
  BarChart,
  Bar,
  Cell,
  ErrorBar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import { rotuloFaixa } from './labels.js';
import { fmt } from './wealthInsights.js';
import WealthInsights from './WealthInsights.jsx';

function RateChart({ ins, reduced }) {
  const rows = [ins.zero, ...ins.positives].filter(Boolean).map((r) => ({
    ...r,
    rotulo: rotuloFaixa(r),
    erro: [r.valor - r.intervalo_inferior, r.intervalo_superior - r.valor],
  }));
  const last = ins.richest.faixa;
  const fill = (r) =>
    r.faixa === 0 || r.amostra_pequena
      ? '#c9bda3'
      : r.faixa === 1 || r.faixa === last
        ? '#174a8b'
        : '#7f9fcb';
  return (
    <div className="vj-wall-board wj-board">
      <p className="vj-box-title">
        Taxa de eleição por {ins.unit} de patrimônio · barras finas: intervalo de confiança de 95%
      </p>
      <ResponsiveContainer width="100%" height={340}>
        <BarChart data={rows} margin={{ left: 0, right: 12, top: 16, bottom: 64 }}>
          <CartesianGrid vertical={false} stroke="rgba(23,43,42,.14)" strokeDasharray="3 4" />
          <XAxis
            dataKey="rotulo"
            tick={{ fontSize: 10.5, fill: '#586967' }}
            interval={0}
            angle={-35}
            textAnchor="end"
            height={64}
          />
          <YAxis unit="%" tick={{ fontSize: 11, fill: '#586967' }} />
          <Tooltip
            cursor={{ fill: 'rgba(23,43,42,.06)' }}
            content={({ active, payload }) => {
              const row = payload?.[0]?.payload;
              return active && row ? (
                <div className="research-tooltip">
                  <strong>{row.rotulo}</strong>
                  <p>
                    {fmt(row.valor)}% · {fmt(row.eleitos, 0)} de {fmt(row.candidaturas, 0)}
                  </p>
                  <p>
                    IC 95%: {fmt(row.intervalo_inferior)}% a {fmt(row.intervalo_superior)}%
                  </p>
                  {row.amostra_pequena && <p>Grupo pequeno: leia com cautela.</p>}
                </div>
              ) : null;
            }}
          />
          <Bar dataKey="valor" radius={[6, 6, 0, 0]} isAnimationActive={!reduced}>
            {rows.map((r) => (
              <Cell key={r.faixa} fill={fill(r)} />
            ))}
            <ErrorBar dataKey="erro" width={4} stroke="#172b2a" />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
      <details className="wj-list">
        <summary>Ver os números por grupo</summary>
        <ul>
          {rows.map((r) => (
            <li key={r.faixa}>
              <strong>{r.rotulo}</strong>
              <span>
                {fmt(r.valor)}% · {fmt(r.eleitos, 0)} de {fmt(r.candidaturas, 0)} · IC{' '}
                {fmt(r.intervalo_inferior)}–{fmt(r.intervalo_superior)}%
              </span>
            </li>
          ))}
        </ul>
      </details>
    </div>
  );
}

export default function WealthRateInvestigation({ insights: ins, reduced }) {
  return (
    <section className="vj-block" id="wj-decis">
      <header className="vj-block-head">
        <div>
          <span className="vj-kicker">POR GRUPO DE PATRIMÔNIO</span>
          <h3>Quanto sobe a chance a cada degrau?</h3>
        </div>
        <small className="vj-hint">Passe o mouse sobre uma coluna para ver os números</small>
      </header>
      <div className="vj-two-col-wide">
        <RateChart ins={ins} reduced={reduced} />
        <WealthInsights ins={ins} />
      </div>
    </section>
  );
}
