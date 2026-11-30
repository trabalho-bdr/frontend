import { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  LabelList,
} from 'recharts';
import SearchSelect from '../catalog/SearchSelect.jsx';
import { readContext } from '../data/investigationContext.js';
import {
  loadOptions,
  loadTowns,
  loadOrientation,
  orientationKey,
} from '../features/questions/brasil/api.js';
import useQuery from '../features/questions/brasil/useQuery.js';
import { AXES, axisOf, pct, num } from '../features/questions/brasil/format.js';
import {
  HatchDefs,
  Legend,
  Status,
  Block,
  DataTable,
  Method,
  Swatch,
} from '../features/questions/brasil/Parts.jsx';
import { CARGO_IDS } from '../features/questions/brasil/scope.js';
import BiasMap from '../features/questions/brasil/BiasMap.jsx';
import './question-brasil.css';

function initialScope() {
  const ctx = readContext();
  const cargo = CARGO_IDS[String(ctx.cargo || '').toUpperCase()] || 13;
  return { cargo, regiao: '', uf: '', municipio: '' };
}

export default function QuestionSevenShell() {
  const [scope, setScope] = useState(initialScope);
  const options = useQuery(loadOptions, 'opcoes');
  const towns = useQuery(loadTowns, scope.uf);
  const result = useQuery(loadOrientation, orientationKey(scope));
  const change = (patch) => setScope((s) => ({ ...s, ...patch }));
  const estados = (options.data?.estados || []).filter(
    (e) => !scope.regiao || e.regiao === scope.regiao,
  );
  const placeName = scope.municipio
    ? towns.data?.find((t) => t.id === scope.municipio)?.nome
    : scope.uf
      ? options.data?.estados.find((e) => e.uf === scope.uf)?.nome
      : scope.regiao || 'Brasil';

  return (
    <div className="qb-shell">
      <HatchDefs />
      <header className="qb-head">
        <span>ARQUIVO DA DEMOCRACIA / INVESTIGAÇÃO 07</span>
        <h1>Viés político</h1>
        <p>
          Como a orientação político-partidária dos municípios e regiões varia ou se mantém ao longo
          do tempo?
        </p>
      </header>

      <section className="qb-filters" aria-label="Recorte da investigação">
        <h2>Recorte</h2>
        <div>
          <label>
            Cargo
            <select value={scope.cargo} onChange={(e) => change({ cargo: Number(e.target.value) })}>
              {(options.data?.cargos || [{ id: scope.cargo, nome: 'Carregando…' }])
                .filter((c) => c.anos_orientacao?.length !== 0)
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nome}
                  </option>
                ))}
            </select>
          </label>
          <label>
            Região
            <select
              value={scope.regiao}
              onChange={(e) => change({ regiao: e.target.value, uf: '', municipio: '' })}
            >
              <option value="">Todas as regiões</option>
              {(options.data?.regioes || []).map((r) => (
                <option key={r}>{r}</option>
              ))}
            </select>
          </label>
          <label>
            Estado
            <select
              value={scope.uf}
              onChange={(e) => change({ uf: e.target.value, municipio: '' })}
            >
              <option value="">Todos os estados</option>
              {estados.map((e) => (
                <option key={e.uf} value={e.uf}>
                  {e.nome}
                </option>
              ))}
            </select>
          </label>
          {scope.uf && (
            <div className="qb-search">
              <SearchSelect
                label="Município"
                value={scope.municipio}
                options={[
                  { value: '', label: 'Todos os municípios' },
                  ...(towns.data || []).map((t) => ({ value: t.id, label: t.nome })),
                ]}
                onChange={(municipio) => change({ municipio })}
                showResultCount
              />
            </div>
          )}
        </div>
      </section>

      <Status result={result} label="a orientação partidária deste recorte">
        {(data) => (
          <OrientationStory
            data={data}
            place={placeName}
            cargoId={scope.cargo}
            scope={scope}
            estados={options.data?.estados || []}
            onSelect={(patch) => change({ regiao: '', ...patch })}
          />
        )}
      </Status>
    </div>
  );
}

function OrientationStory({ data, place, cargoId, scope, estados, onSelect }) {
  const { serie, partes, estabilidade, escopo, metodo } = data;
  const chart = useMemo(
    () =>
      serie.map((s) => ({
        ano: s.ano,
        votos: s.votos,
        ...Object.fromEntries(AXES.map((a) => [a.key, (s.participacao[a.key] || 0) * 100])),
      })),
    [serie],
  );
  if (!serie.length) return <p className="qb-state">Não há votos registrados para este recorte.</p>;

  const first = serie[0],
    last = serie[serie.length - 1];
  const leader = (s) => {
    const classified = AXES.filter((a) => a.key !== 'SEM CLASSIFICACAO');
    return classified.reduce((best, a) =>
      (s.participacao[a.key] || 0) > (s.participacao[best.key] || 0) ? a : best,
    );
  };
  const lastLeader = leader(last);
  const shifts = AXES.filter((a) => a.key !== 'SEM CLASSIFICACAO')
    .map((a) => ({
      axis: a,
      delta: (last.participacao[a.key] || 0) - (first.participacao[a.key] || 0),
    }))
    .sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));
  const shift = shifts[0];
  const leaders = serie.map((s) => ({ ano: s.ano, axis: leader(s) }));
  const leaderChanges = leaders.filter(
    (l, i) => i && l.axis.key !== leaders[i - 1].axis.key,
  ).length;
  const unclassifiedPeak = Math.max(...serie.map((s) => s.participacao['SEM CLASSIFICACAO'] || 0));

  return (
    <>
      <section className="qb-answer" aria-label="Resposta em números">
        <article>
          <small>Eixo mais votado em {last.ano}</small>
          <strong>
            <Swatch item={lastLeader} /> {lastLeader.label}
          </strong>
          <p>
            {pct(last.participacao[lastLeader.key])} dos votos em {place}.
          </p>
        </article>
        <article>
          <small>
            Maior variação ({first.ano}–{last.ano})
          </small>
          <strong>
            {shift.delta >= 0 ? '+' : '−'}
            {Math.abs(shift.delta * 100).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} p.p.
          </strong>
          <p>
            {shift.axis.label}: de {pct(first.participacao[shift.axis.key] || 0)} para{' '}
            {pct(last.participacao[shift.axis.key] || 0)}.
          </p>
        </article>
        {estabilidade ? (
          <article>
            <small>Municípios que mantiveram o eixo líder</small>
            <strong>
              {pct(estabilidade.mesmo_lider_sempre / (estabilidade.observados_em_todas || 1))}
            </strong>
            <p>
              {num(estabilidade.mesmo_lider_sempre)} de {num(estabilidade.observados_em_todas)}{' '}
              municípios tiveram o mesmo eixo mais votado em todas as eleições.
            </p>
          </article>
        ) : (
          <article>
            <small>Trocas de eixo líder</small>
            <strong>{leaderChanges}</strong>
            <p>Em {serie.length} eleições, entre os eixos classificados.</p>
          </article>
        )}
      </section>

      <Block
        kicker={`${escopo.cargo} · ${place} · municípios`}
        title="Viés político por município"
        lead="Cada município recebe um índice de −1 a +1 pela média dos votos nos eixos dos partidos: quanto mais vermelho, mais votos em partidos de esquerda; quanto mais azul, mais votos em partidos de direita."
      >
        <BiasMap
          cargo={cargoId}
          anos={serie.map((s) => s.ano)}
          scope={scope}
          estados={estados}
          onSelect={onSelect}
        />
      </Block>

      <Block
        kicker={`${escopo.cargo} · ${place}`}
        title="Como os votos se dividiram entre os eixos"
        lead="Cada barra soma 100% dos votos válidos da eleição. Faixas que crescem ou encolhem mostram mudança; faixas estáveis mostram continuidade."
      >
        <Legend items={AXES} />
        <div
          className="qb-chart"
          role="img"
          aria-label={`Participação de cada eixo nos votos de ${place}, de ${first.ano} a ${last.ano}`}
        >
          <ResponsiveContainer width="100%" height={340}>
            <BarChart
              data={chart}
              margin={{ top: 8, right: 8, left: -12, bottom: 0 }}
              barCategoryGap="22%"
            >
              <CartesianGrid vertical={false} stroke="#e4dccd" />
              <XAxis
                dataKey="ano"
                tickLine={false}
                axisLine={{ stroke: '#988e7b' }}
                tick={{ fill: '#4d463b', fontSize: 12 }}
              />
              <YAxis
                domain={[0, 100]}
                ticks={[0, 25, 50, 75, 100]}
                tickFormatter={(v) => v + '%'}
                tickLine={false}
                axisLine={false}
                tick={{ fill: '#70634e', fontSize: 12 }}
              />
              <Tooltip content={<AxisTooltip />} cursor={{ fill: 'rgba(112, 99, 78, .08)' }} />
              {AXES.map((a) => (
                <Bar
                  key={a.key}
                  dataKey={a.key}
                  stackId="1"
                  fill={a.color}
                  stroke="#fffdf8"
                  strokeWidth={1.5}
                  isAnimationActive={false}
                >
                  <LabelList
                    dataKey={a.key}
                    position="center"
                    formatter={(v) => (v >= 9 ? Math.round(v) + '%' : '')}
                    fill={
                      ['ESQUERDA', 'DIREITA', 'CENTRO-DIREITA'].includes(a.key)
                        ? '#fffdf8'
                        : '#2b2924'
                    }
                    fontSize={11}
                  />
                </Bar>
              ))}
            </BarChart>
          </ResponsiveContainer>
        </div>
        <DataTable
          caption={`Participação por eixo — ${escopo.cargo}, ${place}`}
          head={['Ano', ...AXES.map((a) => a.label), 'Votos']}
          rows={serie.map((s) => [
            s.ano,
            ...AXES.map((a) => pct(s.participacao[a.key], 1)),
            num(s.votos),
          ])}
        />
      </Block>

      {partes.length > 0 && (
        <Block
          kicker={escopo.nivel === 'brasil' ? 'Regiões' : 'Estados da região'}
          title={
            escopo.nivel === 'brasil'
              ? 'Cada região, eleição a eleição'
              : 'Cada estado, eleição a eleição'
          }
          lead="Em cada eleição: o eixo mais votado, a parcela dele e, na barra, a divisão completa entre os eixos. Passe o cursor para ver os números."
        >
          <LeaderGrid partes={partes} anos={serie.map((s) => s.ano)} />
        </Block>
      )}

      {estabilidade ? (
        <Block
          kicker="Municípios"
          title="Mudou ou se manteve?"
          lead={`Parcela dos municípios em que o eixo mais votado mudou de uma eleição para a seguinte (${num(estabilidade.municipios)} municípios observados).`}
        >
          <Transitions items={estabilidade.transicoes} />
        </Block>
      ) : (
        <Block
          kicker="Município"
          title="Eixo mais votado em cada eleição"
          lead="Sequência do eixo classificado com mais votos."
        >
          <ol className="qb-timeline">
            {leaders.map((l) => (
              <li key={l.ano}>
                <span>{l.ano}</span>
                <strong>
                  <Swatch item={l.axis} /> {l.axis.label}
                </strong>
              </li>
            ))}
          </ol>
        </Block>
      )}

      <Method
        items={[
          'Eixos vêm da tabela Orientacao_Partidaria da base (24 siglas atuais). A classificação é da fonte: ela situa MDB, PSD, PP, PSDB, UNIÃO e REPUBLICANOS em centro-esquerda, o que explica o peso desse eixo.',
          metodo.renomeacoes_herdadas.length
            ? `Siglas antigas herdam o eixo da sigla atual quando houve só renomeação: ${metodo.renomeacoes_herdadas.join(', ')}. Fusões não herdam.`
            : null,
          `Partidos extintos, fundidos ou fora da classificação ficam em “sem classificação” (até ${pct(unclassifiedPeak)} dos votos em um ano deste recorte). Mudanças que envolvem esse grupo não indicam necessariamente troca de orientação.`,
          'Votos nominais + legenda no 1º turno de eleições ordinárias. Eleições suplementares ficam de fora.',
          'O eixo descreve o partido, não o eleitor: a análise não infere a ideologia de quem votou.',
        ]}
      />
    </>
  );
}

function AxisTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  const row = payload[0].payload;
  return (
    <div className="qb-tooltip">
      <strong>{label}</strong>
      <ul>
        {[...AXES].reverse().map((a) => (
          <li key={a.key}>
            <Swatch item={a} /> {a.label}{' '}
            <b>{(row[a.key] || 0).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%</b>
          </li>
        ))}
      </ul>
      <small>{num(row.votos)} votos</small>
    </div>
  );
}

function LeaderGrid({ partes, anos }) {
  return (
    <div className="qb-grid-wrap">
      <div className="qb-grid" style={{ '--qb-cols': anos.length }}>
        <span aria-hidden="true" />
        {anos.map((a) => (
          <span key={a} className="qb-grid-year" aria-hidden="true">
            {a}
          </span>
        ))}
        {partes.map((p) => (
          <div key={p.nome} className="qb-grid-row" role="group" aria-label={p.nome}>
            <strong>{p.nome}</strong>
            {anos.map((ano) => {
              const cell = p.anos.find((x) => x.ano === ano);
              if (!cell)
                return (
                  <span key={ano} className="qb-cell is-empty" aria-label={`${ano}: sem dados`}>
                    —
                  </span>
                );
              const axis = axisOf(cell.eixo);
              const detail = AXES.map(
                (a) => `${a.label}: ${pct(cell.participacao_eixos[a.key] || 0)}`,
              ).join('\n');
              return (
                <span
                  key={ano}
                  title={`${p.nome} · ${ano}\n${detail}`}
                  aria-label={`${ano}: ${axis.label} lidera com ${pct(cell.participacao)}`}
                  className="qb-cell"
                >
                  <small>
                    <Swatch item={axis} /> {axis.label}
                  </small>
                  <b>{pct(cell.participacao)}</b>
                  <span className="qb-mini" aria-hidden="true">
                    {AXES.map((a) =>
                      cell.participacao_eixos[a.key] ? (
                        <i
                          key={a.key}
                          className={a.key === 'SEM CLASSIFICACAO' ? 'is-hatch' : ''}
                          style={{
                            width: cell.participacao_eixos[a.key] * 100 + '%',
                            background: a.key === 'SEM CLASSIFICACAO' ? undefined : a.color,
                          }}
                        />
                      ) : null,
                    )}
                  </span>
                </span>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}

function Transitions({ items }) {
  return (
    <>
      <ul className="qb-legend">
        <li>
          <i className="qb-swatch" style={{ background: '#713d32' }} />
          Troca entre eixos classificados
        </li>
        <li>
          <i className="qb-swatch is-hatch" />
          Troca envolvendo “sem classificação”
        </li>
      </ul>
      <ol className="qb-transitions">
        {items.map((t) => {
          const total = t.municipios || 1;
          const real = (t.mudaram - t.mudaram_com_sem_classificacao) / total;
          const other = t.mudaram_com_sem_classificacao / total;
          return (
            <li key={t.de}>
              <span>
                {t.de} → {t.para}
              </span>
              <div
                className="qb-track"
                title={`${num(t.mudaram)} de ${num(t.municipios)} municípios mudaram de eixo líder`}
              >
                <i style={{ width: real * 100 + '%' }} />
                <i className="is-hatch" style={{ width: other * 100 + '%' }} />
              </div>
              <b>{pct(t.mudaram / total)}</b>
              <small>{pct(real)} entre eixos classificados</small>
            </li>
          );
        })}
      </ol>
    </>
  );
}
