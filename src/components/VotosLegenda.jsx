import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { request, getMunicipios } from '../data/client.js';
import { states } from '../data/catalog.js';
import { readContext } from '../data/investigationContext.js';
import './votos-legenda.css';

const offices = ['DEPUTADO FEDERAL', 'DEPUTADO ESTADUAL', 'VEREADOR'];
const names = {
  'DEPUTADO FEDERAL': 'Deputado federal',
  'DEPUTADO ESTADUAL': 'Deputado estadual',
  VEREADOR: 'Vereador',
};
const count = (n) => (n == null ? '—' : Number(n).toLocaleString('pt-BR'));
const percent = (n) =>
  n == null ? '—' : Number(n).toLocaleString('pt-BR', { maximumFractionDigits: 2 }) + '%';
const method = (r) =>
  r === 'ELEITO POR QP'
    ? 'Por QP'
    : r === 'ELEITO POR MÉDIA' || r === 'ELEITO POR MEDIA'
      ? 'Por média'
      : 'Eleito';

function Timeline({ title, offices: shown, rows, onSelect }) {
  const points = Array.from({ length: 12 }, (_, i) => 2002 + i * 2)
    .filter((ano) => ano % 4 === (shown.includes('VEREADOR') ? 0 : 2))
    .map((ano) => ({
      ano,
      ...Object.fromEntries(
        shown.map((c) => [c, rows.find((r) => r.ano === ano && r.cargo === c)?.valor ?? null]),
      ),
    }));
  const dot =
    (cargo) =>
    ({ cx, cy, payload, value }) => {
      if (value == null) return null;
      const choose = () => onSelect({ cargo, ano: payload.ano });
      return (
        <g
          role="button"
          tabIndex={0}
          aria-label={`${names[cargo]}, ${payload.ano}: ${percent(value)}`}
          onClick={choose}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              choose();
            }
          }}
          style={{ cursor: 'pointer' }}
        >
          <circle cx={cx} cy={cy} r={16} fill="transparent" />
          <circle
            cx={cx}
            cy={cy}
            r={5}
            fill={cargo === 'DEPUTADO ESTADUAL' ? 'var(--vl-orange)' : 'var(--vl-green)'}
          />
        </g>
      );
    };
  return (
    <div className="vl-timeline">
      <h4>{title}</h4>
      <div className="vl-series">
        {shown.map((c, i) => (
          <span key={c} className={'vl-series-' + i}>
            {names[c]}
          </span>
        ))}
      </div>
      <div className="vl-line">
        <ResponsiveContainer width="100%" height={225}>
          <LineChart
            accessibilityLayer
            data={points}
            margin={{ top: 22, right: 22, bottom: 0, left: 0 }}
          >
            <CartesianGrid vertical={false} stroke="var(--vl-line)" />
            <XAxis
              dataKey="ano"
              type="number"
              domain={[2002, 2024]}
              ticks={points.map((p) => p.ano)}
              tick={{ fontSize: 11 }}
              minTickGap={12}
            />
            <YAxis tickFormatter={(n) => n + '%'} width={42} tick={{ fontSize: 11 }} />
            <Tooltip
              formatter={(v, n) => [percent(v), names[n]]}
              labelFormatter={(v) => 'Eleição ' + v}
            />
            {shown.map((c, i) => (
              <Line
                key={c}
                dataKey={c}
                name={c}
                type="linear"
                stroke={i ? 'var(--vl-orange)' : 'var(--vl-green)'}
                strokeWidth={3}
                connectNulls={false}
                isAnimationActive={false}
                dot={dot(c)}
                activeDot={false}
              />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

export default function VotosLegenda({ initialScope: providedScope }) {
  const mode = 'live';
  const [initialScope] = useState(() => providedScope || readContext());
  const [historyState, setHistoryState] = useState('Carregando histórico…');
  const [revision, setRevision] = useState(0);
  const [scope, setScope] = useState({ ano: 2024, cargo: 'VEREADOR', uf: 'CE', municipio: '' });
  const [panorama, setPanorama] = useState(null),
    [municipios, setMunicipios] = useState([]),
    [municipalState, setMunicipalState] = useState('');
  const [result, setResult] = useState(null),
    [state, setState] = useState(''),
    [party, setParty] = useState('');
  const [open, setOpen] = useState(false),
    [pairIndex, setPairIndex] = useState(0),
    [selectedPerson, setSelectedPerson] = useState(null);
  const compareRef = useRef(null),
    openRef = useRef(null);
  useEffect(() => {
    if (!initialScope) return;
    const cargo = offices.includes(initialScope.cargo) ? initialScope.cargo : 'VEREADOR';
    let ano = Number(initialScope.ano) || 2024;
    if ((cargo === 'VEREADOR') !== (ano % 4 === 0)) ano = cargo === 'VEREADOR' ? 2024 : 2022;
    setScope((s) => ({
      ...s,
      cargo,
      ano,
      uf: initialScope.uf || 'CE',
      municipio: initialScope.municipioId || '',
    }));
    setParty(initialScope.partido || '');
  }, [initialScope]);
  useEffect(() => {
    let active = true;
    setHistoryState('Carregando histórico…');
    request('/legenda-investigacao/panorama', { timeout: 45000 })
      .then((r) => {
        if (active) {
          setPanorama(r.rows);
          setHistoryState(r.rows.length ? '' : 'Nenhum valor histórico disponível.');
        }
      })
      .catch(() => {
        if (active) {
          setPanorama(null);
          setHistoryState('Histórico indisponível.');
        }
      });
    return () => {
      active = false;
    };
  }, [revision]);
  useEffect(() => {
    let active = true;
    setMunicipios([]);
    setMunicipalState('');
    if (scope.cargo !== 'VEREADOR' || mode !== 'live') return;
    setMunicipalState('Carregando municípios…');
    getMunicipios({ uf: scope.uf, limit: 1500 })
      .then((rows) => {
        if (active) {
          const unique = [...new Map(rows.map((r) => [String(r.id), r])).values()];
          setMunicipios(unique);
          setMunicipalState('');
          if (initialScope?.municipioNome && scope.uf === initialScope.uf) {
            const found = unique.find(
              (m) =>
                m.nome.toLocaleLowerCase('pt-BR') ===
                initialScope.municipioNome.toLocaleLowerCase('pt-BR'),
            );
            if (found) setScope((s) => (s.municipio ? s : { ...s, municipio: String(found.id) }));
          }
        }
      })
      .catch(() => {
        if (active) setMunicipalState('Não foi possível carregar os municípios.');
      });
    return () => {
      active = false;
    };
  }, [scope.uf, scope.cargo, mode, initialScope]);
  useEffect(() => {
    let active = true;
    setResult(null);
    setOpen(false);
    setSelectedPerson(null);
    setPairIndex(0);
    if (mode !== 'live') {
      setState('Conecte o acervo para ver os partidos e eleitos desta disputa.');
      return;
    }
    if (scope.cargo === 'VEREADOR' && !scope.municipio) {
      setState('Escolha um município.');
      return;
    }
    setState('Carregando votos e eleitos…');
    request('/legenda-investigacao/disputa?' + new URLSearchParams(scope), { timeout: 45000 })
      .then((r) => {
        if (active) {
          setResult(r);
          setState(r.partidos.length ? '' : 'Nenhum resultado disponível nesta disputa.');
        }
      })
      .catch(() => {
        if (active)
          setState('Não foi possível consultar esta disputa. Tente novamente alterando o recorte.');
      });
    return () => {
      active = false;
    };
  }, [scope, mode, revision]);
  const update = (patch) => {
    setScope((s) => ({ ...s, ...patch }));
    setParty('');
  };
  const rows = panorama ?? [];
  const availableYears = useMemo(
    () =>
      [...new Set(rows.filter((r) => r.cargo === scope.cargo).map((r) => r.ano))].sort(
        (a, b) => b - a,
      ),
    [rows, scope.cargo],
  );
  const parties = (result?.partidos || []).filter((p) => !party || p.partido === party);
  const pairs = (result?.comparacoes || []).filter(
    (p) => !party || p.eleito.partido === party || p.nao_eleito.partido === party,
  );
  const pair = pairs[pairIndex % Math.max(1, pairs.length)];
  const selected =
    selectedPerson &&
    (result?.partidos || []).flatMap((p) => p.eleitos).find((p) => p.id === selectedPerson);
  const maxVotes = Math.max(
    1,
    ...(result?.partidos || []).map((p) => Number(p.nominais || 0) + Number(p.legenda || 0)),
  );
  const candidateMax = Math.max(
    1,
    ...(result?.partidos || []).flatMap((p) => p.eleitos).map((p) => Number(p.votos || 0)),
    ...(result?.comparacoes || []).map((p) => Number(p.nao_eleito.votos || 0)),
  );
  const reveal = (id) => {
    const index = id ? pairs.findIndex((p) => p.eleito.id === id || p.nao_eleito.id === id) : -1;
    setSelectedPerson(id || null);
    setPairIndex(Math.max(0, index));
    setOpen(true);
    setTimeout(() => compareRef.current?.focus(), 0);
  };
  const close = () => {
    setOpen(false);
    openRef.current?.focus();
  };
  const territory = municipios.find((m) => String(m.id) === String(scope.municipio))?.nome;
  const rowBar = (person, out) => (
    <div className={'vl-pair-row ' + (out ? 'vl-out' : '')} key={person.id}>
      <div>
        <strong>{person.nome}</strong>
        <span>
          {person.partido} / {out ? 'Não eleito' : method(person.resultado)}
        </span>
      </div>
      <div className="vl-meter" role="img" aria-label={count(person.votos) + ' votos'}>
        <i style={{ width: (100 * Number(person.votos || 0)) / candidateMax + '%' }} />
      </div>
      <b>{count(person.votos)} votos</b>
    </div>
  );
  function csv() {
    const data = [
      [
        'Ano',
        'Cargo',
        'UF',
        'Município',
        'Partido',
        'Legenda',
        'Nominais',
        'Eleito',
        'Votos individuais',
        'Resultado',
      ],
      ...(result?.partidos || []).flatMap((p) =>
        (p.eleitos.length ? p.eleitos : [null]).map((c) => [
          scope.ano,
          scope.cargo,
          scope.uf,
          territory || scope.municipio,
          p.partido,
          p.legenda,
          p.nominais,
          c?.nome,
          c?.votos,
          c?.resultado,
        ]),
      ),
    ];
    const blob = new Blob(
      [
        '\uFEFF' +
          data
            .map((r) => r.map((v) => '"' + String(v ?? '').replaceAll('"', '""') + '"').join(';'))
            .join('\r\n'),
      ],
      { type: 'text/csv;charset=utf-8' },
    );
    const url = URL.createObjectURL(blob),
      a = document.createElement('a');
    a.href = url;
    a.download = `votos-legenda-${scope.ano}-${scope.uf}-${scope.municipio || scope.cargo}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return (
    <div className="vl-dossier">
      <section className="vl-sheet" aria-labelledby="vl-history-title">
        <div className="vl-heading">
          <div>
            <h3 id="vl-history-title">O peso do voto no partido</h3>
            <p>Votos de legenda como parcela da votação válida.</p>
          </div>
          <small>{panorama ? 'Consulta ao acervo' : 'Consulta indisponível'}</small>
        </div>
        {historyState && (
          <p className="vl-state" role="status">
            {historyState}{' '}
            {!panorama && (
              <button onClick={() => setRevision((v) => v + 1)}>Tentar novamente</button>
            )}
          </p>
        )}
        <Timeline
          title="Deputados"
          offices={offices.slice(0, 2)}
          rows={rows}
          onSelect={(s) => update({ ...s, municipio: '' })}
        />
        <Timeline
          title="Vereadores"
          offices={['VEREADOR']}
          rows={rows}
          onSelect={(s) => update({ ...s, municipio: '' })}
        />
        <details className="vl-history-table">
          <summary>Conferir valores</summary>
          <div>
            <table>
              <thead>
                <tr>
                  <th>Ano</th>
                  <th>Cargo</th>
                  <th>Legenda</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.cargo + r.ano}>
                    <td>{r.ano}</td>
                    <td>{names[r.cargo]}</td>
                    <td>{percent(r.valor)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
        <p className="vl-foot">
          CE, MA, MS, RJ, RN e RS. Lacunas indicam ausência de valor. Período disponível até 2024.
        </p>
      </section>
      <section className="vl-sheet" aria-labelledby="vl-dispute-title">
        <div className="vl-heading">
          <h3 id="vl-dispute-title">Dos votos às cadeiras</h3>
          {result && <button onClick={csv}>Baixar CSV</button>}
        </div>
        <details className="vl-territory" open={!scope.municipio && scope.cargo === 'VEREADOR'}>
          <summary>
            Escolher eleição e território{' '}
            <span>
              {names[scope.cargo]} / {scope.ano} / {territory || scope.uf}
            </span>
          </summary>
          <div className="vl-filters">
            <label>
              Cargo
              <select
                value={scope.cargo}
                onChange={(e) => {
                  const cargo = e.target.value;
                  const years = rows.filter((r) => r.cargo === cargo).map((r) => r.ano);
                  update({
                    cargo,
                    ano: Math.max(...years, cargo === 'VEREADOR' ? 2024 : 2022),
                    municipio: '',
                  });
                }}
              >
                {offices.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </label>
            <label>
              Ano
              <select value={scope.ano} onChange={(e) => update({ ano: Number(e.target.value) })}>
                {[...new Set([scope.ano, ...availableYears])]
                  .sort((a, b) => b - a)
                  .map((y) => (
                    <option key={y}>{y}</option>
                  ))}
              </select>
            </label>
            <label>
              Estado
              <select
                value={scope.uf}
                onChange={(e) => update({ uf: e.target.value, municipio: '' })}
              >
                {states.map((s) => (
                  <option key={s.uf} value={s.uf}>
                    {s.nome}
                  </option>
                ))}
              </select>
            </label>
            {scope.cargo === 'VEREADOR' && (
              <label>
                Município
                <select
                  value={scope.municipio}
                  onChange={(e) => update({ municipio: e.target.value })}
                >
                  <option value="">Selecione</option>
                  {municipios.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.nome}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
          {municipalState && <p role="status">{municipalState}</p>}
        </details>
        {state && (
          <p className="vl-state" role="status">
            {state}{' '}
            {state.startsWith('Não foi') && (
              <button onClick={() => setRevision((v) => v + 1)}>Tentar novamente</button>
            )}
          </p>
        )}
        {result?.partidos?.length > 0 && (
          <>
            <div className="vl-legend">
              <span>
                <i />
                Nos candidatos
              </span>
              <span>
                <i />
                Na legenda
              </span>
              <label>
                Partido
                <select
                  value={party}
                  onChange={(e) => {
                    setParty(e.target.value);
                    setOpen(false);
                    setSelectedPerson(null);
                    setPairIndex(0);
                  }}
                >
                  <option value="">Todos</option>
                  {result.partidos.map((p) => (
                    <option key={p.id_partido} value={p.partido}>
                      {p.partido || 'Não informado'}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div>
              {parties.map((p) => {
                const known = p.nominais != null && p.legenda != null,
                  total = known ? Number(p.nominais) + Number(p.legenda) : 0;
                return (
                  <article className="vl-party" key={p.id_partido}>
                    <div className="vl-party-top">
                      <h4>{p.partido || 'Partido não informado'}</h4>
                      <div>
                        {known ? (
                          <>
                            <div
                              className="vl-meter vl-composition"
                              role="img"
                              aria-label={`${count(p.nominais)} votos nominais; ${count(p.legenda)} de legenda`}
                            >
                              <div style={{ width: (100 * total) / maxVotes + '%' }}>
                                <i
                                  style={{
                                    width: total ? (100 * Number(p.nominais)) / total + '%' : '0%',
                                  }}
                                />
                                <i
                                  style={{
                                    width: total ? (100 * Number(p.legenda)) / total + '%' : '0%',
                                  }}
                                />
                              </div>
                            </div>
                            <div className="vl-counts">
                              <span>{count(total)} votos</span>
                              <span>{count(p.legenda)} de legenda</span>
                            </div>
                          </>
                        ) : (
                          <span>Votação partidária não disponível</span>
                        )}
                      </div>
                      <strong>
                        {p.eleitos.length} {p.eleitos.length === 1 ? 'cadeira' : 'cadeiras'}
                      </strong>
                    </div>
                    {p.eleitos.length ? (
                      <div className="vl-seats">
                        {p.eleitos.map((c) => (
                          <button key={c.id} onClick={() => reveal(c.id)}>
                            <strong>{c.nome}</strong>
                            <b>{count(c.votos)} votos</b>
                            <span>{method(c.resultado)}</span>
                          </button>
                        ))}
                      </div>
                    ) : (
                      <p className="vl-foot">Nenhum eleito registrado.</p>
                    )}
                  </article>
                );
              })}
            </div>
            <button
              ref={openRef}
              className="vl-compare-button"
              onClick={() => reveal()}
              aria-expanded={open}
              aria-controls="vl-comparison"
            >
              Comparar resultados
            </button>
            {open && (
              <div
                id="vl-comparison"
                className="vl-comparison"
                onKeyDown={(e) => {
                  if (e.key === 'Escape') close();
                }}
              >
                <div className="vl-heading">
                  <h4 tabIndex={-1} ref={compareRef}>
                    Mais votos nem sempre significam eleição
                  </h4>
                  <button onClick={close}>Fechar</button>
                </div>
                {selected &&
                !pairs.some(
                  (p) => p.eleito.id === selectedPerson || p.nao_eleito.id === selectedPerson,
                ) ? (
                  <p>Não há contraponto disponível para {selected.nome} neste recorte.</p>
                ) : pair ? (
                  <>
                    <label className="vl-pair-select">
                      Comparar pessoas
                      <select
                        value={pairIndex % pairs.length}
                        onChange={(e) => {
                          setSelectedPerson(null);
                          setPairIndex(Number(e.target.value));
                        }}
                      >
                        {pairs.map((p, i) => (
                          <option key={p.nao_eleito.id + '-' + p.eleito.id} value={i}>
                            {p.nao_eleito.nome} / {p.eleito.nome}
                          </option>
                        ))}
                      </select>
                    </label>
                    {rowBar(pair.nao_eleito, true)}
                    {rowBar(pair.eleito, false)}
                    <p>
                      {count(pair.nao_eleito.votos - pair.eleito.votos)} votos a mais, com
                      resultados diferentes.
                    </p>
                    <p className="vl-foot">
                      Mesma disputa; não demonstra efeito isolado dos votos de legenda. Até 100
                      casos, com um eleito de votação inferior por candidatura não eleita.
                    </p>
                  </>
                ) : (
                  <p>Nenhum caso comparável disponível.</p>
                )}
              </div>
            )}
          </>
        )}
      </section>
      <details className="vl-method">
        <summary>Como ler e conferir a fonte</summary>
        <p>
          Legenda ÷ (legenda + nominais), primeiro turno e eleições regulares. Votos nominais também
          contribuem para a votação do agrupamento. As cadeiras representam eleitos registrados por
          partido, não mandatos exercidos. QP e média seguem a classificação da base; não provam que
          votos de legenda isoladamente decidiram a vaga. Federações e coligações históricas não
          estão reconstruídas nesta apresentação.
        </p>
        <p>
          Fontes: Votos_Partido_Municipio, Candidatura e Resultado_Candidatura. Ausência de dado não
          é zero. Nenhum resultado fictício ou arquivado substitui a consulta.
        </p>
      </details>
    </div>
  );
}
