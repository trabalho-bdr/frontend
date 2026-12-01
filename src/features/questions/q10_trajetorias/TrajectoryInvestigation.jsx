import { useState } from 'react';
import CandidateTrajectoryExplorer from './CandidateTrajectoryExplorer.jsx';
import SearchSelect from '../../../catalog/SearchSelect.jsx';
import { patternDistribution } from './patterns.js';
import './trajectory-investigation.css';

const count = new Intl.NumberFormat('pt-BR');
const percent = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 });

function TrajectoryOverview({ data, loading, error, retry, scope, elections, onCargoChange }) {
  const [selection, setSelection] = useState(null);
  const groups = patternDistribution(data?.rows);
  const current = groups.find(({ id }) => id === selection) || groups[0];
  const offices = [...new Set((elections || []).map(({ cargo }) => cargo).filter(Boolean))].sort();
  const years = [
    ...new Set(
      (elections || [])
        .filter(({ cargo }) => !scope.cargo || cargo === scope.cargo)
        .map(({ ano }) => ano),
    ),
  ].sort((a, b) => a - b);
  const period =
    years.length > 8 ? `${years.length} anos entre ${years[0]} e ${years.at(-1)}` : years.join(' · ');

  return (
    <section aria-labelledby="q10-patterns-title">
      <span className="q10-hero-kicker">Descobrir / Investigação A</span>
      <h2 id="q10-patterns-title">Nem todos seguem o mesmo caminho.</h2>
      <p>
        A cada 100 pessoas com candidaturas registradas no acervo, quantas aparecem uma única vez,
        quantas seguem concorrendo e quantas retornam depois de um intervalo?
      </p>
      <SearchSelect
        label="Cargo do recorte"
        value={scope.cargo}
        options={[{ value: '', label: 'Todos os cargos' }, ...offices]}
        disabled={!elections}
        onChange={onCargoChange}
      />
      <p className="q10-hero-note">
        Todas as UFs e todos os anos disponíveis{period && ` (${period})`}. O cargo seleciona as
        pessoas, e a análise reúne o histórico delas em todos os cargos.
      </p>
      {loading && <p role="status">Calculando a distribuição das trajetórias…</p>}
      {error && (
        <p role="alert">
          O panorama coletivo está indisponível.{' '}
          <button type="button" onClick={retry}>
            Tentar novamente
          </button>
        </p>
      )}
      {!current && !loading && !error && <p>Nenhuma trajetória disponível no recorte.</p>}
      {current && (
        <div className="q10-pattern-layout">
          <div className="q10-pattern-visual">
            <div className="q10-pattern-grid" aria-hidden="true">
              {groups.flatMap((group) =>
                Array.from({ length: group.units }, (_, index) => (
                  <svg
                    key={group.id + index}
                    viewBox="0 0 16 16"
                    data-group={group.id}
                    data-highlight={group.id === current.id}
                  >
                    <circle cx="8" cy="4" r="2.6" />
                    <path d="M3 15v-2a5 5 0 0 1 10 0v2z" />
                  </svg>
                )),
              )}
            </div>
            <div className="q10-pattern-options" role="group" aria-label="Padrões de trajetória">
              {groups.map((group) => (
                <button
                  type="button"
                  key={group.id}
                  data-group={group.id}
                  aria-pressed={current.id === group.id}
                  onClick={() => setSelection(group.id)}
                >
                  <span>{group.name}</span>
                  <strong>{percent.format(group.share)}%</strong>
                </button>
              ))}
            </div>
          </div>
          <div className="q10-pattern-reading" aria-live="polite">
            <h3>{current.name}</h3>
            <strong>
              {count.format(current.count)} pessoas <span>· {percent.format(current.share)}%</span>
            </strong>
            <p>{current.method}</p>
            <p>
              {current.count
                ? `${count.format(current.count)} de ${count.format(current.total)} pessoas do recorte ${current.reading}`
                : 'Nenhuma pessoa do recorte se enquadra nesse padrão.'}
            </p>
            <p className="q10-pattern-example">
              <span>Exemplo ilustrativo</span>
              {current.example.map((step, index) => (
                <span key={index}>{step ? `${step} ●` : '··· intervalo ···'}</span>
              ))}
            </p>
            <small>
              A matriz arredonda a distribuição em 100 figuras. A ausência de registro no acervo não
              informa se a pessoa deixou de atuar na política.
            </small>
          </div>
        </div>
      )}
    </section>
  );
}

export default function TrajectoryInvestigation({
  scope,
  data,
  loading,
  error,
  retry,
  onGo,
  elections,
  onCargoChange,
}) {
  return (
    <div className="q10-investigation">
      <TrajectoryOverview
        data={data}
        loading={loading}
        error={error}
        retry={retry}
        scope={scope}
        elections={elections}
        onCargoChange={onCargoChange}
      />
      <CandidateTrajectoryExplorer scope={scope} onGo={onGo} withFilters />
    </div>
  );
}
