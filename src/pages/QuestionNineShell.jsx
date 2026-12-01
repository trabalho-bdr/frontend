import { useEffect, useState } from 'react';
import { readContext } from '../data/investigationContext.js';
import SearchSelect from '../catalog/SearchSelect.jsx';
import {
  Q9_OFFICES as officeOptions,
  Q9_OFFICES_BY_YEAR as offices,
  Q9_STATES as states,
  isMunicipalOffice,
} from '../components/exhibition/publicityScope.js';
import MoneyInvestigation from '../features/questions/q09_publicidade/MoneyInvestigation.jsx';
import AdvertisingHistory from '../features/questions/q09_publicidade/AdvertisingHistory.jsx';
import DigitalStory from '../features/questions/q09_publicidade/DigitalStory.jsx';
import AdvertisingWordCloud from '../features/questions/q09_publicidade/AdvertisingWordCloud.jsx';
import {
  loadMunicipalities,
  loadParties,
} from '../features/questions/q09_publicidade/electionOptions.js';
import useElectionOptions from '../features/questions/q09_publicidade/useElectionOptions.js';
import './question-nine.css';

function normalize(scope) {
  const ano = offices[scope.ano] ? Number(scope.ano) : 2024;
  const cargo = offices[ano].includes(scope.cargo) ? scope.cargo : offices[ano][0];
  // Presidente é eleição nacional (candidatura registrada com UF "BR"): sem recorte por UF.
  const uf = cargo !== 'PRESIDENTE' && states.includes(scope.uf) ? scope.uf : '';
  return {
    ano,
    cargo,
    uf,
    municipioId: uf && isMunicipalOffice(cargo) ? String(scope.municipioId || '') : '',
    partido: (scope.partido || '').trim().toUpperCase(),
  };
}

function FilterStatus({ result, label, empty }) {
  if (result.error)
    return (
      <small role="status">
        Falha ao carregar {label}.{' '}
        <button type="button" onClick={result.retry}>
          Tentar novamente
        </button>
      </small>
    );
  if (!result.rows) return <small role="status">Carregando {label}…</small>;
  return result.rows.length === 0 ? <small role="status">{empty}</small> : null;
}

export default function QuestionNineShell({ onGo }) {
  const [scope, setScope] = useState(() => normalize(readContext()));
  const municipal = Boolean(scope.uf && isMunicipalOffice(scope.cargo));
  const towns = useElectionOptions(loadMunicipalities, municipal ? scope.uf : '');
  const townInvalid =
    scope.municipioId &&
    towns.rows &&
    !towns.rows.some((town) => String(town.id) === scope.municipioId);
  const partyQuery = new URLSearchParams({ ano: scope.ano, cargo: scope.cargo });
  if (scope.uf) partyQuery.set('uf', scope.uf);
  if (scope.municipioId) partyQuery.set('id_municipio', scope.municipioId);
  const parties = useElectionOptions(loadParties, townInvalid ? '' : partyQuery.toString());
  const partyInvalid =
    scope.partido &&
    parties.rows?.length &&
    !parties.rows.some((party) => party.value === scope.partido);
  useEffect(() => {
    const params = new URLSearchParams(location.hash.slice(1));
    params.delete('q9_tab');
    params.delete('q1_municipioNome');
    for (const [key, value] of Object.entries(scope)) {
      if (value) params.set('q1_' + key, value);
      else params.delete('q1_' + key);
    }
    history.replaceState(history.state, '', '#' + params);
  }, [scope]);
  const change = (patch) => setScope((current) => normalize({ ...current, ...patch }));
  // Ao trocar de ano, o cargo vira o equivalente daquele ano (vereador ↔ deputado, prefeito ↔ governador).
  const EQUIVALENT = {
    VEREADOR: 'DEPUTADO ESTADUAL',
    PREFEITO: 'GOVERNADOR',
    'VICE-PREFEITO': 'VICE-GOVERNADOR',
    'DEPUTADO ESTADUAL': 'VEREADOR',
    'DEPUTADO FEDERAL': 'VEREADOR',
    SENADOR: 'PREFEITO',
    GOVERNADOR: 'PREFEITO',
    'VICE-GOVERNADOR': 'VICE-PREFEITO',
    PRESIDENTE: 'PREFEITO',
  };
  const pickYear = (ano) => {
    const list = offices[ano] || [];
    const cargo = list.includes(scope.cargo)
      ? scope.cargo
      : list.includes(EQUIVALENT[scope.cargo])
        ? EQUIVALENT[scope.cargo]
        : list[0];
    change({ ano, cargo, municipioId: cargo === scope.cargo ? scope.municipioId : '', partido: '' });
  };

  return (
    <div className="q9-shell">
      <header className="q9-shell-head">
        <span>ARQUIVO DA DEMOCRACIA / INVESTIGAÇÃO 09</span>
        <h1>Publicidade eleitoral</h1>
        <p>
          Em quais tipos de publicidade e propaganda eleitoral os candidatos concentram seus gastos
          de campanha?
        </p>
      </header>
      <section className="q9-shell-filters" aria-label="Recorte da investigação">
        <div className="q9-filters-head">
          <h2>Recorte do acervo</h2>
          <button
            type="button"
            className="q9-reset"
            onClick={() =>
              setScope(normalize({ ano: 2024, cargo: 'VEREADOR', uf: '', municipioId: '', partido: '' }))
            }
          >
            Limpar filtros
          </button>
        </div>
        <div>
          <label>
            Ano eleitoral
            <select
              value={scope.ano}
              onChange={(e) => pickYear(Number(e.target.value))}
            >
              {Object.keys(offices)
                .sort((a, b) => b - a)
                .map((year) => (
                  <option key={year}>{year}</option>
                ))}
            </select>
          </label>
          <label>
            Cargo
            <select
              value={scope.cargo}
              onChange={(e) => change({ cargo: e.target.value, partido: '' })}
            >
              {officeOptions
                .filter((office) => offices[scope.ano].includes(office.value))
                .map((office) => (
                  <option key={office.value} value={office.value}>
                    {office.label}
                  </option>
                ))}
            </select>
          </label>
          <label>
            UF
            <select
              value={scope.uf}
              disabled={scope.cargo === 'PRESIDENTE'}
              onChange={(e) => change({ uf: e.target.value, municipioId: '', partido: '' })}
            >
              <option value="">
                {scope.cargo === 'PRESIDENTE' ? 'Brasil (eleição nacional)' : 'Todas as UFs'}
              </option>
              {states.map((uf) => (
                <option key={uf}>{uf}</option>
              ))}
            </select>
          </label>
          {municipal && (
            <div className="q9-search-filter">
              <SearchSelect
                label="Município"
                value={scope.municipioId}
                options={[
                  { value: '', label: 'Todos os municípios' },
                  ...(towns.rows || []).map((town) => ({ value: town.id, label: town.nome })),
                ]}
                onChange={(municipioId) => change({ municipioId, partido: '' })}
                showResultCount
              />
              <FilterStatus
                result={towns}
                label="municípios"
                empty="Nenhum município desta UF consta no catálogo."
              />
            </div>
          )}
          <div className="q9-search-filter">
            <SearchSelect
              label="Partido"
              value={scope.partido}
              options={[{ value: '', label: 'Todos os partidos' }, ...(parties.rows || [])]}
              disabled={Boolean(townInvalid)}
              onChange={(partido) => change({ partido })}
              showResultCount
            />
            {!townInvalid && (
              <FilterStatus
                result={parties}
                label="partidos"
                empty="Nenhum partido encontrado para esta eleição e território."
              />
            )}
          </div>
        </div>
      </section>
      {townInvalid ? (
        <p role="status">
          O município indicado no endereço não consta na cobertura territorial desta UF. Escolha
          outro município ou selecione todos.
        </p>
      ) : partyInvalid ? (
        <p role="status">
          A sigla indicada no endereço não consta neste recorte. Escolha outro partido ou selecione
          todos.
        </p>
      ) : (
        <>
          <MoneyInvestigation scope={scope} />
          <AdvertisingHistory scope={scope} />
          <DigitalStory scope={scope} onGo={onGo} />
          <AdvertisingWordCloud scope={scope} onGo={onGo} />
        </>
      )}
    </div>
  );
}
