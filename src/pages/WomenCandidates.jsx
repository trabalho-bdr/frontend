import { memo, useEffect, useMemo, useState } from 'react';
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
  ReferenceLine,
} from 'recharts';
import { request } from '../data/client.js';
import { scaleLinear } from 'd3-scale';
import useQuery from '../features/questions/brasil/useQuery.js';
import useStateShapes from '../features/questions/brasil/useStateShapes.js';
import { loadOptions } from '../features/questions/brasil/api.js';
import { yearsOf, cargosOf, fitYearCargo } from '../features/questions/brasil/scope.js';
import useMunicipalShapes, {
  MAP_W,
  MAP_H,
} from '../features/questions/brasil/useMunicipalShapes.js';
import {
  Status,
  Block,
  DataTable,
  Method,
  HatchDefs,
} from '../features/questions/brasil/Parts.jsx';
import { pct, num, money } from '../features/questions/brasil/format.js';

const MULHERES = '#8c3b5e',
  HOMENS = '#00809e',
  CANDIDATAS = '#b07a1f',
  ELEITORADO = '#988e7b';
const SEM_VEREADORA = '#8c3b5e',
  COM_VEREADORA = '#e4dccd';
const CARGOS = [
  { id: 13, nome: 'Vereador', proporcional: true },
  { id: 11, nome: 'Prefeito' },
  { id: 7, nome: 'Deputado Estadual', proporcional: true },
  { id: 6, nome: 'Deputado Federal', proporcional: true },
  { id: 5, nome: 'Senador' },
  { id: 3, nome: 'Governador' },
  { id: 1, nome: 'Presidente' },
];
const load = (key, options) => request(key, { ...options, timeout: 30000 });
const axisTick = { fill: '#70634e', fontSize: 12 };
const tooltipStyle = { background: '#fffdf8', border: '1px solid #d8ceba', fontSize: 13 };

export default function WomenCandidates() {
  const [cargo, setCargo] = useState(13);
  const [ano, setAno] = useState(2024);
  const options = useQuery(loadOptions, 'opcoes');
  // Ordem eleição → cargo: o cargo só oferece o que foi disputado no ano escolhido.
  const cargos = useMemo(
    () =>
      CARGOS.map((c) => ({
        ...c,
        anos: options.data?.cargos.find((o) => o.id === c.id)?.anos_orientacao || [],
      })).filter((c) => c.anos.length),
    [options.data],
  );
  const anos = yearsOf(cargos, 'anos');
  const cargosAno = cargosOf(cargos, 'anos', ano);
  const fitted = cargos.length ? fitYearCargo(cargos, 'anos', ano, cargo) : { ano, cargo };
  useEffect(() => {
    if (fitted.ano !== ano) setAno(fitted.ano);
    if (fitted.cargo !== cargo) setCargo(fitted.cargo);
  }, [fitted.ano, fitted.cargo, ano, cargo]);
  const pickYear = (value) => {
    const next = fitYearCargo(cargos, 'anos', value, cargo);
    setAno(next.ano);
    setCargo(next.cargo);
  };
  const reset = () => {
    const next = fitYearCargo(cargos, 'anos', 2024, 13);
    setAno(next.ano);
    setCargo(next.cargo);
  };
  const rep = useQuery(load, '/brasil/mulheres/representacao?cargo=' + cargo);
  const info = CARGOS.find((c) => c.id === cargo);

  return (
    <>
      <HatchDefs />
      <h2 className="qb-section">Candidatas e eleitas</h2>
      <section className="qb-filters" aria-label="Eleição e cargo">
        <div className="qb-filters-head">
          <h2>Filtros</h2>
          <button type="button" className="qb-link" onClick={reset}>
            Limpar filtros
          </button>
        </div>
        <div>
          <label>
            Eleição
            <select value={ano} onChange={(e) => pickYear(Number(e.target.value))}>
              {(anos.length ? anos : [ano]).map((a) => (
                <option key={a}>{a}</option>
              ))}
            </select>
          </label>
          <label>
            Cargo
            <select value={cargo} onChange={(e) => setCargo(Number(e.target.value))}>
              {(cargosAno.length ? cargosAno : CARGOS.filter((c) => c.id === cargo)).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nome}
                </option>
              ))}
            </select>
          </label>
        </div>
      </section>
      <Status result={rep} label="as candidaturas">
        {(data) => (
          <>
            <Representation data={data} cargo={info} ano={ano} />
            <Campaign cargo={cargo} anos={data.anos.map((r) => r.ano)} />
          </>
        )}
      </Status>
      <Councils />
      <Method
        items={[
          'Gênero declarado no registro da candidatura (Candidato.genero). Candidaturas sem gênero informado ficam de fora.',
          'Candidaturas do 1º turno de eleições ordinárias com resultado registrado; eleita inclui quem venceu no 2º turno.',
          'A cota exige ao menos 30% de candidaturas de cada gênero nas eleições proporcionais (vereador e deputados); ela não vale para prefeito, senador e governador.',
          'Financiamento: soma de todo o dinheiro declarado pelas candidaturas (Receita_Candidatura), em valores nominais. “Proporcional” compara a parcela das candidaturas que são de mulheres com a parcela do dinheiro que elas receberam.',
        ]}
      />
    </>
  );
}

/* 1 e 2 — Eleitorado, candidatas e eleitas */
function Representation({ data, cargo, ano }) {
  const rows = data.anos.map((r) => ({
    ...r,
    pEleitorado: r.eleitoras * 100,
    pCandidatas: (r.candidatas / r.candidaturas) * 100,
    // Sem eleito registrado (ex.: presidente 2006) → sem ponto no gráfico.
    pEleitas: r.eleitos ? (r.eleitas / r.eleitos) * 100 : null,
  }));
  if (!rows.length) return <p className="qb-state">Sem candidaturas registradas para este cargo.</p>;
  // Os números do topo mostram a eleição escolhida; o gráfico mostra a série inteira.
  const last = rows.find((r) => r.ano === ano) || rows[rows.length - 1];
  const first = rows[0];
  const end = rows[rows.length - 1];
  const plural = cargo.id === 13 ? 'vereadoras' : 'eleitas';

  return (
    <>
      <section className="qb-answer" aria-label="Resposta em números">
        <article>
          <small>Eleitorado em {last.ano}</small>
          <strong>{pct(last.eleitoras, 0)}</strong>
          <p>são mulheres.</p>
        </article>
        <article>
          <small>Candidaturas em {last.ano}</small>
          <strong>
            {pct(last.candidatas / last.candidaturas, 0)}
          </strong>
          <p>
            são de mulheres ({num(last.candidatas)} de {num(last.candidaturas)}).
          </p>
        </article>
        <article>
          <small>Eleitos em {last.ano}</small>
          {last.eleitos ? (
            <>
              <strong>{pct(last.eleitas / last.eleitos, 0)}</strong>
              <p>
                são mulheres ({num(last.eleitas)} {plural} de {num(last.eleitos)}).
              </p>
            </>
          ) : (
            <>
              <strong>—</strong>
              <p>A base não registra quem foi eleito nesta eleição.</p>
            </>
          )}
        </article>
      </section>

      <Block
        kicker={`${cargo.nome} · ${first.ano}–${end.ano}`}
        title="Mulheres no eleitorado, nas candidaturas e entre eleitos"
        lead={
          cargo.proporcional
            ? 'Parcela de mulheres no eleitorado, nas candidaturas e entre os eleitos. A linha tracejada marca a cota mínima de 30% de candidaturas femininas.'
            : 'Parcela de mulheres no eleitorado, nas candidaturas e entre os eleitos.'
        }
      >
        <ul className="qb-legend">
          <li>
            <i className="qb-swatch" style={{ background: ELEITORADO }} /> Eleitorado
          </li>
          <li>
            <i className="qb-swatch" style={{ background: CANDIDATAS }} /> Candidaturas
          </li>
          <li>
            <i className="qb-swatch" style={{ background: MULHERES }} /> Eleitas
          </li>
        </ul>
        <div
          className="qb-chart"
          role="img"
          aria-label={`Em ${last.ano}: mulheres eram ${pct(last.eleitoras)} do eleitorado, ${pct(last.candidatas / last.candidaturas)} das candidaturas e ${pct(last.eleitas / last.eleitos)} dos eleitos`}
        >
          <ResponsiveContainer width="100%" height={340}>
            <LineChart data={rows} margin={{ top: 24, right: 132, left: -12, bottom: 0 }}>
              <CartesianGrid vertical={false} stroke="#e4dccd" />
              <XAxis
                dataKey="ano"
                tickLine={false}
                axisLine={{ stroke: '#988e7b' }}
                tick={{ ...axisTick, fill: '#4d463b' }}
              />
              <YAxis
                domain={[0, 60]}
                ticks={[0, 10, 20, 30, 40, 50, 60]}
                tickFormatter={(v) => v + '%'}
                tickLine={false}
                axisLine={false}
                tick={axisTick}
              />
              <ReferenceLine
                x={last.ano}
                stroke="#2b2924"
                strokeOpacity={0.35}
                label={{ value: String(last.ano), position: 'top', fill: '#2b2924', fontSize: 11 }}
              />
              {cargo.proporcional && (
                <ReferenceLine
                  y={30}
                  stroke="#70634e"
                  strokeDasharray="4 4"
                  label={{
                    value: 'Cota 30%',
                    position: 'insideBottomLeft',
                    fill: '#70634e',
                    fontSize: 11,
                  }}
                />
              )}
              <Tooltip
                formatter={(v, k) => [
                  v.toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + '%',
                  { pEleitorado: 'Eleitorado', pCandidatas: 'Candidaturas', pEleitas: 'Eleitas' }[
                    k
                  ],
                ]}
                labelFormatter={(l) => 'Eleição de ' + l}
                contentStyle={tooltipStyle}
              />
              {[
                ['pEleitorado', ELEITORADO, 'Eleitorado'],
                ['pCandidatas', CANDIDATAS, 'Candidaturas'],
                ['pEleitas', MULHERES, 'Eleitas'],
              ].map(([key, color, label]) => (
                <Line
                  key={key}
                  dataKey={key}
                  stroke={color}
                  strokeWidth={2}
                  dot={{ r: 4, fill: color, stroke: '#fffdf8', strokeWidth: 2 }}
                  isAnimationActive={false}
                  label={(p) =>
                    p.index === rows.length - 1 ? (
                      <text key={key} x={p.x + 10} y={p.y + 4} fill="#2b2924" fontSize={12}>
                        {label} {Math.round(p.value)}%
                      </text>
                    ) : null
                  }
                />
              ))}
            </LineChart>
          </ResponsiveContainer>
        </div>
        <DataTable
          caption={`Mulheres no eleitorado, nas candidaturas e entre eleitos — ${cargo.nome}`}
          head={['Ano', 'Eleitorado', 'Candidaturas', 'Eleitas', 'Candidatas', 'Eleitas (n)']}
          rows={rows.map((r) => [
            r.ano,
            pct(r.eleitoras, 1),
            pct(r.candidatas / r.candidaturas, 1),
            r.eleitos ? pct(r.eleitas / r.eleitos, 1) : 'sem dado',
            num(r.candidatas),
            num(r.eleitas),
          ])}
        />
      </Block>
    </>
  );
}

/* 6 — Votos e dinheiro */
function Campaign({ cargo }) {
  return (
    <Block
      kicker="Dinheiro de campanha"
      title="Financiamento de mulheres e homens"
      lead="Quanto dinheiro de campanha foi para candidaturas de mulheres e de homens em cada eleição, e quanto isso representa diante do número de candidaturas de cada grupo."
    >
      <FundingGap initialCargo={cargo} />
    </Block>
  );
}

/* Diferença de financiamento entre mulheres e homens ao longo das eleições */
const moneyAxis = (v) =>
  v >= 1e6
    ? 'R$ ' + (v / 1e6).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' mi'
    : v >= 1e3
      ? 'R$ ' + Math.round(v / 1e3).toLocaleString('pt-BR') + ' mil'
      : 'R$ ' + Math.round(v).toLocaleString('pt-BR');

function FundingGap({ initialCargo }) {
  const [cargo, setCargo] = useState(initialCargo);
  useEffect(() => setCargo(initialCargo), [initialCargo]);
  const result = useQuery(load, '/brasil/mulheres/financiamento?cargo=' + cargo);
  return (
    <section aria-label="Financiamento por eleição">
      <div className="qb-map-bar">
        <label>
          Cargo
          <select value={cargo} onChange={(e) => setCargo(Number(e.target.value))}>
            {CARGOS.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nome}
              </option>
            ))}
          </select>
        </label>
        <ul className="qb-legend">
          <li>
            <i className="qb-swatch" style={{ background: MULHERES }} /> Mulheres
          </li>
          <li>
            <i className="qb-swatch" style={{ background: HOMENS }} /> Homens
          </li>
        </ul>
      </div>
      <Status result={result} label="o financiamento por eleição">
        {(data) =>
          data.anos.length ? (
            <>
              <div
                className="qb-chart"
                role="img"
                aria-label={`Dinheiro total recebido por mulheres e homens para ${data.cargo}, por eleição`}
              >
                <ResponsiveContainer width="100%" height={320}>
                  <BarChart
                    data={data.anos}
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
                      tickFormatter={moneyAxis}
                      tickLine={false}
                      axisLine={false}
                      tick={axisTick}
                      width={84}
                    />
                    <Tooltip
                      content={<FundingTip />}
                      cursor={{ fill: 'rgba(112, 99, 78, .08)' }}
                    />
                    <Bar
                      dataKey="total_mulheres"
                      fill={MULHERES}
                      radius={[4, 4, 0, 0]}
                      isAnimationActive={false}
                    />
                    <Bar
                      dataKey="total_homens"
                      fill={HOMENS}
                      radius={[4, 4, 0, 0]}
                      isAnimationActive={false}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <h3 className="qb-prop-title">Proporcional às candidaturas</h3>
              <ol className="qb-prop" aria-label="Parcela das candidaturas e parcela do dinheiro das mulheres">
                {data.anos.map((r) => {
                  const falta = r.parcela_candidaturas - (r.parcela_dinheiro || 0);
                  return (
                    <li key={r.ano}>
                      <b>{r.ano}</b>
                      <div className="qb-prop-bars" aria-hidden="true">
                        <span>
                          <i
                            className="is-cand"
                            style={{ width: r.parcela_candidaturas * 100 + '%' }}
                          />
                        </span>
                        <span>
                          <i style={{ width: (r.parcela_dinheiro || 0) * 100 + '%' }} />
                        </span>
                      </div>
                      <p>
                        Eram <b>{pct(r.parcela_candidaturas)}</b> das candidaturas e receberam{' '}
                        <b>{pct(r.parcela_dinheiro)}</b> do dinheiro
                        {Math.abs(falta) >= 0.01 && (
                          <em>
                            {` — ${Math.round(Math.abs(falta) * 100)} ponto${Math.round(Math.abs(falta) * 100) > 1 ? 's' : ''} percentua${Math.round(Math.abs(falta) * 100) > 1 ? 'is' : 'l'} ${falta > 0 ? 'abaixo' : 'acima'} do proporcional`}
                          </em>
                        )}
                        .
                      </p>
                    </li>
                  );
                })}
              </ol>
              <ul className="qb-legend">
                <li>
                  <i className="qb-swatch" style={{ background: '#d9b9c7' }} /> Parcela das
                  candidaturas que são de mulheres
                </li>
                <li>
                  <i className="qb-swatch" style={{ background: MULHERES }} /> Parcela do dinheiro
                  que foi para mulheres
                </li>
              </ul>
              <p className="qb-note">
                Barras: soma de todo o dinheiro declarado pelas candidaturas de cada grupo. Valores
                nominais, sem correção pela inflação.
              </p>
            </>
          ) : (
            <p className="qb-state">Sem financiamento declarado para este cargo.</p>
          )
        }
      </Status>
    </section>
  );
}

function FundingTip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  const r = payload[0].payload;
  return (
    <div className="qb-tooltip">
      <strong>Eleição de {label}</strong>
      <ul>
        <li>
          <i className="qb-swatch" style={{ background: MULHERES }} /> Mulheres
          <b>{money(r.total_mulheres)}</b>
        </li>
        <li>
          <i className="qb-swatch" style={{ background: HOMENS }} /> Homens
          <b>{money(r.total_homens)}</b>
        </li>
      </ul>
      <small>
        {num(r.candidatas)} candidatas ({pct(r.parcela_candidaturas)}) receberam{' '}
        {pct(r.parcela_dinheiro)} do dinheiro.
        <br />
        {num(r.candidatos)} candidatos receberam {pct(1 - (r.parcela_dinheiro || 0))}.
      </small>
    </div>
  );
}

/* 3 — Câmaras sem vereadora (mapa interativo: Brasil → estado) */
const NO_DATA_REASON = {
  df: 'O Distrito Federal não tem prefeito nem câmara de vereadores.',
  distrito: 'Fernando de Noronha é distrito estadual de Pernambuco e não tem eleição municipal.',
  sem_resultado:
    'Os votos de cada candidato não foram carregados na base para este município, então não há como saber quem se elegeu.',
  sem_eleicao: 'Não houve eleição municipal aqui neste ano: o município foi criado depois.',
};
const NO_STATES = new Set();
const MAP_CARGOS = [
  { id: 13, nome: 'Vereador', municipal: true },
  { id: 11, nome: 'Prefeito', municipal: true },
  { id: 7, nome: 'Deputado Estadual' },
  { id: 6, nome: 'Deputado Federal' },
  { id: 5, nome: 'Senador' },
  { id: 3, nome: 'Governador' },
];
const MUNICIPAL_TEXT = {
  13: {
    kicker: 'Câmaras municipais',
    title: 'Câmaras sem vereadora',
    lead: 'Em cada município, a câmara eleita teve ao menos uma mulher ou só homens? Clique em um estado para ver a lista de municípios sem nenhuma vereadora eleita.',
    total: 'Câmaras só com homens',
    none: 'Nenhuma vereadora',
    some: 'Ao menos uma',
    list: 'sem vereadora',
    share: 'Parcela de câmaras só com homens',
    hover: (eleitas, eleitos) =>
      (eleitas === 0 ? 'Nenhuma vereadora' : `${eleitas} vereadora${eleitas > 1 ? 's' : ''}`) +
      ` de ${eleitos} cadeiras.`,
    count: (eleitas, eleitos) => `0 de ${eleitos}`,
  },
  11: {
    kicker: 'Prefeituras',
    title: 'Municípios sem prefeita',
    lead: 'Em cada município, quem se elegeu para a prefeitura foi uma mulher ou um homem? Clique em um estado para ver os municípios.',
    total: 'Municípios com prefeito homem',
    none: 'Prefeito homem',
    some: 'Prefeita eleita',
    list: 'com prefeito homem',
    share: 'Parcela de municípios com prefeito homem',
    hover: (eleitas) => (eleitas === 0 ? 'Elegeu um prefeito homem.' : 'Elegeu uma prefeita.'),
    count: () => '',
  },
};

export function Councils() {
  const [cargo, setCargo] = useState(13);
  const [ano, setAno] = useState(2024);
  const options = useQuery(loadOptions, 'opcoes');
  // Anos e cargos que existem na base (só os cargos do mapa), na ordem eleição → cargo.
  const cargos = useMemo(
    () =>
      MAP_CARGOS.map((c) => ({
        ...c,
        anos: options.data?.cargos.find((o) => o.id === c.id)?.anos_orientacao || [],
      })).filter((c) => c.anos.length),
    [options.data],
  );
  const anos = yearsOf(cargos, 'anos');
  const cargosAno = cargosOf(cargos, 'anos', ano);
  const fitted = cargos.length ? fitYearCargo(cargos, 'anos', ano, cargo) : { ano, cargo };
  const ready = !options.data || (fitted.ano === ano && fitted.cargo === cargo);
  useEffect(() => {
    if (ready) return;
    setAno(fitted.ano);
    setCargo(fitted.cargo);
  }, [ready, fitted.ano, fitted.cargo]);
  const pickYear = (value) => {
    const next = fitYearCargo(cargos, 'anos', value, cargo);
    setAno(next.ano);
    setCargo(next.cargo);
  };
  const municipal = MAP_CARGOS.find((c) => c.id === cargo)?.municipal;
  const controls = (
    <>
      <label>
        Eleição
        <select value={ano} onChange={(e) => pickYear(Number(e.target.value))}>
          {(anos.length ? anos : [ano]).map((a) => (
            <option key={a}>{a}</option>
          ))}
        </select>
      </label>
      <label>
        Cargo
        <select value={cargo} onChange={(e) => setCargo(Number(e.target.value))}>
          {(cargosAno.length ? cargosAno : MAP_CARGOS.filter((c) => c.id === cargo)).map((c) => (
            <option key={c.id} value={c.id}>
              {c.nome}
            </option>
          ))}
        </select>
      </label>
    </>
  );
  if (!ready) return null;
  return municipal ? (
    <MunicipalWomen cargo={cargo} ano={ano} controls={controls} />
  ) : (
    <StateWomen cargo={cargo} ano={ano} controls={controls} />
  );
}

function MunicipalWomen({ cargo, ano, controls }) {
  const T = MUNICIPAL_TEXT[cargo];
  const [uf, setUf] = useState('');
  const [picked, setPicked] = useState('');
  const result = useQuery(load, `/brasil/mulheres/camaras?ano=${ano}&cargo=${cargo}`);
  const data = result.data;
  const [hover, setHover] = useState(null);

  // Índices por município, código IBGE da UF e totais por estado.
  const view = useMemo(() => {
    if (!data) return null;
    const index = new Map();
    const codeByUf = {};
    const states = {};
    data.ids.forEach((id, i) => {
      index.set(id, i);
      const s = (states[data.ufs[i]] ||= { uf: data.ufs[i], total: 0, sem: 0 });
      s.total += 1;
      if (data.eleitas[i] === 0) s.sem += 1;
      codeByUf[data.ufs[i]] ||= id.slice(0, 2);
    });
    const missing = new Map(data.sem_dado.map((m) => [m.id, m]));
    const ranking = Object.values(states).sort((a, b) => b.sem / b.total - a.sem / a.total);
    const shares = ranking.map((s) => s.sem / s.total);
    const maxShare = Math.max(0, ...shares);
    const minShare = shares.length ? Math.min(...shares) : 0;
    return { index, codeByUf, missing, ranking, maxShare, minShare };
  }, [data]);

  // Brasil: mapa por estado. Estado: municípios daquela UF.
  const visible = useMemo(
    () => (uf && view ? new Set([view.codeByUf[uf]]) : NO_STATES),
    [uf, view],
  );
  const options = useQuery(loadOptions, 'opcoes');
  const ufNames = useMemo(
    () => Object.fromEntries((options.data?.estados || []).map((e) => [e.uf, e.nome])),
    [options.data],
  );
  const { shapes, error } = useMunicipalShapes(visible);
  const current = data?.serie.find((s) => s.ano === ano);
  const first = data?.serie[0];
  const maxSerie = Math.max(...(data?.serie.map((s) => s.sem_vereadora) || [1]));

  const ufTowns = useMemo(() => {
    if (!uf || !data) return null;
    const towns = data.ids
      .map((id, i) => ({ id, nome: data.nomes[i], uf: data.ufs[i], eleitas: data.eleitas[i], eleitos: data.eleitos[i] }))
      .filter((t) => t.uf === uf);
    return {
      total: towns.length,
      sem: towns.filter((t) => t.eleitas === 0).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')),
    };
  }, [uf, data]);

  const reasons = useMemo(() => {
    const count = {};
    for (const m of data?.sem_dado || []) count[m.motivo] = (count[m.motivo] || 0) + 1;
    return count;
  }, [data]);

  const hoverInfo = (() => {
    if (!hover || !view) return null;
    const i = view.index.get(hover.id);
    if (i != null)
      return {
        title: `${data.nomes[i]} (${data.ufs[i]})`,
        text: T.hover(data.eleitas[i], data.eleitos[i]),
        hint: uf ? null : 'Clique para abrir o estado.',
      };
    const m = view.missing.get(hover.id);
    return { title: m ? m.nome : 'Sem dado', text: 'Sem dado nesta eleição.', hint: null };
  })();

  const stateName = (sigla) => ufNames[sigla] || sigla;
  const openState = (sigla) => {
    setUf(sigla);
    setPicked('');
  };

  return (
    <Block kicker={T.kicker} title={T.title} lead={T.lead}>
      {current && (
        <section className="qb-answer" aria-label={T.title}>
          <article>
            <small>
              {T.total} em {ano}
            </small>
            <strong>{num(current.sem_vereadora)}</strong>
            <p>
              {pct(current.sem_vereadora / current.municipios)} dos {num(current.municipios)}{' '}
              municípios com resultado.
            </p>
          </article>
          <article className="qb-mini-series">
            <small>Ao longo do tempo</small>
            <ol aria-label={`${T.title} por eleição`}>
              {data.serie.map((s) => (
                <li key={s.ano} className={s.ano === ano ? 'is-current' : ''}>
                  <i style={{ height: (s.sem_vereadora / maxSerie) * 100 + '%' }} />
                  <b>{num(s.sem_vereadora)}</b>
                  <span>{s.ano}</span>
                </li>
              ))}
            </ol>
            <p>
              Eram {num(first.sem_vereadora)} em {first.ano}.
            </p>
          </article>
        </section>
      )}
      <div className="qb-map-bar">
        {controls}
        <label>
          Estado
          <select value={uf} onChange={(e) => openState(e.target.value)}>
            <option value="">Brasil inteiro</option>
            {(view?.ranking || [])
              .map((s) => s.uf)
              .sort((a, b) => stateName(a).localeCompare(stateName(b), 'pt-BR'))
              .map((s) => (
                <option key={s} value={s}>
                  {stateName(s)}
                </option>
              ))}
          </select>
        </label>
        {uf ? (
          <ul className="qb-legend">
            <li>
              <i className="qb-swatch" style={{ background: SEM_VEREADORA }} /> {T.none}
            </li>
            <li>
              <i className="qb-swatch" style={{ background: COM_VEREADORA }} /> {T.some}
            </li>
            <li>
              <i className="qb-swatch is-hatch" /> Sem dado
            </li>
          </ul>
        ) : (
          <ShareLegend min={view?.minShare || 0} max={view?.maxShare || 0} label={T.total} />
        )}
      </div>

      <section className="qb-explorer" aria-label={'Mapa: ' + T.title}>
        <div className="qb-explorer-map">
          <nav className="qb-crumbs" aria-label="Nível do mapa">
            {uf ? (
              <>
                <button type="button" onClick={() => openState('')}>
                  ← Brasil
                </button>
                <span>›</span>
                <strong>{stateName(uf)}</strong>
              </>
            ) : (
              <strong>Brasil · clique em um estado</strong>
            )}
            <small>
              {MAP_CARGOS.find((c) => c.id === cargo)?.nome} · {ano}
            </small>
          </nav>
          {!uf ? (
            <StateCouncilMap
              label={'— ' + T.total.toLowerCase()}
              ranking={view?.ranking}
              minShare={view?.minShare || 0}
              maxShare={view?.maxShare || 0}
              estados={options.data?.estados || []}
              loading={!data}
              failed={Boolean(result.error)}
              onRetry={result.retry}
              onSelect={openState}
            />
          ) : error || result.error ? (
            <p className="qb-state">
              Não foi possível carregar o mapa.{' '}
              {result.error && (
                <button type="button" onClick={result.retry}>
                  Tentar novamente
                </button>
              )}
            </p>
          ) : (
            <div className="qb-map-frame" aria-busy={!shapes || !data}>
              {(!shapes || !data) && <p className="qb-map-loading">Desenhando municípios…</p>}
              {shapes && (
                <svg
                  viewBox={`0 0 ${MAP_W} ${MAP_H}`}
                  role="img"
                  aria-label={`Mapa: ${T.title.toLowerCase()} em ${ano}${uf ? ', ' + uf : ''}`}
                  onMouseLeave={() => setHover(null)}
                  onMouseMove={(e) => {
                    const id = e.target.dataset?.id;
                    if (!id) return setHover(null);
                    const box = e.currentTarget.getBoundingClientRect();
                    setHover({ id, x: e.clientX - box.left, y: e.clientY - box.top, w: box.width });
                  }}
                  onClick={(e) => {
                    const id = e.target.dataset?.id;
                    if (!id || !view) return;
                    const i = view.index.get(id);
                    const sigla = i != null ? data.ufs[i] : view.missing.get(id)?.uf;
                    if (!uf && sigla) openState(sigla);
                    else if (uf && i != null) setPicked(id === picked ? '' : id);
                  }}
                >
                  <CouncilShapes shapes={shapes.municipios} data={data} index={view?.index} />
                  <path
                    d={shapes.borders}
                    fill="none"
                    stroke="#fffdf8"
                    strokeWidth={uf ? 1.2 : 1.4}
                    pointerEvents="none"
                  />
                  {picked && (
                    <path
                      d={shapes.municipios.find((m) => m.id === picked)?.d}
                      fill="none"
                      stroke="#2b2924"
                      strokeWidth="2.5"
                      pointerEvents="none"
                    />
                  )}
                </svg>
              )}
              {hoverInfo && (
                <div
                  className="qb-tooltip qb-map-tip"
                  style={{ left: Math.min(hover.x + 14, hover.w - 250), top: hover.y + 14 }}
                >
                  <strong>{hoverInfo.title}</strong>
                  <p>{hoverInfo.text}</p>
                  {hoverInfo.hint && <small>{hoverInfo.hint}</small>}
                </div>
              )}
            </div>
          )}
        </div>

        <aside className="qb-explorer-panel" aria-live="polite">
          {uf && ufTowns ? (
            <section className="qb-panel-card">
              <header>
                <small>
                  {stateName(uf)} · {ano}
                </small>
                <h2>
                  {num(ufTowns.sem.length)} de {num(ufTowns.total)} {T.list}
                </h2>
                <p className="qb-note">
                  {pct(ufTowns.sem.length / (ufTowns.total || 1))} dos municípios do estado não
                  elegeram nenhuma mulher.
                </p>
              </header>
              {ufTowns.sem.length ? (
                <ol className="qb-town-list">
                  {ufTowns.sem.map((t) => (
                    <li key={t.id} className={t.id === picked ? 'is-active' : ''}>
                      <button type="button" onClick={() => setPicked(t.id === picked ? '' : t.id)}>
                        <span>{t.nome}</span>
                        <small>{T.count(t.eleitas, t.eleitos)}</small>
                      </button>
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="qb-note">Todos os municípios do estado elegeram ao menos uma mulher.</p>
              )}
            </section>
          ) : (
            <section className="qb-panel-card">
              <header>
                <small>
                  {T.share} · {ano}
                </small>
                <h2>Estados</h2>
              </header>
              <ol className="qb-rank">
                {(view?.ranking || []).map((s) => (
                  <li key={s.uf}>
                    <button type="button" onClick={() => openState(s.uf)}>
                      <span>{stateName(s.uf)}</span>
                      <span className="qb-share-track" aria-hidden="true">
                        <i style={{ width: (s.sem / s.total) * 100 + '%' }} />
                      </span>
                      <em>{pct(s.sem / s.total)}</em>
                    </button>
                  </li>
                ))}
              </ol>
            </section>
          )}
        </aside>
      </section>

      {data && (
        <details className="qb-why">
          <summary>Por que alguns municípios aparecem sem dado?</summary>
          <p>
            Em {ano}, {num(data.sem_dado.length)} municípios ficaram hachurados no mapa. Os motivos:
          </p>
          <ul>
            {Object.entries(NO_DATA_REASON).map(([key, text]) =>
              reasons[key] ? (
                <li key={key}>
                  <b>
                    {num(reasons[key])} município{reasons[key] > 1 ? 's' : ''}
                  </b>{' '}
                  — {text}
                </li>
              ) : null,
            )}
          </ul>
          <p className="qb-note">
            A ausência de dado não significa que nenhuma mulher se elegeu: esses municípios ficam
            fora das contas.
          </p>
        </details>
      )}
    </Block>
  );
}

const CouncilShapes = memo(function CouncilShapes({ shapes, data, index }) {
  return (
    <g>
      {shapes.map(({ id, d }) => {
        const i = index?.get(id);
        const fill = !data
          ? '#e4dccd'
          : i == null
            ? 'url(#qb-hatch)'
            : data.eleitas[i] === 0
              ? SEM_VEREADORA
              : COM_VEREADORA;
        return (
          <path
            key={id}
            data-id={id}
            d={d}
            fill={fill}
            stroke={fill}
            strokeWidth="0.3"
            className="qb-town-shape"
          />
        );
      })}
    </g>
  );
});
/* Brasil por estado: parcela das câmaras que elegeram só homens */
// Escala do menor ao maior valor observado, para as diferenças entre estados aparecerem.
const shareColor = (min, max) =>
  scaleLinear()
    .domain(max > min ? [min, max] : [0, max || 1])
    .range(['#f3e4ea', SEM_VEREADORA])
    .clamp(true);

function ShareLegend({ min = 0, max, label }) {
  return (
    <div className="qb-bias-legend" aria-label={`Escala: quanto mais escuro, maior a parcela (${label})`}>
      <div
        className="qb-bias-ramp"
        style={{ background: `linear-gradient(90deg, #f3e4ea, ${SEM_VEREADORA})` }}
      />
      <div className="qb-bias-ticks">
        <span>{pct(min)}</span>
        <span>{label}</span>
        <span>{pct(max)}</span>
      </div>
    </div>
  );
}

// Valor e descrição de um estado: municipal (municípios sem eleita) ou estadual (parcela de eleitas).
const municipalShare = (label) => ({
  valueOf: (row) => (row?.total > 0 ? row.sem / row.total : null),
  describe: (row) => (
    <>
      <b>{pct(row.sem / row.total)}</b> {label} ({num(row.sem)} de {num(row.total)}).
    </>
  ),
});

function StateCouncilMap({
  ranking,
  minShare = 0,
  maxShare,
  estados,
  loading,
  failed,
  onRetry,
  onSelect,
  label = '',
  measure = municipalShare(label),
}) {
  const { valueOf, describe } = measure;
  const { shapes, error } = useStateShapes();
  const [hover, setHover] = useState(null);
  const color = useMemo(() => shareColor(minShare, maxShare), [minShare, maxShare]);
  const byCode = useMemo(() => {
    const map = new Map();
    for (const e of estados) {
      const row = ranking?.find((r) => r.uf === e.uf);
      map.set(String(e.codigo_ibge), { uf: e.uf, nome: e.nome, ...row });
    }
    return map;
  }, [ranking, estados]);

  if (error || failed)
    return (
      <p className="qb-state">
        Não foi possível carregar o mapa.{' '}
        {failed && (
          <button type="button" onClick={onRetry}>
            Tentar novamente
          </button>
        )}
      </p>
    );
  const info = hover && byCode.get(hover.code);
  return (
    <div className="qb-map-frame" aria-busy={!shapes || loading}>
      {(!shapes || loading) && <p className="qb-map-loading">Desenhando estados…</p>}
      {shapes && (
        <svg
          viewBox={`0 0 ${MAP_W} ${MAP_H}`}
          role="img"
          aria-label="Mapa por estado da parcela de câmaras sem vereadora. Clique em um estado para ver os municípios."
          onMouseLeave={() => setHover(null)}
        >
          {shapes.map((s) => {
            const row = byCode.get(s.code);
            const v = valueOf(row);
            const has = v != null;
            const fill = loading ? '#e4dccd' : has ? color(v) : 'url(#qb-hatch)';
            return (
              <path
                key={s.code}
                d={s.d}
                fill={fill}
                stroke="#fffdf8"
                strokeWidth="1.2"
                className="qb-state-shape"
                tabIndex={has ? 0 : -1}
                role="button"
                aria-label={`${row?.nome || s.code}: ${has ? pct(v) : 'sem dado'}`}
                onMouseMove={(e) => {
                  const box = e.currentTarget.ownerSVGElement.getBoundingClientRect();
                  setHover({
                    code: s.code,
                    x: e.clientX - box.left,
                    y: e.clientY - box.top,
                    w: box.width,
                  });
                }}
                onClick={() => has && onSelect(row.uf)}
                onKeyDown={(e) => {
                  if ((e.key === 'Enter' || e.key === ' ') && has) {
                    e.preventDefault();
                    onSelect(row.uf);
                  }
                }}
              />
            );
          })}
          {shapes.map((s) => {
            const row = byCode.get(s.code);
            return row ? (
              <text
                key={'t' + s.code}
                x={s.center[0]}
                y={s.center[1]}
                className="qb-state-label"
                pointerEvents="none"
              >
                {row.uf}
              </text>
            ) : null;
          })}
        </svg>
      )}
      {info && (
        <div
          className="qb-tooltip qb-map-tip"
          style={{ left: Math.min(hover.x + 14, hover.w - 250), top: hover.y + 14 }}
        >
          <strong>{info.nome}</strong>
          {valueOf(info) != null ? (
            <>
              <p>{describe(info)}</p>
              <small>Clique para ver os detalhes.</small>
            </>
          ) : (
            <p>Sem dado para este cargo.</p>
          )}
        </div>
      )}
    </div>
  );
}
/* Cargos estaduais e federais: parcela de mulheres entre os eleitos de cada UF */
const stateWomenMeasure = {
  valueOf: (row) => (row?.eleitos > 0 ? row.eleitas / row.eleitos : null),
  describe: (row) => (
    <>
      <b>{pct(row.eleitas / row.eleitos)}</b> dos eleitos são mulheres ({num(row.eleitas)} de{' '}
      {num(row.eleitos)}).
    </>
  ),
};

function StateWomen({ cargo, ano, controls }) {
  const [uf, setUf] = useState('');
  const result = useQuery(load, `/brasil/mulheres/estados?cargo=${cargo}&ano=${ano}`);
  const options = useQuery(loadOptions, 'opcoes');
  const data = result.data;
  const nomeCargo = MAP_CARGOS.find((c) => c.id === cargo)?.nome || '';
  const ufNames = useMemo(
    () => Object.fromEntries((options.data?.estados || []).map((e) => [e.uf, e.nome])),
    [options.data],
  );
  const stateName = (sigla) => ufNames[sigla] || sigla;
  const ranking = useMemo(
    () =>
      [...(data?.estados || [])].sort(
        (a, b) => b.eleitas / b.eleitos - a.eleitas / a.eleitos || a.uf.localeCompare(b.uf),
      ),
    [data],
  );
  const maxShare = Math.max(0, ...ranking.map((s) => s.eleitas / s.eleitos));
  const minShare = ranking.length ? Math.min(...ranking.map((s) => s.eleitas / s.eleitos)) : 0;
  const current = data?.serie.find((s) => s.ano === ano);
  const first = data?.serie[0];
  const semMulher = ranking.filter((s) => s.eleitas === 0).length;
  const selected = ranking.find((s) => s.uf === uf);

  return (
    <Block
      kicker={nomeCargo + ' · estados'}
      title={`Mulheres eleitas para ${nomeCargo.toLowerCase()}`}
      lead="Em cada estado, quantos dos eleitos para o cargo são mulheres? Clique em um estado para ver quem são as eleitas."
    >
      {current && (
        <section className="qb-answer" aria-label="Mulheres eleitas">
          <article>
            <small>Mulheres eleitas em {ano}</small>
            <strong>
              {num(current.eleitas)} de {num(current.eleitos)}
            </strong>
            <p>
              {pct(current.eleitas / (current.eleitos || 1))} dos eleitos. Em {first.ano} eram{' '}
              {pct(first.eleitas / (first.eleitos || 1))}.
            </p>
          </article>
          <article>
            <small>Estados sem nenhuma eleita</small>
            <strong>{num(semMulher)}</strong>
            <p>de {num(ranking.length)} estados com eleição para o cargo em {ano}.</p>
          </article>
        </section>
      )}
      <div className="qb-map-bar">
        {controls}
        <ShareLegend min={minShare} max={maxShare} label="Mulheres entre os eleitos" />
      </div>

      <section className="qb-explorer" aria-label={'Mapa: mulheres eleitas para ' + nomeCargo}>
        <div className="qb-explorer-map">
          <nav className="qb-crumbs" aria-label="Estado escolhido">
            {uf ? (
              <>
                <button type="button" onClick={() => setUf('')}>
                  ← Brasil
                </button>
                <span>›</span>
                <strong>{stateName(uf)}</strong>
              </>
            ) : (
              <strong>Brasil · clique em um estado</strong>
            )}
            <small>
              {nomeCargo} · {ano}
            </small>
          </nav>
          <StateCouncilMap
            ranking={ranking}
            minShare={minShare}
            maxShare={maxShare}
            estados={options.data?.estados || []}
            loading={!data}
            failed={Boolean(result.error)}
            onRetry={result.retry}
            onSelect={setUf}
            measure={stateWomenMeasure}
          />
        </div>
        <aside className="qb-explorer-panel" aria-live="polite">
          {selected ? (
            <section className="qb-panel-card">
              <header>
                <small>
                  {stateName(uf)} · {ano}
                </small>
                <h2>
                  {num(selected.eleitas)} de {num(selected.eleitos)} são mulheres
                </h2>
              </header>
              {selected.nomes.length ? (
                <ol className="qb-town-list">
                  {selected.nomes.map((n, i) => (
                    <li key={n.nome + i}>
                      <button type="button" tabIndex={-1}>
                        <span>{n.nome}</span>
                        <small>{n.partido}</small>
                      </button>
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="qb-note">Nenhuma mulher se elegeu para o cargo neste estado.</p>
              )}
            </section>
          ) : (
            <section className="qb-panel-card">
              <header>
                <small>Mulheres entre os eleitos · {ano}</small>
                <h2>Estados</h2>
              </header>
              <Status result={result} label="os estados">
                {() => (
                  <ol className="qb-rank">
                    {ranking.map((s) => (
                      <li key={s.uf}>
                        <button type="button" onClick={() => setUf(s.uf)}>
                          <span>{stateName(s.uf)}</span>
                          <span className="qb-share-track" aria-hidden="true">
                            <i style={{ width: (s.eleitas / s.eleitos) * 100 + '%' }} />
                          </span>
                          <em>
                            {num(s.eleitas)}/{num(s.eleitos)}
                          </em>
                        </button>
                      </li>
                    ))}
                  </ol>
                )}
              </Status>
            </section>
          )}
        </aside>
      </section>
    </Block>
  );
}