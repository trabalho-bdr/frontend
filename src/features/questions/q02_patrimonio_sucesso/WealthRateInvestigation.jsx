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
import { displayMoney as money } from '../../../catalog/logic.js';
import { rotuloFaixa } from './labels.js';
import { oneIn, rate, fmt } from './wealthInsights.js';
import WealthInsights from './WealthInsights.jsx';
import WealthRigor from './WealthRigor.jsx';
import './wealth-investigation.css';

const feedback = {
  loading: 'Carregando as faixas de patrimônio…',
  empty: 'Este recorte não tem candidaturas suficientes para comparar faixas de patrimônio.',
  error: 'Não foi possível carregar os dados desta investigação.',
};

function Metrics({ ins }) {
  const { risk, poorest, richest, medians, notElected } = ins;
  return (
    <dl className="q2-metrics">
      <div>
        <dt>Mais pobre ({ins.unit} 1)</dt>
        <dd>{fmt(rate(poorest))}%</dd>
        <small>1 em cada {oneIn(poorest)} se elege</small>
      </div>
      <div>
        <dt>Mais rico ({ins.unit} {ins.bins})</dt>
        <dd>{fmt(rate(richest))}%</dd>
        <small>1 em cada {oneIn(richest)} se elege</small>
      </div>
      {risk && (
        <div>
          <dt>Diferença de chance</dt>
          <dd>{fmt(risk.ratio)}×</dd>
          <small>
            {fmt(risk.percentMore, 0)}% a mais · IC 95%: {fmt(risk.low)}× a {fmt(risk.high)}×
          </small>
        </div>
      )}
      {medians && (
        <div>
          <dt>Patrimônio mediano, rico ÷ pobre</dt>
          <dd>{fmt(medians, 0)}×</dd>
          <small>
            {money(richest.mediana)} contra {money(poorest.mediana)}
          </small>
        </div>
      )}
      <div>
        <dt>Não se elegem</dt>
        <dd>
          {fmt(notElected.richest, 0)}% no topo
        </dd>
        <small>contra {fmt(notElected.poorest, 0)}% no grupo mais pobre</small>
      </div>
    </dl>
  );
}

function RateChart({ ins, reduced }) {
  const rows = [ins.zero, ...ins.positives].filter(Boolean).map((r) => ({
    ...r,
    rotulo: rotuloFaixa(r),
    erro: [r.valor - r.intervalo_inferior, r.intervalo_superior - r.valor],
  }));
  return (
    <figure className="q2-chart">
      <figcaption>
        Taxa de eleição por {ins.unit} de patrimônio, com intervalo de confiança de 95%
      </figcaption>
      <ResponsiveContainer width="100%" height={380}>
        <BarChart data={rows} margin={{ left: 6, right: 22, top: 20, bottom: 70 }}>
          <CartesianGrid vertical={false} stroke="#ded3bc" strokeDasharray="3 4" />
          <XAxis dataKey="rotulo" tick={{ fontSize: 10 }} interval={0} angle={-35} textAnchor="end" height={70} />
          <YAxis unit="%" tick={{ fontSize: 11 }} />
          <Tooltip
            content={({ active, payload }) => {
              const row = payload?.[0]?.payload;
              return active && row ? (
                <div className="research-tooltip">
                  <strong>{row.rotulo}</strong>
                  <p>
                    {fmt(row.valor)}% · {fmt(row.eleitos)} de {fmt(row.candidaturas)} candidaturas
                  </p>
                  <p>
                    IC 95%: {fmt(row.intervalo_inferior)}% a {fmt(row.intervalo_superior)}%
                  </p>
                  {row.amostra_pequena && <p>Grupo com poucas candidaturas: leia com cautela.</p>}
                </div>
              ) : null;
            }}
          />
          <Bar dataKey="valor" radius={[4, 4, 0, 0]} isAnimationActive={!reduced}>
            {rows.map((r) => (
              <Cell key={r.faixa} fill={r.amostra_pequena || r.faixa === 0 ? '#a6a18e' : '#173e78'} />
            ))}
            <ErrorBar dataKey="erro" width={4} stroke="#2b2924" />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
      <details className="q2-table">
        <summary>Ver os números em tabela</summary>
        <div>
          <table>
            <thead>
              <tr>
                <th>Grupo</th>
                <th>Candidaturas</th>
                <th>Eleitos</th>
                <th>Taxa</th>
                <th>IC 95%</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.faixa}>
                  <td>{r.rotulo}</td>
                  <td>{fmt(r.candidaturas)}</td>
                  <td>{fmt(r.eleitos)}</td>
                  <td>{fmt(r.valor)}%</td>
                  <td>
                    {fmt(r.intervalo_inferior)}–{fmt(r.intervalo_superior)}%
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}

export default function WealthRateInvestigation({ state, reduced }) {
  const { status, insights: ins, data, retry } = state;
  return (
    <section className="q2-section" aria-labelledby="q2-a">
      <span className="q2-kicker">Descobrir / Investigação A</span>
      <h2 id="q2-a">Ter patrimônio alto garante a vitória?</h2>
      <p className="q2-guide">
        Dividimos as candidaturas em grupos de mesmo tamanho, do menos ao mais rico, e medimos
        quantas se elegeram em cada um.
      </p>
      {status !== 'ready' ? (
        <p role="status" className="q2-feedback">
          {feedback[status] || feedback.error}{' '}
          {status === 'error' && (
            <button type="button" onClick={retry}>
              Tentar novamente
            </button>
          )}
        </p>
      ) : (
        <>
          <Metrics ins={ins} />
          <WealthInsights ins={ins} />
          <RateChart ins={ins} reduced={reduced} />
          <WealthRigor ins={ins} data={data} />
        </>
      )}
    </section>
  );
}
