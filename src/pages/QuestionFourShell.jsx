import { useEffect, useState } from 'react';
import useMotionPreference from '../hooks/useMotionPreference.js';
import useSchoolData, {
  useSchoolOptions,
} from '../features/questions/q04_escolaridade/useSchoolData.js';
import { CARGOS, normalizeSchoolScope } from '../features/questions/q04_escolaridade/schoolScope.js';
import { jumpTo } from '../features/questions/q04_escolaridade/sharedInsights.js';
import SchoolPanorama from '../features/questions/q04_escolaridade/SchoolPanorama.jsx';
import SchoolPortrait from '../features/questions/q04_escolaridade/SchoolPortrait.jsx';
import SchoolSize from '../features/questions/q04_escolaridade/SchoolSize.jsx';
import SchoolMap from '../features/questions/q04_escolaridade/SchoolMap.jsx';
import SchoolRanking from '../features/questions/q04_escolaridade/SchoolRanking.jsx';
import SchoolRigor from '../features/questions/q04_escolaridade/SchoolRigor.jsx';
import SchoolComparison from '../features/questions/q04_escolaridade/SchoolComparison.jsx';
import '../components/legenda-relato.css';
import '../features/questions/q04_escolaridade/shared-investigation.css';
import '../features/questions/q04_escolaridade/school-investigation.css';

function Filters({ scope, change, options }) {
  const ufs = options.ufs(scope.ano, scope.cargo);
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
              {CARGOS[id]}
            </button>
          ))}
        </div>
        <button
          type="button"
          className="wj-toggle"
          aria-pressed={scope.universo === 'todos'}
          onClick={() => change({ universo: scope.universo === 'todos' ? '18mais' : 'todos' })}
          title="Por padrão o eleitorado considera só quem tem 18 anos ou mais"
        >
          Incluir eleitores de 16 e 17 anos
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

export default function QuestionFourShell() {
  const [scope, setScope] = useState({ ano: 2024, cargo: 13, uf: '', universo: '18mais' });
  const reduced = useMotionPreference();
  const optionsState = useSchoolOptions();
  const options = optionsState.options;
  const ready0 = optionsState.status === 'ready';
  const state = useSchoolData(scope, ready0);
  const ready = state.status === 'ready';
  // Quando as opções chegam, ajusta o escopo ao que existe (ano → cargo → UF).
  useEffect(() => {
    if (options) setScope((current) => normalizeSchoolScope(current, options));
  }, [options]);
  const change = (patch) => setScope((current) => normalizeSchoolScope({ ...current, ...patch }, options));

  return (
    <div className="vj-page">
      <header className="vj-header">
        <div>
          <span className="vj-kicker">PESSOAS · INVESTIGAÇÃO 04</span>
          <h2>
            A lista de candidatos <em>não é o retrato de quem vota.</em>
          </h2>
        </div>
        <nav className="vj-nav" aria-label="Seções">
          <a href="#sj-retrato" onClick={jumpTo('sj-retrato')}>
            Retrato
          </a>
          <a href="#sj-porte" onClick={jumpTo('sj-porte')}>
            Porte
          </a>
          <a href="#sj-mapa" onClick={jumpTo('sj-mapa')}>
            Mapa
          </a>
          <a href="#sj-ranking" onClick={jumpTo('sj-ranking')}>
            Ranking
          </a>
          <a href="#sj-comparar" onClick={jumpTo('sj-comparar')}>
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

      {ready0 && state.status === 'loading' && <Status>Comparando eleitores e candidatos…</Status>}
      {state.status === 'empty' && (
        <Status>Este recorte não tem candidatos e eleitores com escolaridade conhecida.</Status>
      )}
      {state.status === 'error' && (
        <Status error retry={state.retry}>
          Não foi possível carregar os dados desta investigação.
        </Status>
      )}

      {ready && (
        <>
          <SchoolPanorama ins={state.insights} />
          <SchoolPortrait data={state.data} ins={state.insights} reduced={reduced} />
          <SchoolSize data={state.data} reduced={reduced} />
          <SchoolMap data={state.data} scope={scope} onPickUf={(uf) => change({ uf })} />
          <SchoolRanking data={state.data} ins={state.insights} />
          <SchoolRigor data={state.data} ins={state.insights} />
        </>
      )}

      {ready0 && (
        <SchoolComparison scope={scope} base={ready ? state.insights : null} options={options} />
      )}
    </div>
  );
}
