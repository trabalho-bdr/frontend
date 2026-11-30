import { useState } from 'react';
import ModeIllustration from './ModeIllustration.jsx';
import { modes } from './moneyDistribution.js';
import { informedExtremes, modeOrder, stabilityTolerance } from './historySeries.js';

const money = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const number = new Intl.NumberFormat('pt-BR');
const decimal = new Intl.NumberFormat('pt-BR', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const short = {
  physical: 'Física',
  audiovisual: 'Audiovisual',
  digital: 'Digital paga',
  other: 'Outras',
  unspecified: 'Não informada',
};

const share = (value) => (value == null ? 'Sem valor comparável' : decimal.format(value) + '%');
function signed(points) {
  if (points === 0) return '0,00 p.p.';
  const magnitude = Math.abs(points);
  return (
    (points < 0 ? '−' : '+') + (magnitude < 0.005 ? '<0,01' : decimal.format(magnitude)) + ' p.p.'
  );
}

function trend(points) {
  if (Math.abs(points) <= stabilityTolerance) return 'Praticamente estável';
  return points > 0 ? 'Ganhou espaço' : 'Perdeu espaço';
}

function leaders(record) {
  return record.rows.filter((row) => row.value === record.rows[0].value);
}

function OpeningFinding({ interval, byMode }) {
  if (!interval || ![...byMode.values()].some(Boolean))
    return <p>Ainda não há duas eleições com participação publicitária comparável neste intervalo.</p>;
  const { first, last } = interval;
  const digital = byMode.get('digital');
  const physical = byMode.get('physical');
  const firstLeaders = leaders(first);
  const lastLeaders = leaders(last);
  const physicalLed = [firstLeaders, lastLeaders].every(
    (rows) => rows.length === 1 && rows[0].id === 'physical',
  );
  const digitalReading = !digital
    ? 'A publicidade digital paga não tem dois valores comparáveis'
    : Math.abs(digital.points) <= stabilityTolerance
      ? 'A participação digital ficou praticamente estável'
      : digital.points > 0
        ? 'A publicidade digital paga ganhou espaço'
        : 'A publicidade digital paga perdeu espaço';
  const physicalReading = !physical
    ? 'A publicidade física não tem dois valores comparáveis.'
    : `De cada R$ 100, os materiais físicos receberam ${money.format(physical.initial)} em ${first.year} e ${money.format(physical.final)} em ${last.year}.`;
  return (
    <div className="q9-history-finding">
      <strong>
        {digitalReading}
        {physicalLed ? ', e os materiais físicos lideraram nas duas eleições.' : '.'}
      </strong>
      <p>
        {physicalReading}{' '}
        {!physicalLed && (
          <>
            Em {last.year},{' '}
            {lastLeaders.length === 1 ? 'a maior parcela foi de' : 'as maiores parcelas foram de'}{' '}
            {lastLeaders.map(({ label }) => label).join(' e ')}.
          </>
        )}
      </p>
    </div>
  );
}

export function HistoryOpening({ interval, intervals, onInterval, changes, mode, onMode }) {
  const byMode = new Map(changes.map(({ id, change }) => [id, change]));
  return (
    <>
      <h3>As ruas perderam espaço para as telas?</h3>
      {intervals.length > 1 ? (
        <label className="q9-history-control">
          Intervalo comparativo
          <select value={interval.id} onChange={(event) => onInterval(event.target.value)}>
            {intervals.map(({ id, first, last }) => (
              <option key={id} value={id}>
                {first.year}–{last.year}
              </option>
            ))}
          </select>
        </label>
      ) : (
        interval && (
          <p className="q9-history-period">
            Comparação entre {interval.first.year} e {interval.last.year}
          </p>
        )
      )}
      <div className="q9-history-opening">
        {['physical', 'digital'].map((id) => {
          const change = byMode.get(id);
          return (
            <button
              key={id}
              type="button"
              data-mode={id}
              aria-pressed={mode === id}
              onClick={() => onMode(id)}
            >
              <ModeIllustration mode={id} editorial />
              <strong>{change ? share(change.final) : '—'}</strong>
              <span>{modes[id].label}</span>
              {change ? (
                <small>
                  Em {interval.last.year}, ante {share(change.initial)} em {interval.first.year} ·{' '}
                  {signed(change.points)} · {trend(change.points)}
                </small>
              ) : (
                <small>Sem dois valores comparáveis</small>
              )}
            </button>
          );
        })}
      </div>
      <OpeningFinding interval={interval} byMode={byMode} />
    </>
  );
}

export function HistoryComposition({ timeline, mode, onMode, explain }) {
  const [focus, setFocus] = useState(null);
  const [hover, setHover] = useState(null);
  const preview = (typeof hover === 'string' ? hover : focus) || mode;
  const ready = timeline.filter((record) => record.status === 'ready');
  return (
    <>
      <h3>O destino de R$ 100 ao longo do tempo</h3>
      <div className="q9-history-paper">
        {timeline.map((record) => (
          <div className="q9-history-election" key={record.year}>
            <div className="q9-history-election-head">
              <h4>{record.year}</h4>
              {record.status === 'ready' && (
                <div>
                  <strong>
                    {money.format(record.total)}{' '}
                    <small className="q9-history-contracted">contratados</small>
                  </strong>
                  <small>
                    {number.format(record.candidates)} candidaturas com registros publicitários
                    {record.partial ? ' · valores parciais' : ''}
                  </small>
                </div>
              )}
            </div>
            {record.status !== 'ready' ? (
              <p className="q9-history-unavailable" role="status">
                {explain(record)}
              </p>
            ) : (
              <div
                className="q9-history-bar"
                role="group"
                aria-label={'Composição em ' + record.year}
              >
                {modeOrder.map((id) => {
                  const row = record.rows.find((entry) => entry.id === id);
                  if (!row) return null;
                  const amount = money.format(row.units / 100);
                  const label =
                    modes[id].label + ' em ' + record.year + ': ' + amount + ' a cada R$ 100';
                  return (
                    <button
                      key={id}
                      type="button"
                      data-mode={id}
                      aria-label={label}
                      title={label}
                      aria-pressed={mode === id}
                      style={{ flexBasis: row.share + '%' }}
                      onClick={() => onMode(id)}
                      onFocus={() => setFocus(id)}
                      onBlur={() => setFocus(null)}
                      onMouseEnter={() => setHover(id)}
                      onMouseLeave={() => setHover(null)}
                    >
                      {row.share >= 22 && <span aria-hidden="true">{amount}</span>}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        ))}
        {ready.length > 0 && (
          <>
            <div
              className="q9-history-legend"
              role="group"
              aria-label="Selecionar modalidade nas eleições"
            >
              {modeOrder.map((id) => (
                <button
                  key={id}
                  type="button"
                  data-mode={id}
                  aria-label={modes[id].label}
                  aria-pressed={mode === id}
                  onClick={() => onMode(id)}
                  onFocus={() => setFocus(id)}
                  onBlur={() => setFocus(null)}
                  onMouseEnter={() => setHover(id)}
                  onMouseLeave={() => setHover(null)}
                >
                  <i aria-hidden="true" />
                  {short[id]}
                </button>
              ))}
            </div>
            <p className="q9-history-readout" aria-live="polite">
              <strong>{modes[preview].label}</strong>
              {' · '}
              {ready
                .map((record) => {
                  const row = record.rows.find(({ id }) => id === preview);
                  return (
                    record.year +
                    ': ' +
                    (row ? money.format(row.units / 100) : 'sem parcela exibida')
                  );
                })
                .join(' · ')}
            </p>
          </>
        )}
      </div>
    </>
  );
}

function Extreme({ rows, label, empty }) {
  return (
    <div>
      <h4>{label}</h4>
      {rows.length ? (
        <>
          <strong data-mode={rows.length === 1 ? rows[0].id : undefined}>
            {signed(rows[0].change.points)}
          </strong>
          <p>{rows.map(({ id }) => modes[id].label).join(' e ')}</p>
        </>
      ) : (
        <p>{empty}</p>
      )}
    </div>
  );
}

export function HistoryDivergence({ interval, changes, mode, onMode }) {
  const valid = changes.filter(({ change }) => change);
  const magnitude = Math.max(...valid.map(({ change }) => Math.abs(change.points)), 0);
  const scale = magnitude || 1;
  const { gain, loss } = informedExtremes(changes);
  const unspecified = changes.find(({ id }) => id === 'unspecified')?.change;
  const hasInformed = valid.some(({ id }) => id !== 'unspecified');
  return (
    <>
      <h3>O que ganhou e perdeu espaço?</h3>
      {!valid.length ? (
        <p>Não há duas eleições comparáveis para calcular as variações.</p>
      ) : (
        <>
          <p className="q9-history-period">
            Variação em pontos percentuais · {interval.first.year}–{interval.last.year}
          </p>
          <div className="q9-history-paper">
            <div className="q9-diverge-axis" aria-hidden="true">
              <div>
                <span>Perdeu espaço</span>
                <span>Ganhou espaço</span>
              </div>
            </div>
            <ul className="q9-diverge" aria-label="Variação por modalidade">
              {changes.map(({ id, change }) => (
                <li key={id}>
                  <button
                    type="button"
                    data-mode={id}
                    aria-pressed={mode === id}
                    onClick={() => onMode(id)}
                  >
                    <span>{modes[id].label}</span>
                    <span className="q9-diverge-track" aria-hidden="true">
                      {change && (
                        <i
                          style={{
                            width: (Math.abs(change.points) / scale) * 50 + '%',
                            left:
                              change.points >= 0
                                ? '50%'
                                : 50 - (Math.abs(change.points) / scale) * 50 + '%',
                          }}
                        />
                      )}
                    </span>
                    <strong>{change ? signed(change.points) : 'Sem comparação'}</strong>
                  </button>
                </li>
              ))}
            </ul>
            <div className="q9-diverge-ticks" aria-hidden="true">
              <div>
                <span>{signed(-scale)}</span>
                <span>0</span>
                <span>{signed(scale)}</span>
              </div>
            </div>
          </div>
          <div className="q9-history-extremes">
            <Extreme
              rows={gain}
              label="Maior ganho entre as modalidades informadas"
              empty={
                hasInformed
                  ? 'Nenhuma modalidade comparável ganhou participação.'
                  : 'Sem modalidades informadas comparáveis.'
              }
            />
            <Extreme
              rows={loss}
              label="Maior redução entre as modalidades informadas"
              empty={
                hasInformed
                  ? 'Nenhuma modalidade comparável perdeu participação.'
                  : 'Sem modalidades informadas comparáveis.'
              }
            />
          </div>
          <div className="q9-history-information">
            <h4>Uma mudança na informação declarada</h4>
            {unspecified ? (
              <p>
                A parcela sem modalidade informada passou de{' '}
                <strong>{share(unspecified.initial)}</strong> em {interval.first.year} para{' '}
                <strong>{share(unspecified.final)}</strong> em {interval.last.year} (
                {signed(unspecified.points)}). Diferenças na classificação, na cobertura ou no
                preenchimento podem afetar essa variação.
              </p>
            ) : (
              <p>Não há duas observações comparáveis para a parcela sem modalidade informada.</p>
            )}
          </div>
        </>
      )}
    </>
  );
}
