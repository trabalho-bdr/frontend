import { useEffect, useMemo, useRef, useState } from 'react';
import { request, getMunicipios } from '../data/client.js';
import { states } from '../data/catalog.js';
import { readContext } from '../data/investigationContext.js';
import {
  legendaOffices as offices,
  legendaNames as names,
  electionYears,
  hasNumber,
  partySeries,
  aggregateSeries,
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

function History({ rows, cargo, ano, onYear, reference }) {
  const series = useMemo(() => {
    const all = partySeries(rows, cargo);
    return reference ? [aggregateSeries(rows, cargo), ...all] : all;
  }, [rows, cargo, reference]);
  const allYears = electionYears(cargo);
  const knownYears = series.flatMap((s) =>
    s.points.filter((p) => hasNumber(p.valor)).map((p) => p.ano),
  );
  const years = knownYears.length
    ? allYears.filter((year) => year >= Math.min(...knownYears) && year <= Math.max(...knownYears))
    : allYears;
  const maximum = Math.max(
    5,
    ...series.flatMap((s) =>
      s.points.filter((p) => hasNumber(p.valor)).map((p) => Math.ceil(p.valor / 5) * 5),
    ),
  );
  const rowHeight = 78,
    headerHeight = 42,
    height = headerHeight + series.length * rowHeight;
  const x = (year) =>
    years.length === 1 ? 570 : 230 + ((year - years[0]) / (years.at(-1) - years[0])) * 680;
  const y = (value, index) => headerHeight + index * rowHeight + 64 - (value / maximum) * 34;
  if (!series.length) return null;
  return (
    <>
      <p className="vl-foot">
        Uma linha por partido. Mesmos anos e escala de 0 a {count(maximum)}% em todas as linhas.
      </p>
      <div className="vl-history-scroll">
        <svg
          className="vl-history vl-history-rows"
          viewBox={`0 0 1000 ${height}`}
          role="group"
          aria-label="Histórico separado por partido, com a mesma escala"
        >
          <text x={16} y={25} className="vl-history-column">
            Partido
          </text>
          {years.includes(ano) && (
            <rect className="vl-year-band" x={x(ano) - 34} y={0} width={68} height={height} />
          )}
          {years.map((year) => (
            <text
              key={year}
              x={x(year)}
              y={25}
              textAnchor="middle"
              className={year === ano ? 'vl-history-column vl-active-year' : 'vl-history-column'}
            >
              {year}
            </text>
          ))}
          {series.map((s, index) => {
            const top = headerHeight + index * rowHeight;
            let path = '',
              previous = null;
            const points = s.points.filter((p) => years.includes(p.ano));
            for (const p of points) {
              if (!hasNumber(p.valor)) {
                previous = null;
                continue;
              }
              path += (previous ? ' L ' : ' M ') + x(p.ano) + ' ' + y(p.valor, index);
              previous = p;
            }
            return (
              <g
                key={s.id}
                className="vl-history-row"
                aria-label={s.name}
                style={{
                  '--vl-series': s.id === 'agregado' ? 'var(--vl-muted)' : 'var(--vl-green)',
                }}
              >
                <line x1={0} x2={980} y1={top} y2={top} className="vl-gridline" />
                <text x={16} y={top + 43} className="vl-row-name">
                  {s.name}
                </text>
                <line x1={215} x2={930} y1={top + 64} y2={top + 64} className="vl-row-baseline" />
                <path
                  className={'vl-trend ' + (s.id === 'agregado' ? 'vl-reference' : '')}
                  d={path}
                />
                {points.map((p) =>
                  hasNumber(p.valor) ? (
                    <g
                      key={p.ano}
                      className="vl-point"
                      role="button"
                      tabIndex={0}
                      aria-label={`${s.name}, ${p.ano}: ${percent(p.valor)}. Abrir eleição.`}
                      onClick={() => onYear(p.ano)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          onYear(p.ano);
                        }
                      }}
                    >
                      <title>{`${s.name}: ${percent(p.valor)} em ${p.ano}`}</title>
                      <text x={x(p.ano)} y={top + 19} textAnchor="middle" className="vl-row-value">
                        {percent(p.valor)}
                      </text>
                      <circle className="vl-hit" cx={x(p.ano)} cy={y(p.valor, index)} r={15} />
                      <circle cx={x(p.ano)} cy={y(p.valor, index)} r={ano === p.ano ? 5 : 3.5} />
                    </g>
                  ) : (
                    <text
                      key={p.ano}
                      x={x(p.ano)}
                      y={top + 19}
                      textAnchor="middle"
                      className="vl-missing-value"
                    >
                      <title>{`${s.name}, ${p.ano}: sem percentual disponível`}</title>—
                    </text>
                  ),
                )}
              </g>
            );
          })}
        </svg>
      </div>
      <p className="vl-foot">
        Percentuais dentro da votação de cada sigla. Traço = sem valor disponível; não equivale a
        zero.
      </p>
    </>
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
    [reference, setReference] = useState(false),
    [municipios, setMunicipios] = useState([]),
    [townError, setTownError] = useState(false),
    [townBusy, setTownBusy] = useState(false),
    [expanded, setExpanded] = useState(null),
    [person, setPerson] = useState(null),
    [pairIndex, setPairIndex] = useState(0);
  const picker = useRef(null),
    comparison = useRef(null);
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
    true,
    revision,
  );
  const rows = history.data?.rows || [],
    parties = useMemo(
      () =>
        [...(results.data?.partidos || [])].sort((a, b) => {
          const ta =
              hasNumber(a.nominais) && hasNumber(a.legenda)
                ? Number(a.nominais) + Number(a.legenda)
                : -1,
            tb =
              hasNumber(b.nominais) && hasNumber(b.legenda)
                ? Number(b.nominais) + Number(b.legenda)
                : -1;
          return tb - ta || String(a.partido).localeCompare(String(b.partido), 'pt-BR');
        }),
      [results.data],
    );
  const historyParties = useMemo(
    () =>
      [...new Map(rows.map((r) => [String(r.id_partido), r])).values()].sort((a, b) =>
        String(a.partido).localeCompare(String(b.partido), 'pt-BR'),
      ),
    [rows],
  );
  const maxTotal = Math.max(
    1,
    ...parties.map((p) => Number(p.nominais || 0) + Number(p.legenda || 0)),
  );
  const stateName = states.find((s) => s.uf === scope.uf)?.nome;
  const townName =
    municipios.find((m) => String(m.id) === scope.municipio)?.nome ||
    scope.municipioNome ||
    'Município selecionado';
  const location = scope.municipio ? townName : stateName || 'Brasil — recorte de seis UFs';
  const years = electionYears(scope.cargo),
    availableYears = [...new Set(rows.filter((r) => r.valor != null).map((r) => Number(r.ano)))];
  const change = (patch, keep = null) => {
    setScope((s) => ({ ...s, ...patch }));
    setExpanded(keep);
    setPerson(null);
    setPairIndex(0);
  };
  useEffect(() => {
    let active = true;
    setMunicipios([]);
    setTownError(false);
    setTownBusy(false);
    if (scope.cargo !== 'VEREADOR' || !scope.uf) return;
    setTownBusy(true);
    getMunicipios({ uf: scope.uf, limit: 1500 })
      .then((data) => {
        if (active) {
          setMunicipios([...new Map(data.map((r) => [String(r.id), r])).values()]);
          if (!scope.municipio && scope.municipioNome) {
            const found = data.find(
              (m) =>
                m.nome.toLocaleLowerCase('pt-BR') ===
                scope.municipioNome.toLocaleLowerCase('pt-BR'),
            );
            if (found) setScope((s) => ({ ...s, municipio: String(found.id) }));
          }
        }
      })
      .catch(() => {
        if (active) setTownError(true);
      })
      .finally(() => {
        if (active) setTownBusy(false);
      });
    return () => {
      active = false;
    };
  }, [scope.uf, scope.cargo, revision]);
  const allPairs = results.data?.comparacoes || [],
    personPairs =
      person === 'all'
        ? allPairs
        : allPairs.filter(
            (p) =>
              String(p.eleito.id) === String(person) || String(p.nao_eleito.id) === String(person),
          ),
    pair = personPairs[pairIndex % Math.max(personPairs.length, 1)];
  const candidateMax = Math.max(
    1,
    ...parties.flatMap((p) => p.eleitos || []).map((c) => Number(c.votos || 0)),
    ...allPairs.map((p) => Number(p.nao_eleito.votos || 0)),
  );
  const compare = (id) => {
    setPerson(id);
    setPairIndex(0);
    setTimeout(() => comparison.current?.focus(), 0);
  };
  const compareRow = (c, out) => (
    <div className={'vl-pair-row ' + (out ? 'vl-out' : '')}>
      <div>
        <strong>{c.nome}</strong>
        <span>
          {c.partido} / {out ? 'Não eleito' : method(c.resultado)}
        </span>
      </div>
      <div className="vl-meter">
        <i style={{ width: (Number(c.votos || 0) / candidateMax) * 100 + '%' }} />
      </div>
      <b>{count(c.votos)} votos</b>
    </div>
  );
  const download = () => {
    const data = [
      ['Ano', 'Cargo', 'UF', 'Município', 'Partido', 'Legenda', 'Nominais', 'Cadeiras'],
      ...parties.map((p) => [
        scope.ano,
        scope.cargo,
        scope.uf,
        scope.municipio,
        p.partido,
        p.legenda,
        p.nominais,
        single ? p.eleitos.length : p.cadeiras,
      ]),
    ];
    const url = URL.createObjectURL(
      new Blob(
        [
          '\uFEFF' +
            data
              .map((r) => r.map((v) => '"' + String(v ?? '').replaceAll('"', '""') + '"').join(';'))
              .join('\r\n'),
        ],
        { type: 'text/csv;charset=utf-8' },
      ),
    );
    const a = document.createElement('a');
    a.href = url;
    a.download = 'votos-legenda-' + scope.ano + '.csv';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return (
    <div className="vl-dossier">
      <details className="vl-scope" ref={picker}>
        <summary>
          <span>
            {names[scope.cargo]} / {location}
          </span>
          <b>Alterar recorte</b>
        </summary>
        <nav className="vl-breadcrumbs" aria-label="Recorte territorial">
          <button onClick={() => change({ uf: '', municipio: '', municipioNome: '' })}>
            Brasil — recorte
          </button>
          {scope.uf && (
            <>
              <span>/</span>
              <button onClick={() => change({ municipio: '', municipioNome: '' })}>
                {stateName}
              </button>
            </>
          )}
          {scope.municipio && <span>/ {townName}</span>}
        </nav>
        <div className="vl-filters">
          <label>
            Cargo
            <select
              value={scope.cargo}
              onChange={(e) =>
                change({
                  cargo: e.target.value,
                  ano: electionYears(e.target.value).at(-1),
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
          <label>
            Estado
            <select
              value={scope.uf}
              onChange={(e) => change({ uf: e.target.value, municipio: '', municipioNome: '' })}
            >
              <option value="">Todos os seis estados</option>
              {states.map((s) => (
                <option key={s.uf} value={s.uf}>
                  {s.nome}
                </option>
              ))}
            </select>
          </label>
          <label>
            Município
            <select
              disabled={!scope.uf || scope.cargo !== 'VEREADOR' || townBusy}
              value={scope.municipio}
              onChange={(e) =>
                change({
                  municipio: e.target.value,
                  municipioNome:
                    municipios.find((m) => String(m.id) === e.target.value)?.nome || '',
                })
              }
            >
              <option value="">Todos do recorte</option>
              {municipios.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.nome}
                </option>
              ))}
            </select>
            <small>
              {townError
                ? 'Não foi possível carregar os municípios.'
                : townBusy
                  ? 'Carregando municípios…'
                  : scope.cargo !== 'VEREADOR'
                    ? 'Deputados disputam no estado.'
                    : !scope.uf
                      ? 'Escolha um estado.'
                      : 'Todos = soma das disputas municipais.'}
            </small>
          </label>
        </div>
        <button
          onClick={() => {
            picker.current.open = false;
            picker.current.querySelector('summary').focus();
          }}
        >
          Concluir
        </button>
      </details>
      <section className="vl-sheet" aria-labelledby="vl-history-title">
        <h3 id="vl-history-title">Quanto da votação veio da legenda?</h3>
        <div className="vl-reference-control">
          <span>Todos os partidos disponíveis no recorte.</span>
          <label>
            <input
              type="checkbox"
              checked={reference}
              onChange={(e) => setReference(e.target.checked)}
            />
            Agregado do recorte
          </label>
        </div>
        <QueryMessage query={history} onRetry={() => setRevision((n) => n + 1)} />
        {history.data && !rows.length && <p className="vl-state">Sem histórico disponível.</p>}
        {rows.length > 0 && (
          <History
            rows={rows}
            cargo={scope.cargo}
            ano={scope.ano}
            reference={reference}
            onYear={(ano) => change({ ano })}
          />
        )}
        <div className="vl-year-controls">
          <span>Eleição em detalhe</span>
          <div>
            {years.map((ano) => (
              <button
                key={ano}
                aria-pressed={scope.ano === ano}
                disabled={!availableYears.includes(ano) && ano !== scope.ano}
                onClick={() => change({ ano })}
              >
                {ano}
              </button>
            ))}
          </div>
        </div>
        <Ranking scope={scope} parties={historyParties} onChoose={(patch) => change(patch)} />
      </section>
      <section className="vl-sheet" aria-labelledby="vl-results-title">
        <h3 id="vl-results-title">Cadeiras por partido / {scope.ano}</h3>
        <p className="vl-foot">
          {single
            ? 'Uma única disputa.'
            : scope.cargo === 'VEREADOR'
              ? 'Soma das disputas municipais do recorte.'
              : 'Soma das disputas estaduais do recorte.'}
        </p>
        <QueryMessage query={results} onRetry={() => setRevision((n) => n + 1)} />
        {results.data && !parties.length && <p className="vl-state">Sem resultados disponíveis.</p>}
        {parties.length > 0 && (
          <>
            <div className="vl-legend">
              <span>
                <i />
                Votos nos candidatos
              </span>
              <span>
                <i />
                Votos de legenda
              </span>
            </div>
            {parties.map((p) => {
              const id = String(p.id_partido),
                known = hasNumber(p.nominais) && hasNumber(p.legenda),
                total = known ? Number(p.nominais) + Number(p.legenda) : null,
                seats = single ? p.eleitos.length : p.cadeiras,
                isOpen = expanded === id;
              return (
                <article className="vl-party" key={id}>
                  <button
                    className="vl-party-row"
                    aria-expanded={isOpen}
                    aria-controls={'vl-party-' + id}
                    onClick={() => {
                      setExpanded(isOpen ? null : id);
                      setPerson(null);
                    }}
                  >
                    <strong>{p.partido || 'Não informado'}</strong>
                    <span className="vl-party-votes">
                      {known ? (
                        <>
                          <span
                            className="vl-meter vl-composition"
                            role="img"
                            aria-label={`${count(p.nominais)} votos nominais; ${count(p.legenda)} de legenda`}
                          >
                            <span style={{ width: (total / maxTotal) * 100 + '%' }}>
                              <i
                                style={{
                                  width: total ? (Number(p.nominais) / total) * 100 + '%' : '0%',
                                }}
                              />
                              <i
                                style={{
                                  width: total ? (Number(p.legenda) / total) * 100 + '%' : '0%',
                                }}
                              />
                            </span>
                          </span>
                          <span className="vl-counts">
                            <span>{count(total)} votos</span>
                            <span>{count(p.legenda)} de legenda</span>
                          </span>
                        </>
                      ) : (
                        <span>Votação não disponível</span>
                      )}
                    </span>
                    <span className="vl-seat-count">
                      <b>{count(seats)}</b>
                      <span>{seats === 1 ? 'cadeira' : 'cadeiras'}</span>
                    </span>
                    <span className="vl-chevron" aria-hidden="true">
                      {isOpen ? '−' : '+'}
                    </span>
                  </button>
                  <div id={'vl-party-' + id} hidden={!isOpen}>
                    {isOpen &&
                      (single ? (
                        <>
                          {p.eleitos.length ? (
                            <div className="vl-seats">
                              {p.eleitos.map((c) => (
                                <button key={c.id} onClick={() => compare(c.id)}>
                                  <strong>{c.nome}</strong>
                                  <b>{count(c.votos)} votos</b>
                                  <span>{method(c.resultado)}</span>
                                </button>
                              ))}
                            </div>
                          ) : (
                            <p className="vl-foot">Nenhum eleito registrado.</p>
                          )}
                        </>
                      ) : (
                        <TerritoryList
                          scope={scope}
                          partido={id}
                          onChoose={(patch) => change(patch, id)}
                        />
                      ))}
                  </div>
                </article>
              );
            })}
            {single && allPairs.length > 0 && (
              <button className="vl-compare-action" onClick={() => compare('all')}>
                Comparar resultados
              </button>
            )}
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
                  <button onClick={() => setPerson(null)}>Fechar</button>
                </div>
                {pair ? (
                  <>
                    <label className="vl-pair-select">
                      Comparar pessoas
                      <select
                        value={pairIndex % personPairs.length}
                        onChange={(e) => setPairIndex(Number(e.target.value))}
                      >
                        {personPairs.map((p, i) => (
                          <option key={p.nao_eleito.id + '-' + p.eleito.id} value={i}>
                            {p.nao_eleito.nome} / {p.eleito.nome}
                          </option>
                        ))}
                      </select>
                    </label>
                    {compareRow(pair.nao_eleito, true)}
                    {compareRow(pair.eleito, false)}
                    <p className="vl-foot">
                      Mesma disputa. A diferença de resultado não isola o efeito dos votos de
                      legenda. Exibidos até 100 casos, com um contraponto por candidatura.
                    </p>
                  </>
                ) : (
                  <p className="vl-foot">Não há contraponto disponível para esta pessoa.</p>
                )}
              </div>
            )}
          </>
        )}
      </section>
      <details className="vl-method">
        <summary>Como ler e conferir os dados</summary>
        <p>
          Legenda ÷ (legenda + votos nominais), primeiro turno e eleições regulares. Um aumento
          indica maior peso da legenda dentro da votação da sigla; não demonstra crescimento na
          votação total da eleição. O agregado soma contagens antes da divisão. Cobertura: CE, MA,
          MS, RJ, RN e RS; não representa todo o Brasil. Série disponível até 2024.
        </p>
        <p>
          Siglas históricas não são unificadas automaticamente. As cadeiras mostram eleitos
          registrados por partido, não mandatos exercidos. QP e média são classificações da base;
          federações e coligações históricas não estão reconstruídas aqui.
        </p>
        {rows.length > 0 && (
          <div className="vl-table">
            <table>
              <caption>Histórico do recorte selecionado</caption>
              <thead>
                <tr>
                  <th>Ano</th>
                  <th>Partido</th>
                  <th>Legenda</th>
                  <th>Nominais</th>
                  <th>Percentual</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.ano + '-' + r.id_partido}>
                    <td>{r.ano}</td>
                    <td>{r.partido}</td>
                    <td>{count(r.legenda)}</td>
                    <td>{count(r.nominais)}</td>
                    <td>{percent(r.valor)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {parties.length > 0 && <button onClick={download}>Baixar dados de {scope.ano}</button>}
        <p>
          Fontes: Votos_Partido_Municipio, Candidatura e Resultado_Candidatura. Ausências permanecem
          sem valor; nenhum dado fictício substitui a consulta.
        </p>
      </details>
    </div>
  );
}
