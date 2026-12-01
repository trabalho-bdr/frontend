import { useEffect, useState } from 'react';
import { request } from '../../../data/client.js';
import { buildDespesasQuery } from '../../../components/exhibition/publicityScope.js';
import { campaignMetrics, moneyDistribution } from './moneyDistribution.js';

export default function useMoneyDistribution(scope) {
  const [attempt, retry] = useState(0);
  const [result, setResult] = useState(null);
  const params = buildDespesasQuery(scope);
  if (scope.partido.trim()) params.set('partido', scope.partido.trim());
  const query = params.toString();
  const key = query + ':' + attempt;

  useEffect(() => {
    const controller = new AbortController();
    const options = { signal: controller.signal, timeout: 120000 };
    const publish = (value) => {
      if (!controller.signal.aborted) setResult({ key, ...value });
    };
    async function load() {
      try {
        const data = await request('/bdr/q9/despesas?' + query, options);
        if (!data.resumo.registros) {
          const { opcoes } = await request('/bdr/q9/opcoes', options);
          const available = opcoes.some(({ ano }) => Number(ano) === scope.ano);
          publish({ status: available ? 'empty' : 'unavailable' });
          return;
        }
        const rows = moneyDistribution(data);
        publish(
          rows.length
            ? { status: 'ready', rows, metrics: campaignMetrics(data.resumo) }
            : { status: 'incompatible' },
        );
      } catch {
        publish({ status: 'error' });
      }
    }
    const timer = setTimeout(load, 250);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [key, query, scope.ano]);

  return {
    ...(result?.key === key ? result : { status: 'loading' }),
    retry: () => retry((n) => n + 1),
  };
}
