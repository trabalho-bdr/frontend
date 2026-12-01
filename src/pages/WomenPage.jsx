import {
  ResponsiveContainer,
  LineChart,
  Line,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  LabelList,
} from 'recharts';
import { request } from '../data/client.js';
import useQuery from '../features/questions/brasil/useQuery.js';
import { Status, Block, DataTable, Method } from '../features/questions/brasil/Parts.jsx';
import { pct, num } from '../features/questions/brasil/format.js';
import WomenCandidates from './WomenCandidates.jsx';
import './question-brasil.css';

const MULHERES = '#8c3b5e',
  HOMENS = '#00809e';
const loadElectorate = (key, options) => request(key, { ...options, timeout: 30000 });
const millions = (v) => (v / 1e6).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' mi';
const axisTick = { fill: '#70634e', fontSize: 12 };

export default function WomenPage() {
  const result = useQuery(loadElectorate, '/brasil/mulheres/eleitorado');
  return (
    <div className="qb-shell">
      <header className="qb-head">
        <span>ARQUIVO DA DEMOCRACIA / MULHERES</span>
        <h1>Mulheres</h1>
        <p>Eleitoras e candidatas nas eleições de 2002 a 2026, em todos os municípios do Brasil.</p>
      </header>
      <Status result={result} label="o eleitorado">
        {(data) => <Electorate data={data} />}
      </Status>
      <WomenCandidates />
    </div>
  );
}

function Electorate({ data }) {
  const rows = data.anos.map((r) => ({
    ...r,
    total: r.feminino + r.masculino,
    parcela: r.feminino / (r.feminino + r.masculino),
  }));
  const first = rows[0],
    last = rows[rows.length - 1];
  const growth = last.feminino - first.feminino;
  const gap = last.feminino - last.masculino;

  return (
    <>
      <h2 className="qb-section">Eleitorado</h2>
      <section className="qb-answer" aria-label="Resposta em números">
        <article>
          <small>Eleitoras aptas em {last.ano}</small>
          <strong>{millions(last.feminino)}</strong>
          <p>{pct(last.parcela, 1)} do eleitorado.</p>
        </article>
        <article>
          <small>
            Crescimento ({first.ano}–{last.ano})
          </small>
          <strong>+{millions(growth)}</strong>
          <p>
            De {millions(first.feminino)} para {millions(last.feminino)} de eleitoras.
          </p>
        </article>
        <article>
          <small>Mulheres a mais que homens em {last.ano}</small>
          <strong>{millions(gap)}</strong>
          <p>
            Em {first.ano}, a diferença era de {millions(first.feminino - first.masculino)}.
          </p>
        </article>
      </section>

      <Block
        kicker="Eleitorado feminino · 2002–2026"
        title="Evolução do eleitorado feminino"
        lead="Número de mulheres aptas a votar em cada eleição. O rótulo mostra a parcela feminina do eleitorado."
      >
        <div
          className="qb-chart"
          role="img"
          aria-label={`Eleitoras aptas de ${first.ano} a ${last.ano}: de ${millions(first.feminino)} para ${millions(last.feminino)}`}
        >
          <ResponsiveContainer width="100%" height={320}>
            <LineChart data={rows} margin={{ top: 28, right: 24, left: 8, bottom: 0 }}>
              <CartesianGrid vertical={false} stroke="#e4dccd" />
              <XAxis
                dataKey="ano"
                tickLine={false}
                axisLine={{ stroke: '#988e7b' }}
                tick={{ ...axisTick, fill: '#4d463b' }}
              />
              <YAxis
                domain={[0, 'auto']}
                tickFormatter={(v) => v / 1e6 + ' mi'}
                tickLine={false}
                axisLine={false}
                tick={axisTick}
                width={56}
              />
              <Tooltip
                formatter={(v, _, item) => [
                  `${num(v)} (${pct(item.payload.parcela, 1)} do eleitorado)`,
                  'Eleitoras aptas',
                ]}
                labelFormatter={(l) => 'Eleição de ' + l}
                contentStyle={{ background: '#fffdf8', border: '1px solid #d8ceba', fontSize: 13 }}
              />
              <Line
                dataKey="feminino"
                stroke={MULHERES}
                strokeWidth={2}
                dot={{ r: 4, fill: MULHERES, stroke: '#fffdf8', strokeWidth: 2 }}
                isAnimationActive={false}
              >
                <LabelList
                  dataKey="parcela"
                  position="top"
                  offset={10}
                  formatter={(v) => pct(v, 1)}
                  fill="#2b2924"
                  fontSize={11}
                />
              </Line>
            </LineChart>
          </ResponsiveContainer>
        </div>
        <DataTable
          caption="Eleitorado apto por gênero"
          head={['Ano', 'Mulheres', 'Homens', 'Não informado', 'Parcela feminina']}
          rows={rows.map((r) => [
            r.ano,
            num(r.feminino),
            num(r.masculino),
            num(r.nao_informado),
            pct(r.parcela, 1),
          ])}
        />
      </Block>

      <Block
        kicker="Mulheres e homens · aptos a votar"
        title="Mulheres e homens aptos a votar"
        lead="Eleitorado apto de cada gênero por eleição."
      >
        <ul className="qb-legend">
          <li>
            <i className="qb-swatch" style={{ background: MULHERES }} /> Mulheres
          </li>
          <li>
            <i className="qb-swatch" style={{ background: HOMENS }} /> Homens
          </li>
        </ul>
        <div
          className="qb-chart"
          role="img"
          aria-label="Eleitorado apto de mulheres e homens por eleição"
        >
          <ResponsiveContainer width="100%" height={320}>
            <BarChart
              data={rows}
              margin={{ top: 8, right: 8, left: 8, bottom: 0 }}
              barGap={2}
              barCategoryGap="24%"
            >
              <CartesianGrid vertical={false} stroke="#e4dccd" />
              <XAxis
                dataKey="ano"
                tickLine={false}
                axisLine={{ stroke: '#988e7b' }}
                tick={{ ...axisTick, fill: '#4d463b' }}
              />
              <YAxis
                tickFormatter={(v) => v / 1e6 + ' mi'}
                tickLine={false}
                axisLine={false}
                tick={axisTick}
                width={56}
              />
              <Tooltip
                formatter={(v, k) => [num(v), k === 'feminino' ? 'Mulheres' : 'Homens']}
                labelFormatter={(l) => 'Eleição de ' + l}
                cursor={{ fill: 'rgba(112, 99, 78, .08)' }}
                contentStyle={{ background: '#fffdf8', border: '1px solid #d8ceba', fontSize: 13 }}
              />
              <Bar
                dataKey="feminino"
                fill={MULHERES}
                radius={[4, 4, 0, 0]}
                isAnimationActive={false}
              />
              <Bar
                dataKey="masculino"
                fill={HOMENS}
                radius={[4, 4, 0, 0]}
                isAnimationActive={false}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
        <ol className="qb-turnout" aria-label="Quantos votaram do total de aptos">
          {rows.map((r) => (
            <li key={r.ano}>
              <b>{r.ano}</b>
              {r.compareceram ? (
                <span>
                  {pct(r.compareceram / r.aptos_participacao, 1)} votaram ·{' '}
                  {(r.compareceram / 1e6).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} de{' '}
                  {millions(r.aptos_participacao)}
                </span>
              ) : (
                <span>sem dado de comparecimento</span>
              )}
            </li>
          ))}
        </ol>
        <p className="qb-note">
          Comparecimento do 1º turno, total. A base não informa quantas mulheres e quantos homens
          votaram.
        </p>
      </Block>

      <Method
        items={[
          data.metodo.eleitorado,
          data.metodo.comparecimento,
          'O eleitorado apto vem do cadastro do ano; o total de aptos do comparecimento vem da apuração e pode diferir um pouco.',
          'O voto é secreto: nenhuma fonte informa em qual partido mulheres ou homens votaram.',
        ]}
      />
    </>
  );
}
