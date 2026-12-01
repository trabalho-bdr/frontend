import { useEffect, useMemo, useState } from 'react';
import { request } from '../data/client.js';
import { normalizeLegendaScope } from '../data/legendaLocal.js';
import { officeStory, partyStory, stateStickers } from '../data/legendaRelato.js';
import {
  PanoramaSection,
  StateStickerWall,
  PartyStickerSection,
  PlenaryExplorer,
} from './LegendaRelato.jsx';
import SearchSelect from '../catalog/SearchSelect.jsx';
import HistoryChart from '../features/questions/q05_votos_legenda/Chart.jsx';
import './legenda-relato.css';

const BASE = '/legenda-investigacao/local/';
const number = (v) => (v == null ? 'Sem dado' : Number(v).toLocaleString('pt-BR'));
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
    <div className="vj-page">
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
  const officeKey = office.nome.toUpperCase();
  const allowedStates = new Set(
    catalog.eleicoes
      .filter((e) => String(e.cargo) === cargo && String(e.ano) === ano)
      .map((e) => e.uf),
  );
  const change = (patch) => setSelected({ ...scope, ...patch });
  const changeOffice = (name) => {
    const next = catalog.cargos.find((c) => c.nome.toUpperCase() === name);
    if (next) change({ cargo: String(next.id), ano: '', uf: '', municipio: '', partido: '' });
  };
  const facets = useRead('filtros?' + new URLSearchParams({ cargo, ano, uf, municipio }));
  const votes = useRead('dados?' + key);
  const people = useRead('eleitos?' + key);
  const panorama = useRead('panorama');
  const statesQuery = useRead(
    office.sistema === 'PROPORCIONAL'
      ? 'historico-estados?' + new URLSearchParams({ cargo, ano, partido })
      : null,
  );
  const data = votes.data;
  const summary = data?.summary;
  useEffect(() => {
    sessionStorage.setItem('legenda_local_scope', JSON.stringify(scope));
  }, [key]);
  const partyOptions = facets.data?.partidos || [];
  const rememberedParty = catalog.partidos.find((p) => p.id === partido);
  const knownRoles = catalog.cargos.filter((c) => !c.anos.length);
  const panoramaRows = (panorama.data?.rows || []).map((r) => ({
    ...r,
    cargo: r.cargo.toUpperCase(),
  }));
  const stories = catalog.cargos
    .filter((c) => c.sistema === 'PROPORCIONAL' && c.anos.length)
    .map((c) => ({
      ...officeStory(panoramaRows, c.nome.toUpperCase()),
      series: panoramaRows
        .filter((r) => r.cargo === c.nome.toUpperCase())
        .map((r) => ({ ...r, rate: r.valor })),
    }));
  const stateRows = (statesQuery.data?.rows || []).filter((r) => r.ano <= Number(ano));
  const rowsByCargo = { [officeKey]: stateRows };
  const ufs = catalog.estados.filter((s) => allowedStates.has(s.uf)).map((s) => s.uf);
  const stickers = stateStickers(rowsByCargo, [officeKey], ufs);
  const partyReport = partyStory(
    (data?.historico_partidos || []).filter((r) => r.ano <= Number(ano)),
  );
  const benches = useMemo(() => {
    const groups = new Map();
    for (const person of people.data?.rows || []) {
      const row = groups.get(person.partido) || {
        partido: person.partido,
        cadeiras: 0,
        rate: data?.partidos.find((p) => p.nome === person.partido)?.valor ?? null,
      };
      row.cadeiras += 1;
      groups.set(person.partido, row);
    }
    return [...groups.values()].sort(
      (a, b) => b.cadeiras - a.cadeiras || String(a.partido).localeCompare(String(b.partido)),
    );
  }, [people.data, data]);
  const native = {
    years: office.anos,
    benches,
    applicable: data?.legenda_aplicavel,
    scopeKey: key,
    resumo: { data: { partidos: [] } },
    towns: { data: facets.data?.municipios || [] },
    plenary: { ...people, seats: people.data?.rows || [] },
    message: people.data?.message,
    placeLabel:
      Number(cargo) === 1
        ? 'Disputa nacional'
        : municipio
          ? facets.data?.municipios.find((m) => m.id === municipio)?.nome || municipio
          : uf || `Todas as ${ufs.length} UFs disponíveis`,
  };
  return (
    <>
      {!embedded && onGo && (
        <button className="catalog-back" onClick={() => onGo('perguntas')}>
          ← As dez perguntas
        </button>
      )}
      <header className="vj-header">
        <div>
          <span className="vj-kicker">
            {catalog.estados.length} UFs · {catalog.database}
          </span>
          <h2>
            Quanto do voto vai <em>para a legenda?</em>
          </h2>
        </div>
        <nav className="vj-nav" aria-label="Seções">
          <a href="#vj-estados">Estados</a>
          <a href="#vj-partidos">Partidos</a>
          <a href="#vj-explorar">Plenário</a>
        </nav>
      </header>
      <Status query={panorama} />
      {!!stories.length && panorama.data && (
        <PanoramaSection
          stories={stories}
          onPickCargo={changeOffice}
          onPickYear={(name, year) => {
            const next = catalog.cargos.find((c) => c.nome.toUpperCase() === name);
            if (next)
              change({
                cargo: String(next.id),
                ano: String(year),
                uf: '',
                municipio: '',
                partido: '',
              });
          }}
        />
      )}
      <section className="vj-block" aria-labelledby="vj-scope-title">
        <div className="vj-explorer-box vj-scope-panel">
          <header className="vj-scope-heading">
            <div>
              <span className="vj-kicker">EXPLORAR O ACERVO</span>
              <h3 id="vj-scope-title">Defina sua consulta</h3>
              <p>Os resultados acompanham suas escolhas automaticamente.</p>
            </div>
            <button type="button" className="vj-scope-reset" onClick={() => setSelected({ cargo })}>
              Limpar recorte ↺
            </button>
          </header>
          <div className="vj-scope-groups">
            <fieldset className="vj-scope-group">
              <legend>
                <span>01</span> Eleição
              </legend>
              <div className="vj-scope-fields">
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
              </div>
            </fieldset>
            <fieldset className="vj-scope-group">
              <legend>
                <span>02</span> Território
              </legend>
              <div className="vj-scope-fields">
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
              </div>
              <p className="vj-scope-help">
                {uf
                  ? 'Escolha uma cidade ou mantenha toda a UF.'
                  : 'Selecione uma UF para escolher um município.'}
              </p>
            </fieldset>
            <fieldset className="vj-scope-group">
              <legend>
                <span>03</span> Partido
              </legend>
              <div className="vj-scope-fields is-single">
                <SearchSelect
                  label="Sigla"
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
              </div>
            </fieldset>
          </div>
          <div className="vj-scope-summary" aria-live="polite">
            <span className="vj-scope-caption">RECORTE ATUAL</span>
            <strong>
              {office.nome} · {ano}
            </strong>
            {uf ? (
              <button
                type="button"
                onClick={() => change({ uf: '', municipio: '', partido: '' })}
                aria-label="Remover filtro de UF"
              >
                {catalog.estados.find((s) => s.uf === uf)?.nome || uf}{' '}
                <span aria-hidden="true">×</span>
              </button>
            ) : (
              <span>Todas as UFs disponíveis</span>
            )}
            {municipio && (
              <button
                type="button"
                onClick={() => change({ municipio: '', partido: '' })}
                aria-label="Remover filtro de município"
              >
                {facets.data?.municipios.find((m) => m.id === municipio)?.nome || municipio}{' '}
                <span aria-hidden="true">×</span>
              </button>
            )}
            {partido && (
              <button
                type="button"
                onClick={() => change({ partido: '' })}
                aria-label="Remover filtro de partido"
              >
                {rememberedParty?.nome || partido} <span aria-hidden="true">×</span>
              </button>
            )}
          </div>
          <Status query={facets} />
          <Status query={votes} />
        </div>
      </section>
      {data && (
        <>
          {!data.legenda_aplicavel && (
            <p className="vj-status">
              {office.nome}: voto de legenda não aplicável. As contagens registradas permanecem
              disponíveis.
            </p>
          )}
          {summary ? (
            <section className="vj-block">
              <header className="vj-block-head">
                <div>
                  <span className="vj-kicker">
                    {office.nome} · {ano}
                  </span>
                  <h3>A votação do recorte</h3>
                </div>
              </header>
              <div className="vj-pano-grid">
                {[
                  ['Votos de legenda registrados', summary.legenda],
                  ['Votos nominais', summary.nominais],
                  ['Total de votos', summary.total],
                ].map(([label, value]) => (
                  <article className="vj-pano-card" key={label}>
                    <span className="vj-kicker">{label}</span>
                    <div className="vj-rate-col">
                      <strong>{number(value)}</strong>
                    </div>
                  </article>
                ))}
              </div>
            </section>
          ) : (
            <p className="vj-status">
              Sem registros para este recorte. Ausência não equivale a zero.
            </p>
          )}
          <section className="vj-block">
            <header className="vj-block-head">
              <div>
                <span className="vj-kicker">TODOS OS ANOS DISPONÍVEIS</span>
                <h3>Histórico completo do recorte</h3>
              </div>
            </header>
            <HistoryChart data={data} reduced={true} />
          </section>
          {data.legenda_aplicavel && (
            <>
              <Status query={statesQuery} />
              {statesQuery.data && (
                <StateStickerWall
                  key={cargo + '|' + ano + '|' + partido}
                  stickers={stickers}
                  rowsByCargo={rowsByCargo}
                  offices={[officeKey]}
                  ufs={ufs}
                  stateNames={Object.fromEntries(catalog.estados.map((s) => [s.uf, s.nome]))}
                  onExploreSlice={(_, nextUf, nextYear) => {
                    change({ uf: nextUf, ano: String(nextYear), municipio: '' });
                    document.getElementById('vj-explorar')?.scrollIntoView({ behavior: 'smooth' });
                  }}
                />
              )}
              {summary && (
                <PartyStickerSection
                  key={key}
                  story={partyReport}
                  cargo={officeKey}
                  setCargo={changeOffice}
                  hideOfficeTabs
                />
              )}
            </>
          )}
        </>
      )}
      <p className="vj-hint">{people.data?.method}</p>
      <PlenaryExplorer
        cargo={officeKey}
        ano={Number(ano)}
        uf={uf}
        town={municipio}
        native={native}
        retry={people.retry}
      />
      <footer className="vj-footer">
        <details>
          <summary>Como calculamos estes números</summary>
          <p>{data?.method}</p>
          {data?.limitations.map((note) => (
            <p key={note}>{note}</p>
          ))}
        </details>
        <p>
          Fonte: {catalog.database}. Todos os anos e cargos com contagens próprias estão disponíveis
          nos filtros.
        </p>
        {!!knownRoles.length && (
          <p>Sem contagens próprias: {knownRoles.map((c) => c.nome).join(', ')}.</p>
        )}
      </footer>
    </>
  );
}
