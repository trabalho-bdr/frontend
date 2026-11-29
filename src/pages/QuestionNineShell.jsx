import { useEffect, useState } from 'react';
import { readContext } from '../data/investigationContext.js';
import { request } from '../data/client.js';
import {
  ALL_OFFICES,
  OFFICES_BY_YEAR,
  isMunicipalOffice,
} from '../components/exhibition/publicityScope.js';
import MoneyInvestigation from '../features/questions/q09_publicidade/MoneyInvestigation.jsx';
import './question-nine.css';

const offices = { ...OFFICES_BY_YEAR, 2026: OFFICES_BY_YEAR[2022] };
const states = ['CE', 'MA', 'MS', 'RJ', 'RN', 'RS'];

function normalize(scope) {
  const ano = offices[scope.ano] ? Number(scope.ano) : 2024;
  const cargo = offices[ano].includes(scope.cargo) ? scope.cargo : offices[ano][0];
  const uf = states.includes(scope.uf) ? scope.uf : '';
  return {
    ano,
    cargo,
    uf,
    municipioId: uf && isMunicipalOffice(cargo) ? scope.municipioId || '' : '',
    partido: scope.partido || '',
  };
}

export default function QuestionNineShell() {
  const [scope, setScope] = useState(() => normalize(readContext()));
  const [townResult, setTownResult] = useState(null);
  const municipal = Boolean(scope.uf && isMunicipalOffice(scope.cargo));
  const towns = townResult?.uf === scope.uf ? townResult : null;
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
  useEffect(() => {
    if (!municipal) return;
    const controller = new AbortController();
    const uf = scope.uf;
    request('/municipios?uf=' + uf, { signal: controller.signal })
      .then((data) => {
        if (!controller.signal.aborted)
          setTownResult({ uf, rows: Array.isArray(data) ? data : data.municipios || [] });
      })
      .catch(() => {
        if (!controller.signal.aborted) setTownResult({ uf, rows: [], error: true });
      });
    return () => controller.abort();
  }, [municipal, scope.uf]);
  const change = (patch) => setScope((current) => normalize({ ...current, ...patch }));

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
        <h2>Recorte do acervo</h2>
        <div>
          <label>
            Ano eleitoral
            <select
              value={scope.ano}
              onChange={(e) => change({ ano: e.target.value, municipioId: '' })}
            >
              {Object.keys(offices)
                .reverse()
                .map((year) => (
                  <option key={year}>{year}</option>
                ))}
            </select>
          </label>
          <label>
            Cargo
            <select
              value={scope.cargo}
              onChange={(e) => change({ cargo: e.target.value, municipioId: '' })}
            >
              {ALL_OFFICES.filter((office) => offices[scope.ano].includes(office.value)).map(
                (office) => (
                  <option key={office.value} value={office.value}>
                    {office.label}
                  </option>
                ),
              )}
            </select>
          </label>
          <label>
            UF
            <select
              value={scope.uf}
              onChange={(e) => change({ uf: e.target.value, municipioId: '' })}
            >
              <option value="">Seis UFs do acervo</option>
              {states.map((uf) => (
                <option key={uf}>{uf}</option>
              ))}
            </select>
          </label>
          {municipal && (
            <label>
              Município
              <select
                value={scope.municipioId}
                onChange={(e) => change({ municipioId: e.target.value })}
              >
                <option value="">Todos os municípios</option>
                {scope.municipioId &&
                  !towns?.rows.some((town) => String(town.id) === scope.municipioId) && (
                    <option value={scope.municipioId}>Município {scope.municipioId}</option>
                  )}
                {towns?.rows.map((town) => (
                  <option key={town.id} value={town.id}>
                    {town.nome}
                  </option>
                ))}
              </select>
              {!towns && <small>Carregando municípios…</small>}
              {towns?.error && <small>Lista de municípios indisponível.</small>}
            </label>
          )}
          <label>
            Partido
            <input
              type="search"
              value={scope.partido}
              onChange={(e) => change({ partido: e.target.value.toUpperCase() })}
              placeholder="Todos · digite uma sigla"
            />
          </label>
        </div>
      </section>
      <MoneyInvestigation scope={scope} />
    </div>
  );
}
