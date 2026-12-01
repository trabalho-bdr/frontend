import { useEffect, useState } from 'react';
import { useCatalog } from '../../../catalog/useCatalog.jsx';
import { candidateContext, catalogQuery, municipal } from '../../../catalog/logic.js';
import { patterns } from './patterns.js';
import { trajectorySummary } from './trajectory.js';
import TrajectoryChart from './TrajectoryChart.jsx';
import TrajectoryPersonCard from './TrajectoryPersonCard.jsx';
import './trajectory.css';

function TrajectoryStudy({ profile, name, elections }) {
  const summary = trajectorySummary(profile.candidaturas);
  const [pointId, setPointId] = useState(null);
  const point = summary.history.find((row) => row.id === pointId) || summary.history.at(-1);
  return (
    <div className="q10-person-study">
      <TrajectoryPersonCard
        name={name}
        ballotName={point?.nome || profile.pessoa.nome}
        summary={summary}
        selected={point}
      />
      <TrajectoryChart
        name={name}
        rows={profile.candidaturas}
        elections={elections}
        onCandidacySelect={setPointId}
      />
    </div>
  );
}

export default function CandidateTrajectoryExplorer({ scope, onGo, withFilters = false }) {
  const [text, setText] = useState('');
  const [suggesting, setSuggesting] = useState(false);
  const [query, setQuery] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState(null);
  const [draft, setDraft] = useState(scope);
  const [applied, setApplied] = useState(scope);
  const options = useCatalog(
    'opcoes',
    { uf: draft.uf, cargo: draft.cargo, longitudinal: true },
    withFilters || !!selected,
    150,
  );
  const elections = options.data?.eleicoes || [];
  const offices = [...new Set(elections.map(({ cargo }) => cargo))].sort();
  const states = [
    ...new Set(elections.map(({ uf }) => uf).filter((uf) => uf && uf !== 'BR')),
  ].sort();
  const changeFilter = (field, value) => {
    if (selected && text === selected.nome_pessoa) setText('');
    setSelected(null);
    setSubmitted(false);
    setDraft((previous) => ({
      ...previous,
      ...(['uf', 'cargo'].includes(field) ? { municipio: '', partido: '' } : {}),
      [field]: value,
    }));
  };
  const scopeKey = catalogQuery({ ...scope, ano: '' });
  const name = text.trim();
  const showSuggestions =
    suggesting && ((withFilters && !name) || (name.length >= 2 && !/^\d+$/.test(name)));
  const suggestions = useCatalog(
    'pessoas',
    {
      ...(withFilters ? draft : scope),
      ano: '',
      longitudinal: true,
      q: name,
      ordem: 'nome',
      limit: 5,
    },
    showSuggestions,
    300,
  );
  const results = useCatalog(
    'pessoas',
    {
      ...(withFilters ? applied : scope),
      ano: '',
      longitudinal: true,
      q: query,
      ordem: 'nome',
      limit: 8,
      offset: page * 8,
    },
    submitted,
  );
  const profile = useCatalog(
    'pessoas/' + encodeURIComponent(selected?.id_candidato || '') + '/trajetoria',
    {},
    !!selected,
  );
  useEffect(() => {
    setPage(0);
    setSelected(null);
  }, [scopeKey]);
  const rows = results.data?.rows || [];
  const suggestedRows = suggestions.data?.rows?.filter((row) => row.nome_pessoa) || [];
  const profileName =
    profile.data?.pessoa?.nome_civil ||
    profile.data?.pessoa?.nome ||
    selected?.nome_pessoa ||
    selected?.nome;
  return (
    <section
      className="candidate-trajectory-explorer"
      aria-label="Pesquisar candidato e analisar sua trajetória"
    >
      {withFilters ? (
        <h2>Consulte uma trajetória eleitoral</h2>
      ) : (
        <h4>Pesquise um candidato para analisar a trajetória</h4>
      )}
      <p>
        Pesquise uma pessoa e veja como seus cargos, vitórias e mudanças eleitorais se distribuíram
        ao longo do tempo. A busca usa os filtros para localizar pessoas e o gráfico reúne todo o
        histórico disponível da pessoa selecionada.
      </p>
      <form
        className="evidence-people-search"
        onSubmit={(event) => {
          event.preventDefault();
          if (text.trim().length < 2 && (!withFilters || text.trim())) return;
          setSuggesting(false);
          setQuery(text.trim());
          if (withFilters) setApplied(draft);
          setSubmitted(true);
          setPage(0);
          setSelected(null);
          results.retry();
        }}
      >
        <div
          className="trajectory-name-search"
          onBlur={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget)) setSuggesting(false);
          }}
          onKeyDown={(event) => {
            if (event.key === 'Escape') setSuggesting(false);
          }}
        >
          <label>
            Nome do candidato
            <input
              type="search"
              value={text}
              autoComplete="off"
              onFocus={() => setSuggesting(true)}
              onChange={(event) => {
                setText(event.target.value);
                setSuggesting(true);
              }}
              placeholder="Nome civil ou de urna"
              minLength={2}
              maxLength={80}
              required={!withFilters}
            />
          </label>
          {showSuggestions && suggestions.loading && (
            <small role="status">Buscando sugestões…</small>
          )}
          {showSuggestions && suggestions.error && (
            <small role="status">Não foi possível carregar as sugestões.</small>
          )}
          {showSuggestions && suggestions.data && !suggestedRows.length && (
            <small role="status">Nenhum nome encontrado para este recorte.</small>
          )}
          {showSuggestions && suggestedRows.length > 0 && (
            <ul className="trajectory-name-suggestions" aria-label="Sugestões de nomes">
              {suggestedRows.map((row) => (
                <li key={row.id_candidato}>
                  <button
                    type="button"
                    onClick={() => {
                      setSuggesting(false);
                      setText(row.nome_pessoa);
                      setSubmitted(false);
                      setSelected(row);
                    }}
                  >
                    <strong>{row.nome_pessoa}</strong>
                    <small>
                      {[
                        row.nome_civil !== row.nome_pessoa && row.nome_civil !== '#NULO#'
                          ? row.nome_civil
                          : '',
                        row.uf,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </small>
                  </button>
                </li>
              ))}
              {withFilters && suggestions.data.total > suggestedRows.length && (
                <li>
                  <button type="submit">Ver resultados do recorte</button>
                </li>
              )}
            </ul>
          )}
        </div>
        {withFilters && (
          <>
            <label>
              UF
              <select
                value={draft.uf || ''}
                onChange={(event) => changeFilter('uf', event.target.value)}
              >
                <option value="">Todas as UFs</option>
                {[...new Set([draft.uf, ...states].filter(Boolean))].map((value) => (
                  <option key={value}>{value}</option>
                ))}
              </select>
            </label>
            <label>
              Cargo
              <select
                value={draft.cargo || ''}
                onChange={(event) => changeFilter('cargo', event.target.value)}
              >
                <option value="">Todos os cargos</option>
                {[...new Set([draft.cargo, ...offices].filter(Boolean))].map((value) => (
                  <option key={value}>{value}</option>
                ))}
              </select>
            </label>
            <label>
              Município
              <select
                value={draft.municipio || ''}
                disabled={!draft.uf || !municipal(draft.cargo)}
                onChange={(event) => changeFilter('municipio', event.target.value)}
              >
                <option value="">
                  {draft.uf && municipal(draft.cargo)
                    ? 'Todos os municípios'
                    : 'Selecione UF e cargo municipal'}
                </option>
                {draft.municipio &&
                  !options.data?.municipios?.some(({ id }) => id === draft.municipio) && (
                    <option value={draft.municipio}>Município do recorte</option>
                  )}
                {options.data?.municipios?.map(({ id, nome }) => (
                  <option key={id} value={id}>
                    {nome}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Partido
              <select
                value={draft.partido || ''}
                onChange={(event) => changeFilter('partido', event.target.value)}
              >
                <option value="">Todos os partidos</option>
                {[
                  ...new Set(
                    [draft.partido, ...(options.data?.facets?.partido || [])].filter(Boolean),
                  ),
                ].map((value) => (
                  <option key={value}>{value}</option>
                ))}
              </select>
            </label>
            <label>
              Tipo de trajetória
              <select
                value={draft.trajetoria || ''}
                onChange={(event) => changeFilter('trajetoria', event.target.value)}
              >
                <option value="">Todos os tipos</option>
                {patterns.map(({ id, name }) => (
                  <option key={id} value={id}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
            <label className="q10-win-filter">
              <input
                type="checkbox"
                checked={Boolean(draft.com_vitoria)}
                onChange={(event) => changeFilter('com_vitoria', event.target.checked)}
              />
              Somente com vitórias observadas
            </label>
          </>
        )}
        <button type="submit">Pesquisar candidaturas</button>
      </form>
      {withFilters && options.loading && <p role="status">Carregando as opções do acervo…</p>}
      {withFilters && options.error && (
        <p role="status">
          As opções de filtro não carregaram.{' '}
          <button type="button" onClick={options.retry}>
            Tentar novamente
          </button>
        </p>
      )}
      {results.loading && <p role="status">Pesquisando candidatos…</p>}
      {results.error && (
        <div role="alert">
          <p>A busca não respondeu.</p>
          <button onClick={results.retry}>Tentar novamente</button>
        </div>
      )}
      {results.data && (
        <>
          <p role="status">
            {results.data.total}{' '}
            {results.data.total === 1 ? 'candidato encontrado' : 'candidatos encontrados'}.
          </p>
          {!rows.length && (
            <p>
              Nenhum candidato corresponde ao nome neste recorte. Experimente parte do nome ou
              ajuste os filtros acima.
            </p>
          )}
          <div className="trajectory-candidate-results">
            {rows.map((row) => (
              <button
                key={row.id_candidato}
                aria-pressed={selected?.id_candidato === row.id_candidato}
                onClick={() => setSelected(row)}
              >
                <strong>{row.nome_pessoa || row.nome}</strong>
                {row.nome_civil && <span>{row.nome_civil}</span>}
                <span>
                  {row.ultimo_cargo || row.cargo} · {row.ultima_sigla || row.partido} ·{' '}
                  {row.ultimo_municipio || row.ultima_uf || row.municipio || row.uf}
                </span>
                <span>
                  {row.primeiro_registro}–{row.ultimo_registro} · {row.participacoes} candidaturas
                </span>
                <b>Analisar trajetória →</b>
              </button>
            ))}
          </div>
          {results.data.total > 8 && (
            <nav className="exploration-pagination" aria-label="Páginas de candidatos">
              <button
                disabled={!page || results.loading}
                onClick={() => setPage((value) => value - 1)}
              >
                Anterior
              </button>
              <span>
                Página {page + 1} de {Math.ceil(results.data.total / 8)}
              </span>
              <button
                disabled={(page + 1) * 8 >= results.data.total || results.loading}
                onClick={() => setPage((value) => value + 1)}
              >
                Próxima
              </button>
            </nav>
          )}
        </>
      )}
      {selected && (
        <section aria-label="Análise do candidato selecionado" aria-busy={profile.loading}>
          {profile.loading && (
            <p role="status">Carregando a trajetória de {selected.nome_pessoa || selected.nome}…</p>
          )}
          {profile.error && (
            <div role="alert">
              <p>Não foi possível carregar a trajetória deste candidato.</p>
              <button onClick={profile.retry}>Tentar novamente</button>
            </div>
          )}
          {profile.data && (
            <>
              <TrajectoryStudy
                key={selected.id_candidato}
                name={profileName}
                profile={profile.data}
                elections={elections}
              />
              {onGo && (
                <button
                  onClick={() => onGo('candidatos', 'perfil', '', candidateContext(selected))}
                >
                  Abrir perfil completo e fontes →
                </button>
              )}
            </>
          )}
        </section>
      )}
    </section>
  );
}
