import { useEffect, useMemo, useRef, useState } from 'react';
import PublicityCloud from '../../../components/exhibition/PublicityCloud.jsx';
import { rowKey } from '../../../components/exhibition/publicityCloud.js';
import CandidateSearch from '../../../components/exhibition/CandidateSearch.jsx';
import {
  buildDespesasQuery,
  Q9_OFFICES,
  Q9_OFFICES_BY_YEAR,
  Q9_STATES,
} from '../../../components/exhibition/publicityScope.js';
import { modes } from './moneyDistribution.js';
import useCloudQuery from './useCloudQuery.js';
import CloudEvidence, { CloudPager, contracted, integer } from './CloudEvidence.jsx';
import './advertising-word-cloud.css';

const metrics = {
  registros: 'Quantidade de lançamentos',
  valor: 'Valor contratado informado',
  candidaturas: 'Quantidade de candidaturas',
};

function CloudStage({ terms, metric, selected, select }) {
  const rows = useMemo(
    () =>
      terms
        .filter((term) => term[metric] > 0)
        .map((term) => {
          const associations = Object.keys(term.modalidades);
          return {
            categoria: term.termo,
            grupo:
              associations.length === 1 ? modes[associations[0]].label : 'Mais de uma modalidade',
            valor: term[metric],
            term,
          };
        }),
    [terms, metric],
  );
  const selectedRow = rows.find((row) => row.term.id === selected?.id);
  if (!rows.length)
    return (
      <p>
        Sem valores positivos para dimensionar a nuvem nesta página. Consulte a tabela para ver os
        resultados.
      </p>
    );
  return (
    <PublicityCloud
      rows={rows}
      selectedKey={selectedRow ? rowKey(selectedRow) : null}
      onSelect={(row) => select(row?.term || null)}
      archiveMetric={{
        label: metrics[metric],
        format: metric === 'valor' ? contracted : (value) => integer.format(value),
      }}
    />
  );
}

function CloudExplorer({ scope, params, onGo }) {
  const [metric, setMetric] = useState('registros');
  const [mode, setMode] = useState('');
  const [input, setInput] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState(null);
  const [recordPage, setRecordPage] = useState(0);
  const filtered = new URLSearchParams(params);
  if (mode) filtered.set('modalidade', mode);
  const query = new URLSearchParams(filtered);
  query.set('busca', search);
  query.set('metrica', metric);
  query.set('pagina', page);
  const result = useCloudQuery(query.toString());
  const select = (term) => {
    setSelected(term);
    setRecordPage(0);
  };
  const runSearch = (value) => {
    setSearch(value.trim());
    setPage(0);
    select(null);
  };

  return (
    <>
      <div className="q9-cloud-controls">
        <form
          onSubmit={(event) => {
            event.preventDefault();
            runSearch(input);
          }}
        >
          <label>
            Palavra ou expressão
            <input
              type="search"
              maxLength={100}
              value={input}
              onChange={(event) => setInput(event.target.value)}
            />
          </label>
          <button type="submit">Buscar</button>
          {search && (
            <button
              type="button"
              onClick={() => {
                setInput('');
                runSearch('');
              }}
            >
              Limpar
            </button>
          )}
        </form>
        <label>
          Modalidade
          <select
            value={mode}
            onChange={(event) => {
              setMode(event.target.value);
              setPage(0);
              select(null);
            }}
          >
            <option value="">Todas as modalidades</option>
            {Object.entries(modes).map(([id, item]) => (
              <option key={id} value={id}>
                {item.label}
              </option>
            ))}
          </select>
        </label>
        <label>
          Tamanho das palavras
          <select
            value={metric}
            onChange={(event) => {
              setMetric(event.target.value);
              setPage(0);
            }}
          >
            {Object.entries(metrics).map(([id, label]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <p>
        Palavras maiores indicam {metrics[metric].toLowerCase()} maior nesta página. Uma mesma
        despesa pode aparecer em várias expressões, por isso os valores da nuvem não devem ser
        somados. As modalidades associadas aparecem nos detalhes.
      </p>
      {result.status === 'loading' && <p role="status">Consultando as descrições do acervo…</p>}
      {result.status === 'unavailable' && (
        <p role="status">Dados de {scope.ano} ainda não disponíveis neste ambiente.</p>
      )}
      {result.status === 'empty' && <p role="status">Nenhum lançamento neste recorte.</p>}
      {result.status === 'error' && (
        <p role="status">
          Não foi possível consultar as descrições.{' '}
          <button type="button" onClick={result.retry}>
            Tentar novamente
          </button>
        </p>
      )}
      {result.status === 'ready' &&
        (result.total ? (
          <>
            <p role="status">
              {integer.format(result.total)} expressões encontradas. Até 24 por página.
            </p>
            <CloudStage terms={result.termos} metric={metric} selected={selected} select={select} />
            <details className="q9-cloud-table">
              <summary>Ver valores exatos em tabela</summary>
              <div>
                <table>
                  <caption>Expressões desta página</caption>
                  <thead>
                    <tr>
                      <th scope="col">Expressão</th>
                      <th scope="col">Lançamentos</th>
                      <th scope="col">Valor contratado</th>
                      <th scope="col">Candidaturas</th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.termos.map((term) => (
                      <tr key={term.id}>
                        <th scope="row">
                          <button
                            type="button"
                            aria-pressed={selected?.id === term.id}
                            onClick={() => select(term)}
                          >
                            {term.termo}
                          </button>
                        </th>
                        <td>{integer.format(term.registros)}</td>
                        <td>{contracted(term.valor)}</td>
                        <td>{integer.format(term.candidaturas)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
            <CloudPager
              page={page}
              total={result.total}
              size={24}
              setPage={setPage}
              label="Paginação das expressões"
            />
          </>
        ) : (
          <p role="status">Nenhuma expressão encontrada para a busca e modalidade selecionadas.</p>
        ))}
      {selected && (
        <CloudEvidence
          key={selected.id}
          term={selected}
          params={filtered}
          scope={scope}
          page={recordPage}
          setPage={setRecordPage}
          onGo={onGo}
        />
      )}
    </>
  );
}

function CloudScope({ scope, onGo }) {
  const [local, setLocal] = useState(scope);
  const [candidate, setCandidate] = useState(null);
  const change = (patch) => {
    setCandidate(null);
    setLocal((previous) => {
      const next = { ...previous, ...patch, municipioId: '', partido: '' };
      const offices = Q9_OFFICES_BY_YEAR[next.ano];
      if (!offices.includes(next.cargo)) next.cargo = offices[0];
      return next;
    });
  };
  const params = buildDespesasQuery(local, candidate);
  params.delete('criterio');
  if (local.partido) params.set('partido', local.partido);
  const changed = local !== scope || candidate;

  return (
    <>
      <fieldset className="q9-cloud-scope">
        <legend>Recorte da nuvem de palavras</legend>
        <p>Altere o recorte aqui para explorar outras candidaturas e eleições na nuvem.</p>
        <div className="q9-cloud-controls">
          <label>
            Ano eleitoral
            <select
              value={local.ano}
              onChange={(event) => change({ ano: Number(event.target.value) })}
            >
              {Object.keys(Q9_OFFICES_BY_YEAR)
                .reverse()
                .map((year) => (
                  <option key={year}>{year}</option>
                ))}
            </select>
          </label>
          <label>
            Cargo
            <select value={local.cargo} onChange={(event) => change({ cargo: event.target.value })}>
              {Q9_OFFICES.filter(({ value }) => Q9_OFFICES_BY_YEAR[local.ano].includes(value)).map(
                ({ value, label }) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ),
              )}
            </select>
          </label>
          <label>
            Estado (UF)
            <select value={local.uf} onChange={(event) => change({ uf: event.target.value })}>
              <option value="">Todos os estados do acervo</option>
              {Q9_STATES.map((uf) => (
                <option key={uf}>{uf}</option>
              ))}
            </select>
          </label>
        </div>
        {(local.partido || local.municipioId) && (
          <p>
            Filtros do recorte central:{' '}
            {[local.partido, local.municipioId && 'município selecionado']
              .filter(Boolean)
              .join(' · ')}
          </p>
        )}
        <CandidateSearch
          scope={local}
          value={candidate}
          onSelect={setCandidate}
          onClear={() => setCandidate(null)}
        />
        {changed && (
          <button
            type="button"
            onClick={() => {
              setLocal(scope);
              setCandidate(null);
            }}
          >
            Voltar ao recorte central
          </button>
        )}
      </fieldset>
      <CloudExplorer key={params.toString()} scope={local} params={params} onGo={onGo} />
    </>
  );
}

export default function AdvertisingWordCloud({ scope, onGo }) {
  const section = useRef(null);
  const [active, setActive] = useState(false);
  useEffect(() => {
    if (active || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) setActive(true);
      },
      { rootMargin: '300px' },
    );
    observer.observe(section.current);
    return () => observer.disconnect();
  }, [active]);
  return (
    <section
      ref={section}
      className="q9-shell-content q9-money q9-archive-cloud"
      aria-labelledby="q9-cloud-title"
    >
      <span>Consultar o acervo / Publicidade eleitoral</span>
      <h2 id="q9-cloud-title">O que está escrito nas contas de campanha?</h2>
      <p>
        Explore as palavras e expressões utilizadas nas declarações de despesas com publicidade
        eleitoral.
      </p>
      {active ? (
        <CloudScope key={JSON.stringify(scope)} scope={scope} onGo={onGo} />
      ) : (
        <button type="button" onClick={() => setActive(true)}>
          Consultar expressões
        </button>
      )}
    </section>
  );
}
