import { useEffect, useMemo, useState } from 'react';
import { request } from '../data/client.js';
import { normalizeLegendaScope } from '../data/legendaLocal.js';
import { hemicycleLayout } from '../data/legendaRelato.js';
import { partyColors } from '../catalog/partyColors.js';
import SearchSelect from '../catalog/SearchSelect.jsx';
import Portrait from '../catalog/Portrait.jsx';
import HistoryChart from '../features/questions/q05_votos_legenda/Chart.jsx';
import './legenda-relato.css';
import './legenda-local.css';

const BASE = '/legenda-investigacao/local/';
const number = (v) => (v == null ? 'Sem dado' : Number(v).toLocaleString('pt-BR'));
const pct = (v) =>
  v == null ? 'Sem dado' : Number(v).toLocaleString('pt-BR', { maximumFractionDigits: 2 }) + '%';
const option = (r) => ({ value: r.id, label: r.nome });

function useRead(path) {
  const [state, setState] = useState(null);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    if (!path) return;
    const controller = new AbortController();
    request(BASE + path, { signal: controller.signal, timeout: 90000 })
      .then((data) => !controller.signal.aborted && setState({ path, revision, data }))
      .catch(() => !controller.signal.aborted && setState({ path, revision, error: true }));
    return () => controller.abort();
  }, [path, revision]);
  const current = state?.path === path && state.revision === revision ? state : null;
  return { ...current, loading: !!path && !current, retry: () => setRevision((n) => n + 1) };
}

function Status({ query }) {
  if (query.error)
    return (
      <p role="alert">
        A consulta não respondeu. <button onClick={query.retry}>Tentar novamente</button>
      </p>
    );
  return query.loading ? <p role="status">Consultando o banco local…</p> : null;
}

export default function LegendaLocal({ onGo, embedded, fallback }) {
  const catalog = useRead('opcoes');
  if (catalog.data?.storage === 'motherduck') return fallback;
  return (
    <div className="vj-page vl-local">
      <Status query={catalog} />
      {catalog.data && <Explorer catalog={catalog.data} onGo={onGo} embedded={embedded} />}
    </div>
  );
}

function Explorer({ catalog, onGo, embedded }) {
  const [selected, setSelected] = useState(() => {
    try {
      return JSON.parse(sessionStorage.getItem('legenda_local_scope') || '{}');
    } catch {
      return {};
    }
  });
  const scope = normalizeLegendaScope(catalog, selected);
  if (!scope) return <p>O banco não contém contagens de votos disponíveis.</p>;
  return (
    <Filtered
      catalog={catalog}
      scope={scope}
      setSelected={setSelected}
      onGo={onGo}
      embedded={embedded}
    />
  );
}

function Filtered({ catalog, scope, setSelected, onGo, embedded }) {
  const key = new URLSearchParams(scope).toString();
  const { cargo, ano, uf, municipio, partido } = scope;
  const office = catalog.cargos.find((c) => String(c.id) === cargo);
  const allowedStates = new Set(
    catalog.eleicoes
      .filter((e) => String(e.cargo) === cargo && String(e.ano) === ano)
      .map((e) => e.uf),
  );
  const change = (patch) => setSelected({ ...scope, ...patch });
  const facets = useRead('filtros?' + new URLSearchParams({ cargo, ano, uf, municipio }));
  const votes = useRead('dados?' + key);
  const people = useRead('eleitos?' + key);
  const data = votes.data;
  const summary = data?.summary;
  const [active, setActive] = useState('');
  useEffect(() => {
    setActive('');
    sessionStorage.setItem('legenda_local_scope', JSON.stringify(scope));
  }, [key]);
  const partyOptions = facets.data?.partidos || [];
  const rememberedParty = catalog.partidos.find((p) => p.id === partido);
  const seats = useMemo(() => hemicycleLayout(people.data?.rows || []), [people.data]);
  const person = seats.points.find((p) => p.id === active) || seats.points[0];
  const knownRoles = catalog.cargos.filter((c) => !c.anos.length);
  return (
    <>
      {!embedded && onGo && (
        <button className="catalog-back" onClick={() => onGo('perguntas')}>
          ← As dez perguntas
        </button>
      )}
      <header className="vj-header">
        <div>
          <span className="vj-kicker">Banco local · {catalog.database}</span>
          <h2>
            Quanto do voto vai <em>para a legenda?</em>
          </h2>
          <p>
            Todos os anos e cargos com contagens registradas. Compare a composição da votação e
            explore os eleitos.
          </p>
        </div>
      </header>
      <fieldset className="vl-local-filters">
        <legend>Filtrar os dados</legend>
        <SearchSelect
          label="Cargo"
          value={cargo}
          options={catalog.cargos.map((c) => ({
            value: c.id,
            label: c.nome,
            description: c.anos.length
              ? `${Math.min(...c.anos)}–${Math.max(...c.anos)}`
              : 'Sem contagens de votos no banco',
            disabled: !c.anos.length,
          }))}
          onChange={(value) =>
            change({ cargo: value, ano: '', uf: '', municipio: '', partido: '' })
          }
        />
        <SearchSelect
          label="Ano"
          value={ano}
          options={office.anos}
          onChange={(value) => change({ ano: value, municipio: '' })}
        />
        <SearchSelect
          label="UF"
          value={uf}
          options={[
            { value: '', label: 'Todas as UFs disponíveis' },
            ...catalog.estados
              .filter((s) => allowedStates.has(s.uf))
              .map((s) => ({ value: s.uf, label: s.nome })),
          ]}
          onChange={(value) => change({ uf: value, municipio: '', partido: '' })}
        />
        <SearchSelect
          label="Município da votação"
          value={municipio}
          disabled={!uf || !facets.data}
          options={[
            { value: '', label: 'Todos os municípios' },
            ...(facets.data?.municipios || []).map(option),
          ]}
          onChange={(value) => change({ municipio: value, partido: '' })}
        />
        <SearchSelect
          label="Partido"
          value={partido}
          disabled={!facets.data}
          options={[
            { value: '', label: 'Todos os partidos' },
            ...(facets.data?.partidos || []).map(option),
            ...(rememberedParty && !partyOptions.some((p) => p.id === partido)
              ? [
                  {
                    ...option(rememberedParty),
                    description: 'Sem registros neste ano; histórico preservado',
                  },
                ]
              : []),
          ]}
          onChange={(value) => change({ partido: value })}
        />
        <button onClick={() => setSelected({ cargo })}>Limpar filtros</button>
      </fieldset>
      <Status query={facets} />
      <Status query={votes} />
      {data && (
        <>
          {!data.legenda_aplicavel && (
            <p className="vl-local-notice">
              {office.nome}: o voto de legenda não é aplicável a este sistema eleitoral. Abaixo
              estão as contagens registradas, sem interpretar zero como ausência de dados.
            </p>
          )}
          <section className="vj-block" aria-label="Totais do recorte">
            <h3>
              {office.nome} · {ano}
            </h3>
            {summary ? (
              <dl className="vl-local-totals">
                <div>
                  <dt>Votos de legenda registrados</dt>
                  <dd>{number(summary.legenda)}</dd>
                </div>
                <div>
                  <dt>Votos nominais</dt>
                  <dd>{number(summary.nominais)}</dd>
                </div>
                <div>
                  <dt>Votos totais</dt>
                  <dd>{number(summary.total)}</dd>
                </div>
                <div>
                  <dt>Participação da legenda</dt>
                  <dd>{data.legenda_aplicavel ? pct(summary.valor) : 'Não aplicável'}</dd>
                </div>
                <div>
                  <dt>Municípios com registros</dt>
                  <dd>{number(summary.municipios)}</dd>
                </div>
              </dl>
            ) : (
              <p>Não há registros para a seleção. Isso não equivale a zero votos.</p>
            )}
          </section>
          <section className="vj-block">
            <h3>Histórico completo do recorte</h3>
            <p>
              O ano seleciona os totais e as listas; a série mantém cargo, UF, município e partido
              em todos os anos disponíveis.
            </p>
            <HistoryChart data={data} reduced={true} />
            <ul className="vl-local-records">
              {data.rows.map((r) => (
                <li key={r.ano}>
                  <button onClick={() => change({ ano: String(r.ano) })}>{r.ano}</button>
                  <span>{number(r.legenda)} de legenda</span>
                  <span>{number(r.nominais)} nominais</span>
                  <strong>{data.legenda_aplicavel ? pct(r.valor) : 'Legenda não aplicável'}</strong>
                </li>
              ))}
            </ul>
          </section>
          <section className="vj-block">
            <h3>Votação por partido · {ano}</h3>
            <ul className="vl-local-records">
              {data.partidos.map((p) => (
                <li key={p.id || 'missing'}>
                  <button
                    disabled={!p.id}
                    onClick={() => change({ partido: partido === p.id ? '' : p.id })}
                  >
                    {p.nome}
                  </button>
                  <span>{number(p.legenda)} de legenda</span>
                  <span>{number(p.nominais)} nominais</span>
                  <strong>
                    {data.legenda_aplicavel ? pct(p.valor) : number(p.total) + ' votos'}
                  </strong>
                </li>
              ))}
            </ul>
          </section>
          <section className="vj-block">
            <h3>
              {uf ? 'Municípios' : 'UFs'} com mais votos{' '}
              {data.legenda_aplicavel ? 'de legenda' : 'registrados'}
            </h3>
            <ul className="vl-local-records">
              {data.territorios.slice(0, 12).map((t) => (
                <li key={t.id}>
                  <button
                    onClick={() => change(uf ? { municipio: t.id } : { uf: t.id, municipio: '' })}
                  >
                    {t.nome}
                  </button>
                  <span>{number(t.legenda)} de legenda</span>
                  <span>{number(t.nominais)} nominais</span>
                  <strong>
                    {data.legenda_aplicavel ? pct(t.valor) : number(t.total) + ' votos'}
                  </strong>
                </li>
              ))}
            </ul>
            <p>Até 12 territórios. Use os filtros para consultar qualquer outro município ou UF.</p>
          </section>
        </>
      )}
      <section className="vj-block">
        <h3>Eleitos na disputa · {ano}</h3>
        <Status query={people} />
        {people.data?.message && <p>{people.data.message}</p>}
        {people.data?.total != null && (
          <p>
            {number(people.data.total)} eleitos registrados. {people.data.method}
          </p>
        )}
        {!!seats.points.length && (
          <div className="vl-local-plenary">
            <svg viewBox="0 0 600 315" role="group" aria-label="Plenário de eleitos">
              {seats.points.map((p) => (
                <circle
                  key={p.id}
                  cx={p.x}
                  cy={p.y}
                  r={seats.dotRadius}
                  fill={partyColors[p.partido] || '#174a8b'}
                  role="button"
                  tabIndex={0}
                  aria-label={`${p.nome}, ${p.partido}, ${p.uf}`}
                  onClick={() => setActive(p.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setActive(p.id);
                    }
                  }}
                >
                  <title>
                    {p.nome} · {p.partido} · {p.uf}
                  </title>
                </circle>
              ))}
            </svg>
            {person && (
              <article className="vl-local-person">
                <Portrait name={person.nome} url={person.foto_url} large />
                <h4>{person.nome}</h4>
                <p>
                  {person.partido} · {person.uf}
                </p>
                <p>{number(person.votos)} votos individuais</p>
                <p>{person.resultado}</p>
              </article>
            )}
          </div>
        )}
      </section>
      <footer className="vj-footer">
        <p>{data?.method}</p>
        {data?.limitations.map((note) => (
          <p key={note}>{note}</p>
        ))}
        <p>
          Fonte: {catalog.database}. {catalog.estados.length} UFs cadastradas; os filtros seguem os
          registros de cada eleição.
        </p>
        {!!knownRoles.length && (
          <p>Sem contagens próprias nesta base: {knownRoles.map((c) => c.nome).join(', ')}.</p>
        )}
      </footer>
    </>
  );
}
