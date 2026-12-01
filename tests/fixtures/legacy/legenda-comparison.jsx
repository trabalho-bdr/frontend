import { useEffect, useMemo, useRef, useState } from 'react';
import { request } from '../../../src/data/client.js';
import LegendaLocationSearch from '../../../src/components/LegendaLocationSearch.jsx';
import LegendaCandidate from '../../../src/components/LegendaCandidate.jsx';
import { states } from '../../../src/data/catalog.js';
import { readContext } from '../../../src/data/investigationContext.js';
import {
  legendaOffices as offices,
  legendaNames as names,
  electionYears,
  hasNumber,
  partySeries,
  aggregateSeries,
} from '../../../src/data/legenda.js';
import '../../../src/components/votos-legenda.css';

const count = (n) => (hasNumber(n) ? Number(n).toLocaleString('pt-BR') : '—');
const percent = (n) =>
  hasNumber(n) ? Number(n).toLocaleString('pt-BR', { maximumFractionDigits: 2 }) + '%' : '—';
const method = (r) =>
  r === 'ELEITO POR QP'
    ? 'Por QP'
    : ['ELEITO POR MÉDIA', 'ELEITO POR MEDIA'].includes(r)
      ? 'Por média'
      : 'Eleito';
const api = (name, params, signal) =>
  request('/legenda-investigacao/' + name + '?' + new URLSearchParams(params), {
    signal,
    timeout: 45000,
  });
function initialSelection(input) {
  const cargo = offices.includes(input.cargo) ? input.cargo : 'VEREADOR',
    years = electionYears(cargo),
    uf = states.some((s) => s.uf === input.uf) ? input.uf : '';
  return {
    cargo,
    ano: years.includes(Number(input.ano)) ? Number(input.ano) : years.at(-1),
    uf,
    municipio: cargo === 'VEREADOR' && uf ? String(input.municipioId || '') : '',
    municipioNome: input.municipioNome || '',
  };
}
function useQuery(name, params, enabled = true, revision = 0) {
  const key = JSON.stringify(params),
    [value, setValue] = useState({ key: null, loading: enabled, data: null, error: false });
  useEffect(() => {
    const controller = new AbortController();
    setValue({ key, loading: enabled, data: null, error: false });
    if (enabled)
      api(name, JSON.parse(key), controller.signal)
        .then((data) => setValue({ key, loading: false, data, error: false }))
        .catch(() => {
          if (!controller.signal.aborted)
            setValue({ key, loading: false, data: null, error: true });
        });
    return () => controller.abort();
  }, [name, key, enabled, revision]);
  return value.key === key ? value : { loading: enabled, data: null, error: false };
}
function QueryMessage({ query, onRetry }) {
  return query.loading ? (
    <p className="vl-state" role="status">
      Carregando…
    </p>
  ) : query.error ? (
    <p className="vl-state" role="alert">
      Consulta indisponível. <button onClick={onRetry}>Tentar novamente</button>
    </p>
  ) : null;
}

function ComparisonTable({ rows, cargo, ano, expanded, onYear, onOpen, renderDetail }) {
  const series = useMemo(() => partySeries(rows, cargo), [rows, cargo]);
  const years = [...new Set(rows.map((r) => Number(r.ano)))]
    .filter((y) => electionYears(cargo).includes(y))
    .sort((a, b) => a - b);
  if (!series.length) return null;
  return (
    <div className="vl-comparison-scroll">
      <table
        className="vl-comparison-table"
        style={{ minWidth: Math.max(540, 180 + years.length * 170) }}
      >
        <caption className="vl-sr-only">
          Votos de legenda dentro da votação de cada partido, por eleição
        </caption>
        <colgroup>
          <col className="vl-party-column" />
          {years.map((y) => (
            <col key={y} />
          ))}
          <col className="vl-expand-column" />
        </colgroup>
        <thead>
          <tr>
            <th scope="col">Partido</th>
            {years.map((year) => (
              <th scope="col" key={year}>
                <button type="button" aria-pressed={ano === year} onClick={() => onYear(year)}>
                  {year}
                </button>
              </th>
            ))}
            <th scope="col">
              <span className="vl-sr-only">Abrir detalhe</span>
            </th>
          </tr>
        </thead>
        {series.map((p) => (
          <tbody key={p.id}>
            <tr className={expanded === p.id ? 'vl-selected-party' : ''}>
              <th scope="row">
                <button
                  type="button"
                  className="vl-name-button"
                  aria-expanded={expanded === p.id}
                  aria-controls={'vl-detail-' + p.id}
                  onClick={() => onOpen(p.id)}
                >
                  {p.name}
                </button>
              </th>
              {years.map((year) => {
                const point = p.points.find((r) => r.ano === year),
                  value = point?.valor,
                  evidence = rows.find(
                    (r) => String(r.id_partido) === p.id && Number(r.ano) === year,
                  ),
                  total =
                    evidence && hasNumber(evidence.legenda) && hasNumber(evidence.nominais)
                      ? Number(evidence.legenda) + Number(evidence.nominais)
                      : null;
                return (
                  <td key={year}>
                    <button
                      type="button"
                      className="vl-value-button"
                      title={
                        hasNumber(value)
                          ? `${count(evidence.legenda)} votos na legenda ÷ ${count(total)} votos válidos do próprio partido, em ${year}.`
                          : 'Percentual indisponível nesta eleição.'
                      }
                      aria-label={`${p.name}, ${year}: ${hasNumber(value) ? percent(value) + ' de legenda' : 'sem percentual disponível'}. Abrir detalhe.`}
                      onClick={() => {
                        onYear(year);
                        onOpen(p.id, true);
                      }}
                    >
                      <strong>{percent(value)}</strong>
                      {hasNumber(value) ? (
                        <span
                          className="vl-percent-track"
                          role="img"
                          aria-label={`${percent(value)} de votos de legenda; escala de 0 a 100%`}
                        >
                          <i style={{ width: Number(value) + '%' }} />
                        </span>
                      ) : (
                        <span className="vl-no-value">Sem dado</span>
                      )}
                    </button>
                  </td>
                );
              })}
              <td>
                <button
                  type="button"
                  className="vl-expand-button"
                  aria-label={(expanded === p.id ? 'Fechar' : 'Abrir') + ' ' + p.name}
                  aria-expanded={expanded === p.id}
                  aria-controls={'vl-detail-' + p.id}
                  onClick={() => onOpen(p.id)}
                >
                  {expanded === p.id ? '−' : '+'}
                </button>
              </td>
            </tr>
            {expanded === p.id && (
              <tr>
                <td colSpan={years.length + 2} className="vl-detail-cell">
                  <div id={'vl-detail-' + p.id}>{renderDetail(p)}</div>
                </td>
              </tr>
            )}
          </tbody>
        ))}
      </table>
    </div>
  );
}

function TerritoryList({ scope, partido, onChoose }) {
  const [revision, setRevision] = useState(0),
    nivel = scope.cargo === 'VEREADOR' && scope.uf ? 'municipios' : 'estados';
  const query = useQuery(
    'territorios',
    { ano: scope.ano, cargo: scope.cargo, uf: scope.uf, nivel, partido },
    true,
    revision,
  );
  return (
    <div className="vl-territories">
      <QueryMessage query={query} onRetry={() => setRevision((n) => n + 1)} />
      {query.data?.rows.map((r) => (
        <button
          key={r.id}
          onClick={() =>
            onChoose({
              uf: r.uf,
              municipio: nivel === 'municipios' ? r.id : '',
              municipioNome: nivel === 'municipios' ? r.nome : '',
            })
          }
        >
          <span>
            {nivel === 'municipios' ? r.nome : states.find((s) => s.uf === r.uf)?.nome || r.nome}
          </span>
          <small>
            {count(
              r.nominais == null || r.legenda == null
                ? null
                : Number(r.nominais) + Number(r.legenda),
            )}{' '}
            votos
          </small>
          <strong>{count(r.cadeiras)} cadeiras</strong>
        </button>
      ))}
      {query.data && !query.data.rows.length && (
        <p className="vl-foot">Sem territórios disponíveis.</p>
      )}
    </div>
  );
}

function Ranking({ scope, parties, partido, onParty, onChoose }) {
  const [revision, setRevision] = useState(0);
  const [level, setLevel] = useState('estados');
  const municipal = level === 'municipios' && Boolean(scope.uf) && scope.cargo === 'VEREADOR';
  const query = useQuery(
    'territorios',
    {
      ano: scope.ano,
      cargo: scope.cargo,
      uf: municipal ? scope.uf : '',
      nivel: municipal ? 'municipios' : 'estados',
      partido: partido || '',
    },
    true,
    revision,
  );
  const ranked = (query.data?.rows || [])
    .filter((r) => hasNumber(r.valor))
    .sort((a, b) => Number(b.valor) - Number(a.valor));
  const maximum = Math.max(
    5,
    Math.ceil(Math.max(0, ...ranked.map((r) => Number(r.valor))) / 5) * 5,
  );
  return (
    <section className="vl-ranking" aria-labelledby="vl-ranking-title">
      <div className="vl-rank-heading">
        <h3 id="vl-ranking-title">Comparar territórios</h3>
        <label>
          Partido
          <select value={partido || ''} onChange={(e) => onParty(e.target.value || null)}>
            <option value="">Todos os partidos</option>
            {parties.map((p) => (
              <option key={p.id_partido} value={p.id_partido}>
                {p.partido}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="vl-levels" aria-label="Nível territorial">
        <button aria-pressed={!municipal} onClick={() => setLevel('estados')}>
          Estados
        </button>
        <button
          aria-pressed={municipal}
          disabled={!scope.uf || scope.cargo !== 'VEREADOR'}
          onClick={() => setLevel('municipios')}
        >
          Municípios
        </button>
        <span>
          {scope.ano}
          {municipal ? ' / ' + scope.uf : ''}
        </span>
      </div>
      <p className="vl-foot">
        Legenda ÷ votos válidos{partido ? ' do partido selecionado' : ' de todos os partidos'}.
      </p>
      {!scope.uf && scope.cargo === 'VEREADOR' && (
        <p className="vl-foot">Selecione um estado para comparar seus municípios.</p>
      )}
      <QueryMessage query={query} onRetry={() => setRevision((n) => n + 1)} />
      <div className="vl-ranking-list">
        {ranked.map((r) => (
          <button
            className="vl-rank-row"
            key={r.id}
            onClick={() =>
              onChoose({
                uf: r.uf,
                municipio: municipal ? r.id : '',
                municipioNome: municipal ? r.nome : '',
              })
            }
          >
            <strong>
              {municipal ? r.nome : states.find((s) => s.uf === r.uf)?.nome || r.nome}
            </strong>
            <span className="vl-rank-track">
              <i style={{ width: (Number(r.valor) / maximum) * 100 + '%' }} />
            </span>
            <b>{percent(r.valor)}</b>
            <span aria-hidden="true">›</span>
          </button>
        ))}
      </div>
      {ranked.length > 0 && (
        <div className="vl-rank-axis">
          <span>0%</span>
          <span>{percent(maximum / 2)}</span>
          <span>{percent(maximum)}</span>
        </div>
      )}
      {query.data && !ranked.length && <p className="vl-foot">Nenhum percentual disponível.</p>}
      <p className="vl-foot">
        {municipal
          ? 'Municípios disponíveis no estado.'
          : 'Estados disponíveis no acervo; não representa todo o Brasil.'}
      </p>
    </section>
  );
}

function PartyComparison({ rows, cargo, ano, expanded, onYear, onOpen }) {
  const series = partySeries(rows, cargo);
  const years = [...new Set(rows.map((r) => Number(r.ano)))]
    .filter((y) => electionYears(cargo).includes(y))
    .sort((a, b) => a - b);
  if (years.length !== 2)
    return (
      <ComparisonTable
        rows={rows}
        cargo={cargo}
        ano={ano}
        expanded={expanded}
        onYear={onYear}
        onOpen={onOpen}
        renderDetail={() => null}
      />
    );
  const maximum = Math.max(
    5,
    Math.ceil(
      Math.max(
        0,
        ...series.flatMap((p) =>
          p.points.filter((r) => hasNumber(r.valor)).map((r) => Number(r.valor)),
        ),
      ) / 5,
    ) * 5,
  );
  return (
    <div className="vl-dot-chart">
      <div className="vl-dot-legend">
        {years.map((year, i) => (
          <button key={year} aria-pressed={ano === year} onClick={() => onYear(year)}>
            <i className={i ? 'vl-dot-filled' : ''} />
            {year}
          </button>
        ))}
      </div>
      <div className="vl-dot-head">
        <span>Partido</span>
        <span>% de legenda nos votos do partido</span>
      </div>
      {series.map((p) => {
        const points = years
          .map((y) => p.points.find((r) => r.ano === y))
          .map((r) => (hasNumber(r?.valor) ? Number(r.valor) : null));
        return (
          <button
            className={'vl-dot-row ' + (expanded === p.id ? 'vl-dot-selected' : '')}
            key={p.id}
            aria-pressed={expanded === p.id}
            onClick={() => onOpen(p.id, true)}
          >
            <strong>{p.name}</strong>
            <span className="vl-dot-plot">
              {points.every((v) => v !== null) && (
                <i
                  className="vl-dot-connector"
                  style={{
                    left: (Math.min(...points) / maximum) * 100 + '%',
                    width: (Math.abs(points[1] - points[0]) / maximum) * 100 + '%',
                  }}
                />
              )}
              {points.map((v, i) =>
                v === null ? null : (
                  <span
                    key={i}
                    className={'vl-dot-point ' + (i ? 'vl-dot-current' : '')}
                    style={{ left: (v / maximum) * 100 + '%' }}
                    title={`${p.name}, ${years[i]}: ${percent(v)}`}
                  >
                    <b>{percent(v)}</b>
                  </span>
                ),
              )}
            </span>
            <span className="vl-sr-only">
              {years
                .map((y, i) => `${y}: ${points[i] === null ? 'sem dado' : percent(points[i])}`)
                .join('; ')}
            </span>
          </button>
        );
      })}
      <div className="vl-dot-axis">
        {[0, 1, 2, 3].map((i) => (
          <span key={i} style={{ left: (i / 3) * 100 + '%' }}>
            {percent((maximum * i) / 3)}
          </span>
        ))}
      </div>
      <p className="vl-foot">
        Ponto vazio: {years[0]}. Ponto preenchido: {years[1]}. Sem ponto indica ausência de dados.
      </p>
    </div>
  );
}

function VoteComposition({ party }) {
  if (!hasNumber(party.legenda) || !hasNumber(party.nominais)) return null;
  const total = Number(party.legenda) + Number(party.nominais);
  if (!total) return null;
  const rate = (Number(party.legenda) / total) * 100;
  return (
    <div className="vl-vote-composition">
      <div
        className="vl-stack"
        role="img"
        aria-label={`${percent(100 - rate)} nominais; ${percent(rate)} de legenda`}
      >
        <span style={{ width: 100 - rate + '%' }} />
        <i style={{ width: rate + '%' }} />
      </div>
      <div className="vl-stack-labels">
        <span>{percent(100 - rate)} nominais</span>
        <span>{percent(rate)} de legenda</span>
      </div>
    </div>
  );
}

export { default } from '../../../src/components/LegendaStory.jsx';
