import { memo, useEffect, useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
} from 'recharts';
import { request } from '../data/client.js';
import useQuery from '../features/questions/brasil/useQuery.js';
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
];
const load = (key, options) => request(key, { ...options, timeout: 30000 });
const axisTick = { fill: '#70634e', fontSize: 12 };
const tooltipStyle = { background: '#fffdf8', border: '1px solid #d8ceba', fontSize: 13 };

export default function WomenCandidates() {
  const [cargo, setCargo] = useState(13);
  const rep = useQuery(load, '/brasil/mulheres/representacao?cargo=' + cargo);
  const info = CARGOS.find((c) => c.id === cargo);

  return (
    <>
      <HatchDefs />
      <h2 className="qb-section">Candidatas e eleitas</h2>
      <section className="qb-filters" aria-label="Cargo">
        <div>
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
        </div>
      </section>
      <Status result={rep} label="as candidaturas">
        {(data) => (
          <>
            <Representation data={data} cargo={info} />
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
          'Candidaturas com até 10 votos são um padrão estudado em pesquisas sobre candidaturas fictícias, mas o dado sozinho não prova nenhum caso.',
          'Financiamento: valores nominais declarados; parte pública segundo Receita_Candidatura.tipo_financiamento.',
        ]}
      />
    </>
  );
}

/* 1 e 2 — Eleitorado, candidatas e eleitas */
function Representation({ data, cargo }) {
  const rows = data.anos.map((r) => ({
    ...r,
    pEleitorado: r.eleitoras * 100,
    pCandidatas: (r.candidatas / r.candidaturas) * 100,
    pEleitas: (r.eleitas / (r.eleitos || 1)) * 100,
  }));
  const last = rows[rows.length - 1];
  const first = rows[0];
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
          <strong>{pct(last.eleitas / last.eleitos, 0)}</strong>
          <p>
            são mulheres ({num(last.eleitas)} {plural} de {num(last.eleitos)}).
          </p>
        </article>
      </section>

      <Block
        kicker={`${cargo.nome} · ${first.ano}–${last.ano}`}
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
            <LineChart data={rows} margin={{ top: 12, right: 132, left: -12, bottom: 0 }}>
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
            pct(r.eleitas / r.eleitos, 1),
            num(r.candidatas),
            num(r.eleitas),
          ])}
        />
      </Block>
    </>
  );
}

/* 6 — Votos e dinheiro */
function Campaign({ cargo, anos }) {
  const [ano, setAno] = useState(anos[anos.length - 1]);
  useEffect(() => {
    if (!anos.includes(ano)) setAno(anos[anos.length - 1]);
  }, [anos.join(','), ano]);
  const result = useQuery(load, `/brasil/mulheres/campanha?cargo=${cargo}&ano=${ano}`);
  return (
    <Block
      kicker="Votos e dinheiro"
      title="Votos e financiamento de mulheres e homens"
      lead="Cada par compara o valor típico de mulheres e de homens na mesma eleição."
    >
      <div className="qb-map-bar">
        <label>
          Eleição
          <select value={ano} onChange={(e) => setAno(Number(e.target.value))}>
            {[...anos].reverse().map((a) => (
              <option key={a}>{a}</option>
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
      <Status result={result} label="votos e financiamento">
        {(data) => <Pairs data={data} />}
      </Status>
    </Block>
  );
}

function Pairs({ data }) {
  const m = data.grupos.find((g) => g.mulher),
    h = data.grupos.find((g) => !g.mulher);
  if (!m || !h) return <p className="qb-state">Sem candidaturas suficientes nesta eleição.</p>;
  const totalPub = (m.publico || 0) + (h.publico || 0);
  const totalCand = m.candidaturas + h.candidaturas;
  const metrics = [
    {
      label: 'Chance de ser eleita(o)',
      m: m.eleitos / m.candidaturas,
      h: h.eleitos / h.candidaturas,
      fmt: (v) => pct(v, 1),
    },
    {
      label: 'Votos de uma candidatura típica (mediana)',
      m: m.mediana_votos,
      h: h.mediana_votos,
      fmt: num,
    },
    {
      label: 'Financiamento de uma candidatura típica (mediana)',
      m: m.mediana_financiamento,
      h: h.mediana_financiamento,
      fmt: money,
    },
    {
      label: 'Candidaturas com até 10 votos',
      m: m.ate_10_votos / m.candidaturas,
      h: h.ate_10_votos / h.candidaturas,
      fmt: (v) => pct(v, 1),
    },
  ];
  const fundShare = totalPub ? (m.publico || 0) / totalPub : null;
  return (
    <>
      <ol className="qb-pairs">
        {metrics.map((x) => {
          const max = Math.max(x.m || 0, x.h || 0) || 1;
          return (
            <li key={x.label}>
              <span>{x.label}</span>
              <div>
                <i style={{ width: ((x.m || 0) / max) * 100 + '%', background: MULHERES }} />
                <b>{x.fmt(x.m)}</b>
              </div>
              <div>
                <i style={{ width: ((x.h || 0) / max) * 100 + '%', background: HOMENS }} />
                <b>{x.fmt(x.h)}</b>
              </div>
            </li>
          );
        })}
      </ol>
      {fundShare != null && (
        <div className="qb-fund">
          <p>
            <strong>{pct(fundShare)}</strong> do dinheiro público (fundos eleitoral e partidário)
            foi para candidatas, que eram <strong>{pct(m.candidaturas / totalCand)}</strong> das
            candidaturas.
          </p>
          <div className="qb-stack" aria-hidden="true">
            <i style={{ width: fundShare * 100 + '%', background: MULHERES }}>{pct(fundShare)}</i>
            <i style={{ width: (1 - fundShare) * 100 + '%', background: HOMENS }}>
              {pct(1 - fundShare)}
            </i>
          </div>
        </div>
      )}
    </>
  );
}

/* 3 — Câmaras sem vereadora (mapa interativo: Brasil → estado) */
const NO_DATA_REASON = {
  df: 'O Distrito Federal não tem câmara de vereadores: elege deputados distritais.',
  distrito: 'Fernando de Noronha é distrito estadual de Pernambuco e não tem eleição municipal.',
  sem_resultado:
    'Há candidaturas registradas, mas a base não traz o resultado (eleito ou não eleito) desta eleição.',
  sem_eleicao: 'Não houve eleição de vereador aqui neste ano: o município foi criado depois.',
};

function Councils() {
  const [ano, setAno] = useState(2024);
  const [uf, setUf] = useState('');
  const [picked, setPicked] = useState('');
  const result = useQuery(load, '/brasil/mulheres/camaras?ano=' + ano);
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
    return { index, codeByUf, missing, ranking };
  }, [data]);

  const visible = useMemo(
    () => (uf && view ? new Set([view.codeByUf[uf]]) : null),
    [uf, view],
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
      semDado: data.sem_dado.filter((m) => m.uf === uf),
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
        text:
          (data.eleitas[i] === 0
            ? 'Nenhuma vereadora'
            : `${data.eleitas[i]} vereadora${data.eleitas[i] > 1 ? 's' : ''}`) +
          ` de ${data.eleitos[i]} cadeiras.`,
        hint: uf ? null : 'Clique para abrir o estado.',
      };
    const m = view.missing.get(hover.id);
    return m
      ? { title: `${m.nome} (${m.uf})`, text: 'Sem dado: ' + NO_DATA_REASON[m.motivo], hint: null }
      : { title: 'Sem dado', text: 'Município fora da base nesta eleição.', hint: null };
  })();

  const stateName = (sigla) => sigla;
  const openState = (sigla) => {
    setUf(sigla);
    setPicked('');
  };

  return (
    <Block
      kicker="Câmaras municipais"
      title="Câmaras sem vereadora"
      lead="Em cada município, a câmara eleita teve ao menos uma mulher ou só homens? Clique em um estado para ver a lista de municípios sem nenhuma vereadora eleita."
    >
      {current && (
        <section className="qb-answer" aria-label="Câmaras sem vereadora">
          <article>
            <small>Câmaras só com homens em {ano}</small>
            <strong>{num(current.sem_vereadora)}</strong>
            <p>
              {pct(current.sem_vereadora / current.municipios)} dos {num(current.municipios)}{' '}
              municípios com resultado.
            </p>
          </article>
          <article className="qb-mini-series">
            <small>Ao longo do tempo</small>
            <ol aria-label="Câmaras sem vereadora por eleição">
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
        <label>
          Eleição
          <select value={ano} onChange={(e) => setAno(Number(e.target.value))}>
            {[2024, 2020, 2016, 2012, 2008, 2004].map((a) => (
              <option key={a}>{a}</option>
            ))}
          </select>
        </label>
        <label>
          Estado
          <select value={uf} onChange={(e) => openState(e.target.value)}>
            <option value="">Brasil inteiro</option>
            {(view?.ranking || [])
              .map((s) => s.uf)
              .sort()
              .map((s) => (
                <option key={s}>{s}</option>
              ))}
          </select>
        </label>
        <ul className="qb-legend">
          <li>
            <i className="qb-swatch" style={{ background: SEM_VEREADORA }} /> Nenhuma vereadora
          </li>
          <li>
            <i className="qb-swatch" style={{ background: COM_VEREADORA }} /> Ao menos uma
          </li>
          <li>
            <i className="qb-swatch is-hatch" /> Sem dado
          </li>
        </ul>
      </div>

      <section className="qb-explorer" aria-label="Mapa das câmaras sem vereadora">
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
            <small>Vereadores · {ano}</small>
          </nav>
          {error || result.error ? (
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
                  aria-label={`Mapa dos municípios sem vereadora eleita em ${ano}${uf ? ', ' + uf : ''}`}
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
                  {uf} · {ano}
                </small>
                <h2>
                  {num(ufTowns.sem.length)} de {num(ufTowns.total)} sem vereadora
                </h2>
                <p className="qb-note">
                  {pct(ufTowns.sem.length / (ufTowns.total || 1))} das câmaras do estado elegeram só
                  homens.
                </p>
              </header>
              {ufTowns.sem.length ? (
                <ol className="qb-town-list">
                  {ufTowns.sem.map((t) => (
                    <li key={t.id} className={t.id === picked ? 'is-active' : ''}>
                      <button type="button" onClick={() => setPicked(t.id === picked ? '' : t.id)}>
                        <span>{t.nome}</span>
                        <small>0 de {t.eleitos}</small>
                      </button>
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="qb-note">Todas as câmaras do estado elegeram ao menos uma mulher.</p>
              )}
              {ufTowns.semDado.length > 0 && (
                <>
                  <h3>Sem dado neste estado</h3>
                  <ul className="qb-nodata">
                    {ufTowns.semDado.map((m) => (
                      <li key={m.id}>
                        <b>{m.nome}</b> — {NO_DATA_REASON[m.motivo]}
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </section>
          ) : (
            <section className="qb-panel-card">
              <header>
                <small>Parcela de câmaras só com homens · {ano}</small>
                <h2>Estados</h2>
              </header>
              <ol className="qb-rank">
                {(view?.ranking || []).map((s) => (
                  <li key={s.uf}>
                    <button type="button" onClick={() => openState(s.uf)}>
                      <span>{s.uf}</span>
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
        <details className="qb-why" open>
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
            Passe o mouse sobre uma área hachurada para ver o motivo daquele município. A ausência de
            dado não significa câmara sem mulher: esses municípios ficam fora das contas.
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