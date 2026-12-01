import { useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { fmt, oneIn, urnasText } from './schoolInsights.js';

function Chart({ data, adjusted, reduced }) {
  const rows = data.categorias.map((c) => ({
    grupo: c.grupo,
    eleitores: adjusted ? c.pct_eleitores_ajustado : c.pct_eleitores,
    candidatos: c.pct_candidatos,
    eleitos: c.pct_eleitos,
    taxa: c.taxa_eleicao,
    candidatosN: c.candidatos,
    eleitoresN: c.eleitores,
  }));
  const voters = adjusted ? 'Eleitorado com a idade dos candidatos' : 'Eleitorado';
  return (
    <div className="vj-wall-board wj-board">
      <p className="vj-box-title">
        Parcela de cada grau de escolaridade entre eleitores, candidatos e eleitos
      </p>
      <ResponsiveContainer width="100%" height={440}>
        <BarChart
          data={rows}
          layout="vertical"
          margin={{ left: 8, right: 24, top: 8, bottom: 8 }}
          barCategoryGap="22%"
        >
          <CartesianGrid horizontal={false} stroke="rgba(23,43,42,.14)" strokeDasharray="3 4" />
          <XAxis type="number" unit="%" tick={{ fontSize: 11, fill: '#586967' }} />
          <YAxis
            type="category"
            dataKey="grupo"
            width={150}
            tick={{ fontSize: 12, fill: '#172b2a' }}
          />
          <Tooltip
            cursor={{ fill: 'rgba(23,43,42,.06)' }}
            content={({ active, payload }) => {
              const row = payload?.[0]?.payload;
              return active && row ? (
                <div className="research-tooltip">
                  <strong>{row.grupo}</strong>
                  <p>
                    {voters}: {fmt(row.eleitores)}%
                  </p>
                  <p>
                    Candidatos: {fmt(row.candidatos)}% ({fmt(row.candidatosN, 0)})
                  </p>
                  <p>Eleitos: {fmt(row.eleitos)}%</p>
                  <p>Taxa de eleição: {row.taxa == null ? '—' : fmt(row.taxa) + '%'}</p>
                </div>
              ) : null;
            }}
          />
          <Legend verticalAlign="top" height={28} wrapperStyle={{ fontSize: 12 }} />
          <Bar
            dataKey="eleitores"
            name={voters}
            fill="#c9bda3"
            radius={[0, 4, 4, 0]}
            isAnimationActive={!reduced}
          />
          <Bar
            dataKey="candidatos"
            name="Candidatos"
            fill="#174a8b"
            radius={[0, 4, 4, 0]}
            isAnimationActive={!reduced}
          />
          <Bar
            dataKey="eleitos"
            name="Eleitos"
            fill="#e9b931"
            radius={[0, 4, 4, 0]}
            isAnimationActive={!reduced}
          />
        </BarChart>
      </ResponsiveContainer>
      <details className="wj-list">
        <summary>Ver os números por grau</summary>
        <ul>
          {data.categorias.map((c) => (
            <li key={c.grau}>
              <strong>{c.grupo}</strong>
              <span>
                eleitores {fmt(c.pct_eleitores)}% · candidatos {fmt(c.pct_candidatos)}% (
                {fmt(c.candidatos, 0)})
                {c.pct_eleitos != null ? ` · eleitos ${fmt(c.pct_eleitos)}%` : ''}
                {c.razao != null ? ` · ${fmt(c.razao)}×` : ''}
              </span>
            </li>
          ))}
        </ul>
      </details>
    </div>
  );
}

function Insights({ ins }) {
  const { superior, dois_tercos: dois, baixa, retrato, urnas, lugares } = ins;
  const urnasLine = urnasText(urnas);
  return (
    <aside className="vj-side-card" aria-label="O que os dados revelam">
      <span className="vj-kicker">O que os dados revelam</span>
      <h4 className="wj-side-title">
        Diploma: 1 em cada <em>{oneIn(superior.pct_candidatos) ?? '—'}</em> candidatos
      </h4>
      <p className="vj-hint">
        Entre os eleitores, 1 em cada {oneIn(superior.pct_eleitores) ?? '—'} tem diploma. Os
        candidatos têm {fmt(superior.razao)}× a presença de diplomados do eleitorado.
      </p>
      <dl className="wj-stats">
        <div>
          <dt>Se fosse um retrato</dt>
          <dd>{fmt(Math.abs(retrato.superior_a_mais), 0)}</dd>
          <small>
            diplomados {retrato.superior_a_mais >= 0 ? 'a mais' : 'a menos'} na lista do que o
            eleitorado sugere
          </small>
        </div>
        <div>
          <dt>Até fundamental incompleto</dt>
          <dd>{fmt(Math.abs(retrato.baixa_a_menos), 0)}</dd>
          <small>
            candidatos {retrato.baixa_a_menos >= 0 ? 'a menos' : 'a mais'} do que o eleitorado
            sugere ({fmt(baixa.pct_candidatos)}% contra {fmt(baixa.pct_eleitores)}%)
          </small>
        </div>
      </dl>
      <div className="wj-gain">
        <p className="vj-box-title">Médio ou superior completo</p>
        <div
          className="wj-gain-bar sj-bar"
          role="img"
          aria-label={`${fmt(dois.pct_candidatos, 0)}% dos candidatos e ${fmt(dois.pct_eleitores, 0)}% dos eleitores`}
        >
          <span style={{ width: dois.pct_candidatos + '%' }}>
            Candidatos {fmt(dois.pct_candidatos, 0)}%
          </span>
        </div>
        <div className="wj-gain-bar sj-bar is-voters">
          <span style={{ width: dois.pct_eleitores + '%' }}>
            Eleitores {fmt(dois.pct_eleitores, 0)}%
          </span>
        </div>
      </div>
      {urnasLine && (
        <div className="sj-urnas">
          <p className="vj-box-title">Do candidato ao eleito</p>
          <p>
            Diploma: <b>{fmt(urnas.candidatos, 0)}%</b> dos candidatos e <b>{fmt(urnas.eleitos, 0)}%</b> dos
            eleitos. {urnasLine}
          </p>
        </div>
      )}
      {lugares.analisados >= 5 && (
        <p className="vj-hint">
          Em {fmt(lugares.acima, 0)} de {fmt(lugares.analisados, 0)} municípios com {lugares.minimo} ou mais
          candidatos, os candidatos têm mais diploma que os eleitores.
        </p>
      )}
    </aside>
  );
}

export default function SchoolPortrait({ data, ins, reduced }) {
  const [adjusted, setAdjusted] = useState(false);
  return (
    <section className="vj-block" id="sj-retrato">
      <header className="vj-block-head">
        <div>
          <span className="vj-kicker">LADO A LADO</span>
          <h3>Quem vota, quem se candidata e quem se elege</h3>
        </div>
        <button
          type="button"
          className="wj-toggle"
          aria-pressed={adjusted}
          onClick={() => setAdjusted((value) => !value)}
          title="Reaplica ao eleitorado a mesma distribuição de idade dos candidatos"
        >
          Comparar com a mesma faixa de idade
        </button>
      </header>
      <div className="vj-two-col-wide">
        <Chart data={data} adjusted={adjusted} reduced={reduced} />
        <Insights ins={ins} />
      </div>
    </section>
  );
}
