import { useId, useState } from 'react';
import { HistoryComposition, HistoryDivergence, HistoryOpening } from './HistoryComparison.jsx';
import HistoryMetrics from './HistoryMetrics.jsx';
import { comparisonIntervals, intervalChanges } from './historySeries.js';
import useAdvertisingHistory from './useAdvertisingHistory.js';
import './advertising-history.css';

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

export default function AdvertisingHistory({ scope }) {
  const id = useId();
  const { timeline, retry } = useAdvertisingHistory(scope);
  const [period, setPeriod] = useState(null);
  const [mode, setMode] = useState('digital');
  const intervals = comparisonIntervals(timeline);
  const interval =
    intervals.find(({ id }) => id === period) ||
    intervals.findLast(({ last }) => last.year === Number(scope.ano)) ||
    intervals.at(-1);
  const changes = intervalChanges(interval);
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

      <HistoryOpening
        interval={interval}
        intervals={intervals}
        onInterval={setPeriod}
        changes={changes}
        mode={mode}
        onMode={setMode}
      />
      <HistoryComposition timeline={timeline} mode={mode} onMode={setMode} explain={explanation} />
      {timeline.some(({ status }) => status === 'error') && (
        <button type="button" onClick={retry}>
          Tentar novamente
        </button>
      )}
      <HistoryDivergence interval={interval} changes={changes} mode={mode} onMode={setMode} />
      <HistoryMetrics timeline={timeline} interval={interval} mode={mode} explain={explanation} />
      <p className="q9-history-note">
        A comparação usa despesas contratadas declaradas. Diferenças de cobertura e de classificação
        entre eleições podem afetar a leitura. O filtro de partido compara somente a sigla
        registrada.
      </p>
    </section>
  );
}
