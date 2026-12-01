import { useEffect, useState } from 'react';
import { request } from '../../../data/client.js';
import { buildDespesasQuery } from '../../../components/exhibition/publicityScope.js';
import { cycleYears, historyRecord } from './historySeries.js';

export default function useAdvertisingHistory(scope) {
  const years = cycleYears(scope.ano);
  const params = buildDespesasQuery(scope);
  params.delete('ano');
  if (scope.partido) params.set('partido', scope.partido);
  const query = params.toString();
  const [loaded, setLoaded] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const key = years.join(',') + ':' + query + ':' + attempt;

  useEffect(() => {
    const controller = new AbortController();
    const options = { signal: controller.signal, timeout: 240000 };
    const availability = request('/bdr/q9/opcoes', options).then(
      (data) => data.opcoes,
      () => null,
    );
    for (const year of years) {
      Promise.all([
        request('/bdr/q9/historico-publicidade?ano=' + year + '&' + query, options).catch(
          () => null,
        ),
        availability,
      ]).then(([data, coverage]) => {
        if (controller.signal.aborted) return;
        const record = historyRecord(year, data, coverage);
        setLoaded((previous) => ({
          key,
          records: { ...(previous?.key === key ? previous.records : {}), [year]: record },
        }));
      });
    }
    return () => controller.abort();
  }, [key, years, query]);

  const records = loaded?.key === key ? loaded.records : {};
  return {
    timeline: years.map((year) => records[year] || { year, status: 'loading' }),
    retry: () => setAttempt((n) => n + 1),
  };
}
