import { useEffect, useMemo, useRef, useState } from 'react';
import { request } from '../data/client.js';
import LegendaLocationSearch from './LegendaLocationSearch.jsx';
import LegendaCandidate from './LegendaCandidate.jsx';
import { states } from '../data/catalog.js';
import { readContext } from '../data/investigationContext.js';
import {
  legendaOffices as offices,
  legendaNames as names,
  electionYears,
  hasNumber,
  partySeries,
  rankExtremes,
} from '../data/legenda.js';
import './votos-legenda.css';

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

function Ranking({ scope, parties, onChoose }) {
  const [open, setOpen] = useState(false),
    [partido, setPartido] = useState(''),
    [revision, setRevision] = useState(0);
  const chosen = parties.some((p) => String(p.id_partido) === partido) ? partido : '';
  const municipal = Boolean(scope.uf) && scope.cargo === 'VEREADOR';
  const query = useQuery(
    'territorios',
    {
      ano: scope.ano,
      cargo: scope.cargo,
      uf: municipal ? scope.uf : '',
      nivel: municipal ? 'municipios' : 'estados',
      partido: chosen,
    },
    open,
    revision,
  );
  const groups = rankExtremes(query.data?.rows || []),
    maximum = Math.max(
      1,
      ...(query.data?.rows || []).filter((r) => hasNumber(r.valor)).map((r) => Number(r.valor)),
    );
  const list = (title, rows, low) => (
    <div className={low ? 'vl-rank-low' : ''}>
      <h5>
        {rows.length} {title}
      </h5>
      {rows.map((r, i) => (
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
          <small>{i + 1}</small>
          <span>
            <strong>
              {municipal ? r.nome : states.find((s) => s.uf === r.uf)?.nome || r.nome}
            </strong>
            <i className="vl-rank-track">
              <i style={{ width: (Number(r.valor) / maximum) * 100 + '%' }} />
            </i>
          </span>
          <b>{percent(r.valor)}</b>
        </button>
      ))}
    </div>
  );
  return (
    <details className="vl-ranking" onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>
        <span>Comparar territórios</span>
        <small>
          {municipal ? 'Municípios' : 'Estados'} / {scope.ano}
        </small>
      </summary>
      <div className="vl-rank-heading">
        <h4>Onde o voto de legenda tem mais peso?</h4>
        <label>
          Ordenar por
          <select value={chosen} onChange={(e) => setPartido(e.target.value)}>
            <option value="">Agregado de todos os partidos</option>
            {parties.map((p) => (
              <option key={p.id_partido} value={p.id_partido}>
                {p.partido}
              </option>
            ))}
          </select>
        </label>
      </div>
      <QueryMessage query={query} onRetry={() => setRevision((n) => n + 1)} />
      {query.data && groups.count > 1 && (
        <div className="vl-rank-grid">
          {list('maiores percentuais', groups.top, false)}
          {list('menores percentuais', groups.bottom, true)}
        </div>
      )}
      {groups.single.map((r) => (
        <p key={r.id} className="vl-foot">
          Somente um território com valor: {r.nome}, {percent(r.valor)}.
        </p>
      ))}
      {query.data && !groups.count && <p className="vl-foot">Nenhum percentual disponível.</p>}
      <p className="vl-foot">
        Legenda ÷ (legenda + nominais){chosen ? ' do partido selecionado' : ''}. Mesma escala nas
        barras.{' '}
        {municipal
          ? 'Municípios disponíveis no estado.'
          : 'Seis UFs do acervo; não é um ranking nacional.'}
        {scope.cargo !== 'VEREADOR' ? ' Deputados: comparação estadual.' : ''}
      </p>
    </details>
  );
}

export default function VotosLegenda({ initialScope: providedScope }) {
  const [scope, setScope] = useState(() => initialSelection(providedScope || readContext())),
    [revision, setRevision] = useState(0),
    [expanded, setExpanded] = useState(null),
    [person, setPerson] = useState(null),
    [pairIndex, setPairIndex] = useState(0);
  const comparison = useRef(null);
  const single = Boolean(scope.uf) && (scope.cargo !== 'VEREADOR' || Boolean(scope.municipio));
  const history = useQuery(
    'historico-partidos',
    { cargo: scope.cargo, uf: scope.uf, municipio: scope.municipio },
    true,
    revision,
  );
  const results = useQuery(
    single ? 'disputa' : 'resumo',
    { ano: scope.ano, cargo: scope.cargo, uf: scope.uf, municipio: scope.municipio },
    expanded !== null,
    revision,
  );
  const rows = history.data?.rows || [];
  const historyParties = useMemo(
    () =>
      [...new Map(rows.map((r) => [String(r.id_partido), r])).values()].sort((a, b) =>
        String(a.partido).localeCompare(String(b.partido), 'pt-BR'),
      ),
    [rows],
  );
  const selected = (results.data?.partidos || []).find((p) => String(p.id_partido) === expanded);
  const stateName = states.find((s) => s.uf === scope.uf)?.nome;
  const location = scope.municipio
    ? scope.municipioNome || 'Município selecionado'
    : stateName || 'Seis estados disponíveis';
  const yearChoices = [...new Set(rows.map((r) => Number(r.ano)))]
    .filter((y) => electionYears(scope.cargo).includes(y))
    .sort((a, b) => a - b);
  const change = (patch, keep = null) => {
    setScope((s) => ({ ...s, ...patch }));
    setExpanded(keep);
    setPerson(null);
    setPairIndex(0);
  };
  const selectYear = (ano) => {
    setScope((s) => ({ ...s, ano }));
    setPerson(null);
    setPairIndex(0);
  };
  const openParty = (id, force = false) => {
    setExpanded((current) => (force ? id : current === id ? null : id));
    setPerson(null);
    setPairIndex(0);
  };
  useEffect(() => {
    if (!yearChoices.length || yearChoices.includes(scope.ano)) return;
    setScope((s) => ({ ...s, ano: yearChoices.at(-1) }));
  }, [history.data]);
  useEffect(() => {
    const controller = new AbortController();
    if (!scope.municipio || scope.municipioNome) return;
    request('/municipios?' + new URLSearchParams({ uf: scope.uf, limit: 1500 }), {
      signal: controller.signal,
    })
      .then((rows) => {
        const found = rows.find((r) => String(r.id) === scope.municipio);
        if (found) setScope((s) => ({ ...s, municipioNome: found.nome }));
      })
      .catch(() => {});
    return () => controller.abort();
  }, [scope.uf, scope.municipio, scope.municipioNome]);
  const allPairs = results.data?.comparacoes || [],
    pairs =
      person === 'all'
        ? allPairs
        : allPairs.filter(
            (p) =>
              String(p.eleito.id) === String(person) || String(p.nao_eleito.id) === String(person),
          ),
    pair = pairs[pairIndex % Math.max(pairs.length, 1)];
  const maximum = Math.max(
    1,
    ...(results.data?.partidos || [])
      .flatMap((p) => p.eleitos || [])
      .map((c) => Number(c.votos || 0)),
    ...allPairs.map((p) => Number(p.nao_eleito.votos || 0)),
  );
  const compare = (id) => {
    setPerson(id);
    setPairIndex(0);
    setTimeout(() => comparison.current?.focus(), 0);
  };
  const comparisonRow = (c, out) => (
    <div className={'vl-pair-row ' + (out ? 'vl-out' : '')}>
      <LegendaCandidate candidate={c} year={scope.ano}>
        <span>
          {c.partido} / {out ? 'Não eleito' : method(c.resultado)}
        </span>
      </LegendaCandidate>
      <div className="vl-meter">
        <i style={{ width: (Number(c.votos || 0) / maximum) * 100 + '%' }} />
      </div>
      <b>{count(c.votos)} votos</b>
    </div>
  );
  const detail = (p) => (
    <section className="vl-party-detail" aria-label={'Cadeiras de ' + p.name}>
      <div className="vl-heading">
        <h4>
          {p.name} / {scope.ano}
        </h4>
        <button
          className="vl-close-detail"
          onClick={() => {
            setExpanded(null);
            setPerson(null);
          }}
        >
          Fechar
        </button>
      </div>
      <p className="vl-foot">
        {location} /{' '}
        {single
          ? 'uma única disputa'
          : scope.cargo === 'VEREADOR'
            ? 'soma de disputas municipais'
            : 'soma de disputas estaduais'}
      </p>
      <QueryMessage query={results} onRetry={() => setRevision((n) => n + 1)} />
      {results.data &&
        (selected ? (
          <>
            <div className="vl-detail-summary">
              <span>
                <b>{count(single ? selected.eleitos.length : selected.cadeiras)}</b> cadeiras
              </span>
              <span>
                <b>
                  {count(
                    hasNumber(selected.legenda) && hasNumber(selected.nominais)
                      ? Number(selected.legenda) + Number(selected.nominais)
                      : null,
                  )}
                </b>{' '}
                votos totais
              </span>
              <span>
                <b>{count(selected.legenda)}</b> de legenda
              </span>
            </div>
            {single ? (
              <>
                {selected.eleitos.length ? (
                  <div className="vl-seats">
                    {selected.eleitos.map((c) => (
                      <button key={c.id} onClick={() => compare(c.id)}>
                        <LegendaCandidate candidate={c} year={scope.ano}>
                          <b>{count(c.votos)} votos</b>
                          <span>{method(c.resultado)}</span>
                        </LegendaCandidate>
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className="vl-foot">Nenhum eleito registrado.</p>
                )}
                {allPairs.length > 0 && (
                  <button className="vl-compare-action" onClick={() => compare('all')}>
                    Comparar resultados
                  </button>
                )}
              </>
            ) : (
              <TerritoryList
                scope={scope}
                partido={p.id}
                onChoose={(patch) => change(patch, p.id)}
              />
            )}
          </>
        ) : (
          <p className="vl-foot">
            Sem dados deste partido para {scope.ano}. Selecione outra eleição na tabela.
          </p>
        ))}
      {single && person && (
        <div
          className="vl-comparison"
          onKeyDown={(e) => {
            if (e.key === 'Escape') setPerson(null);
          }}
        >
          <div className="vl-heading">
            <h4 ref={comparison} tabIndex={-1}>
              Mais votos, resultados diferentes
            </h4>
            <button className="vl-close-detail" onClick={() => setPerson(null)}>
              Fechar comparação
            </button>
          </div>
          {pair ? (
            <>
              <label className="vl-pair-select">
                Comparar pessoas
                <select
                  value={pairIndex % pairs.length}
                  onChange={(e) => setPairIndex(Number(e.target.value))}
                >
                  {pairs.map((p, i) => (
                    <option key={p.nao_eleito.id + '-' + p.eleito.id} value={i}>
                      {p.nao_eleito.nome} / {p.eleito.nome}
                    </option>
                  ))}
                </select>
              </label>
              {comparisonRow(pair.nao_eleito, true)}
              {comparisonRow(pair.eleito, false)}
              <p className="vl-foot">
                Mesma disputa. A diferença não isola o efeito dos votos de legenda. Até 100 casos,
                com um contraponto por candidatura.
              </p>
            </>
          ) : (
            <p className="vl-foot">Nenhum contraponto disponível para esta pessoa.</p>
          )}
        </div>
      )}
    </section>
  );
  const download = () => {
    const data = [
      ['Ano', 'Cargo', 'UF', 'Município', 'Partido', 'Legenda', 'Nominais', 'Percentual'],
      ...rows.map((r) => [
        r.ano,
        scope.cargo,
        scope.uf,
        scope.municipio,
        r.partido,
        r.legenda,
        r.nominais,
        r.valor,
      ]),
    ];
    const url = URL.createObjectURL(
      new Blob(
        [
          '﻿' +
            data
              .map((r) => r.map((v) => '"' + String(v ?? '').replaceAll('"', '""') + '"').join(';'))
              .join('\r\n'),
        ],
        { type: 'text/csv;charset=utf-8' },
      ),
    );
    const a = document.createElement('a');
    a.href = url;
    a.download = 'votos-legenda-' + scope.cargo.toLowerCase().replaceAll(' ', '-') + '.csv';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return (
    <div className="vl-dossier">
      <div className="vl-toolbar">
        <label>
          Cargo
          <select
            value={scope.cargo}
            onChange={(e) =>
              change({
                cargo: e.target.value,
                ano: electionYears(e.target.value).includes(scope.ano)
                  ? scope.ano
                  : electionYears(e.target.value).at(-1),
                municipio: '',
                municipioNome: '',
              })
            }
          >
            {offices.map((c) => (
              <option value={c} key={c}>
                {names[c]}
              </option>
            ))}
          </select>
        </label>
        <LegendaLocationSearch scope={scope} label={location} onChoose={(patch) => change(patch)} />
      </div>
      <section className="vl-main-comparison" aria-labelledby="vl-comparison-title">
        <h3 id="vl-comparison-title">{location}</h3>
        <p className="vl-context">
          {names[scope.cargo]} /{' '}
          {single ? 'uma disputa' : scope.uf ? 'estado inteiro' : 'visão geral'}
        </p>
        <QueryMessage query={history} onRetry={() => setRevision((n) => n + 1)} />
        {history.data && !rows.length && (
          <p className="vl-state">Nenhum dado de voto de legenda disponível neste local.</p>
        )}
        {rows.length > 0 && (
          <>
            <ComparisonTable
              rows={rows}
              cargo={scope.cargo}
              ano={scope.ano}
              expanded={expanded}
              onYear={selectYear}
              onOpen={openParty}
              renderDetail={detail}
            />
            <div className="vl-chart-note">
              <span>Percentual dentro da votação de cada partido / escala de 0 a 100%.</span>
              <span>Escolha o ano e abra o partido para ver seus eleitos.</span>
            </div>
          </>
        )}
        {scope.cargo !== 'VEREADOR' && (
          <p className="vl-location-note">Para deputados, a consulta das cadeiras é estadual.</p>
        )}
      </section>
      <Ranking scope={scope} parties={historyParties} onChoose={(patch) => change(patch)} />
      <details className="vl-method">
        <summary>Dados, cobertura e fonte</summary>
        <p>
          Votos de legenda dentro da votação de cada partido: legenda ÷ (legenda + nominais). Os
          anos mostrados são os disponíveis neste local
          {yearChoices.length ? ': ' + yearChoices.join(', ') : ''}. O traço indica ausência de
          percentual e nunca é convertido em zero. Uma alta não demonstra crescimento na votação
          total da eleição.
        </p>
        <p>
          Cobertura: CE, MA, MS, RJ, RN e RS; não representa todo o Brasil. Primeiro turno e
          eleições regulares. Siglas históricas não são unificadas automaticamente. As cadeiras
          mostram eleitos registrados por partido; federações e coligações históricas não estão
          reconstruídas aqui.
        </p>
        {rows.length > 0 && <button onClick={download}>Baixar dados CSV</button>}
        <p>
          Fontes: Votos_Partido_Municipio, Candidatura e Resultado_Candidatura. Nenhum dado fictício
          substitui a consulta.
        </p>
      </details>
    </div>
  );
}
