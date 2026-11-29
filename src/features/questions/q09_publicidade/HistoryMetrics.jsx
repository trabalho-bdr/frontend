import { useId, useState } from 'react';
import { scaleLinear } from 'd3-scale';
import ModeIllustration from './ModeIllustration.jsx';
import { historyInsights } from './historyInsights.js';
import { financialMetrics, measure, metricChange } from './historySeries.js';
import { modes } from './moneyDistribution.js';

const money = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const count = new Intl.NumberFormat('pt-BR');
const decimal = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 });
const precise = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 20 });
const compact = new Intl.NumberFormat('pt-BR', { notation: 'compact', maximumFractionDigits: 2 });
const metrics = {
  valor: {
    label: 'Total contratado',
    format: (value) => money.format(value),
    caption:
      'Soma das despesas contratadas nesta modalidade. Valores nominais, sem correção pela inflação.',
  },
  mediana: {
    label: 'Gasto mediano nominal',
    format: (value) => money.format(value),
    caption:
      'A mediana é o valor central dos gastos individuais. O cálculo soma as despesas por candidatura e considera quem teve saldo positivo na modalidade. Valores nominais, sem correção pela inflação.',
  },
  frequencia: {
    label: 'Frequência de utilização',
    format: (value) => decimal.format(value * 100) + '%',
    caption:
      'Entre as candidaturas com pelo menos uma despesa de campanha com valor informado, qual parcela teve saldo positivo nesta modalidade?',
  },
  candidaturas: {
    label: 'Candidaturas com saldo positivo',
    format: (value) => count.format(value),
  },
  participation: {
    label: 'Participação financeira',
    format: (value) => decimal.format(value) + '%',
  },
};

const isShare = (metric) => metric === 'frequencia' || metric === 'participation';
const signed = (value, formatter) =>
  (value > 0 ? '+' : value < 0 ? '−' : '') + formatter(Math.abs(value));

function variation(metric, change, exact = false) {
  const number = exact ? precise : decimal;
  const format = (value) => {
    if (!exact && value > 0 && value < 0.005) return '<0,01';
    return number.format(value);
  };
  if (isShare(metric)) return signed(change.points, format) + ' p.p.';
  if (metric === 'candidaturas') return signed(change.difference, format);
  if (change.relative != null && !exact) return signed(change.relative, format) + '%';
  const absolute = signed(change.difference, (value) =>
    exact ? 'R$ ' + format(value) : money.format(value),
  );
  return exact && change.relative != null
    ? signed(change.relative, format) + '% (' + absolute + ')'
    : absolute;
}

function describe(metric, change) {
  const label = metrics[metric].label;
  if (change.initial === 0 && change.final > 0) {
    return label + ' passou de zero para ' + metrics[metric].format(change.final);
  }
  if (change.direction === 0) {
    return label + (change.difference ? ' ficou praticamente estável' : ' permaneceu igual');
  }
  return label + (change.direction > 0 ? ' aumentou' : ' diminuiu');
}

function metricGap(record, mode, metric, explain) {
  if (['loading', 'unavailable', 'empty', 'error'].includes(record.status)) return explain(record);
  const stat = record.stats?.[mode];
  if (stat?.parcial) return 'Há registros com informação incompleta para este grupo.';
  if (metric === 'mediana' && stat?.candidaturas === 0) {
    return 'Nenhuma candidatura com saldo positivo nos registros deste grupo.';
  }
  return 'Sem valor disponível para esta medida.';
}

function selectedPeriod(interval, timeline) {
  if (!interval) {
    return (
      (timeline.length === 2 ? 'Eleições municipais' : 'Eleições gerais') +
      ' · sem intervalo comparável'
    );
  }
  return (
    (timeline.length === 2 ? 'Eleições municipais' : 'Eleições gerais') +
    ' · ' +
    interval.first.year +
    '–' +
    interval.last.year
  );
}

function MetricBars({ timeline, interval, mode, metric, explain }) {
  const values = timeline.map((record) => measure(record, mode, metric));
  const observed = values.filter((value) => value != null);
  const min = Math.min(0, ...observed);
  const max = Math.max(0, ...observed);
  const domain = metric === 'frequencia' || min === max ? [0, 1] : [min, max];
  const scale = scaleLinear().domain(domain).range([0, 100]).nice(3);
  const ticks = metric === 'frequencia' ? [0, 0.5, 1] : scale.ticks(3);
  const zero = scale(0);
  const { label, format, caption } = metrics[metric];

  return (
    <figure className="q9-metric-chart q9-history-paper" aria-label={label + ' por eleição'}>
      {observed.length > 0 && (
        <div className="q9-metric-axis" aria-label="Escala">
          {ticks.map((value) => (
            <span key={value} style={{ '--position': scale(value) + '%' }}>
              {metric === 'frequencia' ? format(value) : 'R$ ' + compact.format(value)}
            </span>
          ))}
        </div>
      )}
      <ul className="q9-metric-rows">
        {timeline.map((record, index) => {
          const value = values[index];
          const inPair =
            interval && (record.year === interval.first.year || record.year === interval.last.year);
          return (
            <li key={record.year} data-compared={Boolean(inPair)}>
              <div className="q9-metric-value">
                <strong>{record.year}</strong>
                {value != null && <b>{format(value)}</b>}
              </div>
              {value == null ? (
                <p className="q9-metric-gap">{metricGap(record, mode, metric, explain)}</p>
              ) : (
                <>
                  <div className="q9-metric-track" aria-hidden="true">
                    {ticks.map((tick) => (
                      <i
                        key={tick}
                        className={tick === 0 ? 'q9-metric-zero' : ''}
                        style={{ left: scale(tick) + '%' }}
                      />
                    ))}
                    <div
                      className="q9-metric-fill"
                      style={{
                        left: Math.min(zero, scale(value)) + '%',
                        width: Math.abs(scale(value) - zero) + '%',
                      }}
                    />
                  </div>
                  {metric === 'frequencia' && (
                    <span className="q9-metric-base">
                      {count.format(measure(record, mode, 'candidaturas'))} de{' '}
                      {count.format(record.coveredCandidates)} candidaturas
                    </span>
                  )}
                </>
              )}
            </li>
          );
        })}
      </ul>
      <figcaption>
        {metric === 'frequencia' && mode === 'unspecified'
          ? 'Entre as candidaturas com pelo menos uma despesa de campanha com valor informado, qual parcela teve saldo positivo em despesas sem modalidade informada?'
          : caption}
      </figcaption>
    </figure>
  );
}

function InsightValue({ entry }) {
  const { key, change } = entry;
  const { label, format } = metrics[key];
  return (
    <div>
      <dt>{label}</dt>
      <dd>
        <strong>
          <span aria-hidden="true">
            {change.direction > 0 ? '↑' : change.direction < 0 ? '↓' : '≈'}
          </span>{' '}
          {variation(key, change)}
        </strong>
        <span>
          {format(change.initial)} → {format(change.final)}
        </span>
      </dd>
    </div>
  );
}

function IntegratedInsights({ interval, mode, period }) {
  const id = useId();
  const { headline, featured, remaining, missing } = historyInsights(interval, mode);
  return (
    <section className="q9-integrated" aria-labelledby={id}>
      <h3 id={id}>O que os dados revelam</h3>
      <p className="q9-history-period">
        {modes[mode].label} · {period}
      </p>
      <div className="q9-integrated-heading">
        <h4>{headline}</h4>
        <ModeIllustration mode={mode} editorial />
      </div>
      {featured.length > 0 && (
        <>
          <dl className="q9-integrated-featured">
            {featured.map((entry) => (
              <InsightValue entry={entry} key={entry.key} />
            ))}
          </dl>
          <p>
            {featured.map(({ key, change }) => describe(key, change)).join('. ')}.
            {featured.some(({ key }) => key === 'participation') &&
              ' A participação é a parcela do total publicitário contratado.'}
          </p>
        </>
      )}
      {remaining.length > 0 && (
        <dl className="q9-integrated-remaining">
          {remaining.map((entry) => (
            <InsightValue entry={entry} key={entry.key} />
          ))}
        </dl>
      )}
      {missing.length > 0 && (
        <p className="q9-history-note">
          {interval
            ? 'Indicadores sem dois valores comparáveis neste intervalo: ' +
              missing.map((key) => metrics[key].label.toLocaleLowerCase('pt-BR')).join(', ') +
              '.'
            : 'A síntese depende de duas eleições do mesmo ciclo com valores comparáveis.'}
        </p>
      )}
      {mode === 'unspecified' && (
        <p className="q9-history-note">
          Este grupo reúne despesas sem modalidade declarada ou classificada. A leitura descreve a
          informação presente no acervo.
        </p>
      )}
      {featured.length > 0 && (
        <details className="q9-integrated-details">
          <summary>Variações com a precisão dos dados</summary>
          <ul>
            {[...featured, ...remaining].map(({ key, change }) => (
              <li key={key}>
                {metrics[key].label} · {variation(key, change, true)}
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}

export default function HistoryMetrics({ timeline, interval, mode, explain }) {
  const id = useId();
  const [metric, setMetric] = useState('valor');
  const available = financialMetrics.filter((key) =>
    timeline.some((record) => measure(record, mode, key) != null),
  );
  const active = available.includes(metric) ? metric : available[0];
  const change = active && metricChange(interval, mode, active);
  const period = selectedPeriod(interval, timeline);
  return (
    <div data-mode={mode}>
      <section aria-labelledby={id}>
        <h3 id={id}>Mais dinheiro ou mais candidatos?</h3>
        <p className="q9-history-period">
          <strong>{modes[mode].label}</strong> · {period}
        </p>
        {available.length > 1 && (
          <label className="q9-history-control q9-metric-control">
            Medida
            <select value={active} onChange={(event) => setMetric(event.target.value)}>
              {available.map((key) => (
                <option key={key} value={key}>
                  {metrics[key].label}
                </option>
              ))}
            </select>
          </label>
        )}
        {active ? (
          <div className="q9-metric-layout">
            <MetricBars
              timeline={timeline}
              interval={interval}
              mode={mode}
              metric={active}
              explain={explain}
            />
            <div className="q9-metric-finding" aria-live="polite">
              <h4>{metrics[active].label}</h4>
              {change ? (
                <>
                  <strong>{variation(active, change)}</strong>
                  <p>
                    {describe(active, change)} entre {interval.first.year} e {interval.last.year}.
                  </p>
                  {active !== 'frequencia' && (
                    <p className="q9-history-note">Variação em valores nominais.</p>
                  )}
                </>
              ) : (
                <p>Sem dois valores comparáveis para esta medida no intervalo.</p>
              )}
            </div>
          </div>
        ) : (
          <p role="status">
            {timeline.some(({ status }) => status === 'loading')
              ? 'Consultando as medidas por eleição…'
              : 'Sem medidas disponíveis para esta modalidade no recorte atual.'}
          </p>
        )}
      </section>
      <IntegratedInsights interval={interval} mode={mode} period={period} />
    </div>
  );
}
