import { useEffect, useState } from 'react';
import { readContext, writeContext } from '../data/investigationContext.js';
import useMotionPreference from '../hooks/useMotionPreference.js';
import useWealthRates, {
  useWealthOptions,
} from '../features/questions/q02_patrimonio_sucesso/useWealthRates.js';
import SearchSelect from '../catalog/SearchSelect.jsx';
import { useTowns } from '../features/questions/q02_patrimonio_sucesso/useWealthRanking.js';
import { jumpTo } from '../features/questions/q02_patrimonio_sucesso/wealthInsights.js';
import {
  CARGO_ID,
  CARGO_LABEL,
  cargoName,
  isMunicipal,
  normalizeScope,
} from '../features/questions/q02_patrimonio_sucesso/wealthScope.js';
import WealthRanking from '../features/questions/q02_patrimonio_sucesso/WealthRanking.jsx';
import WealthPanorama from '../features/questions/q02_patrimonio_sucesso/WealthPanorama.jsx';
import WealthRateInvestigation from '../features/questions/q02_patrimonio_sucesso/WealthRateInvestigation.jsx';
import WealthRigor from '../features/questions/q02_patrimonio_sucesso/WealthRigor.jsx';
import WealthComparison from '../features/questions/q02_patrimonio_sucesso/WealthComparison.jsx';
import '../components/legenda-relato.css';
import '../features/questions/q02_patrimonio_sucesso/wealth-investigation.css';

// O que a página guarda no hash vem de outras telas: cargo pelo nome, ano como texto.
function initialScope() {
  const saved = readContext();
  return {
    ano: Number(saved.ano) || 2024,
    cargo: CARGO_ID[saved.cargo] || 13,
    uf: saved.uf || '',
    municipio: saved.municipioId || '',
    excluirZero: false,
  };
}

function Filters({ scope, change, options }) {
  const ufs = options.ufs(scope.ano, scope.cargo);
  const municipal = isMunicipal(scope.cargo);
  const towns = useTowns(scope.uf, municipal && ufs.length > 0);
  return (
    <section className="wj-filters" aria-label="Recorte da investigação">
      <div className="vj-filter-row">
        <span className="wj-filter-label">Ano</span>
        <div className="vj-tabs" role="tablist" aria-label="Ano da eleição">
          {options.years(null).map((year) => (
            <button
              key={year}
              type="button"
              role="tab"
              aria-selected={scope.ano === year}
              onClick={() => change({ ano: year })}
            >
              {year}
            </button>
          ))}
        </div>
      </div>
      <div className="vj-filter-row" style={{ marginTop: 12 }}>
        <span className="wj-filter-label">Cargo</span>
        <div className="vj-tabs" role="tablist" aria-label="Cargo">
          {options.cargos(scope.ano).map((id) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={scope.cargo === id}
              onClick={() => change({ cargo: id })}
            >
              {CARGO_LABEL[id]}
            </button>
          ))}
        </div>
        <button
          type="button"
          className="wj-toggle"
          aria-pressed={scope.excluirZero}
          onClick={() => change({ excluirZero: !scope.excluirZero })}
        >
          Excluir quem declarou zero
        </button>
      </div>
      {ufs.length > 0 && (
        <div className="vj-filter-row" style={{ marginTop: 12 }}>
          <span className="wj-filter-label">Estado</span>
          <div className="vj-uf-pills" role="radiogroup" aria-label="Estado">
            {['', ...ufs].map((uf) => (
              <button
                key={uf || 'todas'}
                type="button"
                role="radio"
                aria-checked={scope.uf === uf}
                onClick={() => change({ uf })}
              >
                {uf || 'Todo o Brasil'}
              </button>
            ))}
          </div>
        </div>
      )}
      {ufs.length > 0 && (
        <div className="vj-filter-row" style={{ marginTop: 12 }}>
          <span className="wj-filter-label">Município</span>
          {municipal && scope.uf ? (
            <div className="wj-town">
              <SearchSelect
                label=""
                value={scope.municipio}
                placeholder="Todos os municípios"
                options={[
                  { value: '', label: 'Todos os municípios' },
                  ...(towns.rows || []).map((town) => ({ value: town.id, label: town.nome })),
                ]}
                onChange={(municipio) => change({ municipio })}
                showResultCount
              />
              {towns.error && <small className="vj-hint">Não foi possível carregar os municípios.</small>}
            </div>
          ) : (
            <small className="vj-hint">
              {municipal
                ? 'Escolha um estado para filtrar por município.'
                : 'Para este cargo o local é o estado: deputados, senadores, governadores e presidente não disputam por município.'}
            </small>
          )}
        </div>
      )}
    </section>
  );
}

function Status({ children, error, retry }) {
  return (
    <p className={'vj-status' + (error ? ' is-error' : '')} role={error ? 'alert' : 'status'}>
      {!error && <span className="vj-pulse" aria-hidden="true" />}
      {children}
      {retry && (
        <button type="button" onClick={retry}>
          Tentar novamente
        </button>
      )}
    </p>
  );
}

export default function QuestionTwoShell() {
  const [scope, setScope] = useState(initialScope);
  const reduced = useMotionPreference();
  const optionsState = useWealthOptions();
  const options = optionsState.options;
  const ready0 = optionsState.status === 'ready';
  const state = useWealthRates(scope, ready0);
  // Quando as opções chegam, ajusta o escopo ao que existe (ano → cargo → UF).
  useEffect(() => {
    if (options) setScope((current) => normalizeScope(current, options));
  }, [options]);
  useEffect(() => {
    writeContext({
      etapa: 'catalogo',
      ano: String(scope.ano),
      cargo: cargoName(scope.cargo),
      uf: scope.uf,
      partido: '',
      municipioId: scope.municipio,
    });
  }, [scope.ano, scope.cargo, scope.uf, scope.municipio]);
  // Trocar ano, cargo ou UF invalida o município escolhido.
  const change = (patch) =>
    setScope((current) =>
      normalizeScope(
        { ...current, ...('municipio' in patch || 'excluirZero' in patch ? {} : { municipio: '' }), ...patch },
        options,
      ),
    );
  const ready = state.status === 'ready';

  return (
    <div className="vj-page">
      <header className="vj-header">
        <div>
          <span className="vj-kicker">DINHEIRO E PODER · INVESTIGAÇÃO 02</span>
          <h2>
            Patrimônio ajuda a vencer, <em>mas não garante.</em>
          </h2>
        </div>
        <nav className="vj-nav" aria-label="Seções">
          <a href="#wj-ranking" onClick={jumpTo('wj-ranking')}>
            Ranking
          </a>
          <a href="#wj-decis" onClick={jumpTo('wj-decis')}>
            Gráfico
          </a>
          <a href="#wj-rigor" onClick={jumpTo('wj-rigor')}>
            Cuidados
          </a>
          <a href="#wj-comparar" onClick={jumpTo('wj-comparar')}>
            Comparar
          </a>
        </nav>
      </header>

      {optionsState.status === 'loading' && <Status>Carregando os recortes disponíveis…</Status>}
      {optionsState.status === 'error' && (
        <Status error retry={optionsState.retry}>
          Não foi possível carregar os recortes disponíveis.
        </Status>
      )}
      {ready0 && <Filters scope={scope} change={change} options={options} />}

      {ready0 && <WealthRanking scope={scope} enabled={ready0} />}

      {ready0 && state.status === 'loading' && (
        <Status>Carregando as faixas de patrimônio…</Status>
      )}
      {state.status === 'empty' && (
        <Status>
          Este recorte não tem candidaturas suficientes para comparar faixas de patrimônio.
        </Status>
      )}
      {state.status === 'error' && (
        <Status error retry={state.retry}>
          Não foi possível carregar os dados desta investigação.
        </Status>
      )}

      {ready && (
        <>
          <WealthPanorama ins={state.insights} />
          <WealthRateInvestigation insights={state.insights} reduced={reduced} />
          <WealthRigor ins={state.insights} data={state.data} />
        </>
      )}

      {ready0 && (
        <WealthComparison scope={scope} base={ready ? state.insights : null} options={options} />
      )}

    </div>
  );
}
