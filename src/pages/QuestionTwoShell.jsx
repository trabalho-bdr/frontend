import { useEffect, useState } from 'react';
import { readContext, writeContext } from '../data/investigationContext.js';
import { useCatalog } from '../catalog/useCatalog.jsx';
import ExplorationWorkbench from '../components/exhibition/ExplorationWorkbench.jsx';
import useMotionPreference from '../hooks/useMotionPreference.js';
import useWealthRates from '../features/questions/q02_patrimonio_sucesso/useWealthRates.js';
import WealthRateInvestigation from '../features/questions/q02_patrimonio_sucesso/WealthRateInvestigation.jsx';
import WealthComparison from '../features/questions/q02_patrimonio_sucesso/WealthComparison.jsx';
import './question-nine.css';

const STATES = ['CE', 'MA', 'MS', 'RJ', 'RN', 'RS'];
const YEARS = [
  { value: '2024', label: '2024 · Eleições Municipais' },
  { value: '2020', label: '2020 · Eleições Municipais · em validação' },
  { value: '2022', label: '2022 · Eleições Gerais · em validação' },
  { value: '2018', label: '2018 · Eleições Gerais · em validação' },
];
const OFFICES = {
  2024: ['VEREADOR', 'PREFEITO'],
  2020: ['VEREADOR', 'PREFEITO'],
  2022: ['DEPUTADO FEDERAL', 'DEPUTADO ESTADUAL', 'SENADOR', 'GOVERNADOR'],
  2018: ['DEPUTADO FEDERAL', 'DEPUTADO ESTADUAL', 'SENADOR', 'GOVERNADOR'],
};
const label = (office) => office.charAt(0) + office.slice(1).toLowerCase();

function normalize(scope) {
  const ano = OFFICES[scope.ano] ? String(scope.ano) : '2024';
  return {
    ano,
    cargo: OFFICES[ano].includes(scope.cargo) ? scope.cargo : OFFICES[ano][0],
    uf: STATES.includes(scope.uf) ? scope.uf : '',
    excluirZero: Boolean(scope.excluirZero),
  };
}

export default function QuestionTwoShell({ onGo }) {
  const [scope, setScope] = useState(() => normalize(readContext()));
  const [mode, setMode] = useState('');
  const reduced = useMotionPreference();
  const state = useWealthRates(scope);
  const meta = useCatalog('opcoes', { ano: scope.ano, uf: scope.uf, cargo: scope.cargo }).data;
  useEffect(() => {
    writeContext({
      etapa: 'catalogo',
      ano: scope.ano,
      cargo: scope.cargo,
      uf: scope.uf,
      partido: '',
      municipioId: '',
    });
  }, [scope.ano, scope.cargo, scope.uf]);
  const change = (patch) => setScope((current) => normalize({ ...current, ...patch }));

  return (
    <div className="q9-shell">
      <header className="q9-shell-head">
        <span>DINHEIRO E PODER / INVESTIGAÇÃO 02</span>
        <h1>Patrimônio e chance de eleição</h1>
        <p>Candidatos com mais patrimônio declarado têm mais chance de se eleger?</p>
      </header>
      <section className="q9-shell-filters" aria-label="Recorte da investigação">
        <h2>Recorte do acervo</h2>
        <div>
          <label>
            Ano eleitoral
            <select value={scope.ano} onChange={(e) => change({ ano: e.target.value })}>
              {YEARS.map((y) => (
                <option key={y.value} value={y.value}>
                  {y.label}
                </option>
              ))}
            </select>
          </label>
          <label>
            Cargo
            <select value={scope.cargo} onChange={(e) => change({ cargo: e.target.value })}>
              {OFFICES[scope.ano].map((o) => (
                <option key={o} value={o}>
                  {label(o)}
                </option>
              ))}
            </select>
          </label>
          <label>
            UF
            <select value={scope.uf} onChange={(e) => change({ uf: e.target.value })}>
              <option value="">Seis UFs do acervo</option>
              {STATES.map((uf) => (
                <option key={uf}>{uf}</option>
              ))}
            </select>
          </label>
          <label>
            <span>Patrimônio zero</span>
            <span>
              <input
                type="checkbox"
                checked={scope.excluirZero}
                onChange={(e) => change({ excluirZero: e.target.checked })}
                style={{ width: 'auto' }}
              />{' '}
              Excluir quem declarou zero
            </span>
          </label>
        </div>
      </section>
      <WealthRateInvestigation state={state} reduced={reduced} />
      <WealthComparison scope={scope} />
      {state.status === 'ready' && (
        <section className="q2-explore" aria-label="Explorar no plenário">
          <ExplorationWorkbench
            mode={mode}
            onModeChange={setMode}
            question={2}
            data={state.data}
            scope={{ ano: scope.ano, cargo: scope.cargo, uf: scope.uf, partido: '', municipio: '' }}
            parameters={{}}
            options={meta}
            focusedRecord={null}
            onScopeChange={(patch) => {
              if ('uf' in patch) change({ uf: patch.uf });
            }}
            onGo={onGo}
          />
          <small>
            O plenário mostra quem ocupa as cadeiras, não quem tem mais sucesso: use a tabela de
            taxas acima para falar de chance.
          </small>
        </section>
      )}
    </div>
  );
}
