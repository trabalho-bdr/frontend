import { useId, useState } from 'react';
import ModeIllustration from './ModeIllustration.jsx';
import { modes } from './moneyDistribution.js';
import { changeBetween, measure, modeOrder } from './historySeries.js';
import useAdvertisingHistory from './useAdvertisingHistory.js';
import './advertising-history.css';

const money = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const number = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 });
const percent = new Intl.NumberFormat('pt-BR', { style: 'percent', maximumFractionDigits: 2 });
const metrics = {
  participation: ['A cada R$ 100', money, 'Parcela do total publicitário contratado.'],
  valor: ['Total contratado', money, 'Valores nominais, sem correção pela inflação.'],
  mediana: [
    'Mediana por candidatura',
    money,
    'Valor nominal entre candidaturas com saldo positivo nesta modalidade.',
  ],
  frequencia: [
    'Frequência de utilização',
    percent,
    'Candidaturas com saldo positivo na modalidade entre as que têm pelo menos uma despesa de campanha com valor informado.',
  ],
};

function explanation({ status, year }) {
  return {
    loading: 'Consultando ' + year + '…',
    unavailable: 'Dados de ' + year + ' ainda não disponíveis neste ambiente.',
    empty: 'Nenhum registro de despesa para este recorte.',
    zero: 'Publicidade contratada de R$ 0,00 nos registros com valor informado. A composição percentual não se aplica.',
    'no-composition':
      'Há registros, mas não há valores suficientes ou consistentes para dividir os R$ 100.',
    error: 'Não foi possível consultar esta eleição.',
  }[status];
}

function ElectionBar({ record, mode, onSelect }) {
  if (record.status !== 'ready') return <p role="status">{explanation(record)}</p>;
  return (
    <div className="q9-history-bar" role="group" aria-label={'Composição em ' + record.year}>
      {modeOrder.map((id) => {
        const row = record.rows.find((entry) => entry.id === id);
        if (!row) return null;
        const label = row.label + ' · ' + money.format(row.units / 100) + ' a cada R$ 100';
        return (
          <button
            key={id}
            type="button"
            data-mode={id}
            aria-label={label}
            title={label}
            aria-pressed={id === mode}
            style={{ flexBasis: row.share + '%' }}
            onClick={() => onSelect(id)}
          />
        );
      })}
    </div>
  );
}

function Summary({ first, last, mode, timeline }) {
  const change = changeBetween(first, last, mode);
  if (!change)
    return <p>Não há duas observações comparáveis para calcular a mudança desta modalidade.</p>;
  const firstRank = first.rows.findIndex((row) => row.id === mode);
  const lastRank = last.rows.findIndex((row) => row.id === mode);
  const rank = (record, index) =>
    1 + record.rows.filter((row) => row.value > record.rows[index].value).length;
  const missing = timeline?.some(
    (record) =>
      record.year > first.year &&
      record.year < last.year &&
      (measure(record, mode, 'participation') == null ||
        record.normalization !== first.normalization),
  );
  return (
    <p>
      {modes[mode].label} passou de <strong>{money.format(change.initial)}</strong> em {first.year}{' '}
      para <strong>{money.format(change.final)}</strong> em {last.year} a cada R$ 100.{' '}
      {Math.abs(change.points) < 0.005
        ? 'Participação praticamente estável.'
        : `${change.points > 0 ? 'Alta' : 'Queda'} de ${number.format(Math.abs(change.points))} pontos percentuais.`}
      {change.relative !== null && (
        <> Variação relativa da participação: {percent.format(change.relative)}.</>
      )}
      {firstRank >= 0 && lastRank >= 0 && rank(first, firstRank) !== rank(last, lastRank) && (
        <>
          {' '}
          Posição por valor contratado: {rank(first, firstRank)}ª → {rank(last, lastRank)}ª.
        </>
      )}
      {missing && <> Há uma lacuna entre as observações comparadas.</>}
    </p>
  );
}

function MetricTimeline({ timeline, mode, metric }) {
  const [, formatter, caption] = metrics[metric];
  const observed = timeline.map((record) => measure(record, mode, metric));
  const min = Math.min(0, ...observed.filter((value) => value != null));
  const max = Math.max(0, ...observed.filter((value) => value != null));
  const ordinate = (value) => 98 - (max === min ? 0 : ((value - min) / (max - min)) * 78);
  const points = observed.map((value, index) => ({
    x: 40 + index * (320 / (observed.length - 1)),
    y: value == null ? null : ordinate(value),
  }));
  return (
    <figure className="q9-history-plot" data-mode={mode}>
      {observed.some((value) => value != null) && (
        <svg viewBox="0 0 400 112" aria-hidden="true">
          <path d={`M35 ${ordinate(0)}H365`} stroke="#b4a990" />
          {points.map(({ x, y }, index) => {
            if (y == null) return null;
            const previous = points[index - 1];
            return (
              <g key={timeline[index].year}>
                {previous?.y != null &&
                  timeline[index - 1].normalization === timeline[index].normalization && (
                    <line
                      x1={previous.x}
                      y1={previous.y}
                      x2={x}
                      y2={y}
                      stroke="currentColor"
                      strokeWidth="2"
                    />
                  )}
                <circle cx={x} cy={y} r="5" fill="currentColor" />
              </g>
            );
          })}
        </svg>
      )}
      <dl style={{ '--years': timeline.length }}>
        {timeline.map((record, index) => (
          <div key={record.year}>
            <dt>{record.year}</dt>
            <dd>
              {observed[index] == null ? 'Sem valor comparável' : formatter.format(observed[index])}
            </dd>
          </div>
        ))}
      </dl>
      <figcaption>{caption}</figcaption>
    </figure>
  );
}

export default function AdvertisingHistory({ scope }) {
  const id = useId();
  const { timeline, retry } = useAdvertisingHistory(scope);
  const [choice, setChoice] = useState(null);
  const [mode, setMode] = useState('digital');
  const [metric, setMetric] = useState('participation');
  const year = choice?.anchor === scope.ano ? choice.year : Number(scope.ano);
  const current = timeline.find((record) => record.year === year) || timeline[0];
  const previous = timeline[timeline.indexOf(current) - 1];
  const comparable = timeline.filter((record) => measure(record, mode, 'participation') != null);
  const canShowMetric = (key) =>
    key === 'participation' ||
    timeline.some((record) => modeOrder.some((entry) => measure(record, entry, key) != null));
  const activeMetric = canShowMetric(metric) ? metric : 'participation';
  const hasData = timeline.some((record) => record.status === 'ready');
  return (
    <section className="q9-shell-content q9-money q9-history" aria-labelledby={id}>
      <span>Descobrir / Investigação B</span>
      <h2 id={id}>Da rua para as redes</h2>
      <p className="q9-history-lede">
        Como a publicidade eleitoral se transformou ao longo do tempo?
      </p>
      <p>
        Compare eleições do mesmo ciclo com o cargo, o território e o partido selecionados acima.
      </p>

      <h3>Uma campanha através do tempo</h3>
      <div className="q9-history-years" role="group" aria-label="Eleição em destaque">
        {timeline.map((record) => (
          <button
            type="button"
            key={record.year}
            aria-pressed={record.year === current.year}
            onClick={() => setChoice({ anchor: scope.ano, year: record.year })}
          >
            {record.year}
          </button>
        ))}
      </div>
      <div
        className="q9-history-objects"
        role="group"
        aria-label={'Meios de publicidade em ' + current.year}
      >
        {[
          ['physical', 'Nas ruas'],
          ['audiovisual', 'No audiovisual'],
          ['digital', 'Nas telas'],
        ].map(([key, label]) => {
          const value = current.rows?.find((row) => row.id === key)?.units;
          return (
            <button
              type="button"
              key={key}
              data-mode={key}
              aria-pressed={mode === key}
              onClick={() => setMode(key)}
            >
              <ModeIllustration mode={key} />
              <span>{label}</span>
              <strong>{value == null ? 'Sem valor observado' : money.format(value / 100)}</strong>
            </button>
          );
        })}
      </div>
      <ElectionBar record={current} mode={mode} onSelect={setMode} />
      {current.partial && (
        <p>Parte dos lançamentos não informa valor. A barra considera os valores conhecidos.</p>
      )}
      {current.status === 'ready' && <Summary first={previous} last={current} mode={mode} />}
      {timeline.some(({ status }) => status === 'error') && (
        <button type="button" onClick={retry}>
          Tentar novamente
        </button>
      )}

      <h3>Como mudou o destino de cada R$ 100?</h3>
      {timeline.map((record) => (
        <div className="q9-history-election" key={record.year}>
          <h4>{record.year}</h4>
          {record.status === 'ready' && (
            <p>
              {money.format(record.total)} contratados em publicidade ·{' '}
              {number.format(record.candidates)} candidaturas com registros publicitários
              {record.partial ? ' · valores parciais' : ''}.{' Maior parcela: '}
              {record.rows
                .filter((row) => row.value === record.rows[0].value)
                .map((row) => row.label)
                .join(' e ')}
              .
            </p>
          )}
          <ElectionBar record={record} mode={mode} onSelect={setMode} />
          {record.status === 'ready' && (
            <ul className="q9-history-parts" aria-label={'Valores a cada R$ 100 em ' + record.year}>
              {modeOrder.map((key) => {
                const row = record.rows.find((entry) => entry.id === key);
                return (
                  row && (
                    <li key={key}>
                      <button
                        type="button"
                        data-mode={key}
                        aria-pressed={mode === key}
                        onClick={() => setMode(key)}
                      >
                        {row.label} <strong>{money.format(row.units / 100)}</strong>
                      </button>
                    </li>
                  )
                );
              })}
            </ul>
          )}
        </div>
      ))}

      {hasData && (
        <>
          <h3>O que ganhou e perdeu espaço?</h3>
          <label className="q9-history-control">
            Modalidade
            <select value={mode} onChange={(event) => setMode(event.target.value)}>
              {modeOrder.map((key) => (
                <option key={key} value={key}>
                  {modes[key].label}
                </option>
              ))}
            </select>
          </label>
          <Summary
            first={comparable[0]}
            last={comparable.length > 1 ? comparable.at(-1) : null}
            mode={mode}
            timeline={timeline}
          />
          <h3>Quanto e quantos investiram?</h3>
          <label className="q9-history-control">
            Medida
            <select value={activeMetric} onChange={(event) => setMetric(event.target.value)}>
              {Object.entries(metrics)
                .filter(([key]) => canShowMetric(key))
                .map(([key, [label]]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
            </select>
          </label>
          <MetricTimeline timeline={timeline} mode={mode} metric={activeMetric} />
        </>
      )}
      <p className="q9-history-note">
        A comparação usa despesas contratadas declaradas. Diferenças de cobertura e de classificação
        entre eleições podem afetar a leitura. O filtro de partido compara somente a sigla
        registrada.
      </p>
    </section>
  );
}
